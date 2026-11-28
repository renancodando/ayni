/** @author RNCWEB — Renan Pereira Fabres | @version 0.5.1 */
import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo,ensinar,ensinarFato,ensinarValidacao} from "../src/cerebro.js";
import {conversar,resolver,ensinarRelacao,deduzir,curiosidade,restaurarCognicao} from "../src/cognicao.js";
test("dedução transitiva, negativa e conflito",()=>{
  const c=cerebroNovo();
  for(const t of ["aprenda: Cachorros são animais","aprenda: Animais são seres vivos","aprenda: Thor é um cachorro"])conversar(c,t);
  assert.equal(resolver(c,"Thor é um ser vivo?").tipo,"deducao");
  assert.equal(deduzir(c,"thor","ser vivo").positivo.length,3);
  assert.equal(deduzir(c,"thor","planta").estado,"incerto");
  ensinarRelacao(c,"animal","nao","planta");
  assert.equal(deduzir(c,"thor","planta").estado,"nao");
  ensinarRelacao(c,"Thor","nao","ser vivo");
  assert.equal(resolver(c,"Thor é um ser vivo?").tipo,"contradicao");
});
test("composição com operações ensinadas, sem execução de código",()=>{
  const c=cerebroNovo();
  for(const [nome,ex] of [["somar",[[1,1,2],[2,1,3],[1,3,4]]],["multiplicar",[[1,1,1],[2,1,2],[1,3,3],[2,3,6]]]])for(const e of ex)ensinar(c,nome,...e);
  assert.equal(resolver(c,"multiplicar(somar(2; 3); 4)").valor,20);
  assert.equal(resolver(c,"somar(2,5; 3)").valor,5.5);
  assert.equal(resolver(c,"desconhecida(2; 3)").tipo,"desconhecido");
  assert.equal(resolver(c,"somar(2; 3); alert(1)").tipo,"desconhecido");
  assert.equal(conversar(c,"quanto é somar de 2 e 3").valor,5);
});
test("curiosidade, restauração e memória textual",()=>{
  const c=cerebroNovo();conversar(c,"O que é gravidade?");
  assert.ok(curiosidade(c).some(q=>q.texto==="O que é gravidade?"));
  ensinarFato(c,"O que é gravidade?","Atração gravitacional.");
  assert.ok(!curiosidade(c).some(q=>q.texto==="O que é gravidade?"));
  assert.equal(conversar(c,"O que é gravidade?").tipo,"memoria");
  ensinarFato(c,"O que é X (conceito)?","Um teste.");
  assert.equal(resolver(c,"O que é X (conceito)?").texto,"Um teste.");
  const novo=cerebroNovo();restaurarCognicao(JSON.parse(JSON.stringify(c)),novo);
  assert.equal(novo.cognicao.episodios.length,2);
  assert.equal(novo.cognicao.ultima.texto,"Atração gravitacional.");
});

test("frases comuns não viram relações e divisão pode ser inferida",()=>{const c=cerebroNovo();conversar(c,"Hoje é um dia lindo");assert.equal(c.cognicao.relacoes.length,0);for(const e of [[1,1,1],[2,1,2],[1,2,.5],[4,2,2],[6,3,2]])ensinar(c,"quociente",...e);assert.equal(resolver(c,"quociente de 8 e 2").valor,4);assert.equal(resolver(c,"quociente de 8 e 0").tipo,"desconhecido")});
test("exemplos reservados não entram no treinamento",()=>{const c=cerebroNovo();ensinar(c,"somar",1,1,2);ensinarValidacao(c,"somar",2,2,4);assert.throws(()=>ensinar(c,"somar",2,2,4));assert.throws(()=>ensinarValidacao(c,"somar",1,1,2))});
