const iniciais=Object.freeze({
  versao:1,perfil:"leve",geracao:"orientada",tokens:48,temperatura:.5,topK:30,topP:.9,
});

export function validarPreferenciasNeurais(d){
  if(d===undefined||d===null)return {...iniciais};
  if(d.versao!==1||!["leve","micro"].includes(d.perfil)||
      !["orientada","aberta","desligada"].includes(d.geracao)||
      !Number.isInteger(d.tokens)||d.tokens<8||d.tokens>96||
      !Number.isFinite(d.temperatura)||d.temperatura<0||d.temperatura>1.5||
      !Number.isInteger(d.topK)||d.topK<1||d.topK>100||
      !Number.isFinite(d.topP)||d.topP<.05||d.topP>1){
    throw Error("Configuração de geração incompatível.");
  }
  return Object.fromEntries(Object.keys(iniciais).map(k=>[k,d[k]]));
}

export function orcamentoResposta(perfil,estilo){
  return {
    maxTokens:estilo==="breve"?Math.min(28,perfil.tokens):perfil.tokens,
    modo:{temperatura:perfil.temperatura,topK:perfil.topK,topP:perfil.topP,penalidade:1.12},
  };
}
