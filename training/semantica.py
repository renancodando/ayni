"""Encoder próprio de frases. Perda contrastiva supervisionada e centroides treináveis."""

import argparse
from collections import defaultdict
from datetime import datetime, timezone
from hashlib import sha256
import json
from math import log2
from pathlib import Path
import random
import re
import time
import unicodedata

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from artefato import salvar_json
from dados import hash_arquivo
from tokenizador import carregar

DIM = 48
SCORE_MINIMO = .38
MARGEM_MINIMA = .10
ORIGEM = "ayni-dialogos/1, perguntas originais e frases de domínios procedurais"


class Encoder(nn.Module):
    def __init__(self, vocab, classes, dim=DIM):
        super().__init__()
        self.emb = nn.Embedding(vocab, dim, padding_idx=0)
        self.proj = nn.Linear(dim, dim)
        self.classes = nn.Parameter(torch.randn(classes, dim)*.1)
        nn.init.normal_(self.emb.weight, std=.08)

    def forward(self, ids):
        mask = (ids != 0).unsqueeze(-1)
        media = (self.emb(ids)*mask).sum(1)/mask.sum(1).clamp_min(1)
        vetor = F.normalize(self.proj(media).tanh(), dim=-1)
        return vetor, vetor@F.normalize(self.classes, dim=-1).T


def codificar(modelo, textos):
    lots = [modelo.encode(unicodedata.normalize("NFC", t.lower())).ids[:128] for t in textos]
    return torch.tensor([ids+[0]*(max(map(len, lots))-len(ids)) for ids in lots], dtype=torch.long)


def perturbar(texto, rng):
    if rng.random() < .25:
        texto = "".join(c for c in unicodedata.normalize("NFD", texto) if not unicodedata.combining(c))
    if rng.random() < .16:
        j = rng.randint(0, len(texto)-2)
        if texto[j:j+2].isalpha():
            texto = texto[:j]+texto[j+1]+texto[j]+texto[j+2:]
    return texto


def camada_contrastiva(z, classe):
    produto = z@z.T/.12
    mesma = (classe[:,None]==classe[None,:])
    diagonal = torch.eye(len(classe), dtype=torch.bool)
    positivos = mesma & ~diagonal
    # Negativos com maior afinidade pesam mais na normalização logsumexp.
    log_probs = produto-torch.logsumexp(produto.masked_fill(diagonal,-torch.inf),dim=1,keepdim=True)
    return -(log_probs*positivos).sum(1).div(positivos.sum(1).clamp_min(1)).mean()


def trigramas(t):
    s = re.sub(r"\W+", " ", "".join(c for c in unicodedata.normalize("NFD", t.lower())
                                       if not unicodedata.combining(c)))
    return {s[i:i+3] for i in range(len(s)-2)}


def medir_rank(metricas, posicoes):
    if not posicoes:
        return
    metricas["recall@3"] += sum(p<=3 for p in posicoes)/len(posicoes)
    metricas["mrr"] += 1/posicoes[0]
    metricas["ndcg@5"] += (sum(1/log2(p+1) for p in posicoes if p<=5)/
                           sum(1/log2(p+2) for p in range(min(5,len(posicoes)))))


@torch.no_grad()
def medir(modelo, tokenizer, linhas, treino, classes):
    z, escores = modelo(codificar(tokenizer, [e["texto"] for e in linhas]))
    top = escores.topk(2, dim=1)
    verdade = torch.tensor([classes.index(e["classe"]) for e in linhas])
    acerto = top.indices[:,0] == verdade
    apto = (top.values[:,0]>=SCORE_MINIMO) & (top.values[:,0]-top.values[:,1]>=MARGEM_MINIMA)
    corpus = [trigramas(e["texto"]) for e in treino]
    ref,_ = modelo(codificar(tokenizer,[e["texto"] for e in treino]))
    sim = z@ref.T
    recuperacao = {k:{"recall@3":0.,"mrr":0.,"ndcg@5":0.} for k in ("lexical","neural","hibrida")}
    lex = 0
    por_classe = defaultdict(lambda: {"total":0,"corretos":0,"aceitos":0,"acertosAceitos":0})
    resultados = []
    for i, e in enumerate(linhas):
        q = trigramas(e["texto"])
        lexical = [len(q&x)/max(1,len(q|x)) for x in corpus]
        neural = sim[i].tolist()
        hibrida = [.40*l+.60*(n+1)/2 for l,n in zip(lexical,neural)]
        relevante = [t["classe"]==e["classe"] for t in treino]
        for k,score in zip(recuperacao,(lexical,neural,hibrida)):
            ranking = sorted(range(len(treino)),key=lambda j:(-score[j],j))
            at = [pos for pos,j in enumerate(ranking,1) if relevante[j]]
            medir_rank(recuperacao[k],at)
            if k=="lexical":
                lex += int(bool(at) and at[0]==1)
        p = por_classe[e["classe"]]
        p["total"] += 1
        p["corretos"] += int(acerto[i])
        p["aceitos"] += int(apto[i])
        p["acertosAceitos"] += int(apto[i] & acerto[i])
        resultados.append({"texto":e["texto"], "real":e["classe"], "previsto":classes[top.indices[i,0]],
                           "cosseno":float(top.values[i,0]),"margem":float(top.values[i,0]-top.values[i,1]),"aceito":bool(apto[i])})
    return {"total":len(linhas),"acertos":int(acerto.sum()),"baselineTrigramas":lex,
            "aceitos":int(apto.sum()),"acertosAceitos":int((apto & acerto).sum()),
            "porClasse":dict(por_classe),"perda":F.cross_entropy(escores*10,verdade).item(),
            "recuperacaoPorClasse":{k:{m:v/len(linhas) for m,v in p.items()} for k,p in recuperacao.items()},
            "amostras":resultados}


def executar(a):
    torch.set_num_threads(a.threads)
    torch.manual_seed(a.seed)
    rng = random.Random(a.seed)
    t = carregar(a.corpus/"tokenizers.json")
    caminhos = {k:a.dialogos/("semantica-"+k+".jsonl") for k in ("treino","validacao","teste")}
    dados = {k:[json.loads(s) for s in p.read_text(encoding="utf-8").splitlines()] for k,p in caminhos.items()}
    grupos = sorted({r["classe"] for r in dados["treino"]})
    textos = [[r["texto"] for r in dados["treino"] if r["classe"]==g] for g in grupos]
    modelo = Encoder(t.get_vocab_size(), len(grupos), a.dim)
    iniciais = [p.detach().clone() for p in modelo.parameters()]
    opt = torch.optim.AdamW(modelo.parameters(), lr=.004, weight_decay=.06)
    inicial = medir(modelo, t, dados["validacao"], dados["treino"], grupos)
    melhor = inicial
    estado = None
    inicio = time.monotonic()
    curva = []
    tokens = 0
    for passo in range(1,a.passos+1):
        lote = [perturbar(s,rng) for lista in textos for s in rng.sample(lista,4)]
        y = torch.arange(len(grupos)).repeat_interleave(4)
        x = codificar(t,lote)
        tokens += int((x!=0).sum())
        z, logit = modelo(x)
        perda = F.cross_entropy(logit*10,y)+.4*camada_contrastiva(z,y)
        opt.zero_grad(set_to_none=True)
        perda.backward()
        torch.nn.utils.clip_grad_norm_(modelo.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        if passo%50==0 or passo==a.passos:
            val = medir(modelo,t,dados["validacao"],dados["treino"],grupos)
            curva.append({"passo":passo,"treino":perda.item(),"validacao":val["perda"],"acertos":val["acertos"]})
            if val["perda"]<melhor["perda"]:
                melhor = val
                estado = ({k:v.detach().clone() for k,v in modelo.state_dict().items()},passo,tokens)
    if estado is None:
        raise ValueError("Nenhum encoder melhorou na validação")
    pesos, melhor_passo, tokens_melhor = estado
    modelo.load_state_dict(pesos)
    teste = medir(modelo,t,dados["teste"],dados["treino"],grupos)
    a.saida.mkdir(parents=True,exist_ok=True)
    with (a.saida/"semantica.bin").open("wb") as f:
        f.write(b"AYNISEM1")
        for p in (modelo.emb.weight,modelo.proj.weight,modelo.proj.bias,F.normalize(modelo.classes,dim=-1)):
            f.write(p.detach().numpy().astype("<f4").tobytes())
    arquivo = a.saida/"semantica.bin"
    parametros = sum(p.numel() for p in modelo.parameters())
    m = {
        "version":1,"id":"ayni-semantic-leve-"+a.revisao,"dim":a.dim,"vocab":t.get_vocab_size(),"classes":grupos,
        "precision":"fp32","parameters":parametros,
        "weights":{"file":arquivo.name,"bytes":arquivo.stat().st_size,"sha256":hash_arquivo(arquivo)},
        "tokenizerSha256":hash_arquivo(a.corpus/"tokenizador.json"),
        "thresholds":{"score":SCORE_MINIMO,"margin":MARGEM_MINIMA},
        "training":{
            "origem":ORIGEM if a.revisao=="v1" else "roteiros autorais de intenção e domínios do Ayni com perturbações ortográficas",
            "seed":a.seed,"steps":a.passos,"melhorPasso":melhor_passo,
            "tokens":tokens,"tokensNoMelhor":tokens_melhor,
            "alterados":sum(int((x!=y.detach()).sum()) for x,y in zip(iniciais,modelo.parameters())),
            "exemplos":{k:{"registros":len(dados[k]),"sha256":hash_arquivo(p)} for k,p in caminhos.items()},
            "data":datetime.now(timezone.utc).isoformat(),"segundos":time.monotonic()-inicio,
            "device":"CPU","threads":a.threads,"curve":curva,
        },
        "initialValidation":{k:v for k,v in inicial.items() if k not in ("porClasse","amostras")},
        "validation":melhor,"test":teste,
    }
    salvar_json(a.saida/"semantica.json",m)
    print(json.dumps({"validation":(melhor["acertos"],melhor["total"]),"test":(teste["acertos"],teste["total"]),
                      "selecionados":(teste["acertosAceitos"],teste["aceitos"]), "parametros":parametros}),flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--corpus",type=Path,required=True)
    p.add_argument("--dialogos",type=Path,required=True)
    p.add_argument("--saida",type=Path,required=True)
    p.add_argument("--passos",type=int,default=450)
    p.add_argument("--seed",type=int,default=942)
    p.add_argument("--threads",type=int,default=1)
    p.add_argument("--dim",type=int,choices=(48,64,80,96),default=DIM)
    p.add_argument("--revisao",choices=("v1","v2"),default="v1")
    executar(p.parse_args())
