import {aleatorioComSemente} from "../../language/ayni-lm/geracao.js";

const ENTRADAS=16,OCULTAS=24,CLASSES=4;
export const PARAMETROS_TRANSICAO=(ENTRADAS+1)*OCULTAS+(OCULTAS+1)*CLASSES;

export function criarPreditor(semente){
  const r=aleatorioComSemente(semente);
  const pesos=(n,f)=>Float32Array.from({length:n},()=>((r()*2-1)*Math.sqrt(6/f)));
  return {
    w1:pesos(ENTRADAS*OCULTAS,ENTRADAS+OCULTAS),b1:new Float32Array(OCULTAS),
    w2:pesos(OCULTAS*CLASSES,OCULTAS+CLASSES),b2:new Float32Array(CLASSES),
  };
}

export function atributos(observacao,acao){
  return [...observacao,...Array.from({length:4},(_,a)=>Number(a===acao))];
}

function frente(m,x){
  const h=new Float64Array(OCULTAS),p=new Float64Array(CLASSES);
  for(let i=0;i<OCULTAS;i++){
    let s=m.b1[i];
    for(let j=0;j<ENTRADAS;j++)s+=m.w1[i*ENTRADAS+j]*x[j];
    h[i]=Math.tanh(s);
  }
  for(let i=0;i<CLASSES;i++){
    let s=m.b2[i];
    for(let j=0;j<OCULTAS;j++)s+=m.w2[i*OCULTAS+j]*h[j];
    p[i]=s;
  }
  const max=Math.max(...p);
  let total=0;
  for(let i=0;i<CLASSES;i++){p[i]=Math.exp(p[i]-max);total+=p[i]}
  for(let i=0;i<CLASSES;i++)p[i]/=total;
  return {h,p};
}

export function prever(m,x){
  const {p}=frente(m,x);
  const classe=p.indexOf(Math.max(...p));
  return {classe,p};
}

export function passoGradiente(m,x,classe,taxa){
  const {p,h}=frente(m,x),dh=new Float64Array(OCULTAS);
  const nll=-Math.log(Math.max(p[classe],1e-12));
  for(let i=0;i<CLASSES;i++){
    const delta=p[i]-Number(i===classe);
    for(let j=0;j<OCULTAS;j++){
      const k=i*OCULTAS+j;
      dh[j]+=delta*m.w2[k];
      m.w2[k]-=taxa*delta*h[j];
    }
    m.b2[i]-=taxa*delta;
  }
  for(let i=0;i<OCULTAS;i++){
    const d=dh[i]*(1-h[i]**2);
    for(let j=0;j<ENTRADAS;j++)m.w1[i*ENTRADAS+j]-=taxa*d*x[j];
    m.b1[i]-=taxa*d;
  }
  if(!Number.isFinite(nll))throw Error("Preditor apresentou perda não finita.");
  return nll;
}
