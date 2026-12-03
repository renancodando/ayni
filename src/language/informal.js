import {normalizar} from "../cerebro.js";

const abreviacoes=new Map(Object.entries({
  td:"tudo",bm:"bem",c:"você",vc:"você",vcs:"vocês",eai:"e aí",blz:"beleza",
  oq:"o que",q:"que",to:"estou",tô:"estou",hj:"hoje",dms:"demais",n:"não",
  sla:"sei lá",vdd:"verdade",pq:"por que",qnd:"quando",dnv:"de novo",
  nmrl:"na moral",qro:"quero",aq:"aqui",tb:"também",msg:"mensagem",pfv:"por favor",
}));

export function expandirInformal(texto){
  return texto.replace(/\p{L}+/gu,(palavra,posicao)=>{
    const chave=palavra.toLowerCase();
    // Letras ambíguas continuam literais em fórmulas e no fim de uma frase.
    if(chave==="c"&&!/^\s+t[áa](?=\s|[?!.]|$)/iu.test(texto.slice(posicao+1)))return palavra;
    if(chave==="n"&&!/^\s+\p{L}/u.test(texto.slice(posicao+1)))return palavra;
    if(chave==="q"&&(!/\p{L}\s+$/u.test(texto.slice(0,posicao))||
      !/^\s+\p{L}/u.test(texto.slice(posicao+1))))return palavra;
    return abreviacoes.get(chave)||palavra;
  });
}

export function interpretarCotidiano(texto,anterior){
  const q=normalizar(expandirInformal(texto)).replace(/[.!?]+$/,"");
  if(/^(?:(?:oi|ola|e ai)(?: ayni)?[, !]+)?(?:(?:voce (?:ta|esta) )?tudo bem|voce (?:ta|esta) bem|beleza|suave)$/.test(q)){
    return {texto:"Oi! Estou pronta para conversar. Como você está?",sinal:"saudação informal"};
  }
  const cansaco=/^(?:eu )?(?:estou|ando|tava|to|fiquei) (?:\w+ )?cansad[oa](?:\b|$)/;
  if(cansaco.test(q)&&!texto.endsWith("?")){
    return {texto:"Poxa, parece que você está precisando de uma pausa. O que mais te cansou?",sinal:"relato de cansaço"};
  }
  if(anterior&&cansaco.test(normalizar(expandirInformal(anterior)))&&/^(?:eu )?(?:trabalhei|estudei|treinei)\b/.test(q)&&!texto.endsWith("?")){
    const atividade=q.match(/(?:trabalhei|estudei|treinei)/)[0];
    const nomes={trabalhei:"trabalho",estudei:"estudo",treinei:"treino"};
    return {texto:"Foi o "+nomes[atividade]+" que te deixou assim? Se quiser, me conta como foi.",sinal:"elaboração do relato anterior"};
  }
  return null;
}
