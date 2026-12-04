"""Experimento Net2Wider com controle, orçamento idêntico e seleção por reserva."""

import argparse
from dataclasses import asdict, replace
import json
from pathlib import Path
import time

import numpy as np
import torch
from torch.nn import functional as F

from artefato import salvar_json
from corpus import PERFIS
from dados import Dialogos, Texto
from modelo import Config, AyniLM
from treinar import OBRA_RETENCAO, abrir_checkpoint, avaliar, salvar_checkpoint


@torch.no_grad()
def expandir_ff(origem, largura, seed):
    c = origem.config
    if largura <= c.ff:
        raise ValueError("A expansão exige mais unidades feed-forward")
    config = replace(c, ff=largura)
    candidato = AyniLM(config)
    w = origem.state_dict()
    rng = torch.Generator().manual_seed(seed)
    for i in range(c.layers):
        up, down = f"blocks.{i}.up.weight", f"blocks.{i}.down.weight"
        indices = torch.cat((torch.arange(c.ff),torch.randint(c.ff,(largura-c.ff,),generator=rng)))
        copias=indices.bincount(minlength=c.ff).float()
        w[up]=w[up][indices]
        w[down]=w[down][:,indices]/copias[indices]
    candidato.load_state_dict(w)
    return candidato


def progresso(modelo, lotes, taxa=.0003):
    inicio=time.monotonic()
    opt=torch.optim.AdamW(modelo.parameters(),lr=taxa,weight_decay=.08)
    total=0
    for x,y,rx,ry in lotes:
        opt.zero_grad(set_to_none=True)
        perda=.6*modelo.perda(x,y)+.4*modelo.perda(rx,ry)
        if not torch.isfinite(perda):
            raise FloatingPointError("Rede instável após expansão")
        perda.backward()
        torch.nn.utils.clip_grad_norm_(modelo.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        total+=int((y!=-100).sum())+ry.numel()
    return {"segundos":time.monotonic()-inicio,"tokensAlvo":total}


def executar(a):
    torch.set_num_threads(a.threads)
    torch.manual_seed(a.seed)
    c=Config(**PERFIS[a.perfil])
    ck=abrir_checkpoint(a.checkpoint,c)
    controle=AyniLM(c)
    controle.load_state_dict(ck["modelo"])
    anterior=AyniLM(c)
    anterior.load_state_dict(ck["modelo"])
    candidato=expandir_ff(controle,c.ff+c.ff//4,a.seed)
    meta=json.loads((a.corpus/"corpus.json").read_text())
    dadosTextuais=Texto(a.corpus,"treino",meta,80,c.vocab)
    retencao=Texto(a.corpus,"teste",meta,80,c.vocab,obra=OBRA_RETENCAO)
    tk=a.corpus/"tokenizers.json"
    dadosDialogo=Dialogos(a.dialogos,"treino",tk,160)
    validacao=Dialogos(a.dialogos,"validacao",tk,160)
    rng=np.random.default_rng(a.seed)
    lotes=[(*dadosDialogo.lote(rng.choice(dadosDialogo.total,8,replace=False)),
             *dadosTextuais.lote(rng.choice(dadosTextuais.total,8,replace=False))) for _ in range(a.passos)]
    x=lotes[0][0]
    with torch.no_grad():
        dif=float((anterior(x)-candidato(x)).abs().max())
    if dif>2e-4:
        raise ValueError(f"A expansão não preservou os logits iniciais: {dif}")
    aval={}
    for nome,m in [("anterior",anterior),("controle",controle),("candidato",candidato)]:
        p={k:v.detach().clone() for k,v in m.named_parameters()}
        treino=progresso(m,lotes) if nome!="anterior" else None
        aval[nome]={
            "config":asdict(m.config),
            "parametros":sum(v.numel() for v in m.parameters()),
            "parametrosMudaram":sum(int((v!=p[k]).sum()) for k,v in m.named_parameters()),
            "treino":treino, "validacao":avaliar(m,validacao,"cpu",8,120),
            "retencao":avaliar(m,retencao,"cpu",8,120),
        }
    base,ctrl,cand=(aval[k] for k in ("anterior","controle","candidato"))
    aceito=(
        cand["validacao"]["perda"]<.995*ctrl["validacao"]["perda"]
        and cand["retencao"]["perda"]<=base["retencao"]["perda"]+.15
        and cand["parametros"]<=1.2*base["parametros"]
    )
    destino=a.saida.with_suffix(".pt")
    if aceito:
        salvar_checkpoint(destino,{"formato":1,"config":asdict(candidato.config),
            "modelo":candidato.state_dict(),"parent":str(a.checkpoint.name),"seed":a.seed})
    salvar_json(a.saida,{"versao":1,"metodo":"Net2Wider FFN por replicação e redistribuição",
        "seed":a.seed,"passosPorCandidato":a.passos,"diferencaMaxInicial":dif,
        "criterios":{"melhoraMinimaValidacao":.005,"aumentoMaximoRetencao":.15,"aumentoMaximoParametros":.2},
        "avaliacoes":aval,"aceito":aceito,"checkpointCandidato":destino.name if aceito else None})
    print(json.dumps({"difLogits":dif,"aceito":aceito,
        "perdas":{n:e["validacao"]["perda"] for n,e in aval.items()}}),flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for n in ("corpus","dialogos","checkpoint","saida"):
        p.add_argument("--"+n,type=Path,required=True)
    p.add_argument("--perfil",choices=PERFIS,default="leve")
    p.add_argument("--seed",type=int,default=63)
    p.add_argument("--threads",type=int,default=1)
    p.add_argument("--passos",type=int,default=48)
    executar(p.parse_args())
