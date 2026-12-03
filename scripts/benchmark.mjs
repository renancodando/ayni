import {availableParallelism,arch,platform} from "node:os";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {criarGenese} from "../src/core/genese.js";
import {rodarExperimento} from "../src/world/experimento.js";
import {sintetizar,executarHabilidade} from "../src/skills/sintese.js";

const criterios=[
  {grupo:"informal",entradas:["oi, c tá bem?"],aprovar:r=>/como você está/i.test(r.texto)},
  {grupo:"informal",entradas:["tô muito cansada hj","estudei dms"],aprovar:r=>/foi o estudo/i.test(r.texto)},
  {grupo:"informal",entradas:["eai"],aprovar:r=>r.tipo==="conversa"},
  {grupo:"dedução",entradas:["Pinguim é uma ave","Sim","Ave é um vertebrado","Sim","Pinguim é um vertebrado?"],aprovar:r=>r.tipo==="deducao"&&/^Sim/.test(r.texto)},
  {grupo:"memória",entradas:["Prumo significa instrumento de alinhamento vertical","Sim","O que é prumo?"],aprovar:r=>r.tipo==="memoria"&&r.texto.includes("alinhamento vertical")},
  {grupo:"matemática",entradas:["Quanto é (9 - 2) × 3?"],aprovar:r=>r.tipo==="calculo"&&r.texto.includes("21")},
  {grupo:"matemática",entradas:["Quanto é 0,4 + 0,2?"],aprovar:r=>r.tipo==="calculo"&&r.texto.includes("0,6")},
  {grupo:"lacuna",entradas:["O que é fertonoma?"],aprovar:r=>r.tipo==="desconhecido"},
];
function percentil(valores,q){
  const ordem=valores.slice().sort((a,b)=>a-b);
  return ordem[Math.ceil(ordem.length*q)-1];
}
async function avaliarConversa(raiz,alpha){
  const importar=p=>import(pathToFileURL(resolve(raiz,p)).href);
  const {cerebroNovo}=await importar("src/cerebro.js");
  const {conversar}=await importar("src/cognicao.js");
  const conversarModo=alpha?criarGenese().responder:conversar;
  const qualidade={},duracoes=[];
  for(let repeticao=0;repeticao<4;repeticao++){
    for(const cenario of criterios){
      const c=cerebroNovo();
      let r;
      for(const entrada of cenario.entradas){
        const inicio=performance.now();
        r=conversarModo(c,entrada);
        if(repeticao>0)duracoes.push(performance.now()-inicio);
      }
      if(repeticao===0){
        const grupo=qualidade[cenario.grupo]??={aprovados:0,total:0};
        grupo.total++;
        if(cenario.aprovar(r))grupo.aprovados++;
      }
    }
  }
  return {qualidade,duracaoMotorMs:{amostras:duracoes.length,mediana:percentil(duracoes,.5),p95:percentil(duracoes,.95)}};
}

const alpha=await avaliarConversa(".",true);
const baseline=process.argv[2]?await avaliarConversa(process.argv[2],false):null;
const inicio=performance.now();
const mundo=rodarExperimento({semente:8161,episodios:600});
const duracaoGridMs=performance.now()-inicio;
const exemplos={
  treino:[{entrada:[2,9,7],saida:7},{entrada:[-2,7],saida:9},{entrada:[5,5,2,4],saida:3}],
  validacao:[{entrada:[10,1,4],saida:9},{entrada:[0,-5,2],saida:7}],
  teste:[{entrada:[-8,-3,-11],saida:8},{entrada:[18,13,6,27],saida:21}],
};
const inicioSintese=performance.now(),habilidade=sintetizar(exemplos),duracaoSinteseMs=performance.now()-inicioSintese;
console.log(JSON.stringify({
  benchmark:"ayni-cognitivo/0.1",
  ambiente:{node:process.version,plataforma:platform(),arquitetura:arch(),paralelismo:availableParallelism()},
  metodologia:"Uma aprovação por cenário. Tempos decorridos no motor em três repetições após a primeira passagem, incluindo cérebros novos, sem navegador, atualização de DOM ou I/O.",
  alpha,baseline,
  gridWorld:{semente:8161,episodios:600,duracaoMs:duracaoGridMs,avaliacao:mundo.avaliacao,
    previsao:mundo.previsao,planoVerificado:mundo.planos.verificado,passos:mundo.planos.aprendido.custo},
  rssNodeBytes:process.memoryUsage().rss,
  habilidade:{...habilidade,duracaoMs:duracaoSinteseMs,
    entradaExtra:habilidade.estado==="aprovado"?executarHabilidade(habilidade.procedimento,[7,8,100,2]):null},
},null,2));
