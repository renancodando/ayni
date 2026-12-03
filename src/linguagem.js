/** @author RNCWEB — Renan Pereira Fabres | @version 0.8.0 | @copyright 2026 RNCWEB */
import {normalizar,ensinarFato,ensinar,registrar} from "./cerebro.js";
import {expandirInformal,interpretarCotidiano} from "./language/informal.js";
const limpa=t=>normalizar(t).replace(/[?!.]+$/,"").trim();
const semArtigo=t=>limpa(t).replace(/^(o|a|os|as|um|uma|uns|umas)\s+/,"");
const palavras=t=>limpa(t).match(/[a-z0-9]+/g)||[];
const comuns=new Set("o a os as um uma de do da dos das e em por para com que se eu voce me te ele ela isso isto sobre qual quais como quem onde quando pode poderia voce sabe falar explique dizer diga quero gostaria saber mais".split(" "));
const termos=t=>palavras(t).filter(p=>!comuns.has(p));
const classes=["saudacao","agradecimento","despedida","bem-estar"];
const sementes=[
  ["oi","saudacao"],["ola","saudacao"],["e ai","saudacao"],["bom dia","saudacao"],["boa tarde","saudacao"],["boa noite","saudacao"],["oi ayni","saudacao"],
  ["obrigado","agradecimento"],["obrigada","agradecimento"],["muito obrigado","agradecimento"],["valeu","agradecimento"],["agradeco","agradecimento"],
  ["tchau","despedida"],["ate logo","despedida"],["ate mais","despedida"],["nos vemos","despedida"],
  ["tudo bem","bem-estar"],["como voce esta","bem-estar"],["como vai","bem-estar"],["esta tudo bem","bem-estar"],["como esta hoje","bem-estar"]
];
const largura=128;
function hash(t){let n=2166136261;for(const c of t)n=Math.imul(n^c.charCodeAt(0),16777619);return (n>>>0)%largura}
function vetor(t){
  const ws=palavras(t),x=Array(largura).fill(0);
  for(const w of ws){x[hash("w:"+w)]+=1;for(let i=0;i<w.length-2;i++)x[hash("g:"+w.slice(i,i+3))]+=.35}
  for(let i=1;i<ws.length;i++)x[hash("b:"+ws[i-1]+" "+ws[i])]+=.6;
  const n=Math.hypot(...x)||1;return x.map(v=>v/n);
}
function softmax(z){const m=Math.max(...z),e=z.map(v=>Math.exp(v-m)),s=e.reduce((a,b)=>a+b,0);return e.map(v=>v/s)}
const cache=new WeakMap();
export function linguagemNova(){return {topico:null,pendente:null,estilo:"natural",exemplos:[],vocabulario:{},ultima:null}}
const dados=c=>c.linguagem??=linguagemNova();
function modelo(d){
  const assinatura=JSON.stringify(d.exemplos),ant=cache.get(d);if(ant?.assinatura===assinatura)return ant;
  const amostras=[...sementes.filter(([t])=>!d.exemplos.some(e=>e.frase===t)),...d.exemplos.map(e=>[e.frase,e.intencao])].map(([t,k])=>({x:vetor(t),k:classes.indexOf(k)}));
  const w=classes.map(()=>Array(largura).fill(0)),b=classes.map(()=>0),perdas=[];
  for(let ep=0;ep<65;ep++){
    let perda=0;
    for(const e of amostras){const p=softmax(w.map((r,j)=>b[j]+r.reduce((s,v,i)=>s+v*e.x[i],0)));perda-=Math.log(Math.max(1e-12,p[e.k]));for(let j=0;j<w.length;j++){const delta=p[j]-(j===e.k?1:0);b[j]-=.12*delta;for(let i=0;i<largura;i++)w[j][i]-=.12*delta*e.x[i]}}
    perdas.push(perda/amostras.length);
  }
  const m={assinatura,w,b,perdas,perda:perdas.at(-1),amostras:amostras.length};cache.set(d,m);return m;
}
export function classificar(c,t){
  const d=dados(c),m=modelo(d),p=pontuar(m,vetor(t));
  const ordem=classes.map((intencao,i)=>({intencao,score:p[i]})).sort((a,b)=>b.score-a.score);
  const q=limpa(t),exato=[...d.exemplos.map(e=>[e.frase,e.intencao]),...sementes].find(e=>e[0]===q);
  const grupo=ordem[0].intencao,lexico=new Set([...sementes,...d.exemplos.map(e=>[e.frase,e.intencao])].filter(e=>e[1]===grupo).flatMap(e=>palavras(e[0])));
  const tokens=palavras(t).filter(w=>w!=="ayni"),cobertura=tokens.filter(w=>lexico.has(w)).length/Math.max(1,tokens.length);
  return {intencao:exato?.[1]||(ordem[0].score>=.8&&ordem[0].score-ordem[1].score>=.45&&cobertura>=.8&&tokens.length<=5?grupo:null),scores:ordem,perda:m.perda,amostras:m.amostras};
}
function pontuar(m,x){return softmax(m.w.map((r,j)=>m.b[j]+r.reduce((s,v,i)=>s+v*x[i],0)))}
export function ensinarIntencao(c,t,intencao){
  const d=dados(c),frase=limpa(t);
  if(!frase||frase.length>120||!classes.includes(intencao))throw Error("Frase ou intenção inválida.");
  const antigo=d.exemplos.find(e=>e.frase===frase);
  if(!antigo&&d.exemplos.length>=100)throw Error("Limite de cem exemplos de intenção.");
  const anterior=modelo(d),candidato={...d,exemplos:d.exemplos.map(e=>({...e}))};
  const ex=candidato.exemplos.find(e=>e.frase===frase);if(ex)ex.intencao=intencao;else candidato.exemplos.push({frase,intencao});
  const novo=modelo(candidato);
  const preservados=[...sementes.filter(([t])=>!d.exemplos.some(e=>e.frase===t)),...d.exemplos.map(e=>[e.frase,e.intencao])].filter(([t])=>t!==frase);
  const aval=preservados.map(([t,k])=>{const x=vetor(t),j=classes.indexOf(k);return {antes:pontuar(anterior,x)[j],depois:pontuar(novo,x)[j]}});
  const perda=arr=>arr.reduce((s,v)=>s-Math.log(Math.max(1e-12,v)),0)/Math.max(1,arr.length);
  if(aval.some(v=>v.antes>=.8&&v.depois<v.antes-.2)||perda(aval.map(v=>v.depois))>perda(aval.map(v=>v.antes))+.05)throw Error("O novo exemplo degradou o reconhecimento anterior; preservei o modelo anterior. Tente uma frase mais distinta.");
  d.exemplos=candidato.exemplos;cache.set(d,novo);d.ultima=null;
  registrar(c,"Linguagem","Intenção confirmada: "+frase+" → "+intencao+" · "+aval.length+" exemplos anteriores reavaliados.");
  return classificar(c,frase);
}
function observar(d,t){
  for(const p of new Set(termos(t).filter(w=>w.length>=2&&w.length<=40&&!["constructor","prototype","__proto__"].includes(w)))){
    if(Object.hasOwn(d.vocabulario,p))d.vocabulario[p]=Math.min(1e6,d.vocabulario[p]+1);
    else if(Object.keys(d.vocabulario).length<1000)d.vocabulario[p]=1;
  }
}
function resposta(tipo,texto,nivel,detalhes=[]){return {tipo,texto,nivel,detalhes}}
const perguntaDef=/^(?:(?:voce\s+)?sabe\s+)?(?:o que (?:e|sao)|qual (?:e )?o significado de|defina|explique(?: o que e)?|me explique(?: o que e)?)\s+(.+)$/;
function assunto(t){const s=semArtigo(t);return s&&s.length<=100&&/^[a-z0-9][a-z0-9 -]*$/.test(s)?s:null}
function canonica(t){const q=limpa(t),m=q.match(perguntaDef);return m?assunto(m[1]):null}
export function definicaoConfirmada(c,t){const tema=canonica(t),f=tema?fatoDoTema(c,tema):null;return !!f&&!f.conflito;}
const fatosDoTema=(c,s)=>c.fatos.filter(f=>canonica(f.pergunta)===s);
function fatoDoTema(c,s){
  const candidatos=fatosDoTema(c,s);
  if(!candidatos.length)return null;
  if(new Set(candidatos.map(f=>limpa(f.resposta))).size>1)return {conflito:true,detalhes:candidatos.map(f=>f.pergunta+" → "+f.resposta)};
  return candidatos[0];
}
function relacoesTema(c,s){return (c.cognicao?.relacoes||[]).filter(r=>r.s===s||r.o===s)}
function associar(c,s){
  const ts=termos(s);if(!ts.length)return [];
  return c.fatos.map(f=>{const ks=new Set(termos(f.pergunta)),inter=ts.filter(t=>ks.has(t)).length;return {f,score:inter/Math.max(ts.length,ks.size,1)}}).filter(x=>x.score>=.5).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.f);
}
function propor(d,p){d.pendente=p;return resposta("proposta",p.tipo==="intencao"?"Você quer que eu reconheça «"+p.frase+"» como "+(p.intencao==="saudacao"?"saudação":p.intencao)+"?":p.tipo==="estilo"?"Você prefere respostas "+(p.estilo==="breve"?"mais curtas":"naturais e explicativas")+"?":p.tipo==="relacao"?"Posso guardar que "+p.s+(p.relacao==="nao"?" não é ":" é ")+p.o+"?":p.tipo==="exemplo"?"Posso guardar o exemplo "+p.nome+"("+p.a+"; "+p.b+") = "+p.r+"?":"Posso guardar esta explicação sobre "+p.tema+": «"+p.texto+"»?", "Aguardando confirmação",["Responda sim para salvar, não para cancelar."])}
function aceitar(c,d,svc){
  const p=d.pendente;d.pendente=null;
  try{
    if(p.tipo==="definicao"){const antigo=fatoDoTema(c,p.tema);if(antigo?.conflito)throw Error("Há definições conflitantes; revise a memória.");ensinarFato(c,antigo?.pergunta||"O que é "+p.tema+"?",p.texto);d.topico=p.tema;return resposta("ensino","Guardei sua explicação sobre "+p.tema+". "+(d.estilo==="breve"?"":"Quer me ensinar outra coisa?"),"Memória confirmada")}
    if(p.tipo==="relacao"){const r=svc.ensinarRelacao(c,p.s,p.relacao,p.o);d.topico=r.s;return resposta("ensino","Aprendi que "+r.s+(r.tipo==="nao"?" não é ":" é ")+r.o+".","Relação confirmada")}
    if(p.tipo==="exemplo"){ensinar(c,p.nome,p.a,p.b,p.r);return resposta("ensino","Guardei o exemplo de "+p.nome+".","Exemplo confirmado")}
    if(p.tipo==="intencao"){ensinarIntencao(c,p.frase,p.intencao);return resposta("ensino","Aprendi essa maneira de falar.","Classificador atualizado")}
    if(p.tipo==="estilo"){d.estilo=p.estilo;return resposta("ensino","Combinado. Vou usar esse estilo.","Preferência confirmada")}
  }catch(e){return resposta("desconhecido","Não consegui salvar: "+e.message,"Registro preservado")}
  return resposta("desconhecido","Não há ensinamento para confirmar.","Conhecimento insuficiente");
}
function definicoesAssociadas(c,s,svc){
  const categorias=new Set((c.cognicao?.relacoes||[]).filter(r=>r.tipo==="isa").map(r=>r.o));
  const out=[];
  for(const tema of categorias){if(tema===s)continue;const f=fatoDoTema(c,tema);if(f&&!f.conflito&&svc.deduzir(c,s,tema).estado==="sim")out.push({tema,f});if(out.length>=3)break}
  return out;
}
function descrever(c,d,s,svc){
  d.topico=s;const f=fatoDoTema(c,s);
  if(f?.conflito)return resposta("contradicao","Tenho explicações diferentes sobre "+s+". Qual delas devo manter?","Conflito detectado",f.detalhes);
  if(f)return resposta("memoria",f.resposta,"Memória confirmada",["Recuperei: "+f.pergunta]);
  const rel=relacoesTema(c,s).filter(r=>r.s===s);
  const positivas=rel.filter(r=>r.tipo==="isa");
  if(positivas.length){
    const provas=positivas.map(r=>({r,d:svc.deduzir(c,r.s,r.o).estado}));
    if(provas.some(x=>x.d==="contradicao"))return resposta("contradicao","Há relações conflitantes sobre "+s+".","Conflito detectado");
    const associadas=definicoesAssociadas(c,s,svc);
    return resposta("memoria","Pelo que você me ensinou, "+positivas.map(r=>r.s+" é "+r.o).join("; ")+"."+(associadas.length&&d.estilo!=="breve"?" Sobre "+associadas[0].tema+", você me ensinou: "+associadas[0].f.resposta:""),"Memória semântica",associadas.map(a=>"Relação comprovada: "+s+" é "+a.tema+"; memória: "+a.f.pergunta));
  }
  const sugestoes=associar(c,s).filter(x=>canonica(x.pergunta)!==s);
  d.pendente={tipo:"pergunta",tema:s};
  return resposta("desconhecido","Ainda não sei o que é "+s+". Você pode me explicar?"+(sugestoes.length&&d.estilo!=="breve"?" Encontrei conhecimentos parecidos, mas não vou tratá-los como a mesma coisa.":""),"Curiosidade contextual",sugestoes.map(f=>"Memória relacionada: "+f.pergunta));
}
export function dialogar(c,t,svc){
  const d=dados(c),q=limpa(t);observar(d,t);d.ultima=null;
  let r;
  const p=d.pendente;
  if(p&&p.tipo!=="pergunta"){
    if(/^(sim|s|isso|correto|pode|pode guardar|confirmo|exatamente)$/.test(q))return aceitar(c,d,svc);
    if(/^(nao|n|cancela|cancelar|nao guarde|nao salve)$/.test(q)){d.pendente=null;return resposta("conversa","Tudo bem, não guardei essa informação.","Proposta descartada")}
    // Uma nova mensagem nunca confirma implicitamente a anterior.
    d.pendente=null;
  }
  if(p?.tipo==="pergunta"&&/^(nao sei|nao quero|cancelar|cancela|nao)$/.test(q)){d.pendente=null;return resposta("conversa","Tudo bem. Podemos falar de outro assunto.","Curiosidade cancelada")}
  const explicito=q.match(/^quando eu disser\s+["“]?(.+?)["”]?,?\s+(?:entenda|reconheca)\s+como\s+(saudacao|agradecimento|despedida|bem-estar)$/);
  if(explicito){const frase=limpa(explicito[1]);if(frase.length<=120)return propor(d,{tipo:"intencao",frase,intencao:explicito[2]})}
  if(/^(?:prefiro|quero|use|responda com)\s+(?:respostas\s+)?(?:curtas|breves|respostas curtas)$/.test(q))return propor(d,{tipo:"estilo",estilo:"breve"});
  if(/^(?:prefiro|quero|use)\s+(?:respostas\s+)?(?:naturais|detalhadas|explicativas)$/.test(q))return propor(d,{tipo:"estilo",estilo:"natural"});
  // Operações, comandos e fatos exatos têm precedência sobre o classificador.
  if(/^aprenda:/.test(q)||t.includes("(")||/ultimo resultado/.test(q)){d.pendente=null;return null;}
  if(c.fatos.some(f=>f.chave===q)&&!canonica(q)){d.pendente=null;return null;}
  const exemplo=q.match(/^(.+?)\s+(?:de\s+)?(-?\d+(?:[.,]\d+)?)\s+(?:e|com)\s+(-?\d+(?:[.,]\d+)?)\s+(?:e|da|resulta em|igual a)\s+(-?\d+(?:[.,]\d+)?)$/);if(exemplo&&!t.trim().endsWith("?")){const nome=limpa(exemplo[1]),[a,b,r]=exemplo.slice(2).map(v=>Number(v.replace(",",".")));if(/^[a-z][a-z0-9 -]{0,39}$/.test(nome)&&[a,b,r].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))return propor(d,{tipo:"exemplo",nome,a,b,r});}
  const matematica=q.match(/^(?:(?:quanto (?:e|da)|calcule|calcular|qual (?:e )?o resultado de)\s+)?(-?\d+(?:[.,]\d+)?)\s*([+*/×÷−-])\s*(-?\d+(?:[.,]\d+)?)(?:\s*=\s*(-?\d+(?:[.,]\d+)?))?$/);
  if(matematica){
    const [,x,sinal,y,z]=matematica,opcoes={"+":["somar","soma","adicao"],"-":["subtrair","subtracao","diminuir"],"−":["subtrair","subtracao","diminuir"],"*":["multiplicar","multiplicacao","produto"],"×":["multiplicar","multiplicacao","produto"],"/":["dividir","divisao","quociente"],"÷":["dividir","divisao","quociente"]}[sinal],nome=opcoes.find(k=>Object.hasOwn(c.operacoes,k))||opcoes[0],a=Number(x.replace(",",".")),b=Number(y.replace(",","."));
    d.pendente=null;if(![a,b].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))return resposta("desconhecido","Os valores ultrapassam o limite de 1 milhão.","Limite numérico");
    if(z!==undefined&&!t.trim().endsWith("?")){const r=Number(z.replace(",","."));if(Number.isFinite(r)&&Math.abs(r)<=1e6)return propor(d,{tipo:"exemplo",nome,a,b,r});return resposta("desconhecido","O resultado ultrapassa o limite de 1 milhão.","Limite numérico")}
    if(z!==undefined)return resposta("desconhecido","Faça a pergunta sem indicar o resultado, para eu tentar responder.","Consulta ambígua");
    return svc.resolver(c,nome+" de "+a+" e "+b);
  }
  if(/\d/.test(q)){d.pendente=null;const solicitacao=q.match(/^(?:voce pode|pode|por favor|quero que voce|me ajuda a)\s+(.+)$/);if(solicitacao)return svc.resolver(c,solicitacao[1]);return null;}
  const exato=c.fatos.find(f=>f.chave===q);
  if(exato){const tema=canonica(exato.pergunta);if(tema){d.topico=tema;const f=fatoDoTema(c,tema);if(f?.conflito)return descrever(c,d,tema,svc)}d.pendente=null;return null}
  let tema=canonica(q);
  if(tema&&["isso","isto","ele","ela","esse","essa"].includes(tema))tema=d.topico;
  if(tema){d.pendente=null;return descrever(c,d,tema,svc)}
  const m=q.match(/^(?:me fale|fale|conte|me conte|o que (?:voce )?sabe)\s+(?:mais\s+)?sobre\s+(.+)$/);
  if(m){tema=/^(isso|isto|ele|ela)$/.test(m[1])?d.topico:assunto(m[1]);if(tema&&!/^(?:me fale|fale|conte|me conte) mais sobre (?:isso|isto|ele|ela)$/.test(q)){d.pendente=null;return descrever(c,d,tema,svc)}}
  if(/^(?:e\s+)?(?:o que mais|me fale mais(?: sobre (?:isso|isto|ele|ela))?|fale mais(?: sobre (?:isso|isto|ele|ela))?|conte mais(?: sobre (?:isso|isto|ele|ela))?|me explique melhor|explique melhor|por que|porque|e sobre isso)$/.test(q)&&d.topico){
    const s=d.topico,rs=relacoesTema(c,s),f=fatoDoTema(c,s),associadas=definicoesAssociadas(c,s,svc);
    if(f?.conflito)return descrever(c,d,s,svc);
    if(associadas.length)return resposta("memoria",associadas.map(a=>"Sobre "+a.tema+", você me ensinou: "+a.f.resposta).join(" "),"Associação de conhecimentos",associadas.map(a=>"Relação comprovada: "+s+" é "+a.tema));
    if(rs.length)return resposta("memoria","Também encontrei estas relações: "+rs.slice(0,6).map(r=>r.s+(r.tipo==="nao"?" não é ":" é ")+r.o).join("; ")+".","Associação de conhecimentos");
    return resposta("conversa",f?"Por enquanto, só tenho a explicação que você me ensinou sobre "+s+". Quer acrescentar algo?":"Ainda preciso aprender mais sobre "+s+".","Limite do conhecimento");
  }
  if(/^(?:qual (?:e )?o assunto|sobre o que (?:estamos|estavamos) falando)$/.test(q))return resposta("contexto",d.topico?"Estamos falando sobre "+d.topico+".":"Ainda não definimos um assunto.","Contexto conversacional");
  if(/^(?:quem e voce|qual (?:e )?seu nome|quem e ayni)$/.test(q))return resposta("conversa","Sou Ayni, um sistema experimental que aprende com os seus ensinamentos.","Identidade do sistema");
  if(/^(?:voce lembra de|lembra de|voce se lembra de)\s+(.+)$/.test(q)){const s=assunto(q.replace(/^(?:voce lembra de|lembra de|voce se lembra de)\s+/,""));if(s)return descrever(c,d,s,svc)}
  // Pronomes só são substituídos quando o assunto está explícito na memória.
  if(d.topico&&t.trim().endsWith("?")&&/^(?:e )?(?:ele|ela|isso|isto)\s+(?:nao\s+)?e\s+/.test(q)){
    const entrada=q.replace(/^(?:e )?(?:ele|ela|isso|isto)\s+/,d.topico+" ")+"?",rr=svc.resolver(c,entrada);
    if(rr.tipo!=="desconhecido")return {...rr,detalhes:["Contexto: "+d.topico,...rr.detalhes||[]]};
    return resposta("desconhecido","Ainda não sei se "+entrada.replace("?","")+".","Conhecimento insuficiente");
  }
  if(/^(?:oi|ola|e ai)(?: ayni)?[!,.? ]+(?:tudo bem|como voce esta|como vai)$/.test(q))return resposta("conversa","Oi! Estou funcionando e pronta para aprender. Como você está?","Saudação e conversa");
  const informal=interpretarCotidiano(t,c.cognicao?.episodios?.[0]?.pergunta);
  if(informal){
    d.pendente=null;
    return resposta("conversa",informal.texto,"Conversa cotidiana",[informal.sinal]);
  }
  const intencaoOriginal=classificar(c,t);
  const expandida=expandirInformal(t);
  const intencao=!intencaoOriginal.intencao&&expandida!==t?classificar(c,expandida):intencaoOriginal;d.ultima={frase:t.slice(0,300),scores:intencao.scores};
  if(intencao.intencao){
    d.pendente=null;
    const falas={saudacao:"Oi! O que vamos conversar ou aprender hoje?",agradecimento:"De nada! Gosto de poder ajudar no que aprendo.",despedida:"Até mais! Meus ensinamentos confirmados ficam guardados.", "bem-estar":"Estou funcionando e pronta para aprender. Como você está?"};
    return resposta("conversa",falas[intencao.intencao],"Intenção linguística",["Classificador local: "+intencao.intencao+"; pontuação "+(intencao.scores.find(x=>x.intencao===intencao.intencao).score*100).toFixed(1)+"%. Não é uma medida calibrada de confiança."]);
  }
  if(t.trim().endsWith("?")){d.pendente=null;return null;}
  if(p?.tipo==="pergunta"&&t.trim().length>=5){
    const outra=t.trim().match(/^(.+?)\s+(?:não\s+)?(?:é|são)\s+(.+)$/iu);
    const outroAssunto=outra&&assunto(outra[1]);
    if(outroAssunto&&outroAssunto!==p.tema){d.pendente=null;}else{
    const texto=t.trim().replace(/[.!]+$/,"");
    if(!/^(?:nao|sim|ok|beleza|legal|certo|entendi|talvez|hoje|amanha|ontem|eu\s|voce\s)/.test(q)){
      d.topico=p.tema;return propor(d,{tipo:"definicao",tema:p.tema,texto});
    }
    d.pendente=null;
    }
  }
  const corrigir=t.match(/^(?:na verdade|corrigindo),?\s+(.+?)\s+(?:é|significa|quer dizer)\s+(.+)$/iu);
  if(corrigir){const tema=assunto(corrigir[1]);if(tema&&fatoDoTema(c,tema))return propor(d,{tipo:"definicao",tema,texto:corrigir[2].trim()})}
  const def=q.match(/^(?:corrigindo,?\s+)?(.+?)\s+(?:significa|quer dizer)\s+(.+)$/);
  if(def){const s=assunto(def[1]),original=t.match(/(?:significa|quer dizer)\s+(.+)/iu);if(s&&original?.[1])return propor(d,{tipo:"definicao",tema:s,texto:original[1].trim()})}
  const rel=q.match(/^(.+?)\s+(nao\s+)?(?:e|sao)\s+(.+)$/);
  if(rel&& !/^(?:eu|voce|hoje|amanha|ontem|isso|isto|ele|ela)\b/.test(q)){
    const s=assunto(rel[1]),o=assunto(rel[3]);if(s&&o&&s!==o)return propor(d,{tipo:"relacao",s,relacao:rel[2]?"nao":"isa",o});
  }
  if(/^(estou bem|to bem|tudo certo|bem|legal|otimo|entendi|certo|ok|beleza)$/.test(q))return resposta("conversa","Certo! Sobre o que você gostaria de conversar?","Conversa");
  return resposta("desconhecido","Ainda não entendi bem essa mensagem. Você pode explicar de outro jeito?","Conhecimento insuficiente");
}
export function resumoLinguagem(c){
  const d=dados(c),m=modelo(d);return {palavras:Object.keys(d.vocabulario).length,amostras:m.amostras,perda:m.perda,topico:d.topico,estilo:d.estilo,ultima:d.ultima,pendente:d.pendente,exemplos:d.exemplos.slice()};
}
export function instantaneoLinguagem(c,fraseDemonstracao){
  const d=dados(c),m=modelo(d);
  const entradas=fraseDemonstracao?vetor(fraseDemonstracao):d.ultima?vetor(d.ultima.frase):null;
  return {
    classes:[...classes], pesos:m.w.map(linha=>linha.slice()), vieses:m.b.slice(), perdas:m.perdas.slice(),
    entradas, pontuacoes:entradas?pontuar(m,entradas):null,
    definicoes:d.topico?fatosDoTema(c,d.topico).map(f=>f.resposta):[],
    vocabulario:Object.entries(d.vocabulario).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"pt-BR")),
  };
}
export function restaurarLinguagem(origem,novo){
  const d=linguagemNova(),x=origem?.linguagem;
  if(x&&typeof x==="object"){
    d.topico=typeof x.topico==="string"?assunto(x.topico):null;d.estilo=x.estilo==="breve"?"breve":"natural";
    const vistos=new Set();
    for(const e of (Array.isArray(x.exemplos)?x.exemplos:[]).slice(0,100))if(e&&typeof e.frase==="string"&&e.frase.length<=120&&classes.includes(e.intencao)&&!vistos.has(limpa(e.frase))){vistos.add(limpa(e.frase));d.exemplos.push({frase:limpa(e.frase),intencao:e.intencao})}
    for(const [k,v] of Object.entries(x.vocabulario||{}).slice(0,1000))if(/^[a-z0-9]{2,40}$/.test(k)&&!["constructor","prototype","__proto__"].includes(k)&&Number.isSafeInteger(v)&&v>0&&v<=1e6)d.vocabulario[k]=v;
    // Propostas não confirmadas nunca sobrevivem à restauração.
  }
  novo.linguagem=d;
}
