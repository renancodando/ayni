import assert from "node:assert/strict";
import test from "node:test";
import {criarMapa} from "../src/world/neural/mapa.js";
import {rodarMundoNeural} from "../src/world/neural/experimento.js";
import {restaurarMundosNeurais} from "../src/world/neural/registro.js";

test("gerador de mapas separa observação e dinâmica e varia meta e obstáculos",()=>{
  const a=criarMapa({semente:220}),b=criarMapa({semente:226});
  const ma=e=>e.percorriveis.map(v=>e.observar(v).join(""));
  assert.notDeepEqual(ma(a),ma(b));
  assert.deepEqual(ma(a),ma(criarMapa({semente:220})));
  assert.equal(a.transicao(0,0).estado,0);
  assert.equal(a.transicao(0,0).recompensa,-3);
  assert.ok(a.percorriveis.length>0);
  assert.equal(a.observar(0).length,12);
  assert.throws(()=>a.transicao(0,10),/inválida/);
});

test("o preditor altera pesos e verifica trajetos em mapas inéditos",()=>{
  const r=rodarMundoNeural({semente:1729,epocas:12});
  const repetido=rodarMundoNeural({semente:1729,epocas:12});
  assert.deepEqual(r.pesos,repetido.pesos);
  assert.deepEqual(r.resultados,repetido.resultados);
  assert.equal(r.parametrosAlterados,508);
  assert.ok(r.curva.at(-1).validacao<r.perdaInicial);
  assert.equal(new Set([...r.treino,...r.validacao,...r.teste]).size,24);
  assert.ok(r.resumo.estados>r.resumo.baseline);
  assert.ok(r.resumo.planos>=6);
  const item={data:"2026-12-04T00:00:00.000Z",resultado:r};
  assert.deepEqual(restaurarMundosNeurais([item]),[item]);
  r.pesos.w1[0]=Infinity;
  assert.throws(()=>restaurarMundosNeurais([item]),/inválido/);
});

test("investigação retoma a fila após checkpoint sem repetir sementes concluídas",async()=>{
  const {novoPlanoMundo,registrarEnsaio,restaurarPlanoMundo,avaliarHipoteseMundo}=await import("../src/world/neural/investigacao.js");
  let p=novoPlanoMundo(33);
  assert.equal(p.estado,"pausado");
  p.estado="executando";
  assert.throws(()=>registrarEnsaio(p,rodarMundoNeural({semente:34})),/autorizado/);
  p=registrarEnsaio(p,rodarMundoNeural({semente:p.ordem[0]}));
  p=restaurarPlanoMundo(p);
  assert.equal(p.estado,"pausado");
  assert.equal(p.resultados.length,1);
  p.estado="executando";
  for(const s of p.ordem.slice(1))p=registrarEnsaio(p,rodarMundoNeural({semente:s}));
  assert.equal(p.estado,"concluido");
  assert.equal(avaliarHipoteseMundo(p).passou,true);
});
