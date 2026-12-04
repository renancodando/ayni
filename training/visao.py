"""CNN AYNI-Vision para três formas procedurais, com reservas por semente."""

import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import time

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from artefato import salvar_json

LADO = 24
CLASSES = ["círculo","quadrado","triângulo"]
Y,X = np.mgrid[:LADO,:LADO]


def gerar(quantidade, seed, reservado=False):
    rng=np.random.default_rng(seed)
    imagens=[]
    classes=[]
    for i in range(quantidade):
        classe=i%len(CLASSES)
        r=rng.uniform(3.9,8.3)
        cx,cy=rng.uniform(9.2,13.8,size=2)
        if reservado:
            cx+=rng.uniform(-1.7,1.7)
            cy+=rng.uniform(-1.7,1.7)
        angulo=rng.uniform(-np.pi,np.pi)
        x=(X-cx)*np.cos(angulo)+(Y-cy)*np.sin(angulo)
        y=-(X-cx)*np.sin(angulo)+(Y-cy)*np.cos(angulo)
        if classe==0:
            distancia=np.hypot(x,y)-r
        elif classe==1:
            distancia=np.maximum(np.abs(x),np.abs(y))-.81*r
        else:
            distancia=np.maximum(np.maximum(-y-r,y-.62*r),np.abs(x)-.62*(y+r))
        intensidade=rng.uniform(.53,.97)
        fundo=rng.uniform(.0,.18)
        ruído=rng.uniform(.02,.12 if reservado else .08)
        img=np.clip(fundo+intensidade*np.clip(.5-distancia,0,1)+rng.normal(0,ruído,size=(LADO,LADO)),0,1)
        imagens.append(img.astype(np.float32))
        classes.append(classe)
    return torch.from_numpy(np.stack(imagens))[:,None],torch.tensor(classes)


class Visao(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv1=nn.Conv2d(1,8,3,padding=1)
        self.conv2=nn.Conv2d(8,12,3,padding=1)
        self.out=nn.Linear(12*6*6,len(CLASSES))
    def forward(self,x):
        x=F.max_pool2d(F.relu(self.conv1(x)),2)
        x=F.max_pool2d(F.relu(self.conv2(x)),2)
        return self.out(x.flatten(1))


@torch.no_grad()
def avaliar(m,dados):
    x,y=dados
    logit=torch.cat([m(t) for t in x.split(128)])
    previsto=logit.argmax(-1)
    confusao=torch.bincount(y*3+previsto,minlength=9).reshape(3,3).tolist()
    return {"total":len(y),"acertos":int((previsto==y).sum()),"perda":F.cross_entropy(logit,y).item(),
            "confusao":confusao}


def executar(a):
    torch.manual_seed(a.seed)
    torch.set_num_threads(a.threads)
    treino=gerar(1800,109)
    valid=gerar(300,207,True)
    teste=gerar(540,323,True)
    m=Visao()
    antes={k:v.clone() for k,v in m.state_dict().items()}
    base=avaliar(m,valid)
    menor=base["perda"]
    opt=torch.optim.AdamW(m.parameters(),lr=.004,weight_decay=.015)
    curva=[]
    candidato=None
    inicio=time.monotonic()
    for ep in range(1,a.epocas+1):
        lotes=torch.randperm(len(treino[1])).split(64)
        perda=0
        for ids in lotes:
            x,y=treino[0][ids],treino[1][ids]
            nll=F.cross_entropy(m(x),y)
            opt.zero_grad(set_to_none=True)
            nll.backward()
            torch.nn.utils.clip_grad_norm_(m.parameters(),1.,error_if_nonfinite=True)
            opt.step()
            perda+=nll.item()*len(ids)
        aval=avaliar(m,valid)
        curva.append({"epoca":ep,"treino":perda/len(treino[1]),"validacao":aval})
        if aval["perda"]<menor:
            menor=aval["perda"]
            candidato={k:v.clone() for k,v in m.state_dict().items()}
            melhor=ep
    if candidato is None:
        raise ValueError("Nenhum modelo melhorou na validação.")
    m.load_state_dict(candidato)
    final=avaliar(m,teste)
    a.saida.mkdir(parents=True,exist_ok=True)
    dados=b"AYNIVIS1"+b"".join(v.detach().numpy().astype("<f4").tobytes() for v in m.state_dict().values())
    destino=a.saida/"pesos.bin"
    destino.write_bytes(dados)
    meta={"version":1,"id":"ayni-vision-formas-v1","format":"AYNIVIS1","classes":CLASSES,"imageSize":LADO,
          "parameters":sum(p.numel() for p in m.parameters()),
          "alterados":sum(int((p!=antes[k]).sum()) for k,p in m.state_dict().items()),
          "weights":{"file":destino.name,"bytes":len(dados),"sha256":sha256(dados).hexdigest()},
          "data":datetime.now(timezone.utc).isoformat(),
          "treino":{"origem":"Formas procedurais do próprio projeto","seed":a.seed,"seedDados":109,
                    "exemplos":len(treino[1]),"epocas":a.epocas,"melhorEpoca":melhor},
          "validacao":{"seed":207,"inicial":base,"final":curva[melhor-1]["validacao"]},
          "teste":{"seed":323,**final},"segundos":time.monotonic()-inicio,
          "hardware":{"backend":"PyTorch CPU","threads":a.threads,"torch":str(torch.__version__)},
          "curva":curva}
    salvar_json(a.saida/"manifesto.json",meta)
    # Tensor de referência sem pixels de usuário, para comprovar a porta JS.
    salvar_json(a.fixture,{"pixels":teste[0][0,0].flatten().tolist(),
        "logits":m(teste[0][:1]).detach()[0].tolist()})
    print(json.dumps({"teste":final,"melhor":melhor,"parametros":meta["parameters"]}),flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--saida",type=Path,required=True)
    p.add_argument("--fixture",type=Path,required=True)
    p.add_argument("--seed",type=int,default=888)
    p.add_argument("--threads",type=int,default=2)
    p.add_argument("--epocas",type=int,default=16)
    executar(p.parse_args())
