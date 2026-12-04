const sociais=new Set(["saudacao","agradecimento","despedida"]);
const criacao=/^(?:(?:por favor|voc[eê] pode|pode)[, ]+)?(?:ideias para (?:um|uma)\s|(?:crie|cria|criar|invente|inventa|inventar|imagine|imaginar|escreva|escreve|escrever|conte|conta|sugira|sugere|sugerir)\s+(?:(?:um|uma|o|a)\s+)?)(?:hist[oó]ria|conto|narrativa|personagem|come[cç]o de hist[oó]ria)\b/iu;
const convites=new Set(["cansaco","relato","confusao","planejamento","conselho","exemplo","criatividade","saudacao","despedida","agradecimento"]);
const ignoradas=new Set("como sobre para quero pode podeira podia conte escreva invente uma esse essa qual isso voce aquilo acho algum alguma quem depois".split(" "));
const chave=t=>t.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR");

export function pedidoCriativo(texto){return criacao.test(texto.trim())}

export function estrategiaNeural(perfil,c,r,intencao){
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
  if(intencao?.aceito&&convites.has(intencao.classe))return {tipo:intencao.classe==="criatividade"?"criacao":"social",classe:intencao.classe};
  if(perfil.geracao==="aberta")return {tipo:"aberta"};
  return {tipo:"explorar",classe:intencao?.aceito?intencao.classe:null};
}

export function contextoCriativo(entrada){
  const m=entrada.match(/\b(?:sobre|envolvendo)\s+((?:um|uma|o|a|uns|umas|os|as)\s+[^.!?\n]{5,100})[.!?]?$/iu);
  if(!m||!pedidoCriativo(entrada))return "";
  const [,artigo,tema]=m[1].match(/^(\S+)\s+(.+)$/u);
  const definido={um:"o",uma:"a",uns:"os",umas:"as"}[artigo.toLowerCase()]||artigo;
  return definido[0].toUpperCase()+definido.slice(1)+" "+tema.trim();
}

function termos(texto){
  return [...new Set(chave(texto).match(/[\p{L}\p{N}]{4,}/gu)||[])].filter(t=>!ignoradas.has(t));
}

export function criticarResposta(texto,entrada,estrategia,{prefixo="",evidencias=[]}={}){
  if(!respostaAceitavel(texto))return "Formato ou repetição";
  const x=chave(texto);
  if(estrategia.tipo==="criacao"){
    const narrado=prefixo?x.slice(chave(prefixo).length):x;
    if(narrado.trim().split(/\s+/u).length<8)return "Continuação curta demais";
    if(prefixo&&(narrado.includes("?")||!(narrado.match(/[.!](?:\s|$)/gu)||[]).length))return "A continuação não fechou uma cena em frases declarativas";
    const tema=entrada.match(/\b(?:sobre|envolvendo|com)\s+(.+)$/iu);
    if(tema&&termos(tema[1]).length&&!termos(tema[1]).some(t=>x.includes(t)))return "O texto não retomou o assunto solicitado";
    if(/^(?:de nada|ola|oi|tudo bem|posso ajudar|qual assunto)/u.test(x)||
        /\b(?:qual informacao|qual parte|o que voce precisa|posso explicar|me contou isso|entendi a anotacao|nao encontrei essa informacao)\b/u.test(narrado)){
      return "A saída não apresentou uma cena";
    }
  }
  if(estrategia.classe==="cansaco"&&!/cans|descans|pausa|puxad|energia|exaust|sossego|folg|recuperar/u.test(x))return "O texto ignora o cansaço relatado";
  if(estrategia.tipo==="explorar"){
    const palavras=termos(entrada);
    const retoma=palavras.filter(t=>x.includes(t)).length;
    if(!retoma||x.includes("nao sei")||/^(?:ola|oi|de nada|tchau)\b/u.test(x))return "Sem relação clara com a mensagem";
    if(entrada.trimEnd().endsWith("?")&&!evidencias.length)return "A pergunta exige base factual ou esclarecimento";
    const dados=entrada+" "+evidencias.join(" ");
    for(const n of texto.matchAll(/\b\d+(?:[.,]\d+)?\b/gu))if(!dados.includes(n[0]))return "Número sem origem nos dados";
  }
  return null;
}

export function responderRelato(entrada,estrategia){
  if(estrategia.classe!=="cansaco"||entrada.trimEnd().endsWith("?"))return null;
  const x=chave(entrada);
  const origem=/\b(?:trampo|trabalho|servico|expediente|plantao)\b/u.test(x)?"o trabalho":
    /\b(?:aula|faculdade|estudei|estudo)\b/u.test(x)?"o estudo":null;
  return origem?`Parece que ${origem} te deixou sem energia. Como foi o dia?`:
    "Parece que você está sem energia. Prefere falar sobre o que aconteceu ou fazer uma pausa?";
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
