import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {validarManifesto} from "../src/language/ayni-lm/catalogo.js";
import {dimensoesArtefato,hashBytes,lerPesos} from "../src/language/ayni-lm/formato.js";
import {criarInferencia} from "../src/language/ayni-lm/transformer.js";
import {criarTokenizador,TOKENS} from "../src/language/ayni-lm/tokenizador.js";
import {escolherToken,gerar} from "../src/language/ayni-lm/geracao.js";
import {montarPrompt} from "../src/language/ayni-lm/prompt.js";
import {criarSemantica} from "../src/language/ayni-lm/semantica.js";
import {criarGenese} from "../src/core/genese.js";
import {cerebroNovo,ensinarFato} from "../src/cerebro.js";
import {migrarMemoria} from "../src/migration/memoria.js";

const pasta=new URL("../models/catalogo/leve/",import.meta.url);
const json=async k=>JSON.parse(await readFile(new URL(k,pasta),"utf8"));
const bin=async k=>Uint8Array.from(await readFile(new URL(k,pasta))).buffer;
const manifesto=validarManifesto(await json("manifesto.json"),"leve");
const tokenizer=criarTokenizador(await json("tokenizador.json"));

test("catálogo confere contagens, versões e integridade real dos pesos",async()=>{
  const arquiteturas=JSON.parse(await readFile(new URL("../models/arquiteturas.json",import.meta.url),"utf8"));
  assert.deepEqual(Object.fromEntries(Object.entries(arquiteturas).map(([k,c])=>[k,dimensoesArtefato(c,"int8").parametros])),
    {bancada:30880,leve:479904,micro:4196608,core:13767552,advanced:29368832});
  const w=await bin("pesos.bin");
  assert.equal(await hashBytes(w),manifesto.weights.sha256);
  assert.equal(await hashBytes(await bin("tokenizador.json")),manifesto.tokenizer.sha256);
  assert.throws(()=>lerPesos(w.slice(0,-4),manifesto.config,"int8"),/tamanho/);
  assert.throws(()=>validarManifesto({...manifesto,weights:{...manifesto.weights,file:"https://fora.tld/pesos.bin"}},"leve"),/Descritor/);
  assert.throws(()=>validarManifesto({...manifesto,parameters:100},"leve"),/Tensores/);
});

test("byte fallback preserva Unicode, espaços e marcadores de papéis como texto",()=>{
  const entrada="👩🏻‍🌾\n   glicólise\t🌐 0,1; 𐐷   <ayni>\u00a0\ufeff";
  const ids=tokenizer.codificar(entrada);
  assert.equal(tokenizer.decodificar(ids),entrada);
  assert.ok(ids.every(id=>id>TOKENS.CONTEXTO));
  assert.throws(()=>tokenizer.codificar("x".repeat(8193)),/limite/);
  const p=montarPrompt(tokenizer,{entrada:entrada.repeat(100),historico:[{pergunta:"x",resposta:"y"}]},128,24);
  assert.equal(p.ids.length+24,128);
  assert.ok(p.omitidos>0);
  assert.equal(p.ids.at(-1),TOKENS.AYNI);
});

test("amostragem suprime papéis e controla temperatura, top-k, top-p e repetição",()=>{
  const l=Float32Array.from([20,22,0,24,99,87,3,2.9,1]);
  assert.equal(escolherToken(l,new Map(),{temperatura:0}),6);
  assert.equal(escolherToken(l,new Map([[6,1]]),{temperatura:0,penalidade:1.5}),7);
  assert.equal(escolherToken(l,new Map(),{topK:1},()=>.99),6);
  assert.equal(escolherToken(l,new Map(),{topP:.1},()=>.99),6);
});

test("pesos editam o estado causal e geram texto em fluxo; cancelamento encerra a sessão",async()=>{
  const modelo=criarInferencia(manifesto.config,lerPesos(await bin("pesos.bin"),manifesto.config,"int8"));
  const prompt=montarPrompt(tokenizer,{entrada:"Oi, tudo bem por aí nesta tarde?"},manifesto.config.context,32);
  const eventos=[];
  const r=await gerar(modelo,tokenizer,prompt.ids,{maxTokens:32,modo:{temperatura:0},trecho:t=>eventos.push(t),inspecionar:true});
  assert.match(r.texto,/[\p{L}]/u);
  assert.ok(r.uso.tokens>1);
  assert.ok(eventos.length>1&&r.texto===eventos.at(-1).trim());
  assert.equal(r.atencao.length,manifesto.config.layers);
  assert.equal(r.atencao[0].cabecas[0].length,prompt.ids.length);
  const controle=new AbortController();
  await assert.rejects(gerar(modelo,tokenizer,prompt.ids,{maxTokens:32,sinal:controle.signal,trecho:()=>controle.abort()}),{name:"AbortError"});
});

test("encoder próprio produz vetores unitários, nega artefato inválido e retorna candidatos sem alterar fatos",async()=>{
  const desc=manifesto.semantic;
  const bytes=await bin(desc.weights.file);
  assert.equal(await hashBytes(bytes),desc.weights.sha256);
  const encoder=criarSemantica(desc,bytes,tokenizer);
  const v=encoder.representar("Uma estrela vista no céu.");
  assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6);
  const r=encoder.buscar("Uma estrela vista no céu.",[{id:2,texto:"Uma estrela vista no céu."},{id:4,texto:"A estação do trem."}]);
  assert.equal(r.memorias[0].id,2);
  assert.ok(r.intencao.margem>=0);
  assert.throws(()=>criarSemantica(desc,bytes.slice(4),tokenizer),/inválidos/);
});

test("Gênese preserva verificadores, separa pesos próprios de legado e migra origem do texto",async()=>{
  const c=cerebroNovo(),genese=criarGenese(),chamadas=[];
  ensinarFato(c,"O que é maré?","Uma oscilação do nível do mar.");
  const motor={
    async gerar(perfil,ctx){
      chamadas.push({perfil,ctx});
      return {modelo:manifesto,saida:{texto:"Na primavera as crianças encontraram um pássaro ferido e chamaram ajuda.",turnos:1,uso:{tokens:17,promptTokens:8,porSegundo:24}}};
    },
  };
  const matematica=await genese.responderNeural(c,"Quanto é 1/3 + 1/6?",{motor});
  assert.match(matematica.texto,/0,5/);
  assert.equal((await genese.responderNeural(c,"O que é maré?",{motor})).tipo,"memoria");
  assert.equal(chamadas.length,0);
  const r=await genese.responderNeural(c,"Inventa um conto de primavera.",{motor});
  assert.equal(r.origem,"ayni-lm");
  assert.equal(chamadas[0].perfil,"leve");
  assert.equal(c.fatos.length,1);
  assert.equal(migrarMemoria(c).cognicao.episodios[0].origem,"ayni-lm");
});

test("pedido de criação com conectivo e não vira ensinamento e respeita a interrupção",async()=>{
  const c=cerebroNovo(),genese=criarGenese(),controle=new AbortController();
  const antes=structuredClone(c);
  const texto="Escreva um conto sobre o vento e um barco.";
  let iniciada=false;
  await assert.rejects(genese.responderNeural(c,texto,{
    sinal:controle.signal,
    iniciarGeracao:()=>{iniciada=true;controle.abort()},
    motor:{gerar:async()=>{assert.fail("Geração chamada após interrupção")}},
  }),{name:"AbortError"});
  assert.equal(iniciada,true);
  assert.deepEqual(c,antes);
  assert.equal(genese.responder(c,"Um conto é uma narrativa.").tipo,"proposta");
});
