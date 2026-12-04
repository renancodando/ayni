"""Codificação e ponteiro neural do Ayni para apontar até três palavras das mensagens do usuário."""

from dataclasses import dataclass
import json
from pathlib import Path
import re
import unicodedata

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


VOCAB = 4096
DIM = 32
HID = 48
MAX_CONTEXT = 384
MAX_TURNS = 20
MAX_QUERY = 48
F_SIZE = 10
SPAN = 3
MAGIA = b"AYNIPTR1"
PALAVRA = re.compile(r"[^\W_]+(?:[-’'][^\W_]+)*", re.UNICODE)
QUEBRA = re.compile(r"[^,;.!?:\n]+")
FONTE_LEXEMAS = Path(__file__).resolve().parents[1]/"models/lexemas-contexto.json"
LEXEMAS = json.loads(FONTE_LEXEMAS.read_text(encoding="utf-8"))
CANONICOS = {termo:grupo for grupo, termos in LEXEMAS["grupos"].items() for termo in termos}
IGNORAR = set(LEXEMAS["ignorar"])


def normalizar(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if not unicodedata.category(c).startswith("M"))


def hash_id(palavra):
    valor = 2166136261
    for c in palavra:
        valor = ((valor ^ ord(c))*16777619) & 0xffffffff
    return 1 + valor % (VOCAB-1)


def codigos(s):
    t = normalizar(s)
    ch = "@"+CANONICOS[t] if t in CANONICOS else t
    return [hash_id(ch), hash_id("^"+t[:3]), hash_id(t[-3:]+"$")]


@dataclass
class Caso:
    ids: list
    consulta: list
    partes: list
    atributos: list
    opcoes: list
    alvo: int
    turno_alvo: int | None


def preparar(pergunta, turnos, resposta=None):
    turnos = [unicodedata.normalize("NFC", s[:2400]) for s in turnos[-MAX_TURNS:]]
    termos = [r.group() for r in PALAVRA.finditer(unicodedata.normalize("NFC", pergunta))][:MAX_QUERY]
    q = [codigos(r) for r in termos]
    q = q or [codigos("?")]
    consulta = {r[0] for texto,r in zip(termos,q) if normalizar(texto) not in IGNORAR}
    pedacos = []
    for i, texto in enumerate(turnos):
        for faixa in QUEBRA.finditer(texto):
            ts = [(m.group(), faixa.start()+m.start(), faixa.start()+m.end())
                  for m in PALAVRA.finditer(faixa.group())]
            if ts:
                pedacos.append((i, ts))
    ids, partes, features, opcoes = [], [], [], []
    restante = MAX_CONTEXT
    mantidos = []
    for i, ts in reversed(pedacos):
        if not restante:
            break
        ts = ts[-restante:]
        mantidos.append((i, ts))
        restante -= len(ts)
    esperado = normalizar(resposta) if resposta else None
    alvo, turno_alvo = 0, None
    for grupo, (i, ts) in enumerate(reversed(mantidos)):
        cod = [codigos(t) for t, _, _ in ts]
        comuns = [c[0] in consulta for c in cod]
        proporcao = sum(comuns)/len(ts)
        for j, (t, ini, _) in enumerate(ts):
            ids.append(cod[j])
            partes.append(grupo)
            features.append([min(len(t), 24)/24, float(t[0].isupper()), float(t.isdecimal()),
                             (i+1)/len(turnos), j/max(len(ts)-1,1), float(j==0), float(j==len(ts)-1),
                             float(comuns[j]), proporcao, min(len(ts),24)/24])
            for n in range(SPAN):
                opcao = (i, turnos[i][ini:ts[j+n][2]]) if j+n < len(ts) else None
                opcoes.append(opcao)
                if opcao and esperado and normalizar(opcao[1]) == esperado:
                    alvo, turno_alvo = len(opcoes), i
    if esperado and not alvo:
        raise ValueError("O alvo deve ocorrer integralmente no histórico")
    return Caso(ids, q, partes, features, opcoes, alvo, turno_alvo)


def lote(casos):
    pos = max(1, max(len(c.ids) for c in casos))
    consulta = max(len(c.consulta) for c in casos)
    numero = len(casos)
    entrada = np.zeros((numero,pos,3), dtype=np.int64)
    q = np.zeros((numero,consulta,3), dtype=np.int64)
    grupos = np.zeros((numero,pos), dtype=np.int64)
    f = np.zeros((numero,pos,F_SIZE), dtype=np.float32)
    mascara = np.zeros((numero,1+pos*SPAN), dtype=bool)
    mascara[:,0] = True
    y = []
    for i, c in enumerate(casos):
        n = len(c.ids)
        if n:
            entrada[i,:n] = c.ids
            grupos[i,:n] = c.partes
            f[i,:n] = c.atributos
        q[i,:len(c.consulta)] = c.consulta
        mascara[i,1:1+len(c.opcoes)] = [x is not None for x in c.opcoes]
        y.append(c.alvo)
    return [torch.from_numpy(a) for a in (entrada,q,grupos,f,mascara)], torch.tensor(y)


class Ponteiro(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb = nn.Embedding(VOCAB,DIM,padding_idx=0)
        nn.init.normal_(self.emb.weight,std=.12)
        with torch.no_grad():
            self.emb.weight[0].zero_()
        self.conv = nn.Conv1d(DIM,HID,5,padding=2)
        self.consulta = nn.Linear(2*HID,HID)
        self.fusao = nn.Linear(5*HID+F_SIZE,64)
        self.apontar = nn.Linear(64,SPAN)
        self.abster = nn.Linear(HID,1)

    def codificar(self, ids):
        em = self.emb(ids).mean(2)
        return self.conv(em.transpose(1,2)).transpose(1,2).tanh()

    def forward(self, ids, pergunta, grupos, atributos, mascara):
        valido = (ids[:,:,0]!=0).unsqueeze(2)
        q_ok = (pergunta[:,:,0]!=0).unsqueeze(2)
        q = self.codificar(pergunta)
        media = (q*q_ok).sum(1)/q_ok.sum(1).clamp_min(1)
        maximo = q.masked_fill(~q_ok,-2.).amax(1)
        consulta = self.consulta(torch.cat((media,maximo),dim=1)).tanh()

        h = self.codificar(ids)
        indices = grupos.unsqueeze(2).expand_as(h)
        soma = torch.zeros_like(h).scatter_add(1,indices,h*valido)
        contagem = torch.zeros_like(valido,dtype=h.dtype).scatter_add(1,grupos.unsqueeze(2),valido.float())
        media_relato = (soma/contagem.clamp_min(1)).gather(1,indices)
        q_rep = consulta.unsqueeze(1).expand_as(h)
        fusao = self.fusao(torch.cat((h,media_relato,q_rep,h*q_rep,media_relato*q_rep,atributos),dim=2)).tanh()
        vetor = torch.cat((self.abster(consulta),self.apontar(fusao).flatten(1)),dim=1)
        return vetor.masked_fill(~mascara,-10000.)


def avaliar_indice(probabilidades, limiar):
    i = int(probabilidades.argmax())
    return (i if i and float(probabilidades[i]) >= limiar else 0), float(probabilidades[i])


def brier(prob, acerto):
    return (float(prob)-int(acerto))**2


def calibracao(bins):
    total = sum(len(v) for v in bins)
    return sum(abs(sum(p-int(c) for p, c in v)) for v in bins)/max(total,1)
