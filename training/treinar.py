"""Treino de AYNI-LM com corpus versionado, avaliação reservada e retomada."""

import argparse
from dataclasses import asdict
from datetime import datetime, timezone
import json
from math import cos, exp, pi
from pathlib import Path
import platform
import resource
import time

import numpy as np
import torch
from torch.nn import functional as F

from artefato import salvar_json
from corpus import PERFIS

OBRA_RETENCAO = "contos/macn005.txt"
from dados import Dialogos, Texto, hash_arquivo
from modelo import AyniLM, Config


def salvar_checkpoint(path, estado):
    tmp = path.with_suffix(".tmp")
    torch.save(estado, tmp)
    tmp.replace(path)


def abrir_checkpoint(path, config):
    checkpoint = torch.load(path, weights_only=True, map_location="cpu")
    if checkpoint["formato"] != 1 or checkpoint["config"] != asdict(config):
        raise ValueError("Checkpoint incompatível com a arquitetura selecionada")
    return checkpoint


def escolher_device(device):
    return ("cuda" if torch.cuda.is_available() else "cpu") if device == "auto" else device


def criar_modelo(config, seed):
    torch.manual_seed(seed)
    return AyniLM(config)


def escolher_indices(total, tamanho):
    return np.linspace(0, total-1, min(total, tamanho), dtype=np.int64)


@torch.no_grad()
def avaliar(modelo, dados, device, lote, amostras):
    treino = modelo.training
    modelo.eval()
    nll, acertos, total = 0., 0, 0
    indices = escolher_indices(dados.total, amostras)
    for i in range(0, len(indices), lote):
        x, y = (t.to(device) for t in dados.lote(indices[i:i+lote]))
        logits = modelo(x)
        nll += F.cross_entropy(logits.flatten(0, 1), y.flatten(), ignore_index=-100, reduction="sum").item()
        acertos += ((logits.argmax(dim=-1) == y) & (y != -100)).sum().item()
        total += (y != -100).sum().item()
    modelo.train(treino)
    perda = nll/total
    return {"perda": perda, "perplexidade": exp(min(50., perda)),
            "posicoes": total, "acuraciaTop1": acertos/total, "janelas": len(indices)}


def taxa(base, passo, passos, warmup):
    if passo <= warmup:
        return base*passo/max(1, warmup)
    fase = (passo-warmup)/max(1, passos-warmup)
    return base*(.1+.9*(1+cos(pi*fase))/2)


def contagem_alterados(modelo, origem):
    return int(sum((p.detach().cpu() != origem[n]).sum().item() for n, p in modelo.named_parameters()))


def executar(a):
    # Seeds, backend e limites fazem parte do contrato de retomada.
    config = Config(**PERFIS[a.perfil])
    if not 8 <= a.sequencia <= config.context or not 1 <= a.lote <= 128 or not 1 <= a.acumular <= 32:
        raise ValueError("Orçamento de sequência ou lote inválido")
    if not 0 < a.taxa <= .02 or a.passos < 1 or a.avaliar_a_cada < 1 or a.amostras_avaliacao < 1 or a.paciencia < 1:
        raise ValueError("Hiperparâmetros de otimização inválidos")
    torch.set_num_threads(a.threads)
    device = escolher_device(a.device)
    meta = json.loads((a.corpus/"corpus.json").read_text(encoding="utf-8"))
    tokenizer_hash = hash_arquivo(a.corpus/"tokenizador.json")
    if meta["perfil"] != a.perfil or meta["tokenizadorSha256"] != tokenizer_hash:
        raise ValueError("Prepare o corpus e o vocabulário para o perfil escolhido")
    if a.dialogos:
        treino, validar = (Dialogos(a.dialogos, k, a.corpus/"tokenizers.json", a.sequencia)
                           for k in ("treino", "validacao"))
        if treino.vistos & validar.vistos:
            raise ValueError("Há perguntas compartilhadas entre treino e validação")
    else:
        treino, validar = (Texto(a.corpus, k, meta, a.sequencia, config.vocab)
                           for k in ("treino", "validacao"))
    fase = "dialogo" if a.dialogos else "pretreino"
    replay, retencao = None, None
    if a.replay:
        if not a.dialogos or not a.iniciar or not 0 < a.replay < 1:
            raise ValueError("O replay exige diálogo, um modelo inicial e peso entre 0 e 1")
        seq_replay = min(a.sequencia, 112)
        replay = Texto(a.corpus,"treino",meta,seq_replay,config.vocab)
        retencao = Texto(a.corpus,"teste",meta,seq_replay,config.vocab,obra=OBRA_RETENCAO)
    if treino.total < a.lote or validar.total < 2:
        raise ValueError("Partições insuficientes para os lotes")
    a.saida.mkdir(parents=True, exist_ok=True)
    modelo = criar_modelo(config, a.seed)
    if a.iniciar:
        origem = abrir_checkpoint(a.iniciar, config)
        if origem["contrato"]["tokenizador"] != tokenizer_hash:
            raise ValueError("O vocabulário do checkpoint é diferente")
        modelo.load_state_dict(origem["modelo"])
    base = {n: p.detach().cpu().clone() for n, p in modelo.named_parameters()}
    modelo.to(device)
    opt = torch.optim.AdamW(modelo.parameters(), lr=a.taxa, weight_decay=.1, betas=(.9,.95))
    contrato = {
        "perfil": a.perfil, "fase": fase, "seed": a.seed, "passos": a.passos,
        "lote": a.lote, "acumular": a.acumular, "sequencia": a.sequencia,
        "taxa": a.taxa, "warmup": a.warmup, "treino": treino.hash,
        "validacao": validar.hash, "tokenizador": tokenizer_hash, "device": device,
        "avaliarCada": a.avaliar_a_cada, "amostrasAvaliacao": a.amostras_avaliacao,
        "paciencia": a.paciencia, "threads": a.threads,
        "partida": hash_arquivo(a.iniciar) if a.iniciar else None,
        "replay": a.replay, "retencao": retencao.hash if retencao else None,
        "limiarRetencao": .30 if retencao else None,
    }
    momento = time.monotonic()
    if a.retomar:
        ck = abrir_checkpoint(a.retomar, config)
        if ck["contrato"] != contrato:
            raise ValueError("A retomada exige o mesmo contrato de treino")
        modelo.load_state_dict(ck["modelo"])
        opt.load_state_dict(ck["otimizador"])
        gerador = np.random.default_rng()
        gerador.bit_generator.state = ck["sorteio"]
        tr = ck["trilha"]
        ordem, cursor, epocas = ck["ordem"], ck["cursor"], ck["epocas"]
        vistos = set(ck["vistos"])
    else:
        gerador = np.random.default_rng(a.seed)
        ordem, cursor, epocas = gerador.permutation(treino.total).tolist(), 0, 0
        vistos = set()
        tr = {
            "versao": 1, "data": datetime.now(timezone.utc).isoformat(),
            "contrato": contrato, "config": asdict(config), "passo": 0, "tokens": 0,
            "tokensAlvo": 0, "melhorPasso": 0, "semMelhora": 0, "epocasCompletas": 0,
            "parametros": sum(p.numel() for p in modelo.parameters()),
            "treinaveis": sum(p.numel() for p in modelo.parameters() if p.requires_grad),
            "congelados": sum(p.numel() for p in modelo.parameters() if not p.requires_grad),
            "tokensDisponiveis": treino.posicoes, "amostrasTreino": treino.total,
            "inicial": avaliar(modelo, validar, device, a.lote, a.amostras_avaliacao),
            "segundos": 0., "curva": [],
            "hardware": {"plataforma": platform.platform(), "torch": str(torch.__version__),
                         "device": torch.cuda.get_device_name() if device.startswith("cuda") else platform.machine(),
                         "threads": a.threads, "precisao": "float32"},
        }
        tr["melhor"] = tr["inicial"]
        if retencao:
            tr["retencaoInicial"] = avaliar(modelo,retencao,device,a.lote,a.amostras_avaliacao)
            tr["tokensReplay"] = 0
        print(json.dumps({"inicial": tr["inicial"], "contrato": contrato}), flush=True)

    tempo_anterior = tr["segundos"]
    modelo.train()
    for passo in range(tr["passo"]+1, a.passos+1):
        lr = taxa(a.taxa, passo, a.passos, a.warmup)
        for g in opt.param_groups:
            g["lr"] = lr
        opt.zero_grad(set_to_none=True)
        lotes = []
        for _ in range(a.acumular):
            if cursor >= len(ordem):
                ordem, cursor, epocas = gerador.permutation(treino.total).tolist(), 0, epocas+1
            indices = ordem[cursor:cursor+a.lote]
            cursor += len(indices)
            vistos.update(indices)
            x, y = (t.to(device) for t in treino.lote(indices))
            lotes.append((x, y))
        alvos = sum((y != -100).sum().item() for _, y in lotes)
        nll = 0.
        for x, y in lotes:
            logits = modelo(x)
            perda = F.cross_entropy(logits.flatten(0, 1), y.flatten(), ignore_index=-100, reduction="sum")/alvos
            if not torch.isfinite(perda):
                raise FloatingPointError("Perda não finita antes da atualização")
            nll += perda.item()
            (perda*(1-a.replay)).backward()
        if replay:
            # Amostragem determinística por passo, independente da ordem das instruções.
            rng_replay = np.random.default_rng(a.seed+100_000+passo)
            r_x,r_y = (t.to(device) for t in replay.lote(rng_replay.choice(replay.total,a.lote,replace=False)))
            perda_replay = modelo.perda(r_x,r_y)
            if not torch.isfinite(perda_replay):
                raise FloatingPointError("Perda de replay não finita")
            (a.replay*perda_replay).backward()
            tr["tokensReplay"] += r_y.numel()
        norma = torch.nn.utils.clip_grad_norm_(modelo.parameters(), 1., error_if_nonfinite=True).item()
        opt.step()
        tr["passo"] = passo
        tr["tokens"] += sum((x != 0).sum().item() for x, _ in lotes)
        tr["tokensAlvo"] += alvos
        if passo%25 == 0:
            print(json.dumps({"passo": passo, "perdaLote": nll, "s": round(time.monotonic()-momento,2)}), flush=True)
        if passo%a.avaliar_a_cada == 0 or passo == a.passos:
            v = avaliar(modelo, validar, device, a.lote, a.amostras_avaliacao)
            medida = avaliar(modelo,retencao,device,a.lote,a.amostras_avaliacao) if retencao else None
            retido = medida is None or medida["perda"]<=tr["retencaoInicial"]["perda"]+contrato["limiarRetencao"]
            melhorou = retido and v["perda"] < tr["melhor"]["perda"]-1e-5
            if melhorou:
                tr["melhor"], tr["melhorPasso"], tr["semMelhora"] = v, passo, 0
            else:
                tr["semMelhora"] += 1
            tr["curva"].append({"passo":passo,"perdaLote":nll,"taxa":lr,"normaGradiente":norma,
                                "retencao":medida, "retido":retido, **v})
            tr["segundos"] = tempo_anterior+time.monotonic()-momento
            tr["epocasCompletas"] = epocas+int(cursor==len(ordem))
            tr["amostrasDistintasProcessadas"] = len(vistos)
            tr["parametrosAlterados"] = contagem_alterados(modelo, base)
            tr["rssPicoKiB"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            ck = {
                "formato":1, "config":asdict(config), "contrato":contrato, "modelo":modelo.state_dict(),
                "otimizador":opt.state_dict(), "trilha":tr, "ordem":ordem,
                "cursor":cursor, "epocas":epocas, "vistos":sorted(vistos),
                "sorteio":gerador.bit_generator.state,
            }
            salvar_checkpoint(a.saida/"ultimo.pt", ck)
            if melhorou:
                salvar_checkpoint(a.saida/"melhor.pt", ck)
            salvar_json(a.saida/"treino.json", tr)
            print(json.dumps({"validacao": v, "retencao":medida,"retido":retido,"passo": passo, "melhor": tr["melhorPasso"]}), flush=True)
            if tr["semMelhora"] >= a.paciencia:
                break


def argumentos():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--corpus", type=Path, required=True)
    p.add_argument("--saida", type=Path, required=True)
    p.add_argument("--perfil", choices=PERFIS, default="leve")
    p.add_argument("--dialogos", type=Path, help="Pasta local de pares autorizados com splits JSONL.")
    p.add_argument("--iniciar", type=Path, help="Carrega pesos de outra fase e inicializa AdamW.")
    p.add_argument("--retomar", type=Path, help="Continua pesos, AdamW, seed e ordem de lote.")
    p.add_argument("--passos", type=int, default=1200)
    p.add_argument("--lote", type=int, default=8)
    p.add_argument("--sequencia", type=int, default=96)
    p.add_argument("--threads", type=int, choices=range(1,33), default=2)
    p.add_argument("--device", default="auto")
    p.add_argument("--acumular", type=int, default=1)
    p.add_argument("--taxa", type=float, default=.0014)
    p.add_argument("--warmup", type=int, default=40)
    p.add_argument("--seed", type=int, default=1729)
    p.add_argument("--avaliar-a-cada", type=int, default=150)
    p.add_argument("--amostras-avaliacao", type=int, default=120)
    p.add_argument("--replay", type=float, default=0.)
    p.add_argument("--paciencia", type=int, default=4)
    return p.parse_args()


if __name__ == "__main__":
    executar(argumentos())
