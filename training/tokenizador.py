"""Treina BPE sobre bytes e exporta um vocabulário interoperável com o navegador."""

import json

from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

PAD, BOS, EOS, USUARIO, AYNI, CONTEXTO = range(6)
ESPECIAIS = ["<pad>", "<bos>", "<eos>", "<usuario>", "<ayni>", "<contexto>"]


def alfabeto_bytes():
    # O ByteLevel mapeia cada byte a um caractere Unicode distinto.
    base = [*range(33, 127), *range(161, 173), *range(174, 256)]
    simbolos = {n: chr(n) for n in base}
    extras = (n for n in range(256) if n not in simbolos)
    simbolos.update({n: chr(256+i) for i, n in enumerate(list(extras))})
    return [simbolos[n] for n in range(256)]


def treinar(textos, vocab):
    modelo = Tokenizer(models.BPE())
    modelo.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    modelo.train_from_iterator(textos, trainers.BpeTrainer(
        vocab_size=vocab, min_frequency=2, show_progress=False,
        initial_alphabet=alfabeto_bytes(), special_tokens=ESPECIAIS,
    ))
    # Sequências de papéis vindas de texto são tratadas como bytes comuns.
    modelo.encode_special_tokens = True
    modelo.decoder = decoders.ByteLevel()
    return modelo


def carregar(caminho):
    modelo = Tokenizer.from_file(str(caminho))
    modelo.encode_special_tokens = True
    modelo.decoder = decoders.ByteLevel()
    return modelo


def exportar(modelo):
    modelo_json = json.loads(modelo.to_str())["model"]
    vocab = modelo_json["vocab"]
    merges = [[vocab[a], vocab[b], vocab[a+b]] for a, b in modelo_json["merges"]]
    return {
        "version": 1,
        "special": ESPECIAIS,
        "byteIds": [vocab[c] for c in alfabeto_bytes()],
        "merges": merges,
        "size": len(vocab),
    }
