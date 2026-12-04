"""Compara a linhagem 2.1, o pré-treino contemporâneo e o ajuste antes de exportar INT8."""

import argparse
from copy import deepcopy
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import shutil
import time

import torch

from artefato import aplicar_quantizacao, exportar_pesos, salvar_json
from avaliar_exportar import carregar_treinado, gerar, chave
from corpus import PERFIS
from dados import Dialogos, Texto, hash_arquivo
from modelo import Config
from tokenizador import carregar
from treinar import OBRA_RETENCAO, avaliar


def titulo(t):
    return json.loads((t/"corpus.json").read_text(encoding="utf-8"))


def geracoes(modelo,tok,registros,aprendidos,limite):
    inicio=time.monotonic()
    grupos={}
    exemplos=[]
    for r in registros:
        # Os papéis originais são mantidos em todas as três versões comparadas.
        try:
            criado,fim,n=gerar(modelo,tok,r,limite)
        except ValueError as e:
            criado,fim,n="","orcamento",0
        palavras=re.findall(r"\w+",chave(criado))
        triplas=list(zip(palavras,palavras[1:],palavras[2:]))
        g=grupos.setdefault(r["categoria"],{"total":0,"novas":0,"repeticaoTrigramas":0,"acertosExatos":0})
        g["total"]+=1
        g["novas"]+=bool(criado.strip()) and chave(criado) not in aprendidos
        g["repeticaoTrigramas"]+=len(triplas)!=len(set(triplas))
        if "esperado" in r:
            t=chave(criado)
            match=lambda s:bool(re.search(r"(?<!\w)"+re.escape(chave(s))+r"(?!\w)",t))
            g["acertosExatos"]+=match(r["esperado"]) and not match(r["distrator"])
        exemplos.append({"categoria":r["categoria"],"pergunta":r["turnos"][-1][0],"gerado":criado,"fim":fim,"tokens":n})
    return {"grupos":grupos,"amostras":exemplos,"segundos":time.monotonic()-inicio}


def executar(a):
    torch.set_num_threads(a.threads)
    conf=Config(**PERFIS[a.perfil])
    pasta=Path(a.catalogo)
    tokenizer=a.literario/"tokenizador.json"
    token_hash=hash_arquivo(tokenizer)
    t=carregar(a.literario/"tokenizers.json")
    literatura=titulo(a.literario)
    contemporaneo=titulo(a.contemporaneo)
    antigos,continuado,ajustado=[carregar_treinado(p,conf) for p in (a.baseline,a.pre,a.ajuste)]
    for _,r in (antigos,continuado,ajustado):
        if r["contrato"]["tokenizador"]!=token_hash:
            raise ValueError("Tokenizador divergente do checkpoint")
    dialogos={k:Dialogos(a.dialogos,k,a.literario/"tokenizers.json",a.sequencia) for k in ("treino","validacao","teste")}
    teste=dialogos["teste"]
    if teste.vistos & (dialogos["treino"].vistos|dialogos["validacao"].vistos):
        raise ValueError("Perguntas cruzadas no teste")
    dados={"dialogo":teste,"dialogoAnterior":Dialogos(a.dialogos_anteriores,"teste",a.literario/"tokenizers.json",160),
           "contemporaneo":Texto(a.contemporaneo,"teste",contemporaneo,128,conf.vocab),
           "retencao":Texto(a.literario,"teste",literatura,112,conf.vocab,obra=OBRA_RETENCAO)}
    modelo=ajustado[0]
    quant=deepcopy(modelo)
    aplicar_quantizacao(quant)
    secoes={"original":antigos[0],"preTreinoContemporaneo":continuado[0],"ajusteFP32":modelo,"ajusteINT8":quant}
    metricas={nome:{k:avaliar(m,d,"cpu",8,120) for k,d in dados.items()} for nome,m in secoes.items()}
    print(json.dumps(metricas),flush=True)
    def ler(k):
        return [json.loads(x) for x in (a.dialogos/(k+".jsonl")).read_text().splitlines()]
    # Os exemplos publicados de texto pertencem aos conjuntos autorais, sem transcrições da fonte externa.
    casos=[r for r in ler("teste") if not r["categoria"].startswith("oasst-")]
    conhecidas={chave(p[1]) for r in ler("treino") for p in r["turnos"]}
    gerado={k:geracoes(secoes[k],t,casos,conhecidas,36 if a.perfil=="leve" else 56) for k in ("original","ajusteINT8")}
    pasta.mkdir(parents=True,exist_ok=True)
    m=json.loads((a.manifesto_anterior).read_text())
    ac=ajustado[1]
    m["id"]=f"ayni-lm-{a.perfil}-pt-v2"
    m["weights"]=exportar_pesos(modelo,pasta/"pesos.bin","int8")
    shutil.copyfile(tokenizer,pasta/"tokenizador.json")
    m["training"].update({"provenance":"Machado de Assis, Tatoeba, OpenAssistant humano pt-BR e roteiros originais do Ayni",
                          "pretrainTokens":m["training"]["pretrainTokens"]+continuado[1]["tokensAlvo"],
                          "continuedPretrainTokens":continuado[1]["tokensAlvo"],"dialogTokens":ac["tokensAlvo"],
                          "replayTokens":ac["tokensReplay"],"adjustedParameters":ac["parametrosAlterados"],
                          "trainedSequence":ac["contrato"]["sequencia"],"optSteps":ac["passo"],"dialogValidation":ac["melhor"],
                          "evaluated":datetime.now(timezone.utc).isoformat()})
    m["evaluation"]={"dialog":metricas["ajusteINT8"]["dialogo"],"retention":metricas["ajusteINT8"]["retencao"],
                     "fp32Dialog":metricas["ajusteFP32"]["dialogo"],"floatToInt8Delta":metricas["ajusteINT8"]["dialogo"]["perda"]-metricas["ajusteFP32"]["dialogo"]["perda"]}
    m.pop("semantic",None)
    if a.semantica:
        sem=json.loads((a.semantica/"semantica.json").read_text())
        if sem["tokenizerSha256"]!=token_hash or hash_arquivo(a.semantica/"semantica.bin")!=sem["weights"]["sha256"]:
            raise ValueError("Artefato semântico incompatível")
        shutil.copyfile(a.semantica/"semantica.bin",pasta/"semantica.bin")
        m["semantic"]={k:v for k,v in sem.items() if k not in ("training","validation","test","initialValidation")}
    salvar_json(pasta/"manifesto.json",m)
    salvar_json(a.relatorio,{"versao":1,"perfil":a.perfil,"config":m["config"],"sha256Pesos":m["weights"]["sha256"],
                             "avaliado":m["training"]["evaluated"],"avaliacoes":metricas,"geracao":gerado,
                             "checkpoints":{k:hash_arquivo(p) for k,p in (("original",a.baseline),("continuado",a.pre),("ajuste",a.ajuste))},
                             "treinos":{"contemporaneo":continuado[1],"ajuste":ac},
                             "dados":{"tatoeba":contemporaneo,"literatura":literatura["particoes"],
                                      "dialogos":json.loads((a.dialogos/"proveniencia.json").read_text())}})


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("literario","contemporaneo","dialogos","dialogos-anteriores","baseline","pre","ajuste","catalogo","relatorio","manifesto-anterior"):
        p.add_argument("--"+k,type=Path,required=True)
    p.add_argument("--semantica",type=Path)
    p.add_argument("--perfil",choices=("leve","micro"),required=True)
    p.add_argument("--sequencia",type=int,required=True)
    p.add_argument("--threads",type=int,default=1)
    executar(p.parse_args())
