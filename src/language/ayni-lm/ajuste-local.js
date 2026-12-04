import {TOKENS} from "./tokenizador.js";

const limite=.45,maximo=160;
const perfis=new Set(["leve","micro"]);
const manter=[
  {entrada:"Oi, como vai?",saida:"Oi! Como você está?"},
  {entrada:"Tenho uma dúvida, mas faltam informações.",saida:"Que informação está faltando?"},
  {entrada:"Até outro dia!",saida:"Até mais!"},
];

export function restaurarDelta(d){
  if(d==null)return null;
  const vocab=d.perfil==="leve"?1536:4096;
  if(d.versao!==1||!perfis.has(d.perfil)||!(/^[a-f0-9]{64}$/).test(d.base)||
      !Number.isSafeInteger(d.revisao)||d.revisao<0||!Array.isArray(d.coeficientes)||d.coeficientes.length>maximo||
      !d.coeficientes.every(p=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&p[0]>TOKENS.CONTEXTO&&p[0]<vocab&&
        Number.isFinite(p[1])&&Math.abs(p[1])<=limite)||new Set(d.coeficientes.map(p=>p[0])).size!==d.coeficientes.length){
    throw Error("Ajuste de saída inválido.");
  }
  return {versao:1,perfil:d.perfil,base:d.base,revisao:d.revisao,coeficientes:d.coeficientes.map(p=>p.slice())};
}

export function restaurarAjusteLocal(d){
  if(d==null)return {versao:1,autorizado:false,ativo:null,anterior:null,ultimo:null};
  if(d.versao!==1||typeof d.autorizado!=="boolean")throw Error("Preferência de treino incompatível.");
  const u=d.ultimo;
  if(u&&(!perfis.has(u.perfil)||!Number.isSafeInteger(u.revisao)||u.revisao<0||!Number.isFinite(Date.parse(u.data))||
      !["promovido","rejeitado","revertido"].includes(u.estado)||!Number.isInteger(u.alterados)||u.alterados<0||u.alterados>maximo*2||
      ![u.treino,u.validacao,u.retencao].every(x=>Array.isArray(x)&&x.length===2&&x.every(m=>Number.isFinite(m)&&m>=0)))){
    throw Error("Métrica de ajuste local inválida.");
  }
  return {versao:1,autorizado:d.autorizado,ativo:restaurarDelta(d.ativo),anterior:restaurarDelta(d.anterior),ultimo:u||null};
}

export function deltaCompativel(d,manifesto){
  return d?.base===manifesto.weights.sha256&&d.perfil===manifesto.profile?restaurarDelta(d):null;
}

function preparar(modelo,pares){
  const {tokenizador:t,inferencia}=modelo;
  const dados=[];
  for(const p of pares){
    const entrada=t.codificar(p.entrada).slice(0,54);
    const alvo=t.codificar(p.saida).slice(0,34);
    if(!entrada.length||!alvo.length)continue;
    const sessao=inferencia.sessao();
    for(const id of [TOKENS.BOS,TOKENS.USUARIO,...entrada])sessao.passo(id,{logits:false});
    let anterior=TOKENS.AYNI;
    for(const id of [...alvo,TOKENS.EOS]){
      dados.push({vetor:sessao.passo(anterior).logits.slice(),id});
      anterior=id;
    }
  }
  return dados;
}

function medir(dados,bias,gradiente){
  let perda=0;
  for(const {vetor,id} of dados){
    let maior=-Infinity,total=0;
    for(let j=0;j<vetor.length;j++)maior=Math.max(maior,vetor[j]+bias[j]);
    for(let j=0;j<vetor.length;j++)total+=Math.exp(vetor[j]+bias[j]-maior);
    perda+=Math.log(total)+maior-vetor[id]-bias[id];
    if(gradiente){
      for(let j=TOKENS.CONTEXTO+1;j<vetor.length;j++)gradiente[j]+=Math.exp(vetor[j]+bias[j]-maior)/total;
      if(id>TOKENS.CONTEXTO)gradiente[id]--;
    }
  }
  return perda/dados.length;
}

export function avaliarAjusteLocal(modelo,dialogo,ativo=null){
  const {manifesto}=modelo,perfil=manifesto.profile,base=manifesto.weights.sha256;
  const paresTreino=(dialogo?.treino||[]).slice(-8),paresVal=(dialogo?.validacao||[]).slice(-4);
  const chave=t=>t.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const todas=[...paresTreino,...paresVal,...manter].map(p=>chave(p.entrada));
  if(paresTreino.length<2||paresVal.length<2||new Set(todas).size!==todas.length)throw Error("Use perguntas distintas no ajuste e nas reservas.");
  const treino=preparar(modelo,paresTreino);
  const validacao=preparar(modelo,paresVal);
  const retencao=preparar(modelo,manter);
  if(treino.length<4||validacao.length<4||!retencao.length)throw Error("Separe pares de treino, validação e retenção.");
  const bias=new Float32Array(manifesto.config.vocab);
  const anterior=deltaCompativel(ativo,manifesto);
  for(const [id,w] of anterior?.coeficientes||[])bias[id]=w;
  const candidato=bias.slice(),g=new Float64Array(candidato.length);
  for(let i=0;i<14;i++){
    g.fill(0);
    medir(treino,candidato,g);
    for(let j=TOKENS.CONTEXTO+1;j<candidato.length;j++){
      candidato[j]=Math.max(-limite,Math.min(limite,candidato[j]-.85*(g[j]/treino.length+.06*candidato[j])));
    }
  }
  const coeficientes=Array.from(candidato,(w,id)=>[id,Number(w.toFixed(6))]).filter(([,w])=>Math.abs(w)>=.0001)
    .sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,maximo);
  candidato.fill(0);
  for(const [id,w] of coeficientes)candidato[id]=w;
  const medidas=Object.fromEntries(Object.entries({treino,validacao,retencao}).map(([k,d])=>[k,[medir(d,bias),medir(d,candidato)]]));
  const elegivel=medidas.treino[1]<medidas.treino[0]&&medidas.validacao[1]<medidas.validacao[0]-.01&&medidas.retencao[1]<=medidas.retencao[0]+.025;
  let alterados=0;
  for(let i=TOKENS.CONTEXTO+1;i<candidato.length;i++)alterados+=Number(candidato[i]!==bias[i]);
  const revisao=dialogo.revisao;
  const f={versao:1,perfil,base,revisao,coeficientes};
  return {delta:elegivel?restaurarDelta(f):null,medidas:{...medidas,perfil,revisao,alterados,estado:elegivel?"promovido":"rejeitado",data:new Date().toISOString()}};
}
