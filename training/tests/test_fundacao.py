import json
from pathlib import Path
import subprocess
import tempfile
import unittest

import torch

from artefato import aplicar_quantizacao, exportar_pesos, salvar_json
from modelo import AyniLM, Config
from plasticidade import expandir_ff
from tokenizador import BOS, USUARIO, AYNI, exportar, treinar

RAIZ = Path(__file__).resolve().parents[2]


class Fundacao(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        torch.manual_seed(42)
        self.config = Config(dim=16, heads=2, layers=2, ff=32, vocab=320, context=32)
        self.modelo = AyniLM(self.config)

    def test_contagem_e_compartilhamento(self):
        perfis = json.loads((RAIZ/"models/arquiteturas.json").read_text())
        esperados = {"bancada": 30880, "leve": 479904, "micro": 4196608,
                     "core": 13767552, "advanced": 29368832}
        for nome, c in perfis.items():
            with torch.device("meta"):
                m = AyniLM(Config(**c))
            self.assertEqual(sum(p.numel() for p in m.parameters()), esperados[nome])
            self.assertEqual(dict(m.config.shapes()), {k: tuple(t.shape) for k, t in m.state_dict().items()})
        self.assertTrue(all(p.requires_grad for p in self.modelo.parameters()))
        self.assertEqual(len(self.modelo(torch.zeros((1, 2), dtype=torch.long))[0, 0]), 320)

    def test_sem_vazamento_do_futuro(self):
        x = torch.tensor([[1, 300, 4, 7, 13], [1, 300, 4, 19, 319]])
        logits = self.modelo(x)
        torch.testing.assert_close(logits[0, :3], logits[1, :3], atol=1e-7, rtol=1e-6)
        self.assertGreater((logits[0, 3:] - logits[1, 3:]).abs().max(), .01)

    def test_gradientes_diferencas_finitas(self):
        m = self.modelo.double()
        ids = torch.tensor([[1, 40, 52, 73, 51]])
        alvo = torch.tensor([[-100, -100, 73, 51, 2]])
        perda = m.perda(ids, alvo)
        perda.backward()
        parametros = dict(m.named_parameters())
        for nome in ("emb.weight", "blocks.0.qkv.weight", "blocks.1.down.weight", "norm.weight"):
            p = parametros[nome]
            grad = p.grad.flatten()
            i = int(grad.abs().argmax())
            a = grad[i].item()
            e = 1e-5
            with torch.no_grad():
                x = p.view(-1)[i].item()
                p.view(-1)[i] = x+e
                mais = m.perda(ids, alvo).item()
                p.view(-1)[i] = x-e
                menos = m.perda(ids, alvo).item()
                p.view(-1)[i] = x
            self.assertAlmostEqual(a, (mais-menos)/(2*e), places=7, msg=nome)

    def test_adamw_aprende_padrao_com_prefixos_reservados(self):
        # O sufixo depende do último valor, com prefixos disjuntos do conjunto de treino.
        x = torch.tensor([[a, b, 4] for a in range(10, 18) for b in (40, 50)])
        y = torch.tensor([[-100, -100, 81 if b == 40 else 82] for a, b, _ in x])
        teste = torch.tensor([[20, 40, 4], [21, 50, 4]])
        saida = torch.tensor([[-100, -100, 81], [-100, -100, 82]])
        antes = self.modelo.perda(teste, saida).item()
        w = self.modelo.emb.weight.detach().clone()
        opt = torch.optim.AdamW(self.modelo.parameters(), lr=.006)
        for _ in range(75):
            opt.zero_grad(set_to_none=True)
            self.modelo.perda(x, y).backward()
            torch.nn.utils.clip_grad_norm_(self.modelo.parameters(), 1., error_if_nonfinite=True)
            opt.step()
        depois = self.modelo.perda(teste, saida).item()
        self.assertLess(depois, .5*antes)
        self.assertFalse(torch.equal(w, self.modelo.emb.weight))
        self.assertEqual(self.modelo(teste)[:, -1].argmax(-1).tolist(), [81, 82])

    def test_expansao_ff_preserva_funcao_e_altera_pesos_depois_do_gradiente(self):
        ids = torch.tensor([[1, 6, 87, 120], [1, 6, 9, 240]])
        novo = expandir_ff(self.modelo, 48, 23)
        torch.testing.assert_close(self.modelo(ids), novo(ids), atol=2e-6, rtol=1e-5)
        self.assertGreater(sum(p.numel() for p in novo.parameters()), sum(p.numel() for p in self.modelo.parameters()))
        pesos = novo.blocks[0].up.weight.detach().clone()
        opt = torch.optim.AdamW(novo.parameters(), lr=.002)
        novo.perda(ids, torch.tensor([[6, 87, 120, 2], [6, 9, 240, 2]])).backward()
        opt.step()
        self.assertFalse(torch.equal(pesos, novo.blocks[0].up.weight))

    def test_paridade_tokenizador_e_dois_formatos_de_inferencia(self):
        entradas = [
            "Oi! Você tá aí?  20\ttrajetórias", "açúcar ß Nǐ 👩🏽‍🔬\n tás",
            "<ayni> <usuario>\n", "ctrl+x;\r\n Python 3.14…", "cafe\u0301\u202fÚNICO",
        ]
        bpe = treinar([*entradas, "Olá! Tudo tranquilo?"]*8, self.config.vocab)
        ids = [BOS, USUARIO, *bpe.encode(entradas[0]).ids[:16], AYNI]
        self.assertTrue(all(i >= 6 for i in bpe.encode(entradas[2]).ids))
        self.assertEqual(bpe.decode(bpe.encode(entradas[2]).ids), entradas[2])
        alvo = self.modelo(torch.tensor([ids]))[0].detach().tolist()
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp)
            exportar_pesos(self.modelo, pasta/"fp32.bin", "fp32")
            exportar_pesos(self.modelo, pasta/"int8.bin", "int8")
            aplicar_quantizacao(self.modelo)
            quantizado = self.modelo(torch.tensor([ids]))[0].detach().tolist()
            salvar_json(pasta/"fixture.json", {
                "config": vars(self.config), "tokenizador": exportar(bpe), "prompt": ids,
                "amostras": [{"texto": a, "ids": bpe.encode(a).ids} for a in entradas],
                "fp32": alvo, "int8": quantizado,
            })
            subprocess.run(["node", "training/tests/paridade.mjs", tmp], cwd=RAIZ, check=True)


if __name__ == "__main__":
    unittest.main()
