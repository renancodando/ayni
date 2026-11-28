/** @author RNCWEB — Renan Pereira Fabres | @version 0.7.0 | @copyright 2026 RNCWEB */
import {normalizar} from "./cerebro.js";
import {frente,validarRede,avaliarValidacao,validacaoSeparada,contagem} from "./rede.js";
export const CAPACIDADE_ATIVA=256;
export const modularNovo=()=>({pontes:{},eventos:[],contexto:null,fluxo:[]});
const estado=c=>c.modular??=modularNovo();
const dentro=(ex,a,b)=>ex.length>0&&["a","b"].every((k,i)=>[a,b][i]>=Math.min(...ex.map(e=>e[k]))&&[a,b][i]<=Math.max(...ex.map(e=>e[k])));
const assinatura=m=>{let h=2166136261;const s=JSON.stringify([m.tipo,m.epoca,m.assinatura,m.escala,m.ativacao,m.camadas,m.identidade?.prefixo]);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36)};
const assinaturaAlvo=op=>JSON.stringify([op.exemplos,op.validacao||[]]);
const erro=(ys,rs)=>ys.reduce((s,y,i)=>s+(y-rs[i])**2,0)/ys.length;
function redeElegivel(c,k){
  const m=c.redes?.[k],nome=k.slice(0,k.lastIndexOf(":")),op=Object.hasOwn(c.operacoes,nome)?c.operacoes[nome]:null;
  if(!m||!op||!validarRede(m)||!m.epoca||m.revisaoPendente||m.assinatura!==JSON.stringify(op.exemplos))return null;
  const v=avaliarValidacao(m,op.exemplos,op.validacao||[]);
  return v&&v.maximo<=.05?{k,m,op,nome,v}:null;
}
function selecionar(c,alvo){
  const op=c.operacoes[alvo],pares=[...op.exemplos,...op.validacao||[]],out=[];
  for(const k of Object.keys(c.redes||{}).slice(0,64)){
    const fonte=redeElegivel(c,k);if(!fonte||fonte.nome===alvo||!pares.every(e=>dentro(fonte.op.exemplos,e.a,e.b)))continue;
    out.push(fonte);
  }
  return out.sort((a,b)=>a.v.maximo-b.v.maximo||a.k.localeCompare(b.k)).slice(0,8);
}
function ajustar(xs,ys){
  const n=xs[0].length;if(xs.length<n+1)return null;
  const A=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>xs.reduce((s,r,k)=>s+r[i]*(j===n?ys[k]:r[j]),0)+(j===i&&i>0?1e-9:0)));
  for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;if(Math.abs(A[p][i])<1e-10)return null;
    [A[i],A[p]]=[A[p],A[i]];const v=A[i][i];A[i]=A[i].map(x=>x/v);for(let j=0;j<n;j++)if(i!==j){const f=A[j][i];A[j]=A[j].map((x,k)=>x-f*A[i][k])}}
  const w=A.map(r=>r[n]);return w.every(x=>Number.isFinite(x)&&Math.abs(x)<1e4)?w:null;
}
function evento(c,tipo,alvo,detalhe){
  const d=estado(c);d.eventos.unshift({tipo,alvo,detalhe,data:new Date().toISOString()});d.eventos=d.eventos.slice(0,60);
}
export function aprenderPontes(c,alvo){
  alvo=normalizar(alvo);const op=Object.hasOwn(c.operacoes,alvo)?c.operacoes[alvo]:null;
  if(!op||op.exemplos.length<4||!validacaoSeparada(op.exemplos,op.validacao||[]))throw Error("Reserve pelo menos quatro exemplos de treino e dois de validação no destino.");
  if(!op.validacao.every(e=>dentro(op.exemplos,e.a,e.b)))throw Error("Para aprender pontes, a validação precisa estar dentro da faixa de treino do destino.");
  const fs=selecionar(c,alvo),d=estado(c),ex=op.exemplos,val=op.validacao,escala=Math.max(1,...ex.map(e=>Math.abs(e.r)));
  if(!fs.length)throw Error("Nenhuma outra rede treinada e validada cobre o domínio das amostras de destino.");
  const fontes=fs.map(f=>({...f,escala:f.m.escala[2],treino:ex.map(e=>frente(f.m,e.a,e.b).valor/f.m.escala[2]),validacao:val.map(e=>frente(f.m,e.a,e.b).valor/f.m.escala[2])}));
  const ys=ex.map(e=>e.r/escala),vs=val.map(e=>e.r/escala),media=ys.reduce((a,b)=>a+b,0)/ys.length,baseline=erro(vs.map(()=>media),vs);
  let melhor=null;
  function testar(grupo){
    const xs=ex.map((_,i)=>[1,...grupo.map(f=>f.treino[i])]),w=ajustar(xs,ys);if(!w)return null;
    const saida=(tipo,i)=>w[0]+grupo.reduce((s,f,j)=>s+w[j+1]*f[tipo][i],0);
    const vt=val.map((_,i)=>saida("validacao",i)),mse=erro(vt,vs),treino=erro(ex.map((_,i)=>saida("treino",i)),ys);
    const maximo=Math.max(...vt.map((v,i)=>Math.abs(v*escala-val[i].r)/Math.max(1,Math.abs(val[i].r))));
    if(!Number.isFinite(mse)||!Number.isFinite(treino)||!Number.isFinite(maximo))return null;
    return {grupo,w,mse,treino,maximo};
  }
  let grupo=[];
  for(let i=0;i<Math.min(4,ex.length-2,fontes.length);i++){
    const candidatos=fontes.filter(f=>!grupo.includes(f)&&grupo.reduce((s,x)=>s+contagem(x.m).unidades,contagem(f.m).unidades)<=CAPACIDADE_ATIVA).map(f=>testar([...grupo,f])).filter(Boolean).sort((a,b)=>a.mse-b.mse||a.treino-b.treino);
    const n=candidatos[0];if(!n||melhor&&n.mse>=melhor.mse-1e-10)break;melhor=n;grupo=n.grupo;
  }
  if(!melhor||melhor.maximo>.05||!(melhor.mse+1e-12<baseline)){
    evento(c,"Ponte rejeitada",alvo,"Não superou a média de referência ou o erro máximo de 5%.");return null;
  }
  const anterior=d.pontes[alvo],p={alvo,assinatura:assinaturaAlvo(op),escala,vies:melhor.w[0],fontes:melhor.grupo.map((f,i)=>({chave:f.k,peso:melhor.w[i+1],assinatura:assinatura(f.m),escala:f.escala})),mse:melhor.mse,maximo:melhor.maximo,treino:melhor.treino,baseline,data:new Date().toISOString()};
  if(!anterior&&Object.keys(d.pontes).length>=100)throw Error("Limite de 100 pontes persistidas.");
  d.pontes[alvo]=p;evento(c,anterior?"Ponte reajustada":"Ponte aprendida",alvo,p.fontes.length+" sinais; erro máximo "+(p.maximo*100).toFixed(3)+"%");return p;
}
export function consultarPonte(c,alvo,a,b){
  const p=c.modular?.pontes?.[alvo],op=Object.hasOwn(c.operacoes,alvo)?c.operacoes[alvo]:null;
  if(!p||!op||p.assinatura!==assinaturaAlvo(op)||!dentro(op.exemplos,a,b))return null;
  const sinais=[];let valor=p.vies,unidades=0;
  for(const f of p.fontes){const fonte=redeElegivel(c,f.chave);
    if(!fonte||assinatura(fonte.m)!==f.assinatura||!dentro(fonte.op.exemplos,a,b))return null;
    unidades+=contagem(fonte.m).unidades;if(unidades>CAPACIDADE_ATIVA)return null;
    const bruto=frente(fonte.m,a,b).valor,sinal=bruto/f.escala,produto=sinal*f.peso;if(!Number.isFinite(produto))return null;
    valor+=produto;sinais.push({origem:f.chave,bruto,sinal,peso:f.peso,produto});
  }
  valor*=p.escala;if(!Number.isFinite(valor))return null;
  return {valor,p,sinais};
}
export function resumoModular(c){
  const redes=Object.entries(c.redes||{}).filter(([,m])=>validarRede(m)).map(([chave,m])=>({chave,tipo:m.tipo,epoca:m.epoca,...contagem(m)}));
  const unidades=redes.reduce((s,r)=>s+r.unidades,0),conexoes=redes.reduce((s,r)=>s+r.conexoes,0);
  const pontes=Object.values(c.modular?.pontes||{}).map(p=>({...p,ativa:!!consultarPonte(c,p.alvo,c.operacoes[p.alvo]?.exemplos[0]?.a,c.operacoes[p.alvo]?.exemplos[0]?.b)}));
  return {redes,unidades,conexoes,pontes,capacidade:CAPACIDADE_ATIVA,conexoesEntreRedes:pontes.filter(p=>p.ativa).reduce((s,p)=>s+p.fontes.length,0)};
}
export function registrarFluxo(c,texto,r,contextoUsado=false){
  const d=estado(c),fluxo=[{origem:"Entrada",destino:"Linguagem",dado:texto.slice(0,300)}];
  if(contextoUsado)fluxo.push({origem:"Memória temporal",destino:"Linguagem",dado:r.detalhes?.some(e=>e.startsWith("Contexto:"))?"Reutilizou o assunto da conversa.":"Reutilizou o resultado anterior."});
  if(["conversa","proposta"].includes(r.tipo)){fluxo.push({origem:"Linguagem",destino:"Saída",dado:r.texto.slice(0,300)});d.fluxo=fluxo;return;}
  if(r.tipo==="ensino")fluxo.push({origem:"Linguagem",destino:"Memória",dado:r.texto});
  else if(r.tipo==="memoria"||r.tipo==="contexto")fluxo.push({origem:"Linguagem",destino:"Memória",dado:r.texto});
  else{
    fluxo.push({origem:"Linguagem",destino:r.tipo==="composicao"?"Planejamento":"Raciocínio",dado:r.tipo});
    if(r.tipo==="composicao")for(const p of r.passos||[]){fluxo.push({origem:"Planejamento",destino:"Raciocínio",dado:p.nome+" → "+p.valor});if(["mlp","snn","ponte"].includes(p.modelo))fluxo.push({origem:p.modelo==="ponte"?"ponte:"+p.nome:p.nome+":"+p.modelo,destino:"Raciocínio",dado:"Estimativa "+p.valor});}
    for(const p of [...(r.pontes||[]),...(r.passos||[]).flatMap(p=>p.pontes||[])])for(const s of p.sinais)fluxo.push({origem:s.origem,destino:"ponte:"+p.alvo,dado:"Sinal "+s.sinal.toPrecision(5)+" × "+s.peso.toPrecision(5)});
    if(r.modelo&&["mlp","snn","ponte"].includes(r.modelo))fluxo.push({origem:r.modelo==="ponte"?"ponte:"+r.nome:r.nome+":"+r.modelo,destino:"Raciocínio",dado:"Estimativa "+r.valor});
    fluxo.push({origem:"Raciocínio",destino:"Autoavaliação",dado:r.nivel||r.tipo});
  }
  fluxo.push({origem:r.tipo==="ensino"||r.tipo==="memoria"||r.tipo==="contexto"?"Memória":"Autoavaliação",destino:"Saída",dado:r.texto.slice(0,300)});
  d.fluxo=fluxo.slice(0,60);
  if(Number.isFinite(r.valor)&&Math.abs(r.valor)<=1e6)d.contexto={valor:r.valor,operacao:r.nome||null,texto:r.texto.slice(0,300)};
}
export function restaurarModular(origem,novo){
  const d=modularNovo(),x=origem?.modular;if(!x||typeof x!=="object"){novo.modular=d;return}
  for(const [alvo,p] of Object.entries(x.pontes||{}).slice(0,100)){
    if(!Object.hasOwn(novo.operacoes,alvo)||!p||p.alvo!==alvo||typeof p.assinatura!=="string"||p.assinatura.length>50000||!Number.isFinite(p.escala)||p.escala<1||p.escala>1e6||!Number.isFinite(p.vies)||Math.abs(p.vies)>1e4||![p.mse,p.maximo,p.treino,p.baseline].every(v=>Number.isFinite(v)&&v>=0)||p.maximo>.05||!Array.isArray(p.fontes)||!p.fontes.length||p.fontes.length>4||!p.fontes.every(f=>f&&typeof f.chave==="string"&&Object.hasOwn(novo.redes||{},f.chave)&&typeof f.assinatura==="string"&&f.assinatura.length<=20&&Number.isFinite(f.peso)&&Math.abs(f.peso)<1e4&&Number.isFinite(f.escala)&&f.escala>=1&&f.escala<=1e6))continue;
    // Só restaura coeficientes que ainda correspondem às fontes; recalcula a validação.
    const op=novo.operacoes[alvo],val=op.validacao||[];if(p.assinatura!==assinaturaAlvo(op)||!validacaoSeparada(op.exemplos,val))continue;
    d.pontes[alvo]={...p,fontes:p.fontes.map(f=>({...f}))};novo.modular=d;
    const r=val.map(e=>consultarPonte(novo,alvo,e.a,e.b));if(r.some(v=>!v)||r.some((v,i)=>Math.abs(v.valor-val[i].r)>.05*Math.max(1,Math.abs(val[i].r))))delete d.pontes[alvo];
  }
  d.eventos=(Array.isArray(x.eventos)?x.eventos:[]).filter(e=>e&&["tipo","alvo","detalhe","data"].every(k=>typeof e[k]==="string")).slice(0,60).map(e=>({tipo:e.tipo.slice(0,80),alvo:e.alvo.slice(0,40),detalhe:e.detalhe.slice(0,300),data:e.data.slice(0,40)}));
  d.fluxo=(Array.isArray(x.fluxo)?x.fluxo:[]).filter(e=>e&&["origem","destino","dado"].every(k=>typeof e[k]==="string")).slice(0,60).map(e=>({origem:e.origem.slice(0,80),destino:e.destino.slice(0,80),dado:e.dado.slice(0,300)}));
  const t=x.contexto;if(t&&Number.isFinite(t.valor)&&Math.abs(t.valor)<=1e6&&typeof t.texto==="string")d.contexto={valor:t.valor,operacao:typeof t.operacao==="string"?t.operacao.slice(0,40):null,texto:t.texto.slice(0,300)};
  novo.modular=d;
}
