"""Lotes de texto e diálogo. Papéis e máscaras são inseridos fora do texto."""

from hashlib import sha256
import json

import numpy as np
import torch

from tokenizador import AYNI, BOS, CONTEXTO, EOS, PAD, USUARIO, carregar


def hash_arquivo(caminho):
    with caminho.open("rb") as f:
        import hashlib
        return hashlib.file_digest(f, "sha256").hexdigest()


def codificar_dialogo(tokenizador, registro):
    ids = [BOS]
    alvos = [False]
    if registro.get("contexto"):
        ctx = [CONTEXTO, *tokenizador.encode(registro["contexto"]).ids, EOS]
        ids.extend(ctx)
        alvos.extend([False]*len(ctx))
    for pergunta, resposta in registro["turnos"]:
        prompt = [USUARIO, *tokenizador.encode(pergunta).ids, AYNI]
        texto = [*tokenizador.encode(resposta).ids, EOS]
        ids.extend(prompt+texto)
        alvos.extend([False]*len(prompt)+[True]*len(texto))
    return np.asarray(ids, dtype=np.int64), np.asarray(alvos, dtype=bool)


class Texto:
    def __init__(self, pasta, conjunto, meta, seq, vocab, obra=None):
        info = meta["particoes"][conjunto]
        caminho = pasta/info["arquivo"]
        self.tokens = np.memmap(caminho, mode="r", dtype="<u2")
        self.sequencia = seq
        if len(self.tokens) != info["tokens"] or hash_arquivo(caminho) != info["sha256"] or int(self.tokens.max()) >= vocab:
            raise ValueError("Partição de texto adulterada")
        self.hash = info["sha256"]
        if obra is not None:
            inicio = 0
            for nome, dados in meta["obras"].items():
                if dados["particao"] != conjunto:
                    continue
                fim = inicio+dados["tokens"]
                if nome == "machado/"+obra:
                    self.tokens = self.tokens[inicio:fim]
                    self.hash = sha256(self.tokens.tobytes()).hexdigest()
                    break
                inicio = fim
            else:
                raise ValueError("Obra reservada ausente do corpus")
        self.total = (len(self.tokens)-1)//seq
        self.posicoes = len(self.tokens)

    def lote(self, indices):
        x = np.stack([self.tokens[i*self.sequencia:i*self.sequencia+self.sequencia+1] for i in indices])
        v = torch.from_numpy(x.astype(np.int64))
        return v[:, :-1], v[:, 1:]


def validar_dialogo(r):
    if not isinstance(r, dict) or not isinstance(r.get("turnos"), list) or not 1 <= len(r["turnos"]) <= 16:
        raise ValueError("Estrutura inválida de turno")
    if "contexto" in r and (not isinstance(r["contexto"], str) or len(r["contexto"]) > 2048):
        raise ValueError("Contexto inválido")
    for par in r["turnos"]:
        if not isinstance(par, list) or len(par) != 2 or not all(isinstance(s, str) and 0 < len(s.strip()) <= 1024 for s in par):
            raise ValueError("Exemplo de turno inválido")


class Dialogos:
    def __init__(self, pasta, conjunto, tokenizador, seq):
        caminho = pasta/(conjunto+".jsonl")
        self.hash = hash_arquivo(caminho)
        forcar = carregar(tokenizador)
        self.items = []
        self.vistos = set()
        for linha in caminho.read_text(encoding="utf-8").splitlines():
            if not linha.strip():
                continue
            r = json.loads(linha)
            validar_dialogo(r)
            chave = sha256(r["turnos"][-1][0].casefold().strip().encode()).hexdigest()
            # Agrupar contextos diferentes com a mesma pergunta no mesmo split é permitido.
            self.vistos.add(chave)
            ids, loss = codificar_dialogo(forcar, r)
            if len(ids) > seq+1:
                raise ValueError(f"Diálogo excede {seq} tokens disponíveis: {r['turnos'][-1][0][:50]}")
            self.items.append((ids, loss))
        self.total = len(self.items)
        self.posicoes = sum(len(ids)-1 for ids, _ in self.items)

    def lote(self, indices):
        items = [self.items[i] for i in indices]
        tamanho = max(len(ids)-1 for ids, _ in items)
        x = np.full((len(items), tamanho), PAD, dtype=np.int64)
        y = np.full_like(x, -100)
        for i, (ids, loss) in enumerate(items):
            n = len(ids)-1
            x[i, :n] = ids[:-1]
            y[i, :n] = np.where(loss[1:], ids[1:], -100)
        return torch.from_numpy(x), torch.from_numpy(y)
