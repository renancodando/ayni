"""Exportação AYNI-LM v1. Matrizes em ordem C, float32 ou int8 com escala por linha."""

from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import torch

MAGIA = b"AYNILM01"


def json_bytes(valor):
    return (json.dumps(valor, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")


def salvar_json(caminho, valor):
    destino = Path(caminho)
    tmp = destino.with_suffix(destino.suffix + ".tmp")
    tmp.write_bytes(json_bytes(valor))
    tmp.replace(destino)


def exportar_pesos(modelo, caminho, precisao):
    if precisao not in ("fp32", "int8"):
        raise ValueError("Precisão de exportação inválida")
    estado = modelo.state_dict()
    shapes = dict(modelo.config.shapes())
    if set(shapes) != set(estado):
        raise ValueError("Tensores incompatíveis com o formato")
    caminho = Path(caminho)
    tmp = caminho.with_suffix(".tmp")
    try:
        with tmp.open("wb") as f:
            f.write(MAGIA)
            for nome, shape in shapes.items():
                p = estado[nome].detach().cpu().float().numpy()
                if p.shape != shape or not np.isfinite(p).all() or np.abs(p).max() > 100:
                    raise ValueError(f"Tensor inválido para exportação: {nome}")
                if precisao == "int8" and p.ndim == 2:
                    escalas = np.maximum(np.max(np.abs(p), axis=1) / 127, 1e-9)
                    quantizado = np.rint(p / escalas[:, None]).clip(-127, 127).astype(np.int8)
                    f.write(escalas.astype("<f4").tobytes())
                    f.write(quantizado.tobytes())
                else:
                    f.write(p.astype("<f4").tobytes())
        tmp.replace(caminho)
    finally:
        tmp.unlink(missing_ok=True)
    return {"file": caminho.name, "bytes": caminho.stat().st_size, "sha256": sha256(caminho.read_bytes()).hexdigest()}


@torch.no_grad()
def aplicar_quantizacao(modelo):
    """Reproduz a dequantização para medir a perda no backend de treino."""
    for p in modelo.parameters():
        if p.ndim == 2:
            escala = (p.abs().amax(dim=1, keepdim=True) / 127).clamp_min(1e-9)
            p.copy_((p / escala).round().clamp(-127, 127)*escala)
