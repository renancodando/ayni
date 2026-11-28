/** @author RNCWEB — Renan Pereira Fabres */
import test from "node:test";
import assert from "node:assert/strict";
import { cerebroNovo } from "../src/cerebro.js";
import { conversar } from "../src/cognicao.js";
import {
  classificar,
  ensinarIntencao,
  instantaneoLinguagem,
} from "../src/linguagem.js";
import { criar, frente, contagem } from "../src/rede.js";
import { mapaExperimento, mapaLinguagem } from "../src/mapa-neural.js";

test("o visor linguístico reflete os pesos treinados e a última passagem do classificador", () => {
  const c = cerebroNovo();
  const inicial = instantaneoLinguagem(c);
  assert.equal(inicial.perdas.length, 65);
  assert.equal(inicial.entradas, null);
  assert.equal(mapaLinguagem(inicial).ligacoes.length, 512);

  const frase = "Oi Ayni!";
  const demonstracao = instantaneoLinguagem(c, frase);
  assert.equal(instantaneoLinguagem(c).vocabulario.length, 0);
  assert.equal(instantaneoLinguagem(c).entradas, null);
  conversar(c, frase);
  const dados = instantaneoLinguagem(c);
  assert.deepEqual(dados.entradas, demonstracao.entradas);
  assert.deepEqual(dados.pontuacoes, demonstracao.pontuacoes);
  const mapa = mapaLinguagem(dados);
  const scores = classificar(c, frase).scores;
  for (const [j, chave] of dados.classes.entries()) {
    assert.equal(
      mapa.camadas[1][j].valor,
      scores.find((x) => x.intencao === chave).score,
    );
    for (const elo of mapa.ligacoes.filter(
      (e) => e.destino === dados.entradas.length + j,
    )) {
      assert.equal(elo.peso, dados.pesos[j][elo.origem]);
      assert.equal(elo.sinal, Math.abs(elo.peso * dados.entradas[elo.origem]));
    }
  }

  conversar(c, "Você sabe o que é uma estrela?");
  assert.equal(instantaneoLinguagem(c).entradas, null);
  ensinarIntencao(c, "salve", "saudacao");
  assert.notDeepEqual(instantaneoLinguagem(c).perdas, inicial.perdas);
});

test("as sinapses do visor LIF respeitam a máscara e usam os passos do neurônio de origem", () => {
  const exemplos = [
    { a: 1, b: 1, r: 2 },
    { a: 1, b: -1, r: 0 },
  ];
  const m = criar("snn", exemplos);
  m.camadas[1].ativa = [m.camadas[1].w[0].map((_, i) => i !== 0)];
  const f = frente(m, 1, -1);
  const mapa = mapaExperimento(m, f);
  const { unidades, conexoes } = contagem(m);
  assert.equal(mapa.camadas.flat().length, unidades);
  assert.equal(mapa.ligacoes.length, conexoes);
  assert.ok(!mapa.ligacoes.some((e) => e.origem === 4 && e.destino === 16));
  for (const elo of mapa.ligacoes) {
    const esperados = f.raster.flatMap((passo, t) =>
      passo[elo.origem] ? [t] : [],
    );
    assert.deepEqual(elo.passos, esperados);
  }
});
