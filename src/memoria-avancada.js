/** @author RNCWEB — Renan Pereira Fabres | @version 0.8.0 */
import {normalizar,registrar} from "./cerebro.js";
const chave=t=>normalizar(t).replace(/[?!.]+$/,"").trim();
const tema=t=>chave(t).replace(/^(o|a|os|as|um|uma)\s+/,"");
const valido=t=>typeof t==="string"&&t.length>0&&t.length<=100&&/^[a-z0-9][a-z0-9 -]*$/.test(t);
const texto=(v,n)=>typeof v==="string"?v.slice(0,n):"";
const data=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const ignorar=new Set("o a os as um uma de da do das dos em e por para com que eu voce me te ele ela isso isto sobre qual quais como quem onde quando sabe falar diga quero gostaria saber mais lembra lembro".split(" "));
const termos=t=>new Set((chave(t).match(/[a-z0-9]+/g)||[]).filter(w=>w.length>1&&!ignorar.has(w)));
export function memoriaAvancadaNova(){return {episodios:[],temas:[],revisoes:[],sinonimos:[],pendente:null,contador:0}}
const estado=c=>c.memoriaAvancada??=memoriaAvancadaNova();
function resposta(tipo,texto,nivel,detalhes=[]){return {tipo,texto,nivel,detalhes}}
function localizar(d,t){const k=tema(t),v=d.sinonimos.find(e=>e.alias===k);return v?.alvo||k}
function peso(a,b){let n=0;for(const k of a)if(b.has(k))n++;return n/Math.max(a.size,b.size,1)}
export function buscarEpisodios(c,t,limite=5){
  const d=estado(c),q=localizar(d,t),ts=termos(q);
  if(!ts.size)return [];
  return d.episodios.map(e=>({e,score:e.tema===q?1:peso(ts,termos(e.tema||e.pergunta))})).filter(x=>x.score>=.5).sort((a,b)=>b.score-a.score||b.e.id-a.e.id).slice(0,Math.min(10,limite)).map(x=>({...x.e,score:x.score}));
}
export function instantaneoMemoria(c){return {pendente:c.conversaNeural?.pendente||c.nucleo?.pendente||c.memoriaAvancada?.pendente||c.linguagem?.pendente||null,proposta:c.cognicao?.ultima?.pergunta||null,fatos:c.fatos.map(f=>({chave:f.chave,pergunta:f.pergunta,resposta:f.resposta})),relacoes:(c.cognicao?.relacoes||[]).map(r=>({...r}))}}
export function registrarExperiencia(c,t,r,antes){
  const d=estado(c),p=antes?.pendente,confirmacao=r.tipo==="ensino"&&p&&p.tipo!=="pergunta",assunto=r.nome?null:(confirmacao?(p.tema||p.s||p.alvo||null):c.linguagem?.topico||null),agora=new Date().toISOString();
  const memoriaConsulta=/^(?:lembra|voce lembra|o que conversamos|o que falamos|quando falamos|recupere|revise|vamos revisar|quais assuntos|quais temas)/.test(chave(t));
  if(!memoriaConsulta&&!["proposta","conversa","contexto"].includes(r.tipo)){
    d.episodios.unshift({id:++d.contador,tema:valido(assunto)?assunto:null,pergunta:texto(confirmacao&&antes.proposta?antes.proposta:t,300),resposta:texto(r.texto,2000),tipo:texto(r.tipo,40),data:agora});
    d.episodios=d.episodios.slice(0,500);
    if(valido(assunto)){
      let item=d.temas.find(e=>e.tema===assunto);
      if(!item){item={tema:assunto,visitas:0,aprendizados:0,ultima:agora};d.temas.unshift(item)}
      item.visitas++;if(r.tipo==="ensino")item.aprendizados++;item.ultima=agora;d.temas.sort((a,b)=>b.ultima.localeCompare(a.ultima));d.temas=d.temas.slice(0,200);
    }
  }
  if(antes&&r.tipo==="ensino"){
    for(const f of c.fatos){const old=antes.fatos.find(x=>x.chave===f.chave);if(old&&old.resposta!==f.resposta)d.revisoes.unshift({pergunta:f.pergunta,anterior:old.resposta,atual:f.resposta,data:agora})}
    d.revisoes=d.revisoes.slice(0,100);
  }
}
function existe(c,s){return c.fatos.some(f=>chave(f.pergunta)==="o que e "+s||tema(chave(f.pergunta).replace(/^o que e\s+/,""))===s)||(c.cognicao?.relacoes||[]).some(r=>r.s===s||r.o===s)}
function consulta(c,svc,s){if(c.linguagem){c.linguagem.topico=s;c.linguagem.pendente=null}const q="O que é "+s+"?";return svc.dialogar(c,q,svc)||svc.resolver(c,q)}
export function dialogarMemoria(c,t,svc){
  const d=estado(c),q=chave(t);
  if(d.pendente){
    const p=d.pendente;d.pendente=null;if(c.linguagem)c.linguagem.pendente=null;
    if(/^(sim|s|confirmo|correto|pode|isso)$/.test(q)){
      if(p.tipo==="sinonimo"){
        if(!existe(c,p.alvo)||existe(c,p.alias)||d.sinonimos.some(e=>e.alias===p.alvo||e.alvo===p.alias)||d.sinonimos.length>=100&&!d.sinonimos.some(e=>e.alias===p.alias))return resposta("desconhecido","Não posso associar esses termos sem preservar os conceitos anteriores.","Associação rejeitada");
        const old=d.sinonimos.find(e=>e.alias===p.alias);if(old)old.alvo=p.alvo;else d.sinonimos.push({alias:p.alias,alvo:p.alvo});if(c.linguagem)c.linguagem.topico=p.alvo;
        registrar(c,"Associação","Sinônimo confirmado: "+p.alias+" → "+p.alvo);
        return resposta("ensino","Combinado. Vou reconhecer "+p.alias+" como "+p.alvo+".","Associação confirmada");
      }
      if(p.tipo==="hipotese"){try{if(svc.deduzir(c,p.s,p.o).estado==="nao"||svc.deduzir(c,p.s,p.o).estado==="contradicao")throw Error("Há uma relação conflitante. Revise antes de confirmar.");svc.ensinarRelacao(c,p.s,"isa",p.o);if(c.linguagem)c.linguagem.topico=p.s;return resposta("ensino","Registrei essa relação que você confirmou.","Hipótese confirmada")}catch(e){return resposta("desconhecido",e.message,"Registro preservado")}}
    }
    if(/^(nao|n|cancelar|cancela|nao guarde)$/.test(q))return resposta("conversa","Certo, não alterei meus conhecimentos.","Proposta descartada");
  }
  if(c.linguagem?.pendente&&c.linguagem.pendente.tipo!=="pergunta")return null;
  const alias=q.match(/^(?:sinonimo:?\s*|(?:a palavra |o termo )?)(.+?)\s+(?:e sinonimo de|significa o mesmo que|tambem pode ser chamado de)\s+(.+)$/);
  if(alias&&!t.trim().endsWith("?")){
    const a=tema(alias[1]),b=tema(alias[2]);
    if(!valido(a)||!valido(b)||a===b||!existe(c,b)||existe(c,a)||d.sinonimos.some(e=>e.alias===b))return resposta("desconhecido","Para ensinar um sinônimo, primeiro preciso conhecer o conceito de destino; não vou substituir um conceito já conhecido.","Associação não realizada");
    d.pendente={tipo:"sinonimo",alias:a,alvo:b};if(c.linguagem)c.linguagem.pendente=null;
    return resposta("proposta","Posso usar "+a+" como outra forma de dizer "+b+"?","Aguardando confirmação");
  }
  const lembrar=q.match(/^(?:voce se lembra do que (?:falamos|conversamos) sobre|o que (?:falamos|conversamos) sobre|quando falamos de|recupere (?:a )?conversa sobre)\s+(.+)$/);
  if(lembrar){const s=localizar(d,lembrar[1]),e=buscarEpisodios(c,s,10).filter(e=>e.tema===s).slice(0,3);if(c.linguagem)c.linguagem.pendente=null;
    if(!e.length)return resposta("contexto","Não encontrei uma conversa registrada sobre "+s+".","Memória episódica");
    return resposta("contexto","Encontrei "+e.length+" registro(s) sobre "+s+". Em "+new Date(e[0].data).toLocaleDateString("pt-BR")+", você disse: «"+e[0].pergunta+"». Eu respondi: «"+e[0].resposta+"». Esse é um registro histórico, não uma nova confirmação do conteúdo.","Memória episódica",e.map(x=>x.data+" · "+x.pergunta+" → "+x.resposta));
  }
  if(/^(?:quais (?:assuntos|temas) (?:ja )?(?:conversamos|aprendemos|estudamos)|o que ja aprendemos juntos)$/.test(q)){
    const nomes=d.temas.slice(0,8).map(x=>x.tema);return resposta("contexto",nomes.length?"Já conversamos sobre "+nomes.join(", ")+".":"Ainda não tenho assuntos registrados.","Consolidação por assunto");
  }
  if(/^(?:vamos revisar|o que devo ensinar|o que voce quer aprender|o que precisamos revisar|tem alguma pergunta)$/.test(q)){
    if(c.linguagem)c.linguagem.pendente=null;const item=svc.curiosidade(c)[0];return resposta("conversa",item?item.texto:"Não encontrei uma dúvida pendente. Podemos explorar um conceito novo.","Revisão e curiosidade");
  }
  const revisao=q.match(/^o que mudou (?:na|sobre a|sobre) (?:definicao de\s+)?(.+)$/);
  if(revisao){const s=tema(revisao[1]),r=d.revisoes.find(e=>tema(chave(e.pergunta).replace(/^o que e\s+/,""))===s);return resposta("contexto",r?"Antes eu guardava «"+r.anterior+"». Depois da sua correção, passei a guardar «"+r.atual+"».":"Não encontrei revisões registradas sobre "+s+".","Histórico de correções")}
  const pergunta=q.match(/^(?:voce sabe )?(?:o que (?:e|sao)|qual o significado de|me explica|me explique|defina|me fale sobre|pode me explicar o que e)\s+(.+)$/);
  if(pergunta){
    const s=tema(pergunta[1]),alvo=localizar(d,s);
    if(valido(alvo)&&(alvo!==s||/^(?:me explica|pode me explicar)/.test(q))){
      const r=consulta(c,svc,alvo);if(r)return {...r,detalhes:[...(alvo!==s?["Sinônimo confirmado: "+s+" → "+alvo]:[]),...(r.detalhes||[])]};
    }
  }
  const hipotese=q.match(/^(?:sera que|entao talvez)\s+(.+?)\s+e\s+(.+)$/);
  if(hipotese){
    const s=localizar(d,hipotese[1]),o=localizar(d,hipotese[2]);if(!valido(s)||!valido(o)||s===o)return null;
    const r=svc.deduzir(c,s,o);
    if(r.estado!=="incerto")return svc.resolver(c,s+" é "+o+"?");
    if(!existe(c,s)||!existe(c,o))return resposta("desconhecido","Preciso conhecer melhor os dois conceitos antes de formular uma hipótese.","Conhecimento insuficiente");
    d.pendente={tipo:"hipotese",s,o};if(c.linguagem)c.linguagem.pendente=null;return resposta("proposta","Não tenho prova de que "+s+" é "+o+". Você confirma essa hipótese como um ensinamento?","Hipótese não comprovada");
  }
  return null;
}
export function resumoMemoriaAvancada(c){const d=estado(c);return {episodios:d.episodios.length,temas:d.temas.slice(0,10),sinonimos:d.sinonimos.slice(),revisoes:d.revisoes.slice(0,10),pendente:d.pendente}}
export function restaurarMemoriaAvancada(origem,novo){
  const d=memoriaAvancadaNova(),x=origem?.memoriaAvancada;
  if(x&&typeof x==="object"){
    const vistos=new Set();
    for(const e of (Array.isArray(x.episodios)?x.episodios:[]).slice(0,500))if(e&&Number.isSafeInteger(e.id)&&e.id>0&&!vistos.has(e.id)&&data(e.data)&&typeof e.pergunta==="string"&&typeof e.resposta==="string"){vistos.add(e.id);d.episodios.push({id:e.id,tema:valido(e.tema)?e.tema:null,pergunta:texto(e.pergunta,300),resposta:texto(e.resposta,2000),tipo:texto(e.tipo,40),data:e.data});d.contador=Math.max(d.contador,e.id)}
    for(const e of (Array.isArray(x.temas)?x.temas:[]).slice(0,200))if(e&&valido(e.tema)&&data(e.ultima)&&Number.isSafeInteger(e.visitas)&&e.visitas>=0&&!d.temas.some(a=>a.tema===e.tema))d.temas.push({tema:e.tema,visitas:Math.min(e.visitas,1e6),aprendizados:Number.isSafeInteger(e.aprendizados)?Math.max(0,Math.min(e.aprendizados,e.visitas)):0,ultima:e.ultima});
    for(const e of (Array.isArray(x.revisoes)?x.revisoes:[]).slice(0,100))if(e&&data(e.data)&&typeof e.pergunta==="string"&&typeof e.anterior==="string"&&typeof e.atual==="string")d.revisoes.push({pergunta:texto(e.pergunta,300),anterior:texto(e.anterior,2000),atual:texto(e.atual,2000),data:e.data});
    for(const e of (Array.isArray(x.sinonimos)?x.sinonimos:[]).slice(0,100))if(e&&valido(e.alias)&&valido(e.alvo)&&e.alias!==e.alvo&&!existe(novo,e.alias)&&existe(novo,e.alvo)&&!d.sinonimos.some(a=>a.alias===e.alias||a.alias===e.alvo||a.alvo===e.alias))d.sinonimos.push({alias:e.alias,alvo:e.alvo});
  }else{
    for(const e of (novo.cognicao?.episodios||[]).slice().reverse()){if(!data(e.data))continue;d.episodios.unshift({id:++d.contador,tema:null,pergunta:texto(e.pergunta,300),resposta:texto(e.resposta,2000),tipo:texto(e.tipo,40),data:e.data})}
  }
  novo.memoriaAvancada=d;
}
