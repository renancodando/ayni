import {hashBytes,recebido} from "./formato.js";

const vocab=4096,dim=32,hidden=48,spans=3,features=10,context=384,turns=20;
const maxConsulta=48,maxTexto=2400;
const config={vocab,dim,hidden,spans,features,context,turns};
const tamanhos=[vocab*dim,hidden*dim*5,hidden,hidden*hidden*2,hidden,
  64*(hidden*5+features),64,spans*64,spans,hidden,1];
const parametros=tamanhos.reduce((a,b)=>a+b,0);
const letras=/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu;
const quebra=/[^,;.!?:\n]+/gu;
const decodificador=new TextDecoder("utf-8",{fatal:true});

export const normalizarTrecho=t=>t.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");

function hash(texto){
  let n=2166136261;
  for(const c of texto)n=Math.imul(n^c.codePointAt(0),16777619)>>>0;
  return 1+n%(vocab-1);
}

function codificar(termo,lexemas){
  const limpo=normalizarTrecho(termo),caracteres=Array.from(limpo);
  return [hash(lexemas.get(limpo)||limpo),hash("^"+caracteres.slice(0,3).join("")),hash(caracteres.slice(-3).join("")+"$")];
}

function empacotar(pergunta,relatos,lexemas,ignorar){
  const ids=[],atributos=[],opcoes=[],grupos=[];
  const consulta=[...pergunta.normalize("NFC").matchAll(letras)].slice(0,maxConsulta).map(m=>m[0]);
  const q=consulta.length?consulta.map(x=>codificar(x,lexemas)):[codificar("?",lexemas)];
  const chaves=new Set(q.filter((_,i)=>consulta[i]&&!ignorar.has(normalizarTrecho(consulta[i]))).map(a=>a[0]));
  const partes=[];
  for(const [i,relato] of relatos.entries()){
    for(const faixa of relato.matchAll(quebra)){
      const ts=[...faixa[0].matchAll(letras)];
      if(ts.length)partes.push({i,faixa,ts});
    }
  }
  const mantidos=[];
  let saldo=context;
  for(let i=partes.length-1;i>=0&&saldo>0;i--){
    const {ts,...parte}=partes[i],manter=ts.slice(-saldo);
    mantidos.push({...parte,ts:manter});
    saldo-=manter.length;
  }
  for(const {i,faixa,ts} of mantidos.reverse()){
    const umGrupo=[],tokens=ts.map(t=>codificar(t[0],lexemas));
    const comuns=tokens.map(t=>Number(chaves.has(t[0])));
    const mediaComuns=comuns.reduce((a,b)=>a+b,0)/tokens.length;
    for(const [j,t] of ts.entries()){
      ids.push(tokens[j]);umGrupo.push(ids.length-1);
      atributos.push([Math.min(Array.from(t[0]).length,24)/24,Number(/^\p{Lu}/u.test(t[0])),Number(/^\p{Nd}+$/u.test(t[0])),
        (i+1)/relatos.length,j/Math.max(ts.length-1,1),Number(j===0),Number(j===ts.length-1),comuns[j],mediaComuns,Math.min(ts.length,24)/24]);
      for(let n=0;n<spans;n++){
        const fim=ts[j+n];
        opcoes.push(fim?{turno:i,texto:faixa[0].slice(t.index,fim.index+fim[0].length)}:null);
      }
    }
    grupos.push(umGrupo);
  }
  return {q,ids,atributos,grupos,opcoes};
}

function linear(x,p,b,ativar=false){
  const y=new Float32Array(b.length);
  for(let i=0;i<b.length;i++){
    let soma=b[i];
    for(let j=0;j<x.length;j++)soma+=x[j]*p[i*x.length+j];
    y[i]=ativar?Math.tanh(soma):soma;
  }
  return y;
}

export function validarManifestoPonteiro(m){
  if(m?.version!==2||m.id!=="ayni-ponteiro-contextual-pt-v2"||m.format!=="AYNIPTR1"||m.precision!=="fp32"||
      Object.entries(config).some(([k,v])=>m.config?.[k]!==v)||m.parameters!==parametros||
      !Number.isFinite(m.limiar)||m.limiar<.4||m.limiar>1||m.weights?.file!=="pesos.bin"||
      m.weights.bytes!==8+parametros*4||!(/^[a-f0-9]{64}$/).test(m.weights.sha256)||
      !(/^[a-f0-9]{64}$/).test(m.lexemasSha256))throw Error("Manifesto do ponteiro inválido.");
  return m;
}

export function criarPonteiro(m,bytes,lexico){
  validarManifestoPonteiro(m);
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==m.weights.bytes||
      decodificador.decode(bytes.slice(0,8))!==m.format||lexico?.version!==1||
      !Array.isArray(lexico.ignorar)||!lexico.grupos)throw Error("Artefato do ponteiro inválido.");
  const numeros=new Float32Array(bytes,8);
  if(numeros.some(x=>!Number.isFinite(x)||Math.abs(x)>100))throw Error("Tensor do ponteiro inválido.");
  let inicio=0;
  const [emb,conv,bConv,qLin,qBias,fusao,bFusao,apontar,bApontar,abster,bAbster]=tamanhos.map(n=>{
    const v=numeros.subarray(inicio,inicio+n);inicio+=n;return v;
  });
  const lexemas=new Map(Object.entries(lexico.grupos).flatMap(([grupo,termos])=>termos.map(t=>[t,"@"+grupo])));
  const ignorar=new Set(lexico.ignorar);

  function convLocal(ids){
    const em=ids.map(a=>Float32Array.from({length:dim},(_,j)=>
      (emb[a[0]*dim+j]+emb[a[1]*dim+j]+emb[a[2]*dim+j])/3));
    return em.map((_,i)=>{
      const y=new Float32Array(hidden);
      for(let h=0;h<hidden;h++){
        let soma=bConv[h];
        for(let j=0;j<dim;j++)for(let k=0;k<5;k++)soma+=conv[(h*dim+j)*5+k]*(em[i-2+k]?.[j]||0);
        y[h]=Math.tanh(soma);
      }
      return y;
    });
  }
  function logits(pergunta,relatos){
    if(typeof pergunta!=="string"||pergunta.length>maxTexto||!Array.isArray(relatos)||
        relatos.length>turns||relatos.some(t=>typeof t!=="string"||t.length>maxTexto))throw Error("Consulta contextual inválida.");
    const {q,ids,atributos,grupos,opcoes}=empacotar(pergunta,relatos.map(t=>t.normalize("NFC")),lexemas,ignorar);
    const consulta=convLocal(q),qStats=new Float32Array(2*hidden);
    for(let h=0;h<hidden;h++){
      qStats[h]=consulta.reduce((s,v)=>s+v[h],0)/consulta.length;
      qStats[h+hidden]=Math.max(...consulta.map(v=>v[h]));
    }
    const qV=linear(qStats,qLin,qBias,true),passagem=convLocal(ids);
    const valores=new Float32Array(1+opcoes.length);
    valores[0]=linear(qV,abster,bAbster)[0];
    for(const grupo of grupos){
      const media=Float32Array.from({length:hidden},(_,i)=>grupo.reduce((s,k)=>s+passagem[k][i],0)/grupo.length);
      for(const i of grupo){
        const h=passagem[i],unido=new Float32Array(5*hidden+features);
        unido.set(h);unido.set(media,hidden);unido.set(qV,hidden*2);
        for(let j=0;j<hidden;j++){
          unido[hidden*3+j]=h[j]*qV[j];
          unido[hidden*4+j]=media[j]*qV[j];
        }
        unido.set(atributos[i],hidden*5);
        const v=linear(linear(unido,fusao,bFusao,true),apontar,bApontar);
        for(let k=0;k<spans;k++)valores[1+i*spans+k]=opcoes[i*spans+k]?v[k]:-10000;
      }
    }
    return {valores,opcoes};
  }
  function buscar(pergunta,relatos){
    const {valores,opcoes}=logits(pergunta,relatos);
    let melhor=0;
    for(let i=1;i<valores.length;i++)if(valores[i]>valores[melhor])melhor=i;
    const score=1/valores.reduce((s,v)=>s+Math.exp(v-valores[melhor]),0);
    return {trecho:melhor&&score>=m.limiar?opcoes[melhor-1]:null,score,candidato:melhor?opcoes[melhor-1]:null};
  }
  return {buscar,logits};
}

export async function carregarPonteiro({sinal}={}){
  const raiz=new URL("../../../models/",import.meta.url);
  const ler=async (arquivo,maximo)=>{
    const r=await fetch(new URL(arquivo,raiz),{signal:sinal,redirect:"error"});
    return recebido(r,maximo,{sinal});
  };
  const m=validarManifestoPonteiro(JSON.parse(decodificador.decode(await ler("contexto/manifesto.json",60_000))));
  const [bytes,lex]=await Promise.all([ler("contexto/pesos.bin",m.weights.bytes),ler("lexemas-contexto.json",40_000)]);
  if(await hashBytes(bytes)!==m.weights.sha256||await hashBytes(lex)!==m.lexemasSha256)throw Error("Integridade do ponteiro divergente.");
  return criarPonteiro(m,bytes,JSON.parse(decodificador.decode(lex)));
}
