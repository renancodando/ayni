/** @author RNCWEB — Renan Pereira Fabres | @version 0.9.0 */
import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo,ensinar,ensinarTesteFinal} from "../src/cerebro.js";
import {conversar,ensinarRelacao,deduzir,curiosidade} from "../src/cognicao.js";
import {guardarAfirmacao,compararConceitos,induzir,cadeiaCausal,ativarAssociacoes,restaurarNucleo,resumoNucleo} from "../src/nucleo.js";
const confirmar=(c,t)=>{assert.equal(conversar(c,t).tipo,"proposta");return conversar(c,"Sim")};
test("investigação prioriza tema novo e aceita definição confirmada",()=>{
 const c=cerebroNovo();confirmar(c,"Vamos estudar astronomia");assert.equal(c.nucleo.foco,"astronomia");
 assert.match(conversar(c,"Me faça uma pergunta").texto,/astronomia/);
 confirmar(c,"Astronomia é a ciência dos astros");assert.equal(c.fatos.length,1);
});
test("indução exige dois membros positivos e não aceita contraexemplo registrado",()=>{
 const c=cerebroNovo();ensinarRelacao(c,"sol","isa","estrela");ensinarRelacao(c,"sirius","isa","estrela");
 confirmar(c,"Sol possui luz própria");confirmar(c,"Sirius possui luz própria");
 assert.equal(induzir(c,"estrela")[0].sim.length,2);
 assert.match(conversar(c,"Compare Sol e Sirius").texto,/luz propria/);
 assert.equal(conversar(c,"Formule uma hipótese sobre estrela").tipo,"proposta");
 assert.equal(c.nucleo.afirmacoes.length,2);conversar(c,"Não");assert.equal(c.nucleo.afirmacoes.length,2);
 ensinarRelacao(c,"exemplo","isa","estrela");guardarAfirmacao(c,"exemplo","propriedade","luz propria",false);
 assert.equal(induzir(c,"estrela").length,0);
});
test("cadeia causal indireta não vira afirmação direta e revisão exige autorização",()=>{
 const c=cerebroNovo();confirmar(c,"Calor causa evaporação");confirmar(c,"Evaporação causa umidade");
 assert.equal(cadeiaCausal(c,"calor","umidade").estado,"hipotese");
 assert.match(conversar(c,"Calor causa umidade?").texto,/não demonstra/);
 assert.equal(c.nucleo.afirmacoes.length,2);
 assert.equal(confirmar(c,"Calor não causa evaporação").tipo,"desconhecido");
 assert.equal(cadeiaCausal(c,"calor","evaporacao").estado,"direto");
 confirmar(c,"Corrigir: calor não causa evaporação");assert.equal(cadeiaCausal(c,"calor","evaporacao").estado,"negado");assert.equal(c.nucleo.revisoes.length,1);
});
test("propagação recorrente usa relações reais e conserva massa",()=>{
 const c=cerebroNovo();ensinarRelacao(c,"sol","isa","estrela");ensinarRelacao(c,"estrela","isa","astro");
 const r=ativarAssociacoes(c,["sol"]);assert.equal(r.passos.length,6);assert.ok(r.passos.every(v=>Math.abs(v-1)<1e-9));assert.ok(r.ativos.some(x=>x.tema==="astro"&&x.ativacao>0));
});
test("autoavaliação usa teste reservado sem modificar treino",()=>{
 const c=cerebroNovo();for(const e of [[1,1,2],[2,1,3],[1,3,4]])ensinar(c,"somar",...e);
 ensinarTesteFinal(c,"somar",2,2,4);const antes=JSON.stringify(c.operacoes);
 assert.match(conversar(c,"Faça uma autoavaliação").texto,/1 compatíveis/);assert.equal(JSON.stringify(c.operacoes),antes);
});
test("feedback negativo gera tarefa e não altera fatos",()=>{
 const c=cerebroNovo();confirmar(c,"Sol possui luz própria");conversar(c,"Sol possui luz própria?");
 conversar(c,"Você errou");assert.equal(c.nucleo.afirmacoes.length,1);
 assert.ok(resumoNucleo(c,{curiosidade,deduzir}).plano.some(t=>t.tipo==="feedback"));
});
test("restauração preserva afirmações e descarta proposta",()=>{
 const c=cerebroNovo();confirmar(c,"Calor causa evaporação");conversar(c,"Sol possui luz própria");
 const d=cerebroNovo();restaurarNucleo(JSON.parse(JSON.stringify(c)),d);
 assert.equal(d.nucleo.afirmacoes.length,1);assert.equal(d.nucleo.pendente,null);
});

test("raciocínio hipotético não grava premissas na memória",()=>{
 const c=cerebroNovo();ensinarRelacao(c,"estrela","isa","astro");
 const antes=JSON.stringify(c.cognicao.relacoes);
 const r=conversar(c,"Se X fosse estrela, X seria astro?");
 assert.match(r.texto,/x seria astro/);assert.equal(JSON.stringify(c.cognicao.relacoes),antes);
});
