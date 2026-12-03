import {normalizar} from "../cerebro.js";
import {expandirInformal} from "./informal.js";

const comuns=new Set("o a os as um uma de da do das dos para com que e em por sobre me eu voce se isso mais onde esta como qual explica diga".split(" "));

function termos(texto){
  return new Set((normalizar(expandirInformal(texto)).match(/[a-z0-9]+/g)||[])
    .filter(palavra=>palavra.length>1&&!comuns.has(palavra)));
}

function trigramas(palavras){
  const vetor=new Map();
  for(const palavra of palavras){
    const texto="^"+palavra+"$";
    for(let i=0;i<=texto.length-3;i++){
      const chave=texto.slice(i,i+3);
      vetor.set(chave,(vetor.get(chave)||0)+1);
    }
  }
  return vetor;
}

function cosseno(a,b){
  let produto=0,normaA=0,normaB=0;
  for(const [chave,valor] of a){
    produto+=valor*(b.get(chave)||0);
    normaA+=valor**2;
  }
  for(const valor of b.values())normaB+=valor**2;
  return produto/(Math.sqrt(normaA*normaB)||1);
}

export function recuperarEvidencias(c,entrada,{agora=Date.now()}={}){
  const consulta=termos(entrada),vetor=trigramas(consulta);
  if(!consulta.size)return [];
  const registros=[
    ...c.fatos.map(f=>({origem:"memória ensinada",titulo:f.pergunta,trecho:f.resposta})),
    ...(c.cognicao?.episodios||[]).map(e=>({origem:"mensagem anterior do usuário",titulo:e.pergunta,trecho:e.pergunta,data:e.data})),
  ];
  const candidatos=[];
  for(const r of registros){
    const palavras=termos(r.titulo);
    if(!palavras.size)continue;
    const comuns=[...consulta].filter(p=>palavras.has(p)).length;
    const lexical=comuns/Math.sqrt(consulta.size*palavras.size);
    const caracteres=cosseno(vetor,trigramas(palavras));
    if(lexical===0&&caracteres<.55)continue;
    const idade=Math.max(0,agora-Date.parse(r.data));
    const recencia=Number.isFinite(idade)?1/(1+idade/86400000):0;
    const prioridade=r.origem==="memória ensinada"?1:0;
    const pontuacao=.56*lexical+.32*caracteres+.06*recencia+.06*prioridade;
    candidatos.push({...r,trecho:r.trecho.slice(0,420),sinais:{lexical,caracteres,recencia,prioridade,pontuacao}});
  }
  candidatos.sort((a,b)=>b.sinais.pontuacao-a.sinais.pontuacao);
  const vistos=new Set();
  return candidatos.filter(r=>{
    const chave=r.origem+" "+normalizar(r.titulo);
    if(vistos.has(chave))return false;
    vistos.add(chave);
    return true;
  }).slice(0,4);
}
