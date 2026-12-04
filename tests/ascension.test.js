import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {cerebroNovo,ensinarFato} from "../src/cerebro.js";
import {vincularRelatos} from "../src/cognition/vinculos.js";
import {criarGenese} from "../src/core/genese.js";
import {avaliarAjusteLocal,deltaCompativel,restaurarAjusteLocal} from "../src/language/ayni-lm/ajuste-local.js";
import {criarAdaptador} from "../src/language/ayni-lm/adaptador.js";
import {criarPonteiro} from "../src/language/ayni-lm/ponteiro.js";
import {criarSemantica} from "../src/language/ayni-lm/semantica.js";
import {criarTokenizador} from "../src/language/ayni-lm/tokenizador.js";
import {criarInferencia} from "../src/language/ayni-lm/transformer.js";
import {hashBytes,lerPesos} from "../src/language/ayni-lm/formato.js";
import {migrarMemoria} from "../src/migration/memoria.js";

const raiz=new URL("../models/",import.meta.url);
const json=async n=>JSON.parse(await readFile(new URL(n,raiz),"utf8"));
const buffer=async n=>Uint8Array.from(await readFile(new URL(n,raiz))).buffer;
const pasta="catalogo/leve/";
const manifesto=await json(pasta+"manifesto.json");
const tokenizador=criarTokenizador(await json(pasta+"tokenizador.json"));

test("liga entidades e alterações a relatos anteriores sem criar fatos confirmados",()=>{
  const c=cerebroNovo(),g=criarGenese();
  for(const entrada of ["Meu coelho se chama Âmbar do Sul.","Minha arara se chama Safira.","Mudei de ideia, vou para Vila Velha."]){
    g.responder(c,entrada);
  }
  const nome=g.responder(c,"Qual é o nome do meu coelho?");
  assert.equal(nome.texto,"Âmbar do Sul");
  assert.equal(nome.tipo,"contexto");
  assert.match(nome.detalhes[0],/Meu coelho/);
  assert.equal(g.responder(c,"E a arara?").texto,"Safira");
  assert.equal(g.responder(c,"Pra onde vou viajar?").texto,"Vila Velha");
  assert.equal(c.fatos.length,0);
  assert.equal(migrarMemoria(c).cognicao.episodios[0].origem,"vinculo-contextual");
});

test("negação e condição bloqueiam dados antigos, e respostas inventadas não entram na leitura dos relatos",()=>{
  const p="Qual bebida eu prefiro?";
  assert.equal(vincularRelatos(p,["Prefiro suco.","Não prefiro suco."]),null);
  assert.equal(vincularRelatos(p,["Eu não gosto de chá, mas gosto de guaraná."])?.valor,"guaraná");
  assert.equal(vincularRelatos("O que eu tenho?",["Se eu tivesse um violão, seria legal."]),null);
  assert.equal(vincularRelatos("O que eu tenho?",["Tenho vontade de comprar um violão."]),null);
  assert.equal(vincularRelatos("O que eu comprei?",["Comprei uma vitrola no sábado."])?.valor,"vitrola");
  const c=cerebroNovo(),g=criarGenese();
  g.responder(c,"Vamos falar de música.");
  c.cognicao.episodios[0].resposta="Meu coelho se chama Vento.";
  assert.notEqual(g.responder(c,"Qual é o nome do meu coelho?").texto,"Vento");
});

test("análise neural recebe mensagens fora das regras e preserva verificadores",async()=>{
  const c=cerebroNovo(),g=criarGenese(),eventos=[];
  ensinarFato(c,"O que é uma maré?","Variação periódica da altura da água.");
  const sem=criarSemantica(manifesto.semantic,await buffer(pasta+"semantica.bin"),tokenizador);
  const motor={
    analisar:async (_p,entrada,registros)=>{eventos.push(entrada);return {analise:sem.buscar(entrada,registros)}},
    gerar:async ()=>({saida:{texto:"Olá! Como está o seu dia?",uso:{tokens:7,promptTokens:8,porSegundo:20}},modelo:manifesto}),
  };
  assert.equal((await g.responderNeural(c,"Quanto é 9 + 4?",{motor})).tipo,"calculo");
  assert.equal((await g.responderNeural(c,"O que é uma maré?",{motor})).tipo,"memoria");
  assert.equal(eventos.length,0);
  const cansaco=await g.responderNeural(c,"voltei moído do trampo",{motor});
  assert.deepEqual(eventos,["voltei moído do trampo"]);
  assert.equal(cansaco.origem,"intencao-neural");
  assert.match(cansaco.texto,/trabalho.*sem energia/);
  assert.equal(c.fatos.length,1);
});

test("ponteiro usa pesos treinados e devolve somente trechos literais ou abstenção",async()=>{
  const m=await json("contexto/manifesto.json"),w=await buffer("contexto/pesos.bin"),lex=await json("lexemas-contexto.json");
  assert.equal(await hashBytes(w),m.weights.sha256);
  const modelo=criarPonteiro(m,w,lex);
  const relatos=["Meu gato se chama Nélio.","A bicicleta ficou na oficina."];
  const a=modelo.buscar("Como é o nome do meu gato?",relatos);
  if(a.candidato)assert.ok(relatos[a.candidato.turno].includes(a.candidato.texto));
  assert.ok(a.score>=0&&a.score<=1);
  assert.deepEqual(modelo.buscar("Que nota ele tirou?",[]),{trecho:null,score:1,candidato:null});
  assert.throws(()=>criarPonteiro(m,w.slice(4),lex),/Artefato/);
});

test("ajuste local altera coeficientes sobre pesos reais com validação e retenção",async()=>{
  const modelo={manifesto,tokenizador,inferencia:criarInferencia(manifesto.config,lerPesos(await buffer(pasta+"pesos.bin"),manifesto.config,"int8"))};
  const saida="Azulina foguré.";
  const treino=[{entrada:"Diga a frase do ensaio.",saida},{entrada:"Repita a senha da história fictícia.",saida}];
  const validacao=[{entrada:"Qual foi a fala do ensaio?",saida},{entrada:"Como começa a cena da fábula?",saida}];
  const r=avaliarAjusteLocal(modelo,{treino,validacao,revisao:4});
  assert.ok(r.medidas.alterados>0);
  assert.ok(r.medidas.treino[1]<r.medidas.treino[0]);
  assert.ok(r.medidas.validacao[1]<r.medidas.validacao[0]-.01);
  assert.ok(r.medidas.retencao[1]<=r.medidas.retencao[0]+.025);
  assert.ok(r.delta?.coeficientes.length);
  const estado=restaurarAjusteLocal({versao:1,autorizado:true,ativo:r.delta,ultimo:r.medidas});
  assert.equal(migrarMemoria({...cerebroNovo(),ajusteNeural:estado}).ajusteNeural.ativo.base,manifesto.weights.sha256);
  assert.equal(deltaCompativel(r.delta,{...manifesto,weights:{sha256:"0".repeat(64)}}),null);
  assert.throws(()=>avaliarAjusteLocal(modelo,{treino,validacao:treino,revisao:4}),/perguntas distintas/);
});

test("LoRA experimental aplica uma projeção de baixo posto vinculada aos pesos-base",()=>{
  const rank=8,n=(manifesto.config.dim+manifesto.config.vocab)*rank;
  const m={version:1,format:"AYNILOR1",rank,parameters:n,baseSha256:manifesto.weights.sha256,
    weights:{file:"estilo.bin",bytes:8+n*4,sha256:"1".repeat(64)}};
  const b=new ArrayBuffer(m.weights.bytes);
  new Uint8Array(b).set(new TextEncoder().encode(m.format));
  const valores=new Float32Array(b,8);
  valores[0]=3;valores[manifesto.config.dim*rank]=2;
  const h=new Float32Array(manifesto.config.dim);h[0]=4;
  const l=new Float32Array(manifesto.config.vocab);
  criarAdaptador(m,manifesto,b)()(h,l);
  assert.equal(l[0],24);
  assert.equal(l[1],0);
  assert.throws(()=>criarAdaptador({...m,baseSha256:"0".repeat(64)},manifesto,b),/incompatível/);
});
