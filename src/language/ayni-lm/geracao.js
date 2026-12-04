import {TOKENS} from "./tokenizador.js";

const pausa=()=>new Promise(resolve=>setTimeout(resolve,0));

export function aleatorioComSemente(semente){
  let n=semente>>>0;
  return ()=>{
    n=(n+0x6d2b79f5)>>>0;
    let t=Math.imul(n^(n>>>15),1|n);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

export function escolherToken(logits,frequencias,{temperatura=.65,topK=36,topP=.92,penalidade=1.12,mínimo=false}={},aleatorio=Math.random,permitido){
  if(!Number.isFinite(temperatura)||temperatura<0||temperatura>2||!Number.isInteger(topK)||topK<1||
      !Number.isFinite(topP)||topP<=0||topP>1||!Number.isFinite(penalidade)||penalidade<1||penalidade>2){
    throw Error("Configuração de amostragem inválida.");
  }
  const candidatos=[];
  for(let id=0;id<logits.length;id++){
    if(id<=TOKENS.CONTEXTO&&(id!==TOKENS.EOS||mínimo))continue;
    if(permitido&&!permitido(id))continue;
    const logit=logits[id];
    if(!Number.isFinite(logit))throw Error("Saída neural instável.");
    const f=frequencias.get(id);
    const ajustado=f?(logit>=0?logit/penalidade:logit*penalidade):logit;
    candidatos.push({id,ajustado});
  }
  if(!candidatos.length)throw Error("Nenhuma continuação compatível.");
  candidatos.sort((a,b)=>b.ajustado-a.ajustado||a.id-b.id);
  if(!temperatura)return candidatos[0].id;
  candidatos.length=Math.min(topK,candidatos.length);
  const maximo=candidatos[0].ajustado;
  let massa=0;
  for(const c of candidatos){
    c.peso=Math.exp((c.ajustado-maximo)/temperatura);
    massa+=c.peso;
  }
  let acumulado=0,fim=0;
  while(fim<candidatos.length&&acumulado<topP*massa)acumulado+=candidatos[fim++].peso;
  let ponto=aleatorio()*acumulado;
  for(let i=0;i<fim;i++){
    ponto-=candidatos[i].peso;
    if(ponto<=0)return candidatos[i].id;
  }
  return candidatos[fim-1].id;
}

export async function gerar(inferencia,tokenizador,prompt,{
  sinal,maxTokens=48,modo={},semente=1729,trecho,inspecionar=false,prefixo="",adaptar=false,ajuste=null,
}={}){
  if(!Array.isArray(prompt)||!prompt.length||!Number.isInteger(maxTokens)||maxTokens<1||
      maxTokens>128||prompt.length+maxTokens>inferencia.config.context)throw Error("Orçamento de contexto excedido.");
  const sessao=inferencia.sessao({adaptar}),inicio=performance.now();
  let previsao;
  for(const [i,id] of prompt.entries()){
    sinal?.throwIfAborted();
    const ultimo=i===prompt.length-1;
    previsao=sessao.passo(id,{logits:ultimo,inspecionar:ultimo&&inspecionar});
    if(i%8===7)await pausa();
  }
  const prefillMs=performance.now()-inicio,atencao=previsao.atencao;
  const aleatorio=aleatorioComSemente(semente),freq=new Map(),decoder=tokenizador.decodificador();
  let produzido=prefixo,fim="limite",tokens=0;
  for(let i=0;i<maxTokens;i++){
    sinal?.throwIfAborted();
    for(const [id,w] of ajuste?.coeficientes||[])previsao.logits[id]+=w;
    const id=escolherToken(previsao.logits,freq,{...modo,mínimo:i===0},aleatorio,
      i===0&&prefixo?tokenizador.comecaSeparado:undefined);
    if(id===TOKENS.EOS){fim="eos";break}
    freq.set(id,(freq.get(id)||0)+1);
    const texto=decoder.token(id);
    produzido+=texto;
    tokens++;
    if(texto)trecho?.(produzido);
    if(i+1<maxTokens)previsao=sessao.passo(id);
    await pausa();
  }
  sinal?.throwIfAborted();
  produzido+=decoder.finalizar();
  const duracaoMs=performance.now()-inicio;
  return {
    texto:produzido.trim(),atencao,fim,
    uso:{tokens,promptTokens:prompt.length,porSegundo:1000*tokens/Math.max(1,duracaoMs-prefillMs),duracaoMs,prefillMs},
  };
}
