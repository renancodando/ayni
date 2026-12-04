"""Ajuste isolado de uma cópia do Leve para continuação narrativa ancorada."""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import random
import time

import torch
from torch.nn import functional as F

from adaptar_linguagem import casos, preparar
from artefato import exportar_pesos, salvar_json
from avaliar_exportar import carregar_treinado
from corpus import PERFIS
from dados import hash_arquivo
from modelo import Config
from tokenizador import carregar
from treinar import salvar_checkpoint


def pacote(registros):
    maximo=max(len(x) for x,_ in registros)
    x=torch.zeros(len(registros),maximo,dtype=torch.long)
    y=torch.full_like(x,-100)
    pesos=torch.zeros(len(registros),maximo)
    for i,(entrada,alvo) in enumerate(registros):
        x[i,:len(entrada)]=entrada
        fim=len(entrada)
        inicio=fim-len(alvo)
        y[i,inicio:fim]=alvo
        pesos[i,inicio:fim]=1.
        pesos[i,inicio:inicio+6]=2.
    return x,y,pesos


def perda(modelo,lote):
    x,y,pesos=lote
    valores=F.cross_entropy(modelo(x).flatten(0,1),y.flatten(),ignore_index=-100,reduction="none")
    return (valores*pesos.flatten()).sum()/pesos.sum()


def treinar(a):
    torch.set_num_threads(1)
    torch.manual_seed(4397)
    cfg=Config(**PERFIS["leve"])
    m,origem=carregar_treinado(a.checkpoint,cfg)
    if hash_arquivo(a.tokenizador.with_name("tokenizador.json"))!=origem["contrato"]["tokenizador"]:
        raise ValueError("Vocabulário divergente da origem")
    antes={k:v.detach().clone() for k,v in m.state_dict().items()}
    t=carregar(a.tokenizador)
    registros={s:[preparar(t,r) for r in casos(s) if r["grupo"]=="narrativa"] for s in ("treino","validacao","teste")}
    val,teste=(pacote(registros[s]) for s in ("validacao","teste"))
    with torch.no_grad():
        inicial,incial_teste=(perda(m,l).item() for l in (val,teste))
    a.saida.mkdir(parents=True,exist_ok=True)
    rng=random.Random(4397)
    opt=torch.optim.AdamW(m.parameters(),lr=.00045,weight_decay=.08)
    melhor=inicial
    trilha=[]
    t0=time.monotonic()
    processados=0
    for passo in range(1,a.passos+1):
        r=rng.sample(registros["treino"],8)
        processados+=sum(len(alvo) for _,alvo in r)
        m.train()
        l=perda(m,pacote(r))
        opt.zero_grad(set_to_none=True)
        l.backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        if passo%50==0 or passo==a.passos:
            m.eval()
            with torch.no_grad(): v=perda(m,val).item()
            trilha.append({"passo":passo,"treino":l.item(),"validacao":v,"tokensAlvo":processados})
            if v<melhor:
                melhor=v
                salvar_checkpoint(a.saida/"melhor.pt",{"modelo":m.state_dict(),"otimizador":opt.state_dict(),"trilha":trilha[-1],"rng":rng.getstate()})
    ck=torch.load(a.saida/"melhor.pt",weights_only=True)
    m.load_state_dict(ck["modelo"])
    with torch.no_grad(): final=perda(m.eval(),teste).item()
    desc=exportar_pesos(m,a.saida/"narrativa.bin","int8")
    salvar_json(a.saida/"resultado.json",{"artefato":desc,"seed":4397,"parametrosAlterados":sum(int((p!=antes[k]).sum()) for k,p in m.state_dict().items()),
                                          "avaliacao":{"validacao":[inicial,melhor],"teste":[incial_teste,final]},"melhor":ck["trilha"],
                                          "casos":{k:len(v) for k,v in registros.items()},"curva":trilha,"segundos":time.monotonic()-t0,
                                          "data":datetime.now(timezone.utc).isoformat()})
    print(json.dumps({"inicial":inicial,"melhor":melhor,"testeAntes":incial_teste,"testeDepois":final,"pesos":desc}),flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("saida","checkpoint","tokenizador"):
        p.add_argument("--"+k,type=Path,required=True)
    p.add_argument("--passos",type=int,default=560)
    treinar(p.parse_args())
