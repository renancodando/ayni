/** @author RNCWEB — Renan Pereira Fabres
 * @version 1.0.0
 * @copyright 2026 RNCWEB
 * @project rncweb.ayni
 */
import {normalizar,consultar,perguntar,hipoteses,avaliarHipotese,registrar} from "./cerebro.js";
import {frente,avaliarValidacao,validarRede} from "./rede.js";
import {consultarPonte,registrarFluxo} from "./modular.js";
import {dialogar,definicaoConfirmada} from "./linguagem.js";
import {dialogarMemoria,instantaneoMemoria,registrarExperiencia} from "./memoria-avancada.js";
import {dialogarNucleo,registrarCiclo} from "./nucleo.js";
import {dialogarV1,respostaAprendida} from "./dialogo-neural.js";
import {pedidoCriativo} from "./language/ayni-lm/estrategia.js";

export function cognicaoNova(){return {relacoes:[],duvidas:[],episodios:[],ultima:null}}
const dados=c=>c.cognicao??=cognicaoNova();
const limpo=t=>normalizar(t).replace(/[?!.]+$/,"").trim();
function conceito(t,plural=false){
  let s=limpo(t);plural=plural||/^(os|as|uns|umas)\s/.test(s);
  s=s.replace(/^(o|a|os|as|um|uma|uns|umas)\s+/,"");
  if(plural)s=s.split(" ").map(w=>{
    if(w==="seres")return "ser";if(w==="animais")return "animal";if(w==="papeis")return "papel";
    if(w.endsWith("oes"))return w; // formas ambíguas ficam explícitas
    if(w.endsWith("ais")&&w.length>4)return w.slice(0,-3)+"al";
    if(/[oa]s$/.test(w)&&w.length>3)return w.slice(0,-1);
    return w;
  }).join(" ");
  if(!s||s.length>100||!/^[a-z0-9][a-z0-9 -]*$/.test(s))throw Error("Use conceitos curtos, sem pontuação.");
  return s;
}
export function ensinarRelacao(c,sujeito,tipo,objeto,plural=false){
  const d=dados(c),s=conceito(sujeito,plural),o=conceito(objeto,plural);
  if(!["isa","nao"].includes(tipo)||s===o&&tipo==="isa")throw Error("Relação inválida.");
  const existente=d.relacoes.find(r=>r.s===s&&r.o===o&&r.tipo===tipo);
  if(existente)return existente;
  if(d.relacoes.length>=1000)throw Error("Limite de 1.000 relações.");
  const r={s,o,tipo};d.relacoes.push(r);registrar(c,"Conceito",s+(tipo==="isa"?" é ":" não é ")+o);
  return r;
}
export function deduzir(c,sujeito,objeto){
  const s=conceito(sujeito),o=conceito(objeto),rel=dados(c).relacoes;
  const adj=new Map(),neg=new Map();
  for(const r of rel){const m=r.tipo==="isa"?adj:neg;if(!m.has(r.s))m.set(r.s,[]);m.get(r.s).push(r)}
  const caminhos=new Map([[s,[]]]),fila=[s];let pos=0;
  while(pos<fila.length){const x=fila[pos++];for(const r of adj.get(x)||[])if(!caminhos.has(r.o)){caminhos.set(r.o,[...caminhos.get(x),r]);fila.push(r.o)}}
  const positivo=caminhos.get(o);let negativo=null;
  for(const [x,p] of caminhos){const r=(neg.get(x)||[]).find(r=>r.o===o);if(r){negativo=[...p,r];break}}
  // Não tratar identidade vazia de conceito desconhecido como prova.
  const sim=!!positivo&&(positivo.length>0||rel.some(r=>r.s===s||r.o===s)),nao=!!negativo;
  const conflitoPremissa=positivo?.find(r=>(neg.get(r.s)||[]).some(n=>n.o===r.o));
  if(sim&&conflitoPremissa&&!negativo){const contra=(neg.get(conflitoPremissa.s)||[]).find(n=>n.o===conflitoPremissa.o);return {s,o,estado:"contradicao",positivo,negativo:[contra]};}
  return {s,o,estado:sim&&nao?"contradicao":sim?"sim":nao?"nao":"incerto",positivo:sim?positivo:null,negativo};
}
const frase=r=>r.s+(r.tipo==="isa"?" é ":" não é ")+r.o;
function interpretar(t){
  const q=limpo(t),m=q.match(/^(.+?)\s+(nao\s+)?(e|sao)\s+(.+)$/);
  if(!m)return null;
  return {s:conceito(m[1],m[3]==="sao"),o:conceito(m[4],m[3]==="sao"),tipo:m[2]?"nao":"isa"};
}
function prova(d){
  const linhas=[];
  if(d.positivo)linhas.push("Prova positiva: "+(d.positivo.map(frase).join(" → ")||"identidade do conceito."));
  if(d.negativo)linhas.push("Prova negativa: "+d.negativo.map(frase).join(" → "));
  return linhas;
}
function auditar(c,nome,a,b,valor,tipo){
  const o=c.operacoes[nome],ex=o?.exemplos||[];
  if(tipo==="memoria")return {nivel:"Exemplo confirmado",detalhes:["Resultado registrado diretamente pelo usuário."]};
  const fora=["a","b"].some((k,i)=>[a,b][i]<Math.min(...ex.map(e=>e[k]))||[a,b][i]>Math.max(...ex.map(e=>e[k])));
  const candidatos=hipoteses(ex).map(h=>avaliarHipotese(h,a,b));
  const divergente=candidatos.some(v=>Math.abs(v-valor)>1e-6*Math.max(1,Math.abs(valor)));
  return {nivel:divergente?"Hipóteses divergentes":fora?"Extrapolação":"Hipótese compatível",detalhes:[ex.length+" exemplos conhecidos.",fora?"Entrada fora da faixa observada.":"Entrada dentro da faixa observada (não garante acerto).",divergente?"Modelos compatíveis com os exemplos discordam nesta entrada.":"Não foi encontrada divergência entre os modelos ajustáveis.", "Sem teste independente: não é uma probabilidade de acerto."]};
}

export function consultarIntegrado(c,nome,a,b){
  nome=normalizar(nome);const op=Object.hasOwn(c.operacoes,nome)?c.operacoes[nome]:null,base={...consultar(c,nome,a,b),nome,a,b};
  if(!op)return base;
  const ex=op.exemplos,val=op.validacao||[];
  if(base.tipo==="memoria")return {...base,...auditar(c,nome,a,b,base.valor,base.tipo)};
  const dentro=["a","b"].every((k,i)=>[a,b][i]>=Math.min(...ex.map(e=>e[k]))&&[a,b][i]<=Math.max(...ex.map(e=>e[k])));
  const notas=[],candidatos=[];
  for(const tipo of ["mlp","snn"]){
    const m=c.redes?.[nome+":"+tipo];
    if(!m||!validarRede(m)||!m.epoca||m.revisaoPendente||m.assinatura!==JSON.stringify(ex))continue;
    const f=frente(m,a,b),v=avaliarValidacao(m,ex,val);
    if(!dentro){notas.push(tipo.toUpperCase()+": fora do domínio treinado; previsão descartada.");continue}
    if(!v||v.maximo>.05||!Number.isFinite(f.valor)){notas.push(tipo.toUpperCase()+": ainda não atingiu o critério de validação de 5%.");continue}
    if(f.ganho>1)notas.push("SNN: ganho de faixa "+Number(f.ganho.toPrecision(4))+"; estimativa aproximada.");
    candidatos.push({tipo,valor:f.valor,v});notas.push(tipo.toUpperCase()+": estimativa "+Number(f.valor.toPrecision(7))+" (erro relativo máximo nos exemplos de validação: "+(v.maximo*100).toFixed(2)+"%).");
  }
  const ponte=consultarPonte(c,nome,a,b),pontes=ponte?[{alvo:nome,sinais:ponte.sinais}]:[];
  if(ponte)notas.push("Ponte neural: estimativa "+Number(ponte.valor.toPrecision(7))+" por "+ponte.sinais.length+" sinais de outras operações.");
  if(Number.isFinite(base.valor)){
    const audit=auditar(c,nome,a,b,base.valor,base.tipo);
    const hs=hipoteses(ex),reservados=val.filter(e=>!ex.some(x=>x.a===e.a&&x.b===e.b));
    const conflito=reservados.some(e=>hs.some(h=>{const v=avaliarHipotese(h,e.a,e.b);return !Number.isFinite(v)||Math.abs(v-e.r)>1e-6*Math.max(1,Math.abs(e.r))}));
    if(conflito)return {tipo:"desconhecido",nome,a,b,texto:"A hipótese matemática contradiz exemplos de validação. Preciso revisar os ensinamentos.",nivel:"Validação inconsistente",detalhes:[...audit.detalhes,...notas,"Ao menos um exemplo reservado não corresponde à hipótese. Nenhuma resposta numérica foi confirmada."]};
    return {...base,...audit,pontes,detalhes:[...audit.detalhes,...notas,...(reservados.length?[reservados.length+" exemplos reservados compatíveis com a hipótese."]:[]),"Resposta selecionada: modelo simbólico "+base.modelo+"."]};
  }
  if(hipoteses(ex).length)return {...base,nivel:"Hipótese indefinida ou divergente",detalhes:notas};
  if(ponte)candidatos.push({tipo:"ponte",valor:ponte.valor,v:{maximo:ponte.p.maximo}});
  candidatos.sort((a,b)=>a.v.maximo-b.v.maximo);
  if(candidatos.length&&candidatos.every(r=>Math.abs(r.valor-candidatos[0].valor)<=.05*Math.max(1,Math.abs(candidatos[0].valor)))){
    const r=candidatos[0],valor=Number(r.valor.toPrecision(8));
    return {tipo:"inferencia",nome,a,b,valor,modelo:r.tipo,pontes,texto:"Minha estimativa neural ("+r.tipo.toUpperCase()+") é "+valor+". Você pode confirmar ou corrigir?",nivel:"Estimativa neural validada em amostras",detalhes:[...notas,"A validação não garante acerto em novas entradas."]};
  }
  return {...base,nivel:"Conhecimento insuficiente",detalhes:notas};
}

function analisarExpressao(t){
  const fonte=limpo(t).replace(/^(calcule|calcular)\s+/,"");let i=0,n=0;
  function esp(){while(/\s/.test(fonte[i]||"")&&i<fonte.length)i++}
  function expr(prof){
    if(++n>40||prof>8)throw Error("Expressão muito extensa.");
    esp();const rest=fonte.slice(i),num=rest.match(/^-?\d+(?:[.,]\d+)?/);
    if(num){i+=num[0].length;return {num:Number(num[0].replace(",","."))}}
    const m=rest.match(/^([a-z][a-z0-9 -]{0,39})\s*\(/);
    if(!m)throw Error("Use operação(valor; valor).");
    i+=m[0].length;const a=expr(prof+1);esp();if(fonte[i++]!==";")throw Error("Separe os argumentos com ponto e vírgula (;).");const b=expr(prof+1);esp();if(fonte[i++]!==")")throw Error("Feche os parênteses.");
    return {nome:m[1].trim(),a,b};
  }
  const arvore=expr(0);esp();if(i!==fonte.length||!arvore.nome)throw Error("Expressão inválida.");
  return arvore;
}
function avaliarExpressao(c,n,passos){
  if(Object.hasOwn(n,"num")){if(!Number.isFinite(n.num)||Math.abs(n.num)>1e6)throw Error("Entrada fora do limite de 1 milhão.");return n.num}
  const a=avaliarExpressao(c,n.a,passos),b=avaliarExpressao(c,n.b,passos);
  if(Math.max(Math.abs(a),Math.abs(b))>1e6)throw Error("Resultado intermediário fora do limite de 1 milhão.");
  const r=consultarIntegrado(c,n.nome,a,b);
  if(!Number.isFinite(r.valor))throw Error(r.texto);
  const audit=r.nivel?r:auditar(c,n.nome,a,b,r.valor,r.tipo);
  if(audit.nivel==="Hipóteses divergentes")throw Error("A operação "+n.nome+" tem hipóteses divergentes; preciso de mais exemplos.");
  passos.push({nome:n.nome,a,b,valor:r.valor,nivel:audit.nivel,modelo:r.modelo,pontes:r.pontes||[]});return r.valor;
}
function registrarDuvida(c,t){
  const d=dados(c),chave=limpo(t);
  if(!chave||d.duvidas.some(q=>limpo(q)===chave))return;
  d.duvidas.unshift(t.slice(0,300));d.duvidas=d.duvidas.slice(0,100);
}
export function resolver(c,t,{aprender=false}={}){
  const texto=String(t).trim(),q=limpo(texto);
  if(!q)return {tipo:"desconhecido",texto:"Escreva uma pergunta."};
  if(texto.includes("(")&&!c.fatos.some(f=>f.chave===q)){
    const passos=[];
    try{const valor=avaliarExpressao(c,analisarExpressao(q),passos);return {tipo:"composicao",texto:"Resultado: "+valor+".",valor,passos,nivel:passos.every(p=>p.nivel==="Exemplo confirmado")?"Composição de exemplos":"Composição de hipóteses",detalhes:passos.map(p=>p.nome+"("+p.a+"; "+p.b+") = "+p.valor+" · "+p.nivel)}}
    catch(e){return {tipo:"desconhecido",texto:e.message,detalhes:passos.map(p=>p.nome+" → "+p.valor)}}
  }
  if(/^aprenda:\s*/.test(q)){
    try{const r=interpretar(q.replace(/^aprenda:\s*/,""));if(!r)throw Error("Use «aprenda: cachorro é um animal».");if(aprender){ensinarRelacao(c,r.s,r.tipo,r.o);return {tipo:"ensino",texto:"Aprendi que "+frase(r)+".",detalhes:["Relação gravada na memória semântica."]}}}
    catch(e){return {tipo:"desconhecido",texto:e.message}}
  }
  if(texto.endsWith("?")){
    let r=null;try{r=interpretar(q)}catch{}
    if(r){
      const d=deduzir(c,r.s,r.o),invert=r.tipo==="nao";
      if(d.estado==="contradicao")return {tipo:"contradicao",texto:"Encontrei informações contraditórias sobre "+d.s+" e "+d.o+". Preciso que você revise os ensinamentos.",nivel:"Conflito detectado",detalhes:prova(d)};
      const fato=c.fatos.find(f=>f.chave===q);
      if(d.estado!=="incerto"){
        const sim=(d.estado==="sim")!==invert;
        if(fato&&/^(sim|nao)\b/.test(limpo(fato.resposta))&&(/^sim\b/.test(limpo(fato.resposta)))!==sim)return {tipo:"contradicao",texto:"A memória textual e o grafo discordam. Revise os ensinamentos.",nivel:"Conflito detectado",detalhes:[...prova(d),"Memória textual: "+fato.resposta]};
        return {tipo:"deducao",texto:(sim?"Sim. ":"Não. ")+d.s+(d.estado==="sim"?" é ":" não é ")+d.o+".",nivel:"Dedução a partir do que você ensinou",detalhes:prova(d)};
      }
    }
  }
  let base=perguntar(c,texto);
  if(base.nome&&Number.isFinite(base.a)&&Number.isFinite(base.b))return consultarIntegrado(c,base.nome,base.a,base.b);
  if(Number.isFinite(base.valor)){
    let nome=base.nome;if(nome){nome=normalizar(nome);const audit=auditar(c,nome,base.a,base.b,base.valor,base.tipo);
    if(audit.nivel==="Hipóteses divergentes")return {tipo:"desconhecido",texto:"Minhas hipóteses divergem. Preciso de mais exemplos para responder.",...audit};
    return {...base,...audit};}
  }
  return {...base,nivel:base.tipo==="memoria"?"Memória textual":"Conhecimento insuficiente"};
}
export function prepararResposta(c,t,{executar=(_nome,acao)=>acao()}={}){
  const anterior=c.modular?.contexto,q=limpo(t),antes=instantaneoMemoria(c),svc={resolver,ensinarRelacao,deduzir,dialogar,curiosidade,consultarIntegrado};
  const criacao=executar("roteamento de criação",()=>pedidoCriativo(t));
  if(criacao)return {
    resultado:{tipo:"desconhecido",texto:"Não consegui gerar uma história neste modo.",nivel:"Pedido de criação"},
    contextoUsado:false,antes,svc,criacao,
  };
  let r=executar("diálogo neural",()=>dialogarV1(c,t,svc))||
    executar("investigação",()=>dialogarNucleo(c,t,svc))||
    executar("memória episódica",()=>dialogarMemoria(c,t,svc))||
    executar("linguagem própria",()=>dialogar(c,t,svc));
  let contextoUsado=false;
  if(r){contextoUsado=r.detalhes?.some(e=>e.startsWith("Contexto:"))||false;}
  else if(/^(ultimo resultado|qual foi o ultimo resultado|repita o ultimo resultado)$/.test(q)){
    r=anterior?{tipo:"contexto",valor:anterior.valor,texto:"O último resultado foi "+anterior.valor+".",nivel:"Memória temporal",detalhes:[anterior.texto]}:{tipo:"desconhecido",texto:"Ainda não tenho um resultado numérico anterior."};contextoUsado=!!anterior;
  }else{
    let entrada=t;
    if(anterior&&!/^aprenda:/.test(q)&&/(?:\(|;|\bde\s+|\be\s+|\bcom\s+)\s*(?:ultimo resultado|último resultado)(?=\s*(?:[;)]|\be\b|\bcom\b|[?!.]*$))/iu.test(t)){
      const valor=anterior.valor.toFixed(12).replace(/\.?0+$/,"")||"0";
      entrada=t.replace(/(?:último|ultimo) resultado/giu,valor);contextoUsado=true;
    }
    r=executar("raciocínio e consulta",()=>resolver(c,entrada,{aprender:true}));
    if(r.tipo==="desconhecido"&&r.texto.startsWith("Ainda não sei responder."))r={...r,texto:"Ainda não sei responder a isso. Pode me explicar de outra maneira?"};
    if(contextoUsado)r={...r,detalhes:["Memória temporal: reutilizei "+anterior.valor+".",...(r.detalhes||[])]};
  }
  r=executar("resposta aprendida",()=>respostaAprendida(c,t,r));
  return {resultado:r,contextoUsado,antes,svc};
}

export function concluirResposta(c,t,{resultado:r,contextoUsado,antes,svc,criacao}){
  if(criacao){
    for(const modulo of [c.conversaNeural,c.nucleo,c.memoriaAvancada,c.linguagem]){
      if(modulo)modulo.pendente=null;
    }
  }
  registrarExperiencia(c,t,r,antes);
  registrarFluxo(c,t,r,contextoUsado);
  const d=dados(c);
  if(r.tipo==="contradicao"||(r.tipo==="desconhecido"&&(/\?$/.test(t.trim())||/^(calcule|quanto|qual|quem|como|onde|quando|por que|o que)\b/.test(limpo(t))||t.includes("("))))registrarDuvida(c,t);
  d.ultima={pergunta:t.slice(0,2400),texto:r.texto.slice(0,2000),tipo:r.tipo,nivel:r.nivel||"Registro",detalhes:(r.detalhes||[]).slice(0,40)};
  d.episodios.unshift({pergunta:d.ultima.pergunta,resposta:d.ultima.texto,tipo:r.tipo,data:new Date().toISOString(),...(r.origem?{origem:r.origem}:{})});d.episodios=d.episodios.slice(0,100);
  registrarCiclo(c,t,r,svc);
  return r;
}
export function conversar(c,t){
  return concluirResposta(c,t,prepararResposta(c,t));
}

export function curiosidade(c){
  const d=dados(c),itens=[];
  for(const q of d.duvidas){if(definicaoConfirmada(c,q))continue;const r=resolver(c,q);if(r.tipo==="desconhecido"||r.tipo==="contradicao")itens.push({tipo:"Pergunta pendente",texto:q,acao:r.tipo==="contradicao"?"revisar":"pergunta"})}
  for(const [nome,o] of Object.entries(c.operacoes))if(!hipoteses(o.exemplos).length)itens.push({tipo:"Prática",texto:"Pode me ensinar mais exemplos de "+nome+"?",acao:"operacao",nome});
  const sujeitos=new Set(d.relacoes.map(r=>r.s));
  for(const o of new Set(d.relacoes.filter(r=>r.tipo==="isa").map(r=>r.o)))if(!sujeitos.has(o))itens.push({tipo:"Conceito",texto:"A qual categoria pertence "+o+"?",acao:"conceito",nome:o});
  return itens.slice(0,30);
}
export function restaurarCognicao(origem,novo){
  const d=cognicaoNova(),x=origem?.cognicao;if(!x||typeof x!=="object"){novo.cognicao=d;return}
  const vistos=new Set();
  for(const r of (Array.isArray(x.relacoes)?x.relacoes:[]).slice(0,1000))try{if(!r||typeof r.s!=="string"||typeof r.o!=="string"||!["isa","nao"].includes(r.tipo))continue;const s=conceito(r.s),o=conceito(r.o),k=JSON.stringify([s,r.tipo,o]);if(!vistos.has(k)&&!(s===o&&r.tipo==="isa")){vistos.add(k);d.relacoes.push({s,o,tipo:r.tipo})}}catch{}
  d.duvidas=(Array.isArray(x.duvidas)?x.duvidas:[]).filter(q=>typeof q==="string"&&q.length<=300).slice(0,100);
  d.episodios=(Array.isArray(x.episodios)?x.episodios:[]).filter(e=>e&&typeof e.pergunta==="string"&&typeof e.resposta==="string"&&typeof e.tipo==="string"&&typeof e.data==="string"&&Number.isFinite(Date.parse(e.data))).slice(0,100).map(e=>({pergunta:e.pergunta.slice(0,2400),resposta:e.resposta.slice(0,2000),tipo:e.tipo.slice(0,40),data:e.data,...(["ayni-lm","webllm-legado","vinculo-contextual","intencao-neural"].includes(e.origem)?{origem:e.origem}:{})}));
  const u=x.ultima;if(u&&typeof u.pergunta==="string"&&typeof u.texto==="string")d.ultima={pergunta:u.pergunta.slice(0,2400),texto:u.texto.slice(0,2000),tipo:String(u.tipo||"").slice(0,40),nivel:String(u.nivel||"").slice(0,100),detalhes:(Array.isArray(u.detalhes)?u.detalhes:[]).filter(s=>typeof s==="string").slice(0,40).map(s=>s.slice(0,1000))};
  novo.cognicao=d;
}
