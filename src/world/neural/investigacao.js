const sementes=s=>[s,(s+7919)>>>0,(s+104729)>>>0];
const inteiro=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
const campos=["estados","baseline","acertos","termino"];

export function novoPlanoMundo(semente){
  if(!inteiro(semente,0xffffffff))throw Error("Semente inválida.");
  return {versao:1,semente,ordem:sementes(semente),resultados:[],estado:"pausado",data:new Date().toISOString()};
}

export function restaurarPlanoMundo(p){
  if(p==null)return null;
  if(p.versao!==1||!inteiro(p.semente,0xffffffff)||!Number.isFinite(Date.parse(p.data))||
      !["pausado","executando","concluido","falha","cancelado"].includes(p.estado)||
      !Array.isArray(p.ordem)||p.ordem.length!==3||!sementes(p.semente).every((v,i)=>v===p.ordem[i])||
      !Array.isArray(p.resultados)||p.resultados.length>3||
      (p.estado==="concluido")!==(p.resultados.length===3))throw Error("Plano de investigação inválido.");
  for(const [i,r] of p.resultados.entries()){
    if(r?.semente!==p.ordem[i]||!inteiro(r.total,3600)||r.total===0||
        !campos.every(k=>inteiro(r[k],r.total))||!inteiro(r.planos,8)){
      throw Error("Checkpoint de investigação inválido.");
    }
  }
  return {...p,estado:p.estado==="executando"?"pausado":p.estado};
}

export function registrarEnsaio(plano,r){
  const pos=plano.resultados.length;
  if(plano.estado!=="executando"||pos>=3||r.semente!==plano.ordem[pos]||r.epocas!==12){
    throw Error("Experimento fora do plano autorizado.");
  }
  const resultados=[...plano.resultados,{semente:r.semente,...r.resumo}];
  const limite=resultados.length===3;
  const atualizado={...plano,resultados,estado:limite?"concluido":"executando"};
  restaurarPlanoMundo(atualizado);
  return atualizado;
}

export function avaliarHipoteseMundo(p){
  if(p?.estado!=="concluido")return null;
  const efeitos=p.resultados.map(r=>(r.estados-r.baseline)/r.total);
  const media=efeitos.reduce((s,x)=>s+x,0)/efeitos.length;
  return {media,desvio:Math.sqrt(efeitos.reduce((s,x)=>s+(x-media)**2,0)/efeitos.length),
    passou:efeitos.every(x=>x>0),sucesso:p.resultados.reduce((s,r)=>s+r.planos,0)};
}
