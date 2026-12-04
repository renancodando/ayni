"""Treina e exporta o ponteiro próprio com seleção e calibração somente na validação."""

import argparse
from collections import defaultdict
from datetime import datetime, timezone
from hashlib import sha256
import json
import math
from pathlib import Path
import platform
import random
import resource
import time

import torch
from torch.nn import functional as F

from artefato import salvar_json
from ponteiro import DIM, F_SIZE, FONTE_LEXEMAS, HID, MAGIA, MAX_CONTEXT, MAX_TURNS, SPAN, VOCAB, Ponteiro, calibracao, lote, normalizar, preparar
from treinar import salvar_checkpoint


def ler(pasta, parte):
    b = (pasta/(parte+".jsonl")).read_bytes()
    registros = [json.loads(s) for s in b.splitlines()]
    return registros, [preparar(e["pergunta"],e["turnos"],e["resposta"]) for e in registros], sha256(b).hexdigest()


@torch.no_grad()
def predizer(modelo, casos, batch=32):
    saida, perdas, pontos = [], 0., 0
    for i in range(0,len(casos),batch):
        fatia = casos[i:i+batch]
        x,y = lote(fatia)
        logits = modelo(*x)
        perdas += F.cross_entropy(logits,y,reduction="sum").item()
        for c, probs in zip(fatia, logits.softmax(1)):
            j = int(probs.argmax())
            saida.append((j,float(probs[j])))
            pontos += len(c.ids)
    return saida, perdas/len(casos), pontos


def pontuar(registros, casos, predicoes, limiar, exemplos=False):
    agrupar = lambda: {"total":0,"acertos":0,"selecionados":0,"selecionadosCorretos":0}
    geral, grupos = agrupar(), defaultdict(agrupar)
    posicoes, distancias = defaultdict(agrupar), defaultdict(agrupar)
    brier, bins, erros, sucessos = 0., [[] for _ in range(10)], [], []
    for e,c,(i,p) in zip(registros,casos,predicoes):
        raw = c.opcoes[i-1] if i else None
        escolhido = raw if p>=limiar else None
        igual = lambda x: normalizar(x[1] if x else "") == normalizar(e["resposta"] or "")
        certo, antes = igual(escolhido), igual(raw)
        brier += (p-int(antes))**2
        bins[min(9,int(p*10))].append((p,antes))
        contagens = [geral,grupos[e["grupo"]]]
        if c.turno_alvo is not None:
            n = len(e["turnos"])
            frac = c.turno_alvo/max(n-1,1)
            bloco = "inicio" if frac < 1/3 else "meio" if frac < 2/3 else "fim"
            contagens += [posicoes[bloco],distancias["1–4" if n<=4 else "5–8" if n<=8 else "9–14"]]
        for m in contagens:
            m["total"] += 1
            m["acertos"] += certo
            m["selecionados"] += bool(escolhido)
            m["selecionadosCorretos"] += bool(escolhido) and certo
        if exemplos:
            destino = sucessos if certo else erros
            if len(destino)<20:
                destino.append({**e,"previsto":escolhido[1] if escolhido else None,"softmax":p})
    return {**geral,"grupos":dict(grupos),"posicao":dict(posicoes),"turnos":dict(distancias),
            "brierTop1":brier/len(casos),"eceTop1":calibracao(bins),
            **({"acertosExemplo":sucessos,"falhasExemplo":erros} if exemplos else {})}


def selecionar_limiar(reg, casos, pred):
    medidos = [(l,pontuar(reg,casos,pred,l)) for l in (.40,.50,.60,.70,.75,.80,.85,.90,.95)]
    adequados = [(l,m) for l,m in medidos if m["selecionados"]>=15 and m["selecionadosCorretos"]>=.90*m["selecionados"]]
    if adequados:
        return max(adequados,key=lambda par:(par[1]["acertos"],par[1]["selecionadosCorretos"],-par[0]))
    return medidos[-1]


def treinar(a):
    torch.set_num_threads(a.threads)
    torch.manual_seed(a.seed)
    rng = random.Random(a.seed)
    a.saida.mkdir(parents=True,exist_ok=True)
    _, treino, th = ler(a.dados,"treino")
    reg_val, val, vh = ler(a.dados,"validacao")
    modelo = Ponteiro()
    inicial = {k:v.detach().clone() for k,v in modelo.state_dict().items()}
    opt = torch.optim.AdamW(modelo.parameters(),lr=.002,weight_decay=.035)
    lexico_hash = sha256(FONTE_LEXEMAS.read_bytes()).hexdigest()
    contrato = dict(seed=a.seed,passos=a.passos,batch=a.batch,threads=a.threads,treino=th,validacao=vh,lexemas=lexico_hash)
    passo_inicial, processados, melhor, curva = 0,0,math.inf,[]
    if a.retomar:
        ck = torch.load(a.retomar,weights_only=True,map_location="cpu")
        if ck["contrato"]!=contrato:
            raise ValueError("Checkpoint com contrato diferente")
        modelo.load_state_dict(ck["modelo"])
        opt.load_state_dict(ck["otimizador"])
        rng.setstate(ck["rng"])
        passo_inicial,processados,melhor,curva = (ck[k] for k in ("passo","processados","melhor","curva"))
    t = time.monotonic()
    for passo in range(passo_inicial+1,a.passos+1):
        indice = rng.sample(range(len(treino)),a.batch)
        casos = [treino[i] for i in indice]
        processados += sum(len(c.ids)+len(c.consulta) for c in casos)
        x,y = lote(casos)
        logits = modelo(*x)
        perda = F.cross_entropy(logits,y)
        opt.zero_grad(set_to_none=True)
        perda.backward()
        grad = torch.nn.utils.clip_grad_norm_(modelo.parameters(),1.,error_if_nonfinite=True)
        for grupo in opt.param_groups:
            grupo["lr"] = .002*(.25+.75*(1+math.cos(math.pi*passo/a.passos))/2)
        opt.step()
        if passo%160==0 or passo==a.passos:
            pd, erro, _ = predizer(modelo,val)
            limiar, m = selecionar_limiar(reg_val,val,pd)
            novo = erro<melhor
            melhor = min(melhor,erro)
            curva.append({"passo":passo,"perda":float(perda.detach()),"validacao":erro,"acertos":m["acertos"],
                          "total":m["total"],"gradiente":float(grad),"limiarCandidato":limiar})
            ck = dict(contrato=contrato,passo=passo,processados=processados,melhor=melhor,curva=curva,
                      rng=rng.getstate(),modelo=modelo.state_dict(),otimizador=opt.state_dict())
            salvar_checkpoint(a.saida/"ultimo.pt",ck)
            if novo:
                salvar_checkpoint(a.saida/"melhor.pt",ck)
            print(json.dumps(curva[-1]),flush=True)
    ck = torch.load(a.saida/"melhor.pt",weights_only=True,map_location="cpu")
    modelo.load_state_dict(ck["modelo"])
    pd, erro, _ = predizer(modelo,val)
    limiar, metricas = selecionar_limiar(reg_val,val,pd)
    caminho = a.saida/"pesos.bin"
    with caminho.open("wb") as f:
        f.write(MAGIA)
        for p in modelo.parameters():
            if not torch.isfinite(p).all():
                raise ValueError("Tensor não finito")
            f.write(p.detach().numpy().astype("<f4").tobytes())
    total = sum(p.numel() for p in modelo.parameters())
    metricas["perda"] = erro
    meta = {"version":2,"id":"ayni-ponteiro-contextual-pt-v2","format":"AYNIPTR1","precision":"fp32","lexemasSha256":lexico_hash,
            "config":{"vocab":VOCAB,"dim":DIM,"hidden":HID,"spans":SPAN,"features":F_SIZE,"context":MAX_CONTEXT,"turns":MAX_TURNS},
            "parameters":total,"limiar":limiar,"weights":{"file":"pesos.bin","bytes":caminho.stat().st_size,
                                                           "sha256":sha256(caminho.read_bytes()).hexdigest()},
            "validacao":metricas,
            "treinamento":{"contrato":contrato,"curva":curva,"registrosTreino":len(treino),"registrosValidacao":len(val),
                           "checkpoint":ck["passo"],"palavrasProcessadas":ck["processados"],"paramsTreinaveis":total,
                           "paramsAlterados":sum(int((v!=inicial[k]).sum()) for k,v in modelo.state_dict().items()),
                           "data":datetime.now(timezone.utc).isoformat(),"tempoS":time.monotonic()-t,
                           "torch":str(torch.__version__),"hardware":platform.machine(),"rssPicoKiB":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss}}
    salvar_json(a.saida/"manifesto.json",meta)
    print(json.dumps({"fim":True,"validacao":metricas,"parametros":total},ensure_ascii=False),flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dados",type=Path,required=True)
    p.add_argument("--saida",type=Path,required=True)
    p.add_argument("--retomar",type=Path)
    p.add_argument("--threads",type=int,default=2,choices=(1,2,3,4,8))
    p.add_argument("--seed",type=int,default=1209)
    p.add_argument("--passos",type=int,default=1600)
    p.add_argument("--batch",type=int,default=24)
    treinar(p.parse_args())
