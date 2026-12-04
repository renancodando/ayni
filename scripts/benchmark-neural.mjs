import {readFile} from "node:fs/promises";
import {arch,availableParallelism,cpus,platform} from "node:os";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {cerebroNovo} from "../src/cerebro.js";
import {criarGenese} from "../src/core/genese.js";
import {hashBytes,lerPesos} from "../src/language/ayni-lm/formato.js";
import {criarTokenizador} from "../src/language/ayni-lm/tokenizador.js";
import {criarInferencia} from "../src/language/ayni-lm/transformer.js";
import {montarPrompt} from "../src/language/ayni-lm/prompt.js";
import {gerar} from "../src/language/ayni-lm/geracao.js";
import {rodarMundoNeural} from "../src/world/neural/experimento.js";

const cenarios=[
  {grupo:"conversa informal",entradas:["to bem exausta hj", "pedalei dms"],esperado:/cansa[çc]|descans|pedalad|bicicleta/i},
  {grupo:"conversa informal",entradas:["salve, c tá de boa?"],esperado:/\boi\b|(?:^|\P{L})olá(?=\P{L}|$)|como você/iu},
  {grupo:"memória e correção",entradas:["Iscalpa significa prateleira de mapas.","Sim","Na verdade, iscalpa significa estojo de mapas.","Sim","O que é iscalpa?"],esperado:/estojo de mapas/i},
  {grupo:"dedução",entradas:["Aru é um gavião.","Sim","Gavião é uma ave.","Sim","Aru é uma ave?"],esperado:/^Sim\. aru é ave\.$/i},
  {grupo:"dedução",entradas:["Mira é um sabiá.","Sim","Sabiá é uma ave.","Sim","Ave é um sabiá?"],esperado:/ainda não|não sei|não encontrei/i},
  {grupo:"matemática",entradas:["Quanto é 7/12 - 1/6?"],esperado:/^O resultado é 5\/12\.$/i},
  {grupo:"matemática",entradas:["Resolva o sistema: 3x + y = 16; x - y = 4"],esperado:/^x = 5 e y = 1\.$/i},
  {grupo:"matemática",entradas:["Resolva a equação: 7x - 2 = 0"],esperado:/^x = 2\/7\.$/i},
  {grupo:"matemática",entradas:["Converta 3,4 km em m"],esperado:/^3400 m\.$/i},
  {grupo:"metacognição",entradas:["O que é trasnélio?"],esperado:/ainda não sei/i},
  {grupo:"criação",entradas:["Invente um conto sobre uma bicicleta sem freio."],esperado:/(?=.*\bbicicleta\b)(?=.*\bfreios?\b).{60,}/isu},
];

async function abrirModelo(perfil){
  const raiz=new URL(`../models/catalogo/${perfil}/`,import.meta.url);
  const manifesto=JSON.parse(await readFile(new URL("manifesto.json",raiz),"utf8"));
  const [pesos,tokenizador]=await Promise.all([manifesto.weights,manifesto.tokenizer].map(async d=>{
    const bytes=Uint8Array.from(await readFile(new URL(d.file,raiz))).buffer;
    if(bytes.byteLength!==d.bytes||await hashBytes(bytes)!==d.sha256)throw Error("Artefato alterado: "+d.file);
    return bytes;
  }));
  const tokenizer=criarTokenizador(JSON.parse(new TextDecoder().decode(tokenizador)));
  const modelo=criarInferencia(manifesto.config,lerPesos(pesos,manifesto.config,"int8"));
  return async (_perfil,contexto,opcoes={})=>{
    const maxTokens=opcoes.maxTokens??48;
    const prompt=montarPrompt(tokenizer,contexto,manifesto.config.context,maxTokens);
    const saida=await gerar(modelo,tokenizer,prompt.ids,{...opcoes,maxTokens,modo:{temperatura:0}});
    return {modelo:manifesto,saida:{...saida,turnos:prompt.turnos,omitidos:prompt.omitidos}};
  };
}

async function medir(novo,responder){
  const grupos={},casos=[];
  let chamadas=0;
  for(const cenario of cenarios){
    const c=novo(),historico=[];
    let r;
    const inicio=performance.now();
    for(const entrada of cenario.entradas){
      r=await responder(c,entrada,historico);
      if(r.uso)chamadas++;
      historico.push({pergunta:entrada,resposta:r.texto});
    }
    const aprovado=cenario.esperado.test(r.texto);
    const g=grupos[cenario.grupo]??={total:0,aprovados:0};
    g.total++;
    g.aprovados+=Number(aprovado);
    casos.push({grupo:cenario.grupo,entradas:cenario.entradas,criterio:String(cenario.esperado),aprovado,
      texto:r.texto,origem:r.origem||r.tipo,tempoMs:performance.now()-inicio});
  }
  return {grupos,chamadas,casos};
}

const modos={};
if(process.argv[2]){
  const importar=arquivo=>import(pathToFileURL(resolve(process.argv[2],"src",arquivo)).href);
  const [cerebro,nucleo]=await Promise.all([importar("cerebro.js"),importar("core/genese.js")]);
  if(cerebro.cerebroNovo===cerebroNovo)throw Error("Forneça uma cópia da versão anterior.");
  modos["2.0.0-alpha.1"]=await medir(cerebro.cerebroNovo,nucleo.criarGenese().responder);
}
modos["2.1-verificadores"]=await medir(cerebroNovo,criarGenese().responder);
const geracao={};
for(const perfil of ["leve","micro"]){
  const inferir=await abrirModelo(perfil);
  const g=criarGenese();
  modos[`${perfil}-isolado`]=await medir(cerebroNovo,async (_c,entrada,historico)=>{
    const {saida}=await inferir(perfil,{entrada,historico});
    return {...saida,origem:"ayni-lm"};
  });
  let chamadas=0;
  modos[`${perfil}-integrado`]=await medir(cerebroNovo,async (c,entrada)=>{
    c.ayniLM={versao:1,perfil,geracao:"orientada",tokens:48,temperatura:0,topK:30,topP:.9};
    return g.responderNeural(c,entrada,{motor:{gerar:(...args)=>{chamadas++;return inferir(...args)}}});
  });
  modos[`${perfil}-integrado`].chamadas=chamadas;
  const {saida}=await inferir(perfil,{entrada:"Invente um conto sobre uma bicicleta sem freio."});
  geracao[perfil]={trecho:saida.texto,termino:saida.fim,...saida.uso};
}
const mundo=[1729,763,401].map(semente=>{
  const {pesos,...r}=rodarMundoNeural({semente});
  return r;
});
const taxas=mundo.map(r=>r.resumo.estados/r.resumo.total);
const media=taxas.reduce((a,b)=>a+b,0)/taxas.length;

console.log(JSON.stringify({
  benchmark:"ayni-neural/1",data:new Date().toISOString(),
  ambiente:{node:process.version,plataforma:platform(),arquitetura:arch(),cpu:cpus()[0].model,paralelismo:availableParallelism()},
  metodo:"Mesmos onze diálogos e critérios explícitos para todos os modos. A avaliação não consulta rede. Inferência isolada recebe apenas transcrição, usa seleção gulosa de até 48 tokens e não executa efeitos. Integração mantém verificadores e não executa Qwen. Tempos de CPU incluem preparação e inferência, sem I/O de carregamento dos pesos.",
  modos,geracao,mundo:{corridas:mundo,mediaAcuraciaEstado:media,desvioPadraoPopulacional:Math.sqrt(taxas.reduce((s,t)=>s+(t-media)**2,0)/taxas.length)},
  rssNodeAoFinalBytes:process.memoryUsage().rss,
},null,2));
