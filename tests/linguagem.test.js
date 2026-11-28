/** @author RNCWEB — Renan Pereira Fabres | @version 0.7.0 */
import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo,ensinar,ensinarFato} from "../src/cerebro.js";
import {conversar,curiosidade,deduzir} from "../src/cognicao.js";
import {classificar,resumoLinguagem,restaurarLinguagem} from "../src/linguagem.js";
test("diálogo aprende definições somente mediante confirmação",()=>{
  const c=cerebroNovo();
  assert.equal(conversar(c,"Oi Ayni! Tudo bem?").tipo,"conversa");
  assert.equal(conversar(c,"Você sabe o que é uma estrela?").tipo,"desconhecido");
  assert.equal(conversar(c,"Uma estrela produz luz e calor.").tipo,"proposta");
  assert.equal(c.fatos.length,0);
  assert.equal(conversar(c,"Sim").tipo,"ensino");
  assert.equal(c.fatos.length,1);
  assert.match(conversar(c,"O que é uma estrela?").texto,/luz e calor/);
  assert.ok(!curiosidade(c).some(e=>e.texto==="Você sabe o que é uma estrela?"));
});
test("associação com grafo real e referência por pronome",()=>{
  const c=cerebroNovo();ensinarFato(c,"O que é estrela?","Corpo celeste que produz luz.");
  assert.equal(conversar(c,"O Sol é uma estrela").tipo,"proposta");
  assert.equal(deduzir(c,"sol","estrela").estado,"incerto");
  conversar(c,"Sim");
  const r=conversar(c,"O que é o Sol?");
  assert.match(r.texto,/Corpo celeste/);
  assert.equal(conversar(c,"Ele é uma estrela?").tipo,"deducao");
  assert.match(conversar(c,"Me fale mais sobre isso").texto,/Corpo celeste/);
  assert.match(conversar(c,"Qual o assunto?").texto,/sol/);
});
test("cancelamento, nova mensagem e restauração não confirmam propostas",()=>{
  const c=cerebroNovo();conversar(c,"Gatos são animais");conversar(c,"Não");
  assert.equal(c.cognicao.relacoes.length,0);
  conversar(c,"Gatos são animais");conversar(c,"Oi");conversar(c,"Sim");
  assert.equal(c.cognicao.relacoes.length,0);
  conversar(c,"Gatos são animais");const n=JSON.parse(JSON.stringify(c));restaurarLinguagem(n,n);
  assert.equal(n.linguagem.pendente,null);conversar(n,"Sim");assert.equal(n.cognicao.relacoes.length,0);
});
test("intenção é treinada a partir da frase ensinada e reconstruída após restauração",()=>{
  const c=cerebroNovo(),antes=classificar(c,"salve");
  assert.equal(conversar(c,"quando eu disser salve, entenda como saudação").tipo,"proposta");
  conversar(c,"Sim");const depois=classificar(c,"salve");
  assert.equal(depois.intencao,"saudacao");assert.equal(depois.amostras,antes.amostras+1);
  assert.ok(depois.scores.find(s=>s.intencao==="saudacao").score>antes.scores.find(s=>s.intencao==="saudacao").score);
  const n=JSON.parse(JSON.stringify(c));restaurarLinguagem(n,n);assert.equal(conversar(n,"salve").tipo,"conversa");
  assert.equal(resumoLinguagem(n).amostras,depois.amostras);
});
test("matemática natural depende do ensino e respeita confirmação",()=>{
  const c=cerebroNovo();
  assert.equal(conversar(c,"Quanto é 2 + 3?").tipo,"desconhecido");
  assert.equal(conversar(c,"2 + 3 = 5?").tipo,"desconhecido");
  assert.equal(Object.keys(c.operacoes).length,0);
  assert.equal(conversar(c,"2 + 3 = 5").tipo,"proposta");assert.equal(Object.keys(c.operacoes).length,0);
  conversar(c,"Sim");assert.equal(conversar(c,"Quanto é 2 + 3?").valor,5);
  ensinar(c,"somar",1,1,2);ensinar(c,"somar",2,1,3);
  assert.equal(conversar(c,"Pode somar de 3 e 4?").valor,7);
});
test("correção de definição requer nova confirmação e estilo persiste",()=>{
  const c=cerebroNovo();ensinarFato(c,"O que é astro?","Objeto A.");
  assert.equal(conversar(c,"Na verdade, astro é Objeto B.").tipo,"proposta");
  conversar(c,"Não");assert.equal(c.fatos[0].resposta,"Objeto A.");
  conversar(c,"Na verdade, astro é Objeto B.");conversar(c,"Sim");assert.equal(c.fatos[0].resposta,"Objeto B.");
  conversar(c,"Prefiro respostas curtas");conversar(c,"Sim");
  const n=JSON.parse(JSON.stringify(c));restaurarLinguagem(n,n);assert.equal(n.linguagem.estilo,"breve");
});
