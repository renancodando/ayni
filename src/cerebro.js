/** @author RNCWEB — Renan Pereira Fabres | @version 0.3.2 | @copyright 2026 RNCWEB | @project rncweb.ayni */
// Identidade de origem: \u0052\u004e\u0043\u0057\u0045\u0042
function normalizar(t){return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ")}

function cerebroNovo(){return {versao:1,operacoes:{},fatos:[],historico:[],testes:{total:0,acertos:0}}}

function entradas(a,b,n){return [1,a,b,a*b].slice(0,n)}

function ajustar(exemplos,n){
  if(exemplos.length<n)return null;
  const matriz=Array.from({length:n},()=>Array(n+1).fill(0));
  for(const {a,b,r} of exemplos){const x=entradas(a,b,n);for(let i=0;i<n;i++){for(let j=0;j<n;j++)matriz[i][j]+=x[i]*x[j];matriz[i][n]+=x[i]*r}}
  for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(matriz[j][i])>Math.abs(matriz[p][i]))p=j;
    if(Math.abs(matriz[p][i])<1e-9)return null;
    [matriz[i],matriz[p]]=[matriz[p],matriz[i]];const d=matriz[i][i];matriz[i]=matriz[i].map(v=>v/d);
    for(let j=0;j<n;j++)if(j!==i){const f=matriz[j][i];matriz[j]=matriz[j].map((v,k)=>v-f*matriz[i][k])}}
  const pesos=matriz.map(l=>l[n]).map(v=>Math.abs(v-Math.round(v))<1e-8?Math.round(v):v);
  return pesos.every(Number.isFinite)&&exemplos.every(e=>Math.abs(prever(pesos,e.a,e.b)-e.r)<1e-6*Math.max(1,Math.abs(e.r)))?pesos:null
}

function prever(pesos,a,b){const r=entradas(a,b,pesos.length).reduce((s,x,i)=>s+x*pesos[i],0);return Number(r.toPrecision(12))}

function registrar(c,tipo,texto){c.historico.unshift({tipo,texto,data:new Date().toISOString()});c.historico=c.historico.slice(0,200)}

function ensinar(c,nome,a,b,r){
  nome=normalizar(nome);if(!/^[a-z][a-z0-9 -]{0,39}$/.test(nome)||["__proto__","constructor","prototype"].includes(nome)||![a,b,r].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))throw Error("Nome ou números inválidos (limite: 1 milhão).");
  if(!Object.hasOwn(c.operacoes,nome))c.operacoes[nome]={exemplos:[],pesos:null};
  const op=c.operacoes[nome];const anterior=op.exemplos.find(e=>e.a===a&&e.b===b);
  if(anterior)anterior.r=r;else {if(op.exemplos.length>=200)throw Error("Limite de 200 exemplos por operação.");op.exemplos.push({a,b,r})}
  op.pesos=ajustar(op.exemplos,3)||ajustar(op.exemplos,4);
  registrar(c,"Ensino",nome+": "+a+", "+b+" → "+r);
  return op.pesos
}

function consultar(c,nome,a,b){
  nome=normalizar(nome);const op=Object.hasOwn(c.operacoes,nome)?c.operacoes[nome]:null;
  if(!op)return {tipo:"desconhecido",texto:"Ainda não aprendi "+nome+". Você pode me ensinar?"};
  const e=op.exemplos.find(e=>e.a===a&&e.b===b);
  if(e)return {tipo:"memoria",valor:e.r,texto:"Lembro deste exemplo: "+e.r+"."};
  if(!op.pesos)return {tipo:"desconhecido",texto:"Preciso de exemplos diferentes e consistentes para descobrir um padrão."};
  const valor=prever(op.pesos,a,b);
  if(!Number.isFinite(valor))return {tipo:"desconhecido",texto:"Não consegui calcular."};
  return {tipo:"inferencia",valor,texto:"Minha hipótese para "+nome+" de "+a+" e "+b+" é "+valor+". Você pode confirmar ou corrigir?"}
}

function ensinarFato(c,pergunta,resposta){const chave=normalizar(pergunta).replace(/[?!.]+$/,"");if(!chave||!resposta.trim()||chave.length>300||resposta.length>2000)throw Error("Preencha a pergunta e a resposta.");const f=c.fatos.find(x=>x.chave===chave);if(f)f.resposta=resposta.trim();else{if(c.fatos.length>=1000)throw Error("Limite de fatos atingido.");c.fatos.push({chave,pergunta:pergunta.trim(),resposta:resposta.trim()})}registrar(c,"Memória",pergunta)}

function perguntar(c,t){const chave=normalizar(t).replace(/[?!.]+$/,"");const f=c.fatos.find(x=>x.chave===chave);if(f)return {tipo:"memoria",texto:f.resposta};
 const m=chave.match(/^(?:(?:calcule|quanto e|qual e|faca)\s+)?([a-z][a-z0-9 -]*?)\s+(?:de\s+)?(-?\d+(?:[.,]\d+)?)\s*(?:e\s+|com\s+|,\s*|\s+)(-?\d+(?:[.,]\d+)?)$/);
 if(m){const a=Number(m[2].replace(",",".")),b=Number(m[3].replace(",","."));if(Math.max(Math.abs(a),Math.abs(b))<=1e6)return {...consultar(c,m[1],a,b),nome:m[1],a,b}}
 return {tipo:"desconhecido",texto:"Ainda não sei responder. Ensine uma memória ou use o formato «nome da operação de 4 e 3»."}
}

export { normalizar, cerebroNovo, entradas, ajustar, prever, registrar, ensinar, consultar, ensinarFato, perguntar };
