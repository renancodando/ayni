"""Avalia checkpoints selecionados em validação e exporta um modelo local versionado."""

import argparse
from dataclasses import asdict
from datetime import datetime, timezone
import json
from math import exp, log
from pathlib import Path
import re
import shutil
import time
import unicodedata

import numpy as np
import torch

from artefato import aplicar_quantizacao, exportar_pesos, salvar_json
from corpus import PERFIS
from dados import Dialogos, Texto, codificar_dialogo, hash_arquivo
from modelo import AyniLM, Config
from tokenizador import AYNI, EOS, carregar
from treinar import OBRA_RETENCAO, abrir_checkpoint, avaliar, escolher_indices

OBRA_TESTE = "romance/marm10.txt"


def carregar_treinado(caminho, c):
    m = AyniLM(c)
    cp = abrir_checkpoint(caminho,c)
    m.load_state_dict(cp["modelo"])
    return m.eval(), cp["trilha"]


@torch.inference_mode()
def gerar(modelo, t, r, max_tokens=40):
    prompt = r.copy()
    prompt["turnos"] = [*r["turnos"][:-1], [r["turnos"][-1][0],""]]
    ids,_ = codificar_dialogo(t,prompt)
    ids = ids.tolist()[:-1]
    if ids[-1]!=AYNI or len(ids)>=modelo.config.context-max_tokens:
        raise ValueError("Prompt fora do orçamento de avaliação")
    gerados = []
    fim = "limite"
    for i in range(max_tokens):
        r = modelo(torch.tensor([ids+gerados]))[0,-1].clone()
        r[:6] = -torch.inf
        if i:
            r[EOS] = modelo(torch.tensor([ids+gerados]))[0,-1,EOS]
        id_ = int(r.argmax())
        if id_==EOS:
            fim="eos"
            break
        gerados.append(id_)
    return t.decode(gerados), fim, len(gerados)


def chave(t):
    return " ".join(unicodedata.normalize("NFC", t).casefold().split())


def estatisticas_geracao(m,t,a):
    teste = [json.loads(l) for l in (a.dialogos/"teste.jsonl").read_text(encoding="utf-8").splitlines()]
    conhecidos = {chave(p[1]) for l in (a.dialogos/"treino.jsonl").read_text(encoding="utf-8").splitlines()
                 for p in json.loads(l)["turnos"]}
    inicio = time.monotonic()
    grupos = {}
    amostras = []
    for r in teste:
        saida,fim,n = gerar(m,t,r)
        texto = chave(saida)
        tokens = re.findall(r"\w+",texto)
        tris = list(zip(tokens,tokens[1:],tokens[2:]))
        grupo = grupos.setdefault(r["categoria"],{"total":0,"novas":0,"comEOS":0,"repeticoes":0,
                                                  "esperado":0,"semDistrator":0,"criterioCompleto":0})
        grupo["total"] += 1
        grupo["novas"] += bool(texto) and texto not in conhecidos
        grupo["comEOS"] += fim=="eos"
        grupo["repeticoes"] += len(tris)!=len(set(tris))
        if "esperado" in r:
            match = lambda s:bool(re.search(r"(?<!\w)"+re.escape(chave(s))+r"(?!\w)",texto))
            esperado = match(r["esperado"])
            limpo = not match(r["distrator"])
            grupo["esperado"] += esperado
            grupo["semDistrator"] += limpo
            grupo["criterioCompleto"] += esperado and limpo
        amostras.append({"categoria":r["categoria"],"turnos":r["turnos"][:-1],
                        "pergunta":r["turnos"][-1][0], "contexto":r.get("contexto"),
                        "referencia":r["turnos"][-1][1],"gerado":saida,"fim":fim,
                        "tokens":n,"novidadeLiteral":bool(texto) and texto not in conhecidos})
    return {"metodo":"Decodificação gulosa, testes por formulação e entidades reservadas; critérios lexicais explícitos para evidências sintéticas. A novidade literal não mede naturalidade.",
            "total":len(teste),"porCategoria":grupos,
            "segundosPython":time.monotonic()-inicio,"amostras":amostras}


def baseline_unigrama(treino, teste, a, vocab):
    p = np.bincount(treino.tokens, minlength=vocab)+1
    p = p/p.sum()
    alvos = np.concatenate([teste.tokens[i*teste.sequencia+1:(i+1)*teste.sequencia+1]
                            for i in escolher_indices(teste.total,a.amostras)])
    perda = float(-np.log(p[alvos]).mean())
    return {"perda":perda,"perplexidade":exp(perda),"posicoes":len(alvos)}


def resumo(tr):
    return {k:v for k,v in tr.items() if k != "curva"}


def executar(a):
    torch.set_num_threads(a.threads)
    c = Config(**PERFIS[a.perfil])
    meta = json.loads((a.corpus/"corpus.json").read_text(encoding="utf-8"))
    tok = a.corpus/"tokenizador.json"
    esperada = hash_arquivo(tok)
    t = carregar(a.corpus/"tokenizers.json")
    base, tr_pre = carregar_treinado(a.base,c)
    instruido,tr = carregar_treinado(a.checkpoint,c)
    for relatorio in (tr_pre,tr):
        if relatorio["contrato"]["tokenizador"]!=esperada or not relatorio["passo"]:
            raise ValueError("Este checkpoint não corresponde ao tokenizador treinado")
    literario = Texto(a.corpus,"teste",meta,a.sequencia,c.vocab,obra=OBRA_TESTE)
    reten = Texto(a.corpus,"teste",meta,min(a.sequencia,112),c.vocab,obra=OBRA_RETENCAO)
    texto_treino = Texto(a.corpus,"treino",meta,a.sequencia,c.vocab)
    treino, val, dialogo = (Dialogos(a.dialogos,k,a.corpus/"tokenizers.json",min(c.context,160))
                            for k in ("treino","validacao","teste"))
    if dialogo.vistos & (treino.vistos | val.vistos):
        raise ValueError("Vazamento de teste final de diálogo")
    rel = {"versao":1,"data":datetime.now(timezone.utc).isoformat(),"perfil":a.perfil,
           "checkpoint":{"sha256":hash_arquivo(a.checkpoint),"passo":tr["passo"]},
           "corpus":{"treino":meta["particoes"]["treino"],"validacao":meta["particoes"]["validacao"],
                     "testeLiterario":{"obra":OBRA_TESTE,"sha256":literario.hash},
                     "retencao":{"obra":OBRA_RETENCAO,"sha256":reten.hash},
                     "testeDialogo":{"sha256":dialogo.hash,"amostras":dialogo.total},
                     "descartes":meta["descartes"]},
           "baselineUnigrama":baseline_unigrama(texto_treino,literario,a,c.vocab),
           "treinos":{"pretreino":tr_pre,"dialogo":tr},"avaliacoes":{}}
    for nome,m in [("pretreinado",base),("dialogoFP32",instruido)]:
        rel["avaliacoes"][nome] = {k:avaliar(m,d,"cpu",8,a.amostras)
                                  for k,d in [("literario",literario),("retencao",reten),("dialogo",dialogo)]}
    a.saida.mkdir(parents=True,exist_ok=True)
    pesos = exportar_pesos(instruido,a.saida/"pesos.bin","int8")
    aplicar_quantizacao(instruido)
    aval = {k:avaliar(instruido,d,"cpu",8,a.amostras)
            for k,d in [("literario",literario),("retencao",reten),("dialogo",dialogo)]}
    rel["avaliacoes"]["dialogoInt8"] = aval
    if a.comparar:
        candidato, trilha = carregar_treinado(a.comparar,c)
        rel["avaliacoes"]["dialogoSemReplay"] = {k:avaliar(candidato,d,"cpu",8,a.amostras)
                for k,d in [("literario",literario),("retencao",reten),("dialogo",dialogo)]}
        rel["treinos"]["dialogoSemReplay"] = resumo(trilha)
    if a.geracao:
        rel["geracao"] = estatisticas_geracao(instruido,t,a)
    salvar_json(a.relatorio,rel)
    shutil.copyfile(tok,a.saida/"tokenizador.json")
    perfil = a.perfil.capitalize()
    manifesto = {
        "version":1,"id":f"ayni-lm-{a.perfil}-pt-v1", "label":f"AYNI-LM {perfil}",
        "profile":a.perfil,"state":"experimental", "architecture":"decoder-rope-rmsnorm-gelu",
        "config":asdict(c),"precision":"int8","format":"AYNILM01",
        "parameters":tr["parametros"],"training": {"provenance":"Machado de Assis (domínio público) e diálogos originais do Ayni",
             "pretrainTokens":tr_pre["tokensAlvo"],"dialogTokens":tr["tokensAlvo"],"replayTokens":tr.get("tokensReplay",0),
             "adjustedParameters":tr["parametrosAlterados"],"frozen":tr["congelados"],"optSteps":tr["passo"],
             "pretrainStep":tr_pre["passo"],"evaluated":rel["data"],"retentionLimit":tr["contrato"].get("limiarRetencao"),
             "trainedSequence":max(tr["contrato"]["sequencia"],tr_pre["contrato"]["sequencia"]),
             "pretrainValidation":tr_pre["melhor"],"dialogValidation":tr["melhor"]},
        "evaluation":{"dialog":aval["dialogo"],"retention":aval["retencao"],
                      "fp32Dialog":rel["avaliacoes"]["dialogoFP32"]["dialogo"],
                      "floatToInt8Delta":aval["dialogo"]["perda"]-rel["avaliacoes"]["dialogoFP32"]["dialogo"]["perda"]},
        "weights":pesos, "tokenizer":{"file":"tokenizador.json","bytes":tok.stat().st_size,"sha256":esperada},
    }
    if a.semantica:
        arquivo = a.semantica/"semantica.json"
        s = json.loads(arquivo.read_text())
        if s["tokenizerSha256"]!=esperada:
            raise ValueError("Vocabulário incompatível com o encoder semântico")
        sem = a.semantica/"semantica.bin"
        if hash_arquivo(sem)!=s["weights"]["sha256"]:
            raise ValueError("Hash do encoder semântico inválido")
        shutil.copyfile(sem,a.saida/sem.name)
        manifesto["semantic"] = {k:v for k,v in s.items() if k not in ("training","validation","test","initialValidation")}
    salvar_json(a.saida/"manifesto.json",manifesto)
    print(json.dumps({"modelo":manifesto["id"],"avaliacoes":rel["avaliacoes"],"pesos":pesos},indent=2), flush=True)


if __name__=="__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    for campo in ("corpus","dialogos","base","checkpoint","saida","relatorio"):
        ap.add_argument("--"+campo,type=Path,required=True)
    ap.add_argument("--perfil",choices=PERFIS,default="leve")
    ap.add_argument("--semantica",type=Path)
    ap.add_argument("--comparar",type=Path)
    ap.add_argument("--sequencia",type=int,default=112)
    ap.add_argument("--amostras",type=int,default=120)
    ap.add_argument("--threads",type=int,default=2)
    ap.add_argument("--geracao",action="store_true")
    executar(ap.parse_args())
