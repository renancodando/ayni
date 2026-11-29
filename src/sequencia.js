/** @author RNCWEB — Renan Pereira Fabres | @version 1.0.0 */
const E=12,H=20,I=E+H,V=192,MAX=30;
const ESPECIAIS=["<inicio>","<fim>","<desconhecido>"];
const formas={emb:V*E,wz:H*I,wr:H*I,wn:H*I,uz:H*H,ur:H*H,un:H*H,bz:H,br:H,bn:H,out:V*H,bo:V};
const zero=n=>Array(n).fill(0);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const sig=x=>1/(1+Math.exp(-Math.max(-40,Math.min(40,x))));
const soft=x=>{const m=Math.max(...x),v=x.map(a=>Math.exp(a-m)),s=v.reduce((a,b)=>a+b,0);return v.map(a=>a/s)};
export function tokens(t){return String(t).normalize("NFC").toLocaleLowerCase("pt-BR").match(/[\p{L}\p{N}]+|[.,!?;:()-]/gu)||[]}
export function vocabulario(exemplos,anterior=ESPECIAIS){
 const v=[...anterior],set=new Set(v);
 for(const e of exemplos)for(const t of [...tokens(e.entrada),...tokens(e.saida)])if(!set.has(t)){if(v.length>=V)throw Error("Vocabulário completo: limite de 192 tokens.");set.add(t);v.push(t)}
 return v;
}
export function criarSequencia(v=ESPECIAIS,seed=1729){
 if(v.length>V||v.length<3)throw Error("Vocabulário inválido.");
 let n=seed>>>0;const rand=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return (n/4294967296-.5)*.16};
 const p={};for(const [k,l] of Object.entries(formas))p[k]=k.startsWith("b")?zero(l):Array.from({length:l},rand);
 return {versao:1,vocab:[...v],p,epocas:0,perdas:[],validacao:null};
}
const ids=(m,t)=>{const map=new Map(m.vocab.map((v,i)=>[v,i]));return tokens(t).slice(0,MAX).map(v=>map.get(v)??2)};
function mat(w,a,r,c){const z=zero(r);for(let j=0;j<r;j++)for(let k=0;k<c;k++)z[j]+=w[j*c+k]*a[k];return z}
function gate(p,x,h,w,u,b,f){const a=mat(p[w],x,H,I),v=mat(p[u],h,H,H);return a.map((n,j)=>f(n+v[j]+p[b][j]))}
function passo(m,id,h,ctx){
 const p=m.p,x=p.emb.slice(id*E,(id+1)*E).concat(ctx),z=gate(p,x,h,"wz","uz","bz",sig),r=gate(p,x,h,"wr","ur","br",sig),rh=r.map((v,j)=>v*h[j]),n=gate(p,x,rh,"wn","un","bn",Math.tanh),y=h.map((v,j)=>(1-z[j])*v+z[j]*n[j]);
 return {id,x,h,z,r,rh,n,y};
}
function atencao(h,enc){
 const escala=1/Math.sqrt(H),pesos=soft(enc.map(e=>dot(h,e.y)*escala)),ctx=zero(H);
 for(let i=0;i<enc.length;i++)for(let j=0;j<H;j++)ctx[j]+=pesos[i]*enc[i].y[j];
 return {ctx,pesos};
}
function codificar(m,t){
 let h=zero(H);const enc=[];
 for(const id of [...ids(m,t),1]){const e=passo(m,id,h,zero(H));enc.push(e);h=e.y}
 return enc;
}
function previsao(m,h){
 const logits=mat(m.p.out,h,m.vocab.length,H).map((x,i)=>x+m.p.bo[i]);
 return soft(logits);
}
function frente(m,entrada,saida){
 const enc=codificar(m,entrada),alvos=[...ids(m,saida),1],dec=[];let h=enc.at(-1).y,prev=0,perda=0;
 for(const alvo of alvos){const a=atencao(h,enc),e=passo(m,prev,h,a.ctx),pr=previsao(m,e.y);perda-=Math.log(Math.max(1e-12,pr[alvo]));dec.push({...e,...a,pr,alvo});h=e.y;prev=alvo}
 return {enc,dec,perda,contagem:alvos.length};
}
function gradMat(w,g,key,d,a,r,c,da){for(let j=0;j<r;j++)for(let k=0;k<c;k++){g[key][j*c+k]+=d[j]*a[k];da[k]+=w[j*c+k]*d[j]}}
function retroPasso(m,e,dy,g){
 const p=m.p,dh=dy.map((v,j)=>v*(1-e.z[j])),dx=zero(I),drh=zero(H);
 const dn=dy.map((v,j)=>v*e.z[j]*(1-e.n[j]**2)),dz=dy.map((v,j)=>v*(e.n[j]-e.h[j])*e.z[j]*(1-e.z[j]));
 gradMat(p.wn,g,"wn",dn,e.x,H,I,dx);gradMat(p.un,g,"un",dn,e.rh,H,H,drh);
 const dr=drh.map((v,j)=>v*e.h[j]*e.r[j]*(1-e.r[j]));
 for(let j=0;j<H;j++){dh[j]+=drh[j]*e.r[j];g.bn[j]+=dn[j];g.bz[j]+=dz[j];g.br[j]+=dr[j]}
 gradMat(p.wz,g,"wz",dz,e.x,H,I,dx);gradMat(p.uz,g,"uz",dz,e.h,H,H,dh);
 gradMat(p.wr,g,"wr",dr,e.x,H,I,dx);gradMat(p.ur,g,"ur",dr,e.h,H,H,dh);
 for(let j=0;j<E;j++)g.emb[e.id*E+j]+=dx[j];
 return {dh,dc:dx.slice(E)};
}
export function gradienteSequencia(m,entrada,saida){
 const f=frente(m,entrada,saida),g=Object.fromEntries(Object.entries(formas).map(([k,n])=>[k,zero(n)])),de=f.enc.map(()=>zero(H));let dh=zero(H);
 for(let k=f.dec.length-1;k>=0;k--){
  const e=f.dec[k],dl=e.pr.map((v,j)=>v-(j===e.alvo?1:0)),dy=dh.slice();
  gradMat(m.p.out,g,"out",dl,e.y,m.vocab.length,H,dy);for(let j=0;j<dl.length;j++)g.bo[j]+=dl[j];
  const r=retroPasso(m,e,dy,g);dh=r.dh;
  const dp=f.enc.map(a=>dot(r.dc,a.y)),media=dot(dp,e.pesos);
  for(let i=0;i<f.enc.length;i++){
   const ds=e.pesos[i]*(dp[i]-media)/Math.sqrt(H);
   for(let j=0;j<H;j++){de[i][j]+=e.pesos[i]*r.dc[j]+ds*e.h[j];dh[j]+=ds*f.enc[i].y[j]}
  }
 }
 for(let j=0;j<H;j++)de.at(-1)[j]+=dh[j];
 dh=zero(H);
 for(let k=f.enc.length-1;k>=0;k--){const dy=de[k].map((v,j)=>v+dh[j]);dh=retroPasso(m,f.enc[k],dy,g).dh}
 return {g,perda:f.perda,contagem:f.contagem};
}
export function avaliarSequencia(m,exemplos){
 if(!exemplos.length)return null;let perda=0,n=0;
 for(const e of exemplos){const f=frente(m,e.entrada,e.saida);perda+=f.perda;n+=f.contagem}
 return {perda:perda/n,tokens:n,perplexidade:Math.exp(Math.min(50,perda/n))};
}
const otimizadores=new WeakMap();
export function treinarEpoca(m,exemplos,lr=.012){
 if(!exemplos.length)throw Error("Ensine exemplos antes de treinar.");
 let opt=otimizadores.get(m);
 if(!opt){opt={passo:0,media:Object.fromEntries(Object.entries(formas).map(([k,n])=>[k,zero(n)])),variancia:Object.fromEntries(Object.entries(formas).map(([k,n])=>[k,zero(n)]))};otimizadores.set(m,opt)}
 for(let i=0;i<exemplos.length;i++){
  const e=exemplos[(i+m.epocas)%exemplos.length],r=gradienteSequencia(m,e.entrada,e.saida),norm=Math.sqrt(Object.values(r.g).reduce((s,a)=>s+dot(a,a),0)),escala=Math.min(1,5/Math.max(1e-9,norm))/r.contagem;
  opt.passo++;const c1=1-.9**opt.passo,c2=1-.999**opt.passo;
  for(const [k,a] of Object.entries(r.g))for(let j=0;j<a.length;j++){const v=a[j]*escala;opt.media[k][j]=.9*opt.media[k][j]+.1*v;opt.variancia[k][j]=.999*opt.variancia[k][j]+.001*v*v;m.p[k][j]-=lr*(opt.media[k][j]/c1)/(Math.sqrt(opt.variancia[k][j]/c2)+1e-8)}
 }
 m.epocas++;const a=avaliarSequencia(m,exemplos);m.perdas.push(a.perda);m.perdas=m.perdas.slice(-150);return a;
}
export function gerarSequencia(m,entrada,limite=24){
 const enc=codificar(m,entrada),saida=[],trilha=[];let h=enc.at(-1).y,prev=0;
 for(let i=0;i<Math.min(MAX,limite);i++){
  const a=atencao(h,enc),e=passo(m,prev,h,a.ctx),p=previsao(m,e.y);let id=1;
  for(let j=3;j<p.length;j++)if(p[j]>p[id])id=j;
  trilha.push({token:m.vocab[id],peso:p[id],atencao:a.pesos,estado:e.y.slice()});if(id===1)break;
  saida.push(m.vocab[id]);h=e.y;prev=id;
 }
 let texto=saida.join(" ").replace(/\s+([.,!?;:)])/g,"$1").replace(/\(\s+/g,"(");texto=texto?texto[0].toUpperCase()+texto.slice(1):"";
 return {texto,trilha,entrada:[...ids(m,entrada),1].map(i=>m.vocab[i]),terminou:trilha.at(-1)?.token==="<fim>",cobertura:ids(m,entrada).filter(i=>i!==2).length/Math.max(1,ids(m,entrada).length)};
}
export function validarSequencia(m){
 return !!m&&m.versao===1&&Array.isArray(m.vocab)&&m.vocab.length>=3&&m.vocab.length<=V&&ESPECIAIS.every((s,i)=>m.vocab[i]===s)&&new Set(m.vocab).size===m.vocab.length&&m.vocab.slice(3).every(t=>typeof t==="string"&&t.length<=80&&tokens(t).length===1&&tokens(t)[0]===t)&&Number.isSafeInteger(m.epocas)&&m.epocas>=0&&m.epocas<=1000000&&Array.isArray(m.perdas)&&m.perdas.length<=150&&m.perdas.every(x=>Number.isFinite(x)&&x>=0)&&Object.entries(formas).every(([k,n])=>Array.isArray(m.p?.[k])&&m.p[k].length===n&&m.p[k].every(x=>Number.isFinite(x)&&Math.abs(x)<=100));
}
export function dimensoesSequencia(){return {embedding:E,recorrencia:H,vocabularioMax:V,parametros:Object.values(formas).reduce((a,b)=>a+b,0),tokensMax:MAX}}
