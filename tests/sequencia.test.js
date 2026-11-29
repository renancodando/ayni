/** @author RNCWEB — Renan Pereira Fabres | @version 1.0.0 */
import test from "node:test";
import assert from "node:assert/strict";
import {criarSequencia,vocabulario,treinarEpoca,avaliarSequencia,gerarSequencia,gradienteSequencia,validarSequencia} from "../src/sequencia.js";
import {ensinarDialogo,treinarCandidato,aceitarTreino,gerarDialogo,restaurarDialogo} from "../src/dialogo-neural.js";
import {cerebroNovo} from "../src/cerebro.js";
import {conversar} from "../src/cognicao.js";
const exemplos=[{entrada:"oi",saida:"olá"},{entrada:"tchau",saida:"até logo"},{entrada:"bom dia",saida:"olá"}];
test("BPTT e atenção: gradientes analíticos coincidem com diferenças finitas",()=>{
 const e={entrada:"oi amigo",saida:"olá"},m=criarSequencia(vocabulario([e])),g=gradienteSequencia(m,e.entrada,e.saida);
 for(const [k,i] of [["emb",36],["uz",2],["wn",29],["out",72],["bz",4]]){
  const old=m.p[k][i],eps=1e-5;m.p[k][i]=old+eps;const a=avaliarSequencia(m,[e]);m.p[k][i]=old-eps;const b=avaliarSequencia(m,[e]);m.p[k][i]=old;
  assert.ok(Math.abs(g.g[k][i]-(a.perda-b.perda)*a.tokens/(2*eps))<1e-6);
 }
});
test("GRU aprende a gerar respostas distintas token a token",()=>{
 const m=criarSequencia(vocabulario(exemplos)),antes=avaliarSequencia(m,exemplos).perda;
 for(let i=0;i<60;i++)treinarEpoca(m,exemplos);
 assert.ok(avaliarSequencia(m,exemplos).perda<antes*.2);
 assert.equal(gerarSequencia(m,"oi").texto,"Olá");assert.equal(gerarSequencia(m,"tchau").texto,"Até logo");
 assert.ok(gerarSequencia(m,"bom dia").trilha.every(t=>Math.abs(t.atencao.reduce((a,b)=>a+b,0)-1)<1e-9));
 assert.ok(validarSequencia(m));
});
test("exemplos reservados são separados e revisão invalida candidato antigo",()=>{
 const c=cerebroNovo();for(const e of exemplos)ensinarDialogo(c,e.entrada,e.saida);
 assert.throws(()=>ensinarDialogo(c,"oi","olá","validacao"));
 const r=treinarCandidato(c.conversaNeural,3);ensinarDialogo(c,"boa tarde","olá");
 assert.throws(()=>aceitarTreino(c,r));
});
test("diálogo ensinado exige confirmação e é recuperado como memória",()=>{
 const c=cerebroNovo();assert.equal(conversar(c,'Quando eu disser "só testando", responda "funcionou"').tipo,"proposta");
 conversar(c,"Não");assert.equal(c.conversaNeural.treino.length,0);
 conversar(c,'Quando eu disser "só testando", responda "funcionou"');conversar(c,"Sim!");
 assert.equal(c.conversaNeural.treino.length,1);assert.equal(conversar(c,"só testando").texto,"funcionou");
});
test("restauração conserva pesos e descarta propostas pendentes",()=>{
 const c=cerebroNovo();for(const e of exemplos)ensinarDialogo(c,e.entrada,e.saida);
 const r=treinarCandidato(c.conversaNeural,10);aceitarTreino(c,r);
 const n=cerebroNovo();restaurarDialogo(JSON.parse(JSON.stringify(c)),n);
 assert.equal(n.conversaNeural.modelo.epocas,10);
 assert.deepEqual(n.conversaNeural.modelo.p,c.conversaNeural.modelo.p);
 assert.equal(n.conversaNeural.pendente,null);
});
test("geração experimental não salva saída como fato ou treinamento",()=>{
 const c=cerebroNovo();for(const e of exemplos)ensinarDialogo(c,e.entrada,e.saida);
 aceitarTreino(c,treinarCandidato(c.conversaNeural,60));
 const r=conversar(c,"Gerar resposta: tchau");assert.equal(r.tipo,"geracao");assert.match(r.texto,/Até logo/);
 assert.equal(c.fatos.length,0);assert.equal(c.conversaNeural.treino.length,3);
});

test("correção social confirmada personaliza diálogo sem alterar fatos",()=>{
 const c=cerebroNovo();conversar(c,"Oi");
 assert.equal(conversar(c,"Responda assim: Olá, vamos aprender!").tipo,"proposta");
 conversar(c,"Sim");assert.equal(conversar(c,"Oi").texto,"Olá, vamos aprender!");
 assert.equal(c.fatos.length,0);
});
