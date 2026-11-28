/** @author RNCWEB — Renan Pereira Fabres
 * @version 0.3.1
 * @copyright 2026 RNCWEB
 * @since 2026-11-28
 * @module rede-neural
 */
function criar(tipo,exemplos,ocultas=[8,6]){
  const escala=[Math.max(1,...exemplos.map(e=>Math.abs(e.a))),Math.max(1,...exemplos.map(e=>Math.abs(e.b))),Math.max(1,...exemplos.map(e=>Math.abs(e.r)))];
  let s=123456789; const rnd=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};
  const tamanhos=tipo==="snn"?[4,12,1]:[2,...ocultas,1];
  const camadas=tamanhos.slice(1).map((n,l)=>({w:Array.from({length:n},()=>Array.from({length:tamanhos[l]},()=>tipo==="snn"&&l===0?0.2+rnd()*0.65:(rnd()*2-1)*Math.sqrt(6/(n+tamanhos[l])))),b:Array(n).fill(0)}));
  return {tipo,escala,camadas,epoca:0,perdas:[],assinatura:JSON.stringify(exemplos)};
}

function frente(m,a,b){
  const x=[a/m.escala[0],b/m.escala[1]];
  if(m.tipo==="snn"){
    const entrada=[Math.max(0,x[0]),Math.max(0,-x[0]),Math.max(0,x[1]),Math.max(0,-x[1])].map(v=>Math.min(1,v));
    const acumulador=Array(4).fill(0),potencial=Array(12).fill(0),contagem=Array(12).fill(0),raster=[],tracos=[];
    for(let t=0;t<32;t++){
      const spikes=entrada.map((v,i)=>{acumulador[i]+=v;if(acumulador[i]>=1){acumulador[i]-=1;return 1}return 0});
      const ocultos=potencial.map((v,j)=>{v=v*.86+m.camadas[0].b[j]+spikes.reduce((s,z,i)=>s+z*m.camadas[0].w[j][i],0);const disparo=v>=1?1:0;potencial[j]=disparo?v-1:v;contagem[j]+=disparo;return disparo});
      raster.push([...spikes,...ocultos]);tracos.push([...potencial]);
    }
    const taxas=contagem.map(v=>v/32);const out=m.camadas[1].b[0]+taxas.reduce((s,v,i)=>s+v*m.camadas[1].w[0][i],0);
    return {ativacoes:[entrada,taxas,[out]],raster,tracos,valor:out*m.escala[2]};
  }
  const ativacoes=[x];for(let l=0;l<m.camadas.length;l++){const {w,b}=m.camadas[l],ant=ativacoes[l];ativacoes.push(w.map((linha,j)=>{const z=b[j]+linha.reduce((s,v,i)=>s+v*ant[i],0);return l===m.camadas.length-1?z:Math.tanh(z)}))}
  return {ativacoes,valor:ativacoes.at(-1)[0]*m.escala[2]};
}

function epoca(m,exemplos,taxa){
  if(!exemplos.length)return;
  for(const e of exemplos){
    const f=frente(m,e.a,e.b),erro=f.ativacoes.at(-1)[0]-e.r/m.escala[2];
    if(m.tipo==="snn"){
      const c=m.camadas[1];for(let i=0;i<c.w[0].length;i++)c.w[0][i]-=taxa*erro*f.ativacoes[1][i];c.b[0]-=taxa*erro;
    }else{
      let delta=[erro];
      for(let l=m.camadas.length-1;l>=0;l--){const c=m.camadas[l],ant=f.ativacoes[l];const anterior=ant.map((v,i)=>delta.reduce((s,d,j)=>s+d*c.w[j][i],0)*(l===0?1:1-v*v));for(let j=0;j<c.w.length;j++){for(let i=0;i<ant.length;i++)c.w[j][i]-=taxa*delta[j]*ant[i];c.b[j]-=taxa*delta[j]}delta=anterior}
    }
  }
  const mse=exemplos.reduce((s,e)=>s+((frente(m,e.a,e.b).valor-e.r)/m.escala[2])**2,0)/exemplos.length;
  if(!Number.isFinite(mse))throw Error("Treinamento instável.");
  m.epoca++;m.perdas.push(mse);if(m.perdas.length>300)m.perdas.shift();return mse;
}

function validarRede(m){
  if(!m||!["mlp","snn"].includes(m.tipo)||!Array.isArray(m.escala)||m.escala.length!==3||!m.escala.every(v=>Number.isFinite(v)&&v>=1&&v<=1e6)||!Number.isSafeInteger(m.epoca)||m.epoca<0||typeof m.assinatura!=="string"||m.assinatura.length>30000||!Array.isArray(m.perdas)||m.perdas.length>300||!m.perdas.every(v=>Number.isFinite(v)&&v>=0))return false;
  const t=m.tipo==="snn"?[4,12,1]:[2,...(Array.isArray(m.camadas)?m.camadas.map(c=>c?.w?.length):[])];
  if(m.tipo==="mlp"&&(t.length<3||t.length>9||t.at(-1)!==1||!t.slice(1,-1).every(n=>Number.isInteger(n)&&n>=2&&n<=16)))return false;
  return Array.isArray(m.camadas)&&m.camadas.length===t.length-1&&m.camadas.every((c,l)=>Array.isArray(c.w)&&c.w.length===t[l+1]&&c.w.every(r=>Array.isArray(r)&&r.length===t[l]&&r.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6))&&Array.isArray(c.b)&&c.b.length===t[l+1]&&c.b.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6));
}
export { criar, frente, epoca, validarRede };
