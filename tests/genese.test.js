import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo} from "../src/cerebro.js";
import {criarGenese} from "../src/core/genese.js";

test("o núcleo chama somente os estágios necessários e registra eventos medidos",()=>{
  const c=cerebroNovo(),g=criarGenese(),etapas=[];
  const parar=g.ouvir("modulo",e=>etapas.push(e));
  const r=g.responder(c,"Oi Ayni!");
  parar();
  assert.equal(r.tipo,"conversa");
  assert.ok(etapas.some(e=>e.modulo==="linguagem própria"));
  assert.ok(!etapas.some(e=>e.modulo==="raciocínio e consulta"));
  assert.ok(etapas.every(e=>e.duracaoMs>=0&&e.versao===1&&!JSON.stringify(e).includes("Oi Ayni")));
  assert.deepEqual(r.execucao.etapas,etapas);
  assert.equal(c.cognicao.episodios.length,1);
});

test("entradas inválidas e ciclos cancelados antes da execução preservam o estado",()=>{
  const c=cerebroNovo(),g=criarGenese(),anterior=structuredClone(c);
  const controle=new AbortController();
  controle.abort();
  assert.throws(()=>g.responder(c,"Oi",{sinal:controle.signal}),{name:"AbortError"});
  assert.throws(()=>g.responder(c,"a".repeat(2401)),/2400 caracteres/);
  assert.deepEqual(c,anterior);
});
