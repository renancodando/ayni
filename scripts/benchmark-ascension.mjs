import {readFile} from "node:fs/promises";
import {arch,availableParallelism,cpus,platform} from "node:os";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {criarGenese} from "../src/core/genese.js";
import {cerebroNovo} from "../src/cerebro.js";
import {vincularRelatos} from "../src/cognition/vinculos.js";
import {criarPonteiro,normalizarTrecho} from "../src/language/ayni-lm/ponteiro.js";
import {hashBytes,lerPesos} from "../src/language/ayni-lm/formato.js";
import {criarTokenizador} from "../src/language/ayni-lm/tokenizador.js";
import {criarInferencia} from "../src/language/ayni-lm/transformer.js";
import {criarSemantica} from "../src/language/ayni-lm/semantica.js";
import {montarPrompt} from "../src/language/ayni-lm/prompt.js";
import {gerar} from "../src/language/ayni-lm/geracao.js";

const [casos,raiz21,raiz20]=process.argv.slice(2);
if(!casos)throw Error("Informe o JSONL reservado e, opcionalmente, as cópias 2.1 e 2.0.");
const bytes=async p=>Uint8Array.from(await readFile(p)).buffer;
const json=async p=>JSON.parse(await readFile(p,"utf8"));
const ler=async (dir,d)=>{
  const b=await bytes(resolve(dir,d.file));
  if(b.byteLength!==d.bytes||await hashBytes(b)!==d.sha256)throw Error("Artefato divergente: "+d.file);
  return b;
};
const carga=await bytes(casos),testes=new TextDecoder().decode(carga).trim().split("\n").map(JSON.parse);
const descritor=await json("models/contexto/manifesto.json");
const ponteiro=criarPonteiro(descritor,await ler("models/contexto",descritor.weights),await json("models/lexemas-contexto.json"));

const inicializar=(novo,turnos)=>{
  const c=novo();
  c.cognicao={relacoes:[],duvidas:[],ultima:null,episodios:turnos.slice().reverse().map(pergunta=>({
    pergunta,resposta:"",tipo:"desconhecido",data:"2026-01-01T00:00:00.000Z",
  }))};
  return c;
};

function medir(propor){
  const grupos={},posicaoDistante={total:0,acertos:0};
  let acertos=0,emitidas=0,errosEmitidos=0;
  const inicio=performance.now(),amostrasFalhas=[],amostrasCertas=[];
  for(const e of testes){
    const texto=propor(e),certo=normalizarTrecho(texto||"")===normalizarTrecho(e.resposta||"");
    const g=grupos[e.grupo]??={total:0,acertos:0,emitidas:0,erradasEmitidas:0};
    g.total++;g.acertos+=Number(certo);g.emitidas+=Number(!!texto);g.erradasEmitidas+=Number(!!texto&&!certo);
    acertos+=Number(certo);emitidas+=Number(!!texto);errosEmitidos+=Number(!!texto&&!certo);
    if(e.turnos.length>=9){posicaoDistante.total++;posicaoDistante.acertos+=Number(certo)}
    const lista=certo?amostrasCertas:amostrasFalhas;
    if(lista.length<8)lista.push({id:e.id,grupo:e.grupo,pergunta:e.pergunta,esperado:e.resposta,resultado:texto});
  }
  return {total:testes.length,acertos,emitidas,errosEmitidos,posicaoDistante,grupos,amostrasCertas,amostrasFalhas,tempoMs:performance.now()-inicio};
}

function testarNucleo(novo,criar){
  const nucleo=criar();
  return medir(e=>{
    const r=nucleo.responder(inicializar(novo,e.turnos),e.pergunta);
    return ["memoria","contexto","deducao"].includes(r.tipo)?r.texto:null;
  });
}
const contexto={
  ponteiro:medir(e=>ponteiro.buscar(e.pergunta,e.turnos).trecho?.texto||null),
  vinculo:medir(e=>vincularRelatos(e.pergunta,e.turnos)?.valor||null),
  "2.2-integracao-verificavel":testarNucleo(cerebroNovo,criarGenese),
};
for(const [k,dir] of [["2.1",raiz21],["2.0",raiz20]]){
  if(!dir)continue;
  const abrir=f=>import(pathToFileURL(resolve(dir,"src",f)).href);
  const [{criarGenese:criar},{cerebroNovo:novo}]=await Promise.all([abrir("core/genese.js"),abrir("cerebro.js")]);
  contexto[k]=testarNucleo(novo,criar);
}

const consultas=[
  {grupo:"relato",entrada:"voltei moído do trampo"},
  {grupo:"relato",entrada:"Tô só o pó depois desse dia"},
  {grupo:"relato",entrada:"Fiquei sem bateria depois de descarregar as caixas."},
  {grupo:"relato",entrada:"Tá difícil manter o olho aberto depois do expediente."},
  {grupo:"criacao",entrada:"Invente um conto sobre uma bicicleta sem freio."},
  {grupo:"criacao",entrada:"Invente uma história sobre uma bússola dourada."},
  {grupo:"criacao",entrada:"Invente um conto sobre um rio que muda de curso."},
  {grupo:"criacao",entrada:"Crie uma história sobre uma canoa esquecida na ilha."},
];
const semP="models/catalogo/leve",semM=await json(semP+"/manifesto.json");
const sem=criarSemantica(semM.semantic,await ler(semP,semM.semantic.weights),criarTokenizador(await json(semP+"/tokenizador.json")));
const linguagem={};
for(const perfil of ["leve","micro"]){
  const dir=resolve("models/catalogo",perfil),m=await json(dir+"/manifesto.json"),t=criarTokenizador(await json(dir+"/tokenizador.json"));
  const i=criarInferencia(m.config,lerPesos(await ler(dir,m.weights),m.config,"int8"));
  const motor={
    analisar:async(_perfil,entrada,registros,{relatos}={})=>({analise:{...sem.buscar(entrada,registros),
      contexto:relatos?.length?ponteiro.buscar(entrada,relatos):null}}),
    gerar:async(_perfil,c,o)=>{
      const p=montarPrompt(t,c,m.config.context,o.maxTokens);
      const r=await gerar(i,t,p.ids,{...o,prefixo:c.prefixo||"",adaptar:c.adaptar});
      return {modelo:m,saida:{...r,turnos:p.turnos,omitidos:p.omitidos}};
    },
  };
  const g=criarGenese(),amostras=[];
  for(const q of consultas){
    const c=cerebroNovo();
    c.ayniLM={versao:1,perfil,geracao:"orientada",tokens:48,temperatura:.5,topK:30,topP:.9};
    const inicio=performance.now(),r=await g.responderNeural(c,q.entrada,{motor});
    amostras.push({...q,saida:r.texto,origem:r.origem||r.tipo,tempoMs:performance.now()-inicio,detalhes:r.detalhes});
  }
  linguagem[perfil]=amostras;
}

console.log(JSON.stringify({versao:"ascension/1",data:new Date().toISOString(),sha256Casos:await hashBytes(carga),
  metodo:"Contexto pontuado por igualdade do trecho após caixa e acentos, ou por abstenção quando não há alvo. Casos de linguagem são amostras públicas para inspeção, sem escore de naturalidade. Nenhuma rede foi consultada.",
  ambiente:{node:process.version,os:platform(),arquitetura:arch(),cpus:availableParallelism(),cpu:cpus()[0].model},
  contexto,linguagem,rssAoFinalBytes:process.memoryUsage().rss},null,2));
