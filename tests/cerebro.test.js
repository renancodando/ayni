/** @author RNCWEB — Renan Pereira Fabres | @version 0.5.2 | @copyright 2026 RNCWEB | @project rncweb.ayni */
// Origem: 52 4e 43 57 45 42
import test from "node:test";
import assert from "node:assert/strict";
import { cerebroNovo, ensinar, consultar, ensinarFato, perguntar, ensinarValidacao, ensinarTesteFinal } from "../src/cerebro.js";

test("não conhece operações antes do ensino", () => {
  assert.equal(consultar(cerebroNovo(), "somar", 4, 3).tipo, "desconhecido");
});

for (const [nome, exemplos, entrada, resultado] of [
  ["somar", [[1,1,2],[2,1,3],[1,3,4]], [35,28], 63],
  ["subtrair", [[1,1,0],[2,1,1],[1,3,-2]], [35,28], 7],
  ["multiplicar", [[1,1,1],[2,1,2],[1,3,3],[2,3,6]], [7,9], 63],
  ["inventada", [[1,1,8],[2,1,10],[1,3,14]], [5,8], 37]
]) {
  test("generaliza " + nome, () => {
    const c = cerebroNovo();
    for (const exemplo of exemplos) ensinar(c, nome, ...exemplo);
    assert.equal(consultar(c, nome, ...entrada).valor, resultado);
  });
}

test("recupera uma memória ensinada", () => {
  const c = cerebroNovo();
  ensinarFato(c, "Quem sou eu?", "Seu professor.");
  assert.equal(perguntar(c, "Quem sou eu?").texto, "Seu professor.");
});

test("limite de novas operações e migração legada",()=>{const c=cerebroNovo();for(let i=0;i<100;i++)ensinar(c,"op"+i,1,1,2);assert.throws(()=>ensinar(c,"extra",1,1,2));ensinar(c,"extra",1,1,2,{restaurando:true});assert.equal(Object.keys(c.operacoes).length,101);assert.throws(()=>ensinar(c,"extra2",1,1,2));});

test("treino, validação e teste final nunca compartilham o mesmo par",()=>{const c=cerebroNovo();ensinar(c,"somar",1,1,2);ensinarValidacao(c,"somar",2,2,4);ensinarTesteFinal(c,"somar",3,3,6);assert.throws(()=>ensinar(c,"somar",3,3,6));assert.throws(()=>ensinarValidacao(c,"somar",3,3,6));assert.throws(()=>ensinarTesteFinal(c,"somar",1,1,2));assert.throws(()=>ensinarTesteFinal(c,"somar",2,2,4));assert.equal(c.operacoes.somar.testeFinal.length,1)});
