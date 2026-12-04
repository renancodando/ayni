"""Corpus público versionado. A web é usada somente na preparação do corpus."""

import argparse
from collections import Counter, defaultdict
from hashlib import blake2b, sha256
import io
import json
from pathlib import Path
import re
import unicodedata
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np

from artefato import json_bytes, salvar_json
from tokenizador import BOS, EOS, exportar, treinar

RAIZ = Path(__file__).resolve().parents[1]
LIMITE_ZIP = 12_000_000
FONTES = json.loads((RAIZ/"training/fontes.json").read_text())["machado"]
PERFIS = json.loads((RAIZ/"models/arquiteturas.json").read_text())


def obter_arquivo(caminho):
    if caminho and caminho.stat().st_size > LIMITE_ZIP:
        raise ValueError("Arquivo excede o tamanho esperado")
    if caminho:
        dados = caminho.read_bytes()
    else:
        with urlopen(FONTES["espelho"], timeout=30) as r:
            dados = r.read(LIMITE_ZIP+1)
    if len(dados) > LIMITE_ZIP or sha256(dados).hexdigest() != FONTES["sha256"]:
        raise ValueError("O corpus diverge do SHA-256 publicado")
    return dados


def limpar(documento):
    texto = unicodedata.normalize("NFC", documento.decode("cp1252", errors="replace"))
    texto = texto.replace("\r\n", "\n").replace("\r", "\n")
    # Retira cabeçalho editorial e alguns resíduos de digitalização.
    paragrafos = re.split(r"\n\s*\n", texto)
    inicio = 0
    for i, s in enumerate(paragrafos[:18]):
        if re.search(r"Publicado originalmente|Texto[- ]fonte:|Texto de referência:", s, re.I):
            inicio = i+1
    for p in paragrafos[inicio:]:
        p = " ".join(p.split())
        p = re.sub(r"[\x00-\x1f\x7f\ufffd]", "", p)
        if len(p) < 20 or p.isupper() or len(p) > 16_384:
            continue
        if re.search(r"https?://|\b[^\s@]+@[^\s@]+\b", p):
            continue
        letras = sum(c.isalpha() for c in p)
        if letras >= .55*len(p):
            yield p


class Deduplicador:
    def __init__(self):
        self.exatos = set()
        self.bandas = defaultdict(list)
        self.contagem = Counter()

    def adicionar(self, texto):
        palavras = re.findall(r"\w+", texto.casefold(), flags=re.UNICODE)
        canonico = " ".join(palavras)
        digest = sha256(canonico.encode()).digest()
        if digest in self.exatos:
            self.contagem["exatas"] += 1
            return False
        self.exatos.add(digest)
        if len(palavras) < 22:
            return True
        gramas = set(zip(palavras, palavras[1:], palavras[2:]))
        # MinHash por trigramas. Igualdade de bandas só propõe comparações de Jaccard.
        hashes = [int.from_bytes(blake2b(" ".join(g).encode(), digest_size=8).digest(), "little") for g in gramas]
        chaves = [(i, min((h ^ s)*s & 0xffffffffffffffff for h in hashes))
                  for i, s in enumerate((0x075BCD15, 0xB79F3ABB, 0x85EBCA77, 0xC2B2AE3D))]
        candidatos = {id(g): g for c in chaves for g in self.bandas[c]}
        for g in candidatos.values():
            if len(g & gramas) >= .86*len(g | gramas):
                self.contagem["aproximadas"] += 1
                return False
        for c in chaves:
            self.bandas[c].append(gramas)
        return True


def selecionar(dados):
    saida = {chave: [] for chave in ("treino", "validacao", "teste")}
    escritas = {}
    dedup = Deduplicador()
    reservados = {f"machado/{p}": c for c in ("validacao", "teste") for p in FONTES[c]}
    with ZipFile(io.BytesIO(dados)) as z:
        entradas = [n for n in z.namelist() if re.fullmatch(r"machado/(?:romance|contos|cronica|teatro)/[^/]+\.txt", n)]
        if not all(r in entradas for r in reservados):
            raise ValueError("Obra reservada ausente")
        for chave in ("teste", "validacao", "treino"):
            for nome in sorted(n for n in entradas if reservados.get(n, "treino") == chave):
                blocos = [p for p in limpar(z.read(nome)) if dedup.adicionar(p)]
                if not blocos:
                    continue
                texto = "\n\n".join(blocos)
                escritas[nome] = {"particao": chave, "sha256": sha256(texto.encode()).hexdigest(),
                                   "paragrafos": len(blocos)}
                saida[chave].append((nome, blocos))
    return saida, escritas, dict(dedup.contagem)


def preparar(arquivo, destino, perfil):
    dados = obter_arquivo(arquivo)
    corpus, origens, descartes = selecionar(dados)
    tokenizador = treinar((p for _, blocos in corpus["treino"] for p in blocos), PERFIS[perfil]["vocab"])
    vocab = exportar(tokenizador)
    if vocab["size"] != PERFIS[perfil]["vocab"]:
        raise ValueError("O corpus ficou pequeno demais para o vocabulário escolhido")
    destino.mkdir(parents=True, exist_ok=True)
    tokenizador.save(str(destino/"tokenizers.json"))
    salvar_json(destino/"tokenizador.json", vocab)
    splits = {}
    separador = tokenizador.encode("\n\n").ids
    for chave, obras in corpus.items():
        nome = chave+".u16"
        total = 0
        hash_tokens = sha256()
        with (destino/nome).open("wb") as f:
            for documento, paragrafos in obras:
                tokens = [BOS]
                for entrada in tokenizador.encode_batch(paragrafos):
                    tokens.extend(entrada.ids)
                    tokens.extend(separador)
                tokens.append(EOS)
                bloco = np.asarray(tokens, dtype="<u2").tobytes()
                total += len(tokens)
                origens[documento]["tokens"] = len(tokens)
                f.write(bloco)
                hash_tokens.update(bloco)
        splits[chave] = {"arquivo": nome, "tokens": total, "obras": len(obras),
                        "sha256": hash_tokens.hexdigest()}
    meta = {
        "versao": 1, "corpus": "machado-publico/1", "perfil": perfil, "fonte": FONTES,
        "vocabulário": vocab["size"], "descartes": descartes, "particoes": splits, "obras": origens,
        "tokenizadorSha256": sha256((destino/"tokenizador.json").read_bytes()).hexdigest()
    }
    salvar_json(destino/"corpus.json", meta)
    print(json_bytes({"particoes": splits, "descartes": descartes}).decode(), flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--arquivo", type=Path, help="Zip local. Sem esta opção, baixa o corpus público.")
    ap.add_argument("--saida", type=Path, required=True)
    ap.add_argument("--perfil", choices=PERFIS, default="leve")
    a = ap.parse_args()
    preparar(a.arquivo, a.saida, a.perfil)
