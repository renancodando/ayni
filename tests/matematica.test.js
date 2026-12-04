import test from "node:test";
import assert from "node:assert/strict";
import {calcular} from "../src/cognition/matematica.js";
import {cerebroNovo,ensinar} from "../src/cerebro.js";
import {criarGenese} from "../src/core/genese.js";

test("motor racional aplica precedência, sinal, porcentagens, raízes e aritmética exata",()=>{
  for(const [expressao,resultado] of [
    ["0,1 + 0,2","0,3"],["1/3+1/6","0,5"],["-(2+3)^2","-25"],
    ["2^3^2","512"],["4^(-1)","0,25"],["1/3","1/3"],["45% de 16","7,2"],
    ["√(9/16)","0,75"],["(3 + 4) × 2²","28"],["sqrt(2)^2","2"],
  ])assert.equal(calcular(expressao).texto,resultado,expressao);
  assert.equal(calcular("sqrt(2)").exato,false);
});

test("parser rejeita sintaxe desconhecida e limita recursos",()=>{
  for(const [expressao,erro] of [
    ["1/0",/zero/],["sqrt(-1)",/negativo/],["0^0",/indefinido/],
    ["2^100",/expoentes/],["(9999999999999999^32)^32",/limite/],
    ["2 + função(1)",/permitidos/],["(".repeat(28)+"2"+")".repeat(28),/aninhados/],
  ])assert.throws(()=>calcular(expressao),erro);
});

test("o chat preserva ensino e detecta conflito entre exemplo ensinado e cálculo",async()=>{
  const c=cerebroNovo(),g=criarGenese();
  const motor={modelo:{id:"teste"},gerar:()=>assert.fail("Cálculo local chamou o modelo")};
  assert.equal((await g.responderHibrido(c,"Quanto é 10% de 30?",{motor})).texto,"O resultado é 3.");
  assert.equal(g.responder(c,"2 + 3 = 7").tipo,"proposta");
  g.responder(c,"Sim");
  const r=await g.responderHibrido(c,"Quanto é 2 + 3?",{motor});
  assert.equal(r.tipo,"contradicao");
  assert.match(r.texto,/dá 5.*estimou 7/);
  assert.equal(c.operacoes.somar.exemplos[0].r,7);

  const outro=cerebroNovo();
  ensinar(outro,"soma",2,3,5);
  const validado=g.responder(outro,"2 + 3");
  assert.ok(validado.detalhes.some(d=>d.includes("Verificação independente")));
});

test("álgebra preserva frações, verifica substituição e trata dependência e incompatibilidade",()=>{
  const g=criarGenese(),c=cerebroNovo();
  const r=g.responder(c,"Resolva o sistema: 2x + y = 7; x - y = 2");
  assert.equal(r.texto,"x = 3 e y = 1.");
  assert.ok(r.detalhes.some(t=>t.includes("Substituição validada")));
  assert.equal(g.responder(c,"Resolva a equação: 3x - 1 = 0").texto,"x = 1/3.");
  assert.match(g.responder(c,"Resolva x + y = 2; 2x + 2y = 4").texto,/infinitas/);
  assert.match(g.responder(c,"Resolva x + y = 2; 2x + 2y = 5").texto,/incompatível/);
  assert.match(g.responder(c,"Resolva x*x = 2").texto,/linear/);
  assert.equal(g.responder(c,"Converta 2,5 kg em g").texto,"2500 g.");
  assert.match(g.responder(c,"Converta 6 kg em m").texto,/incompatíveis/);
  assert.equal(g.responder(c,"Qual é a probabilidade de 3 em 8?").texto,"37,5%.");
});
