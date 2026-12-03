import test from "node:test";
import assert from "node:assert/strict";
import {planejar} from "../src/cognition/planejamento.js";
import {transicao,rota,verificarRota,meta} from "../src/world/gridworld.js";
import {rodarExperimento} from "../src/world/experimento.js";
import {validarRegistroGrid,gridCsv} from "../src/experiments/grid-registro.js";
import {migrarMemoria} from "../src/migration/memoria.js";
import {cerebroNovo} from "../src/cerebro.js";

test("transições simulam limites, obstáculos, custo e término",()=>{
  assert.deepEqual(transicao(0,0),{estado:0,recompensa:-3,terminal:false});
  assert.deepEqual(transicao(1,2),{estado:1,recompensa:-3,terminal:false});
  assert.deepEqual(transicao(meta-1,1),{estado:meta,recompensa:20,terminal:true});
  assert.deepEqual(transicao(meta,2),{estado:meta,recompensa:0,terminal:true});
  assert.throws(()=>transicao(0,"length"),/inválida/);
});

test("A* encontra e verifica um plano ótimo e sinaliza bloqueio e cancelamento",()=>{
  const p=rota((e,a)=>transicao(e,a).estado);
  assert.equal(p.custo,11);
  assert.ok(verificarRota(p));
  const passo=p.passos[0];
  passo.para=meta;
  assert.equal(verificarRota(p),false);
  assert.equal(rota(()=>-1).estado,"bloqueado");
  assert.equal(planejar({inicio:1,objetivo:2,sucessores:()=>[],limite:0}).estado,"limite");
  const controle=new AbortController();controle.abort();
  assert.throws(()=>planejar({inicio:1,objetivo:2,sucessores:()=>[],sinal:controle.signal}),{name:"AbortError"});
});

test("Q-learning melhora a política de referência e o preditor mede a cobertura observada",()=>{
  const config={semente:1729,episodios:800};
  const r=rodarExperimento(config);
  assert.deepEqual(r,rodarExperimento(config));
  assert.ok(r.avaliacao.treinada.sucessos>r.avaliacao.aleatoria.sucessos);
  assert.ok(r.avaliacao.treinada.recompensaMedia>r.avaliacao.aleatoria.recompensaMedia);
  assert.ok(r.planos.verificado);
  assert.equal(r.planos.aprendido.custo,r.planos.mapa.custo);
  const inicial=rodarExperimento({...config,episodios:1});
  assert.ok(inicial.previsao.cobertas<inicial.previsao.avaliadas);
  assert.ok(inicial.previsao.acertos<=inicial.previsao.cobertas);
  assert.throws(()=>rodarExperimento({...config,episodios:5001}),/5.000/);
});

test("histórico do experimento é migrável, exportável e exige trilha consistente",()=>{
  const c=cerebroNovo();
  const item={data:"2026-12-03T00:00:00.000Z",duracaoMs:10,resultado:rodarExperimento({semente:99,episodios:400})};
  c.gridWorld=[item];
  assert.deepEqual(migrarMemoria(c).gridWorld,c.gridWorld);
  assert.match(gridCsv(item),/politica,tentativas,sucessos/);
  item.resultado.planos.mapa.passos[0].para=meta;
  assert.throws(()=>validarRegistroGrid(item),/não correspondem/);
});
