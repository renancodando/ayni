/** @author RNCWEB — Renan Pereira Fabres | @version 0.9.0 | @copyright 2026 RNCWEB */
import {normalizar,registrar} from "./cerebro.js";
const qkey=t=>normalizar(t).replace(/[?!.]+$/,"").trim();
const conceito=t=>qkey(t).replace(/^(o|a|os|as|um|uma|uns|umas)\s+/,"");
const valido=t=>typeof t==="string"&&/^[a-z0-9][a-z0-9 -]{0,99}$/.test(t);
const predicado=t=>typeof t==="string"&&t.length>0&&t.length<=140&&/^[a-z0-9][a-z0-9 -]*$/.test(t);
const tipos=["propriedade","causa"];
const agora=()=>new Date().toISOString();
const dataOk=t=>typeof t==="string"&&Number.isFinite(Date.parse(t));
const chave=(s,t,o)=>JSON.stringify([s,t,o]);
const resposta=(tipo,texto,nivel,detalhes=[])=>({tipo,texto,nivel,detalhes});
export function nucleoNovo(){return {afirmacoes:[],objetivos:[],feedback:[],revisoes:[],ciclos:0,pendente:null,ultimo:null,perguntadas:[],foco:null,memoriaAtiva:[],transicoes:[]}}
const estado=c=>c.nucleo??=nucleoNovo();
const lista=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
const alias=(c,s)=>c.memoriaAvancada?.sinonimos?.find(e=>e.alias===s)?.alvo||s;
const nome=(c,s)=>alias(c,conceito(s));
const conhecidos=c=>new Set([...Object.keys(c.operacoes),...(c.cognicao?.relacoes||[]).flatMap(r=>[r.s,r.o]),...c.fatos.flatMap(f=>{const m=qkey(f.pergunta).match(/^(?:(?:voce )?sabe )?(?:o que (?:e|sao)|defina|qual o significado de)\s+(.+)$/);return m?[conceito(m[1])]:[]}),...estado(c).afirmacoes.flatMap(e=>e.t==="causa"?[e.s,e.o]:[e.s])].filter(valido));
function clear(c){if(c.linguagem)c.linguagem.pendente=null;if(c.memoriaAvancada)c.memoriaAvancada.pendente=null}
function registrarEvento(c,t,texto){registrar(c,t,texto)}
export function guardarAfirmacao(c,s,t,o,positivo=true,{corrigir=false}={}){
  s=nome(c,s);o=t==="causa"?nome(c,o):qkey(o);
  if(!valido(s)||!predicado(o)||!tipos.includes(t)||typeof positivo!=="boolean"||t==="causa"&&s===o)throw Error("Use conceitos curtos e distintos.");
  const d=estado(c),id=chave(s,t,o),old=d.afirmacoes.find(e=>e.id===id);
  if(old&&old.positivo!==positivo&&!corrigir)throw Error("Há uma afirmação contrária. Use «corrigir: ...» para propor revisão.");
  if(old){if(old.positivo!==positivo){d.revisoes.unshift({id,anterior:old.positivo,atual:positivo,data:agora()});d.revisoes=d.revisoes.slice(0,100);old.positivo=positivo;old.data=agora()}return old}
  if(d.afirmacoes.length>=600)throw Error("Limite de 600 afirmações.");
  const a={id,s,t,o,positivo,data:agora()};d.afirmacoes.push(a);registrarEvento(c,"Conhecimento relacional",s+" · "+t+" · "+o+" · "+(positivo?"sim":"não"));return a;
}
// Arestas causais são relatos ensinados, não comprovação científica.
export function cadeiaCausal(c,origem,destino){
  const s=nome(c,origem),o=nome(c,destino),d=estado(c),direta=d.afirmacoes.find(e=>e.s===s&&e.t==="causa"&&e.o===o);
  const adj=new Map();for(const a of d.afirmacoes)if(a.t==="causa"&&a.positivo){if(!adj.has(a.s))adj.set(a.s,[]);adj.get(a.s).push(a)}
  const fila=[{v:s,passos:[]}],vistos=new Set([s]);let i=0,passos=null;
  while(i<fila.length&&i<600){const x=fila[i++];if(x.passos.length>=8)continue;for(const a of adj.get(x.v)||[]){if(vistos.has(a.o))continue;const p=[...x.passos,a];if(a.o===o){passos=p;break}vistos.add(a.o);fila.push({v:a.o,passos:p})}if(passos)break}
  return {s,o,estado:direta?.positivo===false?(passos?"conflito":"negado"):direta?.positivo?"direto":passos?"hipotese":"incerto",passos:passos||[]};
}
export function compararConceitos(c,a,b){
  a=nome(c,a);b=nome(c,b);const d=estado(c),p=s=>new Set(d.afirmacoes.filter(e=>e.s===s&&e.t==="propriedade"&&e.positivo).map(e=>e.o)),x=p(a),y=p(b);
  const categorias=s=>new Set((c.cognicao?.relacoes||[]).filter(e=>e.s===s&&e.tipo==="isa"&&!(c.cognicao?.relacoes||[]).some(n=>n.s===s&&n.o===e.o&&n.tipo==="nao")).map(e=>e.o));
  const ca=categorias(a),cb=categorias(b);
  return {a,b,comuns:[...x].filter(v=>y.has(v)),categorias:[...ca].filter(v=>cb.has(v)),somenteA:[...x].filter(v=>!y.has(v)),somenteB:[...y].filter(v=>!x.has(v))};
}
export function induzir(c,categoria){
  const s=nome(c,categoria),d=estado(c),membros=[...new Set((c.cognicao?.relacoes||[]).filter(r=>r.tipo==="isa"&&r.o===s&&!(c.cognicao?.relacoes||[]).some(n=>n.s===r.s&&n.o===s&&n.tipo==="nao")).map(r=>r.s))].slice(0,100);
  const votos=new Map();
  for(const a of d.afirmacoes)if(a.t==="propriedade"&&membros.includes(a.s)){const v=votos.get(a.o)||{propriedade:a.o,sim:[],nao:[]};v[a.positivo?"sim":"nao"].push(a.s);votos.set(a.o,v)}
  return [...votos.values()].filter(v=>v.sim.length>=2&&!v.nao.length).map(v=>({...v,categoria:s,total:membros.length,cobertura:v.sim.length/Math.max(1,membros.length)})).sort((a,b)=>b.sim.length-a.sim.length||a.propriedade.localeCompare(b.propriedade)).slice(0,8);
}
// Propagação recorrente de ativação sobre ligações armazenadas, sem pesos inventados.
export function ativarAssociacoes(c,origens){
  const d=estado(c),nos=[...new Set([...origens,...conhecidos(c)])].slice(0,180),idx=new Map(nos.map((v,i)=>[v,i])),arestas=new Map();
  function ligar(s,o,w){if(!idx.has(s)||!idx.has(o)||s===o)return;const a=idx.get(s),b=idx.get(o);if(!arestas.has(a))arestas.set(a,new Map());const m=arestas.get(a);m.set(b,(m.get(b)||0)+w)}
  for(const r of c.cognicao?.relacoes||[])if(r.tipo==="isa"&&!(c.cognicao?.relacoes||[]).some(n=>n.s===r.s&&n.o===r.o&&n.tipo==="nao")){ligar(r.s,r.o,1);ligar(r.o,r.s,1)}
  for(const e of d.afirmacoes)if(e.t==="causa"&&e.positivo){ligar(e.s,e.o,1);ligar(e.o,e.s,.5)}
  for(const e of d.transicoes){ligar(e.de,e.para,Math.min(20,e.contagem))}
  const seed=nos.map(n=>origens.includes(n)?1:0),soma=seed.reduce((a,b)=>a+b,0)||1;
  let v=seed.map(x=>x/soma);const passos=[];
  for(let k=0;k<6;k++){
    const novo=seed.map(x=>.35*x/soma);
    for(let i=0;i<v.length;i++){const m=arestas.get(i),total=m?[...m.values()].reduce((a,b)=>a+b,0):0;if(!total){novo[i]+=.65*v[i];continue}for(const [j,w] of m)novo[j]+=.65*v[i]*w/total}
    v=novo;passos.push(v.reduce((a,b)=>a+b,0));
  }
  return {passos,ativos:nos.map((n,i)=>({tema:n,ativacao:v[i]})).filter(e=>e.ativacao>1e-8).sort((a,b)=>b.ativacao-a.ativacao).slice(0,12)};
}
function pendente(c,p,texto){clear(c);estado(c).pendente=p;return resposta("proposta",texto,"Aguardando confirmação")}
function reconhecer(t){
  const corrigir=/^corrigir:\s*/i.test(t),s=t.replace(/^corrigir:\s*/i,"").trim(),q=qkey(s);
  const p=q.match(/^(.+?)\s+(nao\s+)?(?:tem a propriedade de|possui a propriedade|possui|tem)\s+(.+)$/);
  if(p)return {s:conceito(p[1]),t:"propriedade",o:qkey(p[3]),positivo:!p[2],corrigir};
  const causal=q.match(/^(.+?)\s+(nao\s+)?(?:causa|provoca|produz como efeito)\s+(.+)$/);
  if(causal)return {s:conceito(causal[1]),t:"causa",o:conceito(causal[3]),positivo:!causal[2],corrigir};
  return null;
}
function tarefas(c,svc){
  const d=estado(c),out=[],ids=new Set(),add=(tipo,s,o,prioridade,pergunta,motivo)=>{const id=chave(s,tipo,o||"");if(ids.has(id))return;ids.add(id);out.push({id,tipo,s,o,prioridade,pergunta,motivo})};
  const feedbackVistos=new Set();for(const f of d.feedback){const k=qkey(f.pergunta);if(feedbackVistos.has(k))continue;feedbackVistos.add(k);if(!f.correto)add("feedback",k.slice(0,100),null,95,"Como devo corrigir minha resposta a «"+f.pergunta+"»?","Divergência apontada pelo usuário.");}
  if(d.foco&&!conhecidos(c).has(d.foco))add("conceito",d.foco,null,85,"O que é "+d.foco+"?","Tema escolhido ainda desconhecido.");
  for(const r of c.cognicao?.relacoes||[])if(r.tipo==="isa"&&svc.deduzir(c,r.s,r.o).estado==="contradicao")add("conflito",r.s,r.o,100,"Você confirma que "+r.s+" é "+r.o+", ou devo revisar essa classificação?","Relações incompatíveis.");
  for(const item of svc.curiosidade(c).slice(0,30)){
    if(item.acao==="conceito"){if(!valido(item.nome))continue;add("conceito",item.nome,null,60,"O que é "+item.nome+"?","Categoria citada sem classificação própria.")}
    else if(item.acao==="operacao")add("operacao",item.nome,null,45,"Pode ensinar mais exemplos de "+item.nome+"?","Exemplos insuficientes para inferir um padrão.");
    else add("duvida",qkey(item.texto).slice(0,100),null,item.acao==="revisar"?90:55,item.texto,"Pergunta anteriormente não resolvida.");
  }
  for(const s of [...conhecidos(c)].slice(0,100)){
    if(!d.afirmacoes.some(e=>e.s===s&&e.t==="propriedade"))add("propriedade",s,null,35,"Qual propriedade de "+s+" você pode me ensinar?","Conceito sem propriedades explícitas.");
    for(const h of induzir(c,s).slice(0,2))if(!d.afirmacoes.some(e=>e.s===s&&e.t==="propriedade"&&e.o===h.propriedade))add("inducao",s,h.propriedade,65,"Observei "+h.sim.length+" exemplos de "+s+" com a propriedade "+h.propriedade+". Isso vale para toda a categoria?","Regularidade observada, não uma prova universal.");
  }
  const ativacao=new Map(d.memoriaAtiva.map(e=>[e.tema,e.ativacao]));
  return out.map(t=>({...t,prioridade:t.prioridade+Math.min(20,(ativacao.get(t.s)||0)*20)-(d.perguntadas.includes(t.id)?35:0)+(d.foco&&t.s===d.foco?25:0)})).sort((a,b)=>b.prioridade-a.prioridade||a.id.localeCompare(b.id)).slice(0,40);
}
export function planoAprendizagem(c,svc){return tarefas(c,svc)}
function perguntaAtiva(c,svc){
  const d=estado(c),plano=tarefas(c,svc),t=plano.find(x=>!d.perguntadas.includes(x.id));
  if(!t)return resposta("conversa",plano.length?"Já perguntei sobre as lacunas atuais. Podemos revisar o plano ou explorar outro assunto.":"Não encontrei lacunas no conjunto de conhecimentos registrado. Podemos aprender um tema novo.","Curiosidade");
  d.perguntadas.unshift(t.id);d.perguntadas=d.perguntadas.slice(0,200);d.objetivos=plano.slice(0,12).map(x=>({...x}));
  if(t.tipo==="conceito"){clear(c);const r=svc.dialogar(c,"O que é "+t.s+"?",svc)||svc.resolver(c,"O que é "+t.s+"?");if(r.tipo==="desconhecido")return r;return resposta("conversa","Você pode explicar a categoria de "+t.s+"? Já tenho: "+r.texto,"Curiosidade ativa");}
  if(t.tipo==="inducao")return pendente(c,{tipo:"afirmacao",s:t.s,t:"propriedade",o:t.o,positivo:true},t.pergunta);
  if(t.tipo==="propriedade"){clear(c);d.pendente={tipo:"solicitar-propriedade",s:t.s};return resposta("conversa",t.pergunta+" Responda com uma propriedade ou diga que não sabe.","Curiosidade ativa");}
  return resposta("conversa",t.pergunta,"Curiosidade ativa",[t.motivo]);
}
export function registrarCiclo(c,t,r,svc){
  const d=estado(c);d.ciclos=Math.min(1e7,d.ciclos+1);
  const atual=c.linguagem?.topico,anterior=d.ultimo?.tema;
  if(valido(atual)&&valido(anterior)&&atual!==anterior){
    let e=d.transicoes.find(v=>v.de===anterior&&v.para===atual);if(!e&&d.transicoes.length<200){e={de:anterior,para:atual,contagem:0};d.transicoes.push(e)}if(e)e.contagem=Math.min(1e6,e.contagem+1);
  }
  if(valido(atual))d.memoriaAtiva=ativarAssociacoes(c,[atual]).ativos;
  d.ultimo={pergunta:String(t).slice(0,300),tipo:r.tipo,nivel:String(r.nivel||"Registro").slice(0,100),tema:valido(atual)?atual:null,data:agora()};
  if(r.tipo==="ensino"||r.tipo==="contradicao"||d.ciclos%5===0)d.objetivos=tarefas(c,svc).slice(0,12);
}
export function dialogarNucleo(c,t,svc){
  const d=estado(c),q=qkey(t),pergunta=t.trim().endsWith("?");
  if(d.pendente){
    const p=d.pendente;d.pendente=null;
    if(p.tipo==="solicitar-propriedade"){
      if(!pergunta&&!/^(?:nao sei|nao|n|sim|s|cancelar|cancela|oi|ola|claro|ok|beleza|vamos|quero|eu|voce)\b/.test(q)&&!reconhecer(t)&&predicado(q))return pendente(c,{tipo:"afirmacao",s:p.s,t:"propriedade",o:q,positivo:true},"Posso guardar que "+p.s+" possui "+q+"?");
      if(/^(?:nao sei|nao|cancelar|cancela)$/.test(q))return resposta("conversa","Tudo bem. Vou deixar essa lacuna no plano.","Curiosidade adiada");
    }
    if(/^(sim|s|confirmo|correto|pode|isso|claro)$/.test(q)){
      if(p.tipo==="afirmacao")try{const a=guardarAfirmacao(c,p.s,p.t,p.o,p.positivo,{corrigir:p.corrigir});if(c.linguagem)c.linguagem.topico=a.s;return resposta("ensino","Guardei esse conhecimento sobre "+a.s+".","Afirmação confirmada",[a.s+" · "+a.t+" · "+a.o])}catch(e){return resposta("desconhecido",e.message,"Memória preservada")}
      if(p.tipo==="foco"){d.foco=p.s;d.perguntadas=[];return resposta("conversa","Vou priorizar "+p.s+" no meu plano de aprendizagem.","Objetivo confirmado")}
    }
    if(/^(nao|n|cancelar|cancela|nao guarde)$/.test(q))return resposta("conversa","Tudo bem. Não alterei o conhecimento.","Proposta descartada");
  }
  if(c.linguagem?.pendente&&c.linguagem.pendente.tipo!=="pergunta"||c.memoriaAvancada?.pendente)return null;
  if(/^(?:o que (?:voce )?aprendeu hoje|o que aprendeu|como esta seu aprendizado)$/.test(q)){
    const hoje=new Date().toLocaleDateString("pt-BR"),e=(c.memoriaAvancada?.episodios||[]).filter(x=>x.tipo==="ensino"&&new Date(x.data).toLocaleDateString("pt-BR")===hoje),ts=[...new Set(e.map(x=>x.tema).filter(Boolean))],plano=tarefas(c,svc);
    return resposta("contexto","Hoje registrei "+e.length+" experiência(s) de ensino"+(ts.length?", sobre "+ts.slice(0,6).join(", "):"")+". "+(plano.length?"Encontrei "+plano.length+" lacuna(s) no plano atual. Quer explorar uma?":"Não encontrei lacunas no conjunto analisado."),"Autoavaliação",plano.slice(0,4).map(x=>x.motivo+" "+x.pergunta));
  }
  if(/^(?:me faca uma pergunta|pode perguntar|qual sua proxima pergunta|o que voce quer aprender|vamos investigar|quero te ensinar|vamos revisar|tem alguma pergunta)$/.test(q)){clear(c);return perguntaAtiva(c,svc)}
  const foco=q.match(/^(?:vamos estudar|priorize|quero que voce aprenda sobre)\s+(.+)$/);
  if(foco){const s=nome(c,foco[1]);if(valido(s))return pendente(c,{tipo:"foco",s},"Quer que eu priorize "+s+" na aprendizagem?")}
  if(/^(?:qual seu plano|qual e seu plano|plano de aprendizagem|quais suas metas)$/.test(q)){
    const p=tarefas(c,svc).slice(0,5);return resposta("contexto",p.length?"Meu plano é: "+p.map((x,i)=>(i+1)+". "+x.pergunta).join(" "):"Não tenho tarefas pendentes neste momento.","Planejamento",p.map(x=>x.motivo));
  }
  const comparacao=q.match(/^(?:compare|qual (?:e )?a (?:diferenca|semelhanca) entre)\s+(.+?)\s+(?:e|com)\s+(.+)$/)||q.match(/^o que (.+?) tem em comum com (.+)$/);
  if(comparacao){const a=nome(c,comparacao[1]),b=nome(c,comparacao[2]);if(!valido(a)||!valido(b))return null;const r=compararConceitos(c,a,b);return resposta("deducao",(r.comuns.length||r.categorias.length?"Em comum, encontrei "+[...r.categorias.map(x=>"categoria "+x),...r.comuns].join(", ")+". ":"Não encontrei semelhanças confirmadas. ")+(r.somenteA.length?a+": "+r.somenteA.join(", ")+". ":"")+(r.somenteB.length?b+": "+r.somenteB.join(", ")+". ":"")+"A ausência de um registro não prova uma diferença real.","Comparação de evidências")}
  const hipotetico=q.match(/^se (.+?) fosse (.+?), (.+?) seria (.+)$/);
  if(hipotetico){
    const [s,classe,x,alvo]=hipotetico.slice(1).map(v=>nome(c,v));if(![s,classe,x,alvo].every(valido)||s===classe)return null;
    const simulado={cognicao:{relacoes:[...(c.cognicao?.relacoes||[]).map(r=>({...r})),{s,o:classe,tipo:"isa"}]}};
    const r=svc.deduzir(simulado,x,alvo);
    return resposta("deducao","Nesse cenário hipotético, "+(r.estado==="sim"?x+" seria "+alvo+".":r.estado==="nao"?x+" não seria "+alvo+".":r.estado==="contradicao"?"as premissas seriam conflitantes.":"não há informações suficientes para concluir.")+" Não alterei a memória.","Simulação de premissas",["Premissa temporária: "+s+" é "+classe,...(r.positivo||[]).map(e=>e.s+" é "+e.o),...(r.negativo||[]).map(e=>e.s+" não é "+e.o)]);
  }
  const hip=q.match(/^(?:quais propriedades (?:podem ser comuns a|devo investigar em)|formule uma hipotese sobre|o que pode ser verdade sobre)\s+(.+)$/);
  if(hip){const h=induzir(c,hip[1])[0];if(!h)return resposta("desconhecido","Preciso de pelo menos dois exemplos compatíveis, sem contraexemplo registrado.","Evidência insuficiente");return pendente(c,{tipo:"afirmacao",s:h.categoria,t:"propriedade",o:h.propriedade,positivo:true},"Entre "+h.total+" membros registrados de "+h.categoria+", "+h.sim.length+" possuem "+h.propriedade+". É uma hipótese, não uma prova. Você confirma para a categoria?")}
  const causal=q.match(/^(?:por que (.+?) causa (.+?)|(.+?) (?:causa|provoca) (.+?))$/);
  if(pergunta&&causal&&!/\bnao$/.test(causal[3]||"")){const r=cadeiaCausal(c,causal[1]||causal[3],causal[2]||causal[4]);return resposta(r.estado==="incerto"?"desconhecido":r.estado==="conflito"?"contradicao":"deducao",r.estado==="direto"?"Você me ensinou que "+r.s+" causa "+r.o+".":r.estado==="hipotese"?"Encontrei uma cadeia possível: "+[r.s,...r.passos.map(x=>x.o)].join(" → ")+". Isso não demonstra causalidade direta.":r.estado==="negado"?"Você registrou que "+r.s+" não causa "+r.o+".":r.estado==="conflito"?"Há uma negativa direta e uma cadeia indireta possível; preciso de revisão.":"Ainda não conheço uma ligação causal entre esses conceitos.","Raciocínio causal",r.passos.map(x=>x.s+" causa "+x.o))}
  const a=reconhecer(t);
  if(a&&valido(a.s)&&predicado(a.o)&&! /^(?:eu|voce|ele|ela|isso|isto|hoje|amanha|o que|qual|quais)\b/.test(a.s)){
    if(pergunta){const v=d.afirmacoes.find(e=>e.id===chave(nome(c,a.s),a.t,a.t==="causa"?nome(c,a.o):a.o));return resposta(v?"memoria":"desconhecido",v?"De acordo com o que você me ensinou, "+v.s+(v.positivo?" ":" não ")+(v.t==="causa"?"causa ":"possui ")+v.o+".":"Ainda não tenho essa afirmação confirmada.","Consulta relacional")}
    return pendente(c,{tipo:"afirmacao",...a},"Posso "+(a.corrigir?"revisar":"guardar")+" que "+a.s+(a.positivo?" ":" não ")+(a.t==="causa"?"causa ":"possui ")+a.o+"?");
  }
  const propriedades=q.match(/^(?:quais (?:sao )?(?:as )?propriedades de|o que voce sabe sobre as propriedades de)\s+(.+)$/);
  if(propriedades){const s=nome(c,propriedades[1]),p=d.afirmacoes.filter(a=>a.s===s&&a.t==="propriedade");return resposta(p.length?"memoria":"desconhecido",p.length?p.map(a=>a.s+(a.positivo?" possui ":" não possui ")+a.o).join("; ")+".":"Ainda não conheço propriedades confirmadas de "+s+".","Memória relacional")}
  if(/^(?:teste seus conhecimentos|faca uma autoavaliacao|avalie seu aprendizado)$/.test(q)){
    const resultados=[];let total=0,acertos=0,abstencoes=0;
    for(const [n,op] of Object.entries(c.operacoes).slice(0,20))for(const e of (op.testeFinal||[]).slice(0,20)){
      const r=svc.consultarIntegrado(c,n,e.a,e.b);total++;
      if(!Number.isFinite(r.valor)){abstencoes++;resultados.push(n+"("+e.a+"; "+e.b+"): sem previsão");continue}
      const ok=Math.abs(r.valor-e.r)<=.05*Math.max(1,Math.abs(e.r));if(ok)acertos++;resultados.push(n+"("+e.a+"; "+e.b+"): "+(ok?"compatível":"divergente"));
    }
    return resposta("contexto",total?"Avaliei "+total+" exemplos reservados de teste final: "+acertos+" compatíveis (tolerância de 5%), "+abstencoes+" sem previsão e "+(total-acertos-abstencoes)+" divergentes. Não usei esses resultados para treinar.":"Ainda não há exemplos de teste final reservados. Ensine amostras independentes na aba Ensinar.","Autoavaliação independente",resultados.slice(0,40));
  }
  if(/^(?:essa resposta (?:foi|esta) (?:errada|incorreta)|voce errou|essa resposta (?:foi|esta) (?:certa|correta)|voce acertou)$/.test(q)){
    const u=c.cognicao?.ultima;if(!u||["conversa","proposta","ensino"].includes(u.tipo))return resposta("conversa","Não encontrei uma resposta anterior apropriada para avaliar.","Feedback");
    const correto=/\b(certa|correta|acertou)$/.test(q);d.feedback.unshift({pergunta:u.pergunta.slice(0,300),correto,data:agora()});d.feedback=d.feedback.slice(0,100);
    if(!correto){d.perguntadas=[];const qs=c.cognicao.duvidas;if(!qs.includes(u.pergunta)){qs.unshift(u.pergunta);c.cognicao.duvidas=qs.slice(0,100)}}
    return resposta("conversa",correto?"Registrei sua avaliação.":"Registrei a divergência. Você pode me ensinar a informação correta? Não vou alterar a memória sem confirmação.","Feedback registrado");
  }
  return null;
}
export function resumoNucleo(c,svc){const d=estado(c);return {ciclos:d.ciclos,afirmacoes:d.afirmacoes.slice(),plano:tarefas(c,svc).slice(0,12),foco:d.foco,ativacoes:d.memoriaAtiva.slice(),transicoes:d.transicoes.slice(),revisoes:d.revisoes.slice(),feedback:d.feedback.slice(),pendente:d.pendente}}
export function restaurarNucleo(origem,novo){
  const d=nucleoNovo(),x=origem?.nucleo;
  if(x&&typeof x==="object"){
    const ids=new Set();for(const a of lista(x.afirmacoes,600))if(a&&valido(a.s)&&tipos.includes(a.t)&&predicado(a.o)&&typeof a.positivo==="boolean"&&dataOk(a.data)){const id=chave(a.s,a.t,a.o);if(!ids.has(id)&&!(a.t==="causa"&&a.s===a.o)){ids.add(id);d.afirmacoes.push({id,s:a.s,t:a.t,o:a.o,positivo:a.positivo,data:a.data})}}
    d.revisoes=lista(x.revisoes,100).filter(r=>r&&ids.has(r.id)&&typeof r.anterior==="boolean"&&typeof r.atual==="boolean"&&dataOk(r.data)).map(r=>({id:r.id,anterior:r.anterior,atual:r.atual,data:r.data}));
    d.transicoes=lista(x.transicoes,200).filter(e=>e&&valido(e.de)&&valido(e.para)&&e.de!==e.para&&Number.isSafeInteger(e.contagem)&&e.contagem>0).map(e=>({de:e.de,para:e.para,contagem:Math.min(1e6,e.contagem)}));
    d.feedback=lista(x.feedback,100).filter(e=>e&&typeof e.pergunta==="string"&&typeof e.correto==="boolean"&&dataOk(e.data)).map(e=>({pergunta:e.pergunta.slice(0,300),correto:e.correto,data:e.data}));
    d.ciclos=Number.isSafeInteger(x.ciclos)?Math.max(0,Math.min(1e7,x.ciclos)):0;d.foco=valido(x.foco)?x.foco:null;
    d.perguntadas=lista(x.perguntadas,200).filter(v=>typeof v==="string"&&v.length<=350);
  }
  novo.nucleo=d;
  if(valido(novo.linguagem?.topico))d.memoriaAtiva=ativarAssociacoes(novo,[novo.linguagem.topico]).ativos;
}
