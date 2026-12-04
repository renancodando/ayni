"""Transformer autoregressivo AYNI-LM. Todos os tensores são inicializados aqui."""

from dataclasses import dataclass

import torch
from torch import nn
from torch.nn import functional as F

EPS = 1e-5
ROPE_BASE = 10000


@dataclass(frozen=True)
class Config:
    dim: int
    heads: int
    layers: int
    ff: int
    vocab: int
    context: int

    def __post_init__(self):
        limites = {
            "dim": (16, 512), "heads": (1, 16), "layers": (1, 8),
            "ff": (32, 4096), "vocab": (262, 8192), "context": (16, 2048),
        }
        if any(type(getattr(self, k)) is not int or not a <= getattr(self, k) <= b
               for k, (a, b) in limites.items()):
            raise ValueError("Dimensões fora dos limites AYNI-LM")
        if self.dim % 4 or self.dim % (2 * self.heads) or self.ff % 4:
            raise ValueError("As cabeças de atenção exigem dimensões pares")

    def shapes(self):
        d, f = self.dim, self.ff
        yield "emb.weight", (self.vocab, d)
        for i in range(self.layers):
            prefix = f"blocks.{i}."
            for name, shape in (
                ("ln1.weight", (d,)), ("qkv.weight", (3*d, d)),
                ("proj.weight", (d, d)), ("ln2.weight", (d,)),
                ("up.weight", (f, d)), ("down.weight", (d, f)),
            ):
                yield prefix + name, shape
        yield "norm.weight", (d,)


def rotacionar(x, seno, cosseno):
    par, impar = x[..., ::2], x[..., 1::2]
    return torch.stack((par*cosseno - impar*seno, par*seno + impar*cosseno), dim=-1).flatten(-2)


class Bloco(nn.Module):
    def __init__(self, c):
        super().__init__()
        self.heads = c.heads
        self.ln1 = nn.RMSNorm(c.dim, eps=EPS)
        self.qkv = nn.Linear(c.dim, 3*c.dim, bias=False)
        self.proj = nn.Linear(c.dim, c.dim, bias=False)
        self.ln2 = nn.RMSNorm(c.dim, eps=EPS)
        self.up = nn.Linear(c.dim, c.ff, bias=False)
        self.down = nn.Linear(c.ff, c.dim, bias=False)

    def forward(self, x, seno, cosseno):
        batch, length, dim = x.shape
        qkv = self.qkv(self.ln1(x)).view(batch, length, 3, self.heads, dim//self.heads)
        q, k, v = (p.transpose(1, 2) for p in qkv.unbind(2))
        q, k = rotacionar(q, seno, cosseno), rotacionar(k, seno, cosseno)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        x = x + self.proj(y.transpose(1, 2).reshape(batch, length, dim))
        return x + self.down(F.gelu(self.up(self.ln2(x)), approximate="tanh"))


class AyniLM(nn.Module):
    def __init__(self, config):
        super().__init__()
        self.config = config
        self.emb = nn.Embedding(config.vocab, config.dim)
        self.blocks = nn.ModuleList([Bloco(config) for _ in range(config.layers)])
        self.norm = nn.RMSNorm(config.dim, eps=EPS)
        cabeca = config.dim // config.heads
        pos = torch.arange(config.context, dtype=torch.float32)
        freq = ROPE_BASE ** (-torch.arange(0, cabeca, 2, dtype=torch.float32) / cabeca)
        angulo = pos[:, None] * freq
        self.register_buffer("seno", angulo.sin(), persistent=False)
        self.register_buffer("cosseno", angulo.cos(), persistent=False)
        self.apply(self.inicializar)
        for bloco in self.blocks:
            for camada in (bloco.proj, bloco.down):
                nn.init.normal_(camada.weight, std=.02 / (2*config.layers)**.5)

    @staticmethod
    def inicializar(m):
        if isinstance(m, (nn.Linear, nn.Embedding)):
            nn.init.normal_(m.weight, std=.02)

    def representar(self, tokens):
        if tokens.ndim != 2 or not 0 < tokens.shape[1] <= self.config.context:
            raise ValueError("A entrada deve ser [lote, tokens] dentro do contexto configurado")
        tamanho = tokens.shape[1]
        x = self.emb(tokens)
        for bloco in self.blocks:
            x = bloco(x, self.seno[:tamanho], self.cosseno[:tamanho])
        return self.norm(x)

    def forward(self, tokens):
        return F.linear(self.representar(tokens), self.emb.weight)

    def perda(self, tokens, alvos):
        logits = self(tokens)
        return F.cross_entropy(logits.flatten(0, 1), alvos.flatten(), ignore_index=-100)
