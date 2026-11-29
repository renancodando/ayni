/** @author RNCWEB — Renan Pereira Fabres | @version 1.0.0 */
import {tokens,vocabulario,criarSequencia,treinarEpoca,avaliarSequencia,gerarSequencia,validarSequencia,dimensoesSequencia} from "./sequencia.js";
const k=t=>tokens(t).join(" ");
const texto=(t,n)=>typeof t==="string"?t.trim().slice(0,n):"";
const limite=64;
export function conversaNova(){return {treino:[],validacao:[],modelo:null,revisao:0,treinadoEm:null,pendente:null,ultima:null,estilo:"natural",feedback:[],automatico:false}}
const estado=c=>c.conversaNeural??=conversaNova();
const resposta=(tipo,texto,nivel,detalhes=[])=>({tipo,texto,nivel,detalhes});
export function validarExemplo(entrada,saida){
 if(typeof entrada!=="string"||typeof saida!=="string"||entrada.length>300||saida.length>500||!tokens(entrada).length||!tokens(saida).length||tokens(entrada).length>30||tokens(saida).length>30||[...tokens(entrada),...tokens(saida)].some(t=>t.length>80))throw Error("Use uma mensagem e uma resposta de até 30 tokens cada.");
 return {entrada:entrada.trim(),saida:saida.trim()};
}
export function ensinarDialogo(c,entrada,saida,destino="treino"){
 const d=estado(c),e=validarExemplo(entrada,saida);
 if(!["treino","validacao"].includes(destino))throw Error("Destino inválido.");
 const outro=destino==="treino"?"validacao":"treino";
 if(d[outro].some(x=>k(x.entrada)===k(e.entrada)))throw Error("Mensagem já reservada no outro conjunto.");
 const idx=d[destino].findIndex(x=>k(x.entrada)===k(e.entrada)),proximo=d[destino].slice();
 if(idx<0){if(proximo.length>=(destino==="treino"?limite:16))throw Error("Limite de exemplos atingido.");proximo.push(e)}else proximo[idx]=e;
 vocabulario(destino==="treino"?proximo:d.treino,d.modelo?.vocab);
 d[destino]=proximo;d.revisao++;d.ultima=null;return e;
}
export function prepararTreino(d){
 if(d.treino.length<2)throw Error("Ensine pelo menos dois exemplos distintos.");
 const v=vocabulario(d.treino,d.modelo?.vocab),m=d.modelo?JSON.parse(JSON.stringify(d.modelo)):criarSequencia(v);m.vocab=v;
 return {modelo:m,treino:JSON.parse(JSON.stringify(d.treino)),validacao:JSON.parse(JSON.stringify(d.validacao)),revisao:d.revisao};
}
export function treinarCandidato(d,epocas=20,{progresso=()=>{}}={}){
 const {modelo:m,treino,validacao,revisao}=prepararTreino(d);
 epocas=Math.max(1,Math.min(60,Math.floor(epocas)||20));
 const inicial=avaliarSequencia(m,treino),anterior=validacao.length?avaliarSequencia(m,validacao):null;
 for(let i=0;i<epocas;i++){const r=treinarEpoca(m,treino);progresso({epoca:i+1,total:epocas,perda:r.perda})}
 const final=avaliarSequencia(m,treino),v=avaliarSequencia(m,validacao);
 if(!validarSequencia(m)||final.perda>inicial.perda+1e-7||d.modelo&&anterior&&v.perda>anterior.perda+.1)throw Error("Candidato rejeitado: a perda piorou. O modelo anterior foi preservado.");
 return {modelo:m,revisao,treino:final,validacao:v,inicial};
}
export function aceitarTreino(c,r){
 const d=estado(c);
 if(!r||r.revisao!==d.revisao||!validarSequencia(r.modelo))throw Error("Os exemplos mudaram ou o candidato é inválido. Treine novamente.");
 const v=vocabulario(d.treino,d.modelo?.vocab);if(JSON.stringify(v)!==JSON.stringify(r.modelo.vocab))throw Error("Vocabulário incompatível.");
 const treino=avaliarSequencia(r.modelo,d.treino),validacao=avaliarSequencia(r.modelo,d.validacao);if(!treino||!Number.isFinite(treino.perda))throw Error("Avaliação inválida.");
 if(d.modelo){const base=JSON.parse(JSON.stringify(d.modelo));base.vocab=v;const antes=avaliarSequencia(base,d.treino),aval=avaliarSequencia(base,d.validacao);
 const anteriores=d.treino.filter(e=>[...tokens(e.entrada),...tokens(e.saida)].every(t=>d.modelo.vocab.includes(t)));const regressao=anteriores.some(e=>{const a=avaliarSequencia(base,[e]).perda,b=avaliarSequencia(r.modelo,[e]).perda;return a<.5&&b>a+.5});
 if(regressao||treino.perda>antes.perda+1e-7||aval&&validacao.perda>aval.perda+.1)throw Error("Candidato rejeitado na verificação de retenção.");}
 d.modelo=r.modelo;d.treinadoEm=d.revisao;d.ultima=null;return {treino,validacao};
}
export function gerarDialogo(c,t){
 const d=estado(c);if(!d.modelo||d.treinadoEm!==d.revisao)throw Error("Treine o modelo com os exemplos atuais.");
 const r=gerarSequencia(d.modelo,t);d.ultima={...r,pergunta:texto(t,300)};
 return r;
}
const palavras=t=>new Set(tokens(t).filter(x=>/[\p{L}\p{N}]/u.test(x)));
function sobreposicao(a,b){const x=palavras(a),y=palavras(b);let n=0;for(const t of x)if(y.has(t))n++;return n/Math.max(1,x.size,y.size)}
export function contextoDialogo(c,t){
 const d=estado(c),episodios=(c.cognicao?.episodios||[]).slice(0,100),q=String(t);
 return episodios.map((e,i)=>({pergunta:e.pergunta,resposta:e.resposta,data:e.data,score:sobreposicao(q,e.pergunta),i})).filter(e=>e.score>=.4).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,3);
}
function limparPendentes(c){if(c.nucleo)c.nucleo.pendente=null;if(c.memoriaAvancada)c.memoriaAvancada.pendente=null;if(c.linguagem)c.linguagem.pendente=null}
export function dialogarV1(c,t,svc){
 const d=estado(c),q=k(t).replace(/\s+[.!?]+$/,""),p=d.pendente;d.pendente=null;
 if(p){
  if(/^(sim|s|confirmo|isso|correto|pode)$/.test(q)){try{ensinarDialogo(c,p.entrada,p.saida);return resposta("ensino","Guardei o exemplo de diálogo. Ele será usado no próximo treino neural.","Exemplo confirmado")}catch(e){return resposta("desconhecido",e.message,"Registro preservado")}}
  if(/^(não|nao|n|cancela|cancelar)$/.test(q))return resposta("conversa","Tudo bem. Não guardei o exemplo.","Proposta descartada");
 }
 if(c.nucleo?.pendente||c.memoriaAvancada?.pendente||c.linguagem?.pendente&&c.linguagem.pendente.tipo!=="pergunta")return null;
 const correcao=t.match(/^(?:responda assim|a resposta correta seria|corrigir resposta)\s*:\s*(.+)$/iu);
 if(correcao){
  const u=c.cognicao?.ultima;if(!u||["proposta","ensino"].includes(u.tipo))return resposta("conversa","Ainda não há uma mensagem anterior adequada para ensinar uma resposta.","Feedback");
  const entrada=u.tipo==="geracao"?(u.pergunta.match(/^(?:gerar resposta|modo neural)\s*:\s*(.+)$/iu)?.[1]||u.pergunta):u.pergunta;
  try{d.pendente=validarExemplo(entrada,correcao[1]);limparPendentes(c);return resposta("proposta","Posso guardar a sua resposta corrigida para «"+entrada+"»?","Correção de diálogo")}catch(e){return resposta("desconhecido",e.message,"Exemplo inválido")}
 }
 const m=t.match(/^quando eu disser\s+["“](.+?)["”]\s*,?\s*(?:responda|diga)\s+["“](.+?)["”]\s*[.!]?$/iu);
 if(m){try{d.pendente=validarExemplo(m[1],m[2]);limparPendentes(c);return resposta("proposta","Posso guardar este exemplo? «"+m[1]+"» → «"+m[2]+"»","Aguardando confirmação")}catch(e){return resposta("desconhecido",e.message,"Exemplo inválido")}}
 if(/^(?:escolhe|escolha|decida) (?:um )?assunto(?: para (?:a gente |nós )?conversar(?:mos)?)?[.!?]?$/.test(t.toLowerCase().trim())){
  const item=svc.curiosidade(c)[0];if(item)return resposta("conversa","Escolhi investigar uma lacuna dos meus conhecimentos: "+item.texto,"Iniciativa baseada em memória");
  const tema=c.memoriaAvancada?.temas?.[0]?.tema;return resposta("conversa",tema?"Podemos continuar falando sobre "+tema+". O que mais você pode me ensinar?":"Ainda não tenho um assunto registrado. Que tal começarmos por algo que você gosta?","Iniciativa conversacional");
 }
 if(/^(?:o que eu (?:disse|falei) (?:antes|anteriormente)|qual foi minha (?:última|ultima) mensagem)$/.test(q)){
  const e=c.cognicao?.episodios?.[0];return resposta("contexto",e?"Na mensagem anterior, você disse: «"+e.pergunta+"».":"Ainda não tenho uma mensagem anterior registrada.","Memória de trabalho");
 }
 const lembrar=t.match(/^(?:você |voce )?(?:lembra|se lembra) (?:do|da|de) (?:que eu (?:disse|falei) sobre )?(.+?)\??$/iu);
 if(lembrar&&/\b(?:projeto|conversa|mensagem|disse|falei)\b/iu.test(lembrar[1])){
  const e=contextoDialogo(c,lembrar[1])[0];if(e)return resposta("contexto","Encontrei esta mensagem anterior: «"+e.pergunta+"». Minha resposta foi: «"+e.resposta+"».","Recuperação de contexto",["Registro histórico, não uma nova confirmação."]);
 }

 const g=t.match(/^(?:gerar resposta|modo neural)\s*:\s*(.+)$/iu);
 if(g){try{const r=gerarDialogo(c,g[1]);return resposta("geracao",r.texto?"Experimento neural (não verificado): "+r.texto:"O modelo terminou sem produzir texto.","Geração token a token",["Cobertura lexical: "+Math.round(r.cobertura*100)+"%","Saída não confirmada; não é conhecimento."])}catch(e){return resposta("desconhecido",e.message,"Modelo indisponível")}}
 return null;
}
export function respostaAprendida(c,t,r){
 const d=estado(c);
 if(!(r.tipo==="desconhecido"||r.tipo==="conversa"&&["Intenção linguística","Saudação e conversa"].includes(r.nivel))||c.nucleo?.pendente||c.memoriaAvancada?.pendente||c.linguagem?.pendente)return r;
 const e=d.treino.find(e=>k(e.entrada)===k(t));if(e)return resposta("memoria",e.saida,"Resposta ensinada",["Exemplo confirmado pelo usuário; não é geração neural."]);
 if(r.tipo!=="desconhecido"||!d.automatico||!d.modelo||d.treinadoEm!==d.revisao||!d.validacao.length)return r;
 const v=avaliarSequencia(d.modelo,d.validacao),vt=d.validacao.flatMap(e=>[...tokens(e.entrada),...tokens(e.saida)]),cobertura=vt.filter(t=>d.modelo.vocab.includes(t)).length/Math.max(1,vt.length);if(!v||v.perda>2.2||cobertura<.8)return r;
 const similar=d.treino.some(e=>sobreposicao(e.entrada,t)>=.6);if(!similar)return r;
 const g=gerarDialogo(c,t);if(g.cobertura<.8||!g.terminou||!g.texto)return r;
 return resposta("geracao","Experimento neural (não verificado): "+g.texto,"Geração local",["Saída neural experimental, não um fato."]);
}
export function resumoDialogo(c){
 const d=estado(c);return {treino:d.treino.length,validacao:d.validacao.length,revisao:d.revisao,treinadoEm:d.treinadoEm,epocas:d.modelo?.epocas||0,perdas:d.modelo?.perdas||[],vocabulario:d.modelo?.vocab.length||0,avaliacao:d.modelo&&d.treinadoEm===d.revisao?avaliarSequencia(d.modelo,d.validacao):null,ultima:d.ultima,dimensoes:dimensoesSequencia(),automatico:d.automatico};
}
export function restaurarDialogo(origem,novo){
 const d=conversaNova(),x=origem?.conversaNeural;
 if(x&&typeof x==="object"){
  for(const dest of ["treino","validacao"])for(const e of (Array.isArray(x[dest])?x[dest]:[]).slice(0,dest==="treino"?64:16)){try{ensinarDialogo({conversaNeural:d},e.entrada,e.saida,dest)}catch{}}
  d.revisao=Number.isSafeInteger(x.revisao)&&x.revisao>=d.revisao&&x.revisao<1e7?x.revisao:d.revisao;
  if(validarSequencia(x.modelo)&&d.treino.length>=2){d.modelo={versao:1,vocab:[...x.modelo.vocab],p:Object.fromEntries(Object.keys(criarSequencia().p).map(k=>[k,x.modelo.p[k].slice()])),epocas:x.modelo.epocas,perdas:x.modelo.perdas.slice(),validacao:null};try{const v=vocabulario(d.treino,d.modelo.vocab);if(v.length===d.modelo.vocab.length&&x.treinadoEm===d.revisao&&d.treino.length===x.treino?.length&&d.validacao.length===x.validacao?.length)d.treinadoEm=d.revisao}catch{d.modelo=null}}
  d.automatico=x.automatico===true;
 }
 novo.conversaNeural=d;
}
export function configurarGeracao(c,ativo){estado(c).automatico=ativo===true}
export function dadosDialogo(c){return estado(c)}
