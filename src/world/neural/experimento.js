import {planejar} from "../../cognition/planejamento.js";
import {aleatorioComSemente} from "../../language/ayni-lm/geracao.js";
import {criarMapa,movimentos,recompensas} from "./mapa.js";
import {atributos,criarPreditor,passoGradiente,prever,PARAMETROS_TRANSICAO} from "./transicao.js";

const treino=Array.from({length:12},(_,i)=>200+i);
const validacao=[310,311,312,313];
const teste=[477,481,487,491,499,503,509,521];
const movimento=[0,1,2,3];

function observarTransicoes(mapa){
  return mapa.percorriveis.flatMap(estado=>movimento.map(acao=>({
    estado,acao,x:atributos(mapa.observar(estado),acao),y:mapa.transicao(estado,acao),
  })));
}

function resultadoPrevisto(mapa,e,a,classe){
  const para=mapa.adjacente(e,a);
  return {estado:classe&&para>=0?para:e,recompensa:recompensas[classe],terminal:classe===3&&para>=0};
}

function medir(m,mapa,dados){
  let nll=0,brier=0,acertos=0,estados=0,baseline=0,recompensa=0,termino=0;
  for(const d of dados){
    const {classe,p}=prever(m,d.x),y=d.y;
    nll-=Math.log(Math.max(1e-12,p[y.classe]));
    brier+=p.reduce((s,v,i)=>s+(v-Number(i===y.classe))**2,0);
    acertos+=Number(classe===y.classe);
    const prev=resultadoPrevisto(mapa,d.estado,d.acao,classe);
    const cego=resultadoPrevisto(mapa,d.estado,d.acao,1);
    estados+=Number(prev.estado===y.estado);
    baseline+=Number(cego.estado===y.estado);
    recompensa+=Math.abs(prev.recompensa-y.recompensa);
    termino+=Number(prev.terminal===y.terminal);
  }
  const total=dados.length;
  return {total,acertos,estados,baseline,termino,nll:nll/total,brier:brier/total,erroRecompensa:recompensa/total};
}

function planoNeural(map,m){
  return planejar({
    inicio:0,objetivo:map.meta,limite:map.lado**2,
    heuristica:map.distancia,
    sucessores:e=>movimento.flatMap(a=>{
      const classe=prever(m,atributos(map.observar(e),a)).classe;
      const r=resultadoPrevisto(map,e,a,classe);
      return r.estado!==e?[{para:r.estado,acao:movimentos[a],custo:1}]:[];
    }),
  });
}

function conferir(mapa,plano){
  if(plano.estado!=="encontrado")return {confirmado:false,passos:0,erroPasso:null};
  let e=0,recompensa=0;
  for(const [i,p] of plano.passos.entries()){
    const real=mapa.transicao(e,movimentos.indexOf(p.acao));
    if(real.estado!==p.para)return {confirmado:false,passos:i,erroPasso:i+1};
    e=real.estado;
    recompensa+=real.recompensa;
  }
  return {confirmado:e===mapa.meta,passos:plano.passos.length,recompensa,erroPasso:null};
}

function politica(mapa,modo,seed){
  const rng=aleatorioComSemente(seed),vistos=new Map();
  let estado=0,total=0;
  for(let passo=1;passo<=80;passo++){
    let a=Math.floor(rng()*4);
    if(modo==="heuristica"){
      const o=mapa.observar(estado);
      const candidatos=movimento.filter(k=>!o[k]).map(k=>{
        const e=mapa.adjacente(estado,k);
        const distancia=mapa.distancia(e);
        return {k,valor:distancia+4*(vistos.get(e)||0)+rng()*.01};
      });
      candidatos.sort((x,y)=>x.valor-y.valor);
      a=candidatos[0]?.k??a;
    }
    const r=mapa.transicao(estado,a);
    total+=r.recompensa;
    estado=r.estado;
    vistos.set(estado,(vistos.get(estado)||0)+1);
    if(r.terminal)return {sucesso:true,passos:passo,recompensa:total};
  }
  return {sucesso:false,passos:80,recompensa:total};
}

export function rodarMundoNeural({semente=1729,epocas=12}={}){
  if(!Number.isInteger(semente)||semente<0||semente>0xffffffff||
      !Number.isInteger(epocas)||epocas<1||epocas>50)throw Error("Semente ou orçamento inválido.");
  const totalInicio=performance.now();
  const md=criarPreditor(semente),inicial=structuredClone(md);
  const lotes=treino.flatMap(s=>observarTransicoes(criarMapa({semente:s})));
  const mapasVal=validacao.map(s=>{const mapa=criarMapa({semente:s});return [mapa,observarTransicoes(mapa)]});
  const r=aleatorioComSemente(semente+1),curva=[],ordem=lotes.map((_,i)=>i);
  const perdaVal=m=>mapasVal.reduce((s,[map,dados])=>s+medir(m,map,dados).nll,0)/mapasVal.length;
  let melhor=null,menor=Infinity,melhorEpoca=0;
  const perdaInicial=perdaVal(inicial);
  for(let ep=1;ep<=epocas;ep++){
    for(let i=ordem.length-1;i>0;i--){
      const j=Math.floor(r()*(i+1));[ordem[i],ordem[j]]=[ordem[j],ordem[i]];
    }
    let perda=0;
    for(const i of ordem){
      const {x,y}=lotes[i];
      perda+=passoGradiente(md,x,y.classe,.04/(1+ep*.045));
    }
    const v=perdaVal(md);
    curva.push({epoca:ep,treino:perda/lotes.length,validacao:v});
    if(v<menor){menor=v;melhor=structuredClone(md);melhorEpoca=ep}
  }

  const resultados=teste.map((s,i)=>{
    // Avaliação também troca as dimensões e a densidade de obstáculos.
    const mapa=criarMapa({semente:s,lado:i%2?8:9,densidade:i%2?.33:.38});
    const dados=observarTransicoes(mapa),prev=medir(melhor,mapa,dados);
    const plano=conferir(mapa,planoNeural(mapa,melhor));
    return {semente:s,lado:mapa.lado,previsao:prev,plano,
      aleatoria:politica(mapa,"aleatoria",semente+s),
      heuristica:politica(mapa,"heuristica",semente+s)};
  });
  const parametrosAlterados=Object.entries(melhor).reduce((n,[k,v])=>n+v.reduce(
    (s,p,i)=>s+Number(p!==inicial[k][i]),0),0);
  const total=resultados.reduce((s,m)=>s+m.previsao.total,0);
  const soma=k=>resultados.reduce((s,m)=>s+m.previsao[k],0);
  return {
    versao:1,metodo:"MLP 16–24–4 · SGD · resultados observados do simulador",
    semente,epocas,treino:[...treino],validacao:[...validacao],teste:[...teste],
    parametros:PARAMETROS_TRANSICAO,parametrosAlterados,melhorEpoca,perdaInicial,curva,
    transicoesTreino:lotes.length,tempoMs:performance.now()-totalInicio,resultados,
    resumo:{total,estados:soma("estados"),baseline:soma("baseline"),termino:soma("termino"),
      acertos:soma("acertos"),planos:resultados.filter(e=>e.plano.confirmado).length,
      aleatoria:resultados.filter(e=>e.aleatoria.sucesso).length,
      heuristica:resultados.filter(e=>e.heuristica.sucesso).length},
    pesos:Object.fromEntries(Object.entries(melhor).map(([k,v])=>[k,Array.from(v)])),
  };
}
