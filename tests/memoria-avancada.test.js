/** @author RNCWEB — Renan Pereira Fabres | @version 0.8.0 */
import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo,ensinarFato} from "../src/cerebro.js";
import {conversar,restaurarCognicao,deduzir} from "../src/cognicao.js";
import {restaurarLinguagem,classificar,ensinarIntencao} from "../src/linguagem.js";
import {buscarEpisodios,resumoMemoriaAvancada,restaurarMemoriaAvancada} from "../src/memoria-avancada.js";

test("sinônimo exige confirmação, recupera a definição atual e não cria fato separado",()=>{
  const c=cerebroNovo();ensinarFato(c,"O que é estrela?","Corpo luminoso.");
  assert.equal(conversar(c,"Astro luminoso é sinônimo de estrela").tipo,"proposta");
  conversar(c,"Não");assert.equal(resumoMemoriaAvancada(c).sinonimos.length,0);
  conversar(c,"Astro luminoso é sinônimo de estrela");conversar(c,"Sim");
  assert.equal(conversar(c,"O que é astro luminoso?").texto,"Corpo luminoso.");
  assert.equal(c.fatos.length,1);
  conversar(c,"Na verdade, estrela é um corpo celeste luminoso.");conversar(c,"Sim");
  assert.match(conversar(c,"O que é astro luminoso?").texto,/corpo celeste luminoso/);
  assert.match(conversar(c,"O que mudou sobre estrela?").texto,/Corpo luminoso/);
});
test("arquivo registra a explicação confirmada e restaura a memória sem propostas",()=>{
  const c=cerebroNovo();
  conversar(c,"O que é uma estrela?");conversar(c,"Uma estrela produz luz e calor.");conversar(c,"Sim");
  assert.ok(buscarEpisodios(c,"estrela").some(e=>e.pergunta.includes("produz luz")));
  assert.match(conversar(c,"O que conversamos sobre estrela?").texto,/registro/);
  conversar(c,"Astro luminoso é sinônimo de estrela");
  const origem=JSON.parse(JSON.stringify(c)),n=cerebroNovo();n.fatos=origem.fatos;
  restaurarCognicao(origem,n);restaurarLinguagem(origem,n);restaurarMemoriaAvancada(origem,n);
  assert.equal(n.memoriaAvancada.pendente,null);assert.equal(n.memoriaAvancada.sinonimos.length,0);
  assert.ok(buscarEpisodios(n,"estrela").length>0);
});
test("pergunta sobre hipótese não cria relação sem confirmação",()=>{
  const c=cerebroNovo();ensinarFato(c,"O que é alfa?","A.");ensinarFato(c,"O que é beta?","B.");
  assert.equal(conversar(c,"Será que alfa é beta?").tipo,"proposta");
  assert.equal(deduzir(c,"alfa","beta").estado,"incerto");
  conversar(c,"Sim");assert.equal(deduzir(c,"alfa","beta").estado,"sim");
});
test("mudança de assunto não se torna definição de outro conceito",()=>{
  const c=cerebroNovo();conversar(c,"O que é estrela?");
  conversar(c,"O Sol é uma estrela");conversar(c,"Sim");
  assert.equal(c.fatos.length,0);assert.equal(deduzir(c,"sol","estrela").estado,"sim");
});
test("repetição de intenções preserva exemplos anteriores reconhecidos",()=>{
  const c=cerebroNovo();ensinarIntencao(c,"salve","saudacao");ensinarIntencao(c,"muito grato","agradecimento");
  assert.equal(classificar(c,"salve").intencao,"saudacao");
  assert.equal(classificar(c,"muito grato").intencao,"agradecimento");
});
