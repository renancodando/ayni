const sociais=new Set(["saudacao","agradecimento","despedida"]);
const criacao=/^(?:(?:por favor|voc[eê] pode|pode)[, ]+)?(?:ideias para (?:um|uma)\s|(?:crie|cria|criar|invente|inventa|inventar|imagine|imaginar|escreva|escreve|escrever|sugira|sugere|sugerir)\s+(?:(?:um|uma|o|a)\s+)?)(?:hist[oó]ria|conto|narrativa|personagem|come[cç]o de hist[oó]ria)\b/iu;

export function pedidoCriativo(texto){return criacao.test(texto.trim())}

export function estrategiaNeural(perfil,c,r){
  if(!perfil||perfil.geracao==="desligada")return null;
  if(r.nivel==="Pedido de criação")return {tipo:"criacao"};
  if(r.nome||c.nucleo?.pendente||
      c.memoriaAvancada?.pendente||c.conversaNeural?.pendente||
      (c.linguagem?.pendente&&c.linguagem.pendente.tipo!=="pergunta"))return null;
  if(r.tipo==="conversa"&&r.nivel==="Intenção linguística"){
    const classe=c.linguagem?.ultima?.scores?.[0]?.intencao;
    return sociais.has(classe)?{tipo:"social",classe}:null;
  }
  if(r.tipo!=="desconhecido"||!["Conhecimento insuficiente","Curiosidade contextual"].includes(r.nivel||"Conhecimento insuficiente")){
    return null;
  }
  if(perfil.geracao==="aberta")return {tipo:"aberta"};
  return null;
}

export function respostaAceitavel(texto){
  if(typeof texto!=="string"||texto.length>2000||!/\p{L}/u.test(texto)||texto.includes("\ufffd"))return false;
  const palavras=texto.toLocaleLowerCase("pt-BR").match(/[\p{L}\p{N}]+/gu)||[];
  if(palavras.length<2)return false;
  const trigrams=new Set();
  let duplicadas=0;
  for(let i=2;i<palavras.length;i++){
    const t=palavras.slice(i-2,i+1).join(" ");
    if(trigrams.has(t))duplicadas++;
    trigrams.add(t);
  }
  return duplicadas<Math.max(2,.28*palavras.length);
}
