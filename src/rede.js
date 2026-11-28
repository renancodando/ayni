/** @author RNCWEB — Renan Pereira Fabres
 * @version 0.6.0
 * @copyright 2026 RNCWEB
 * @since 2026-11-28
 * @module rede-neural
 */
function criar(tipo,exemplos,ocultas=[8,6]){
  const escala=[Math.max(1,...exemplos.map(e=>Math.abs(e.a))),Math.max(1,...exemplos.map(e=>Math.abs(e.b))),Math.max(1,...exemplos.map(e=>Math.abs(e.r)))];
  let s=123456789; const rnd=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};
  const tamanhos=tipo==="snn"?[4,12,1]:[2,...ocultas,1];
  const camadas=tamanhos.slice(1).map((n,l)=>({w:Array.from({length:n},()=>Array.from({length:tamanhos[l]},()=>tipo==="snn"&&l===0?0.2+rnd()*0.65:(rnd()*2-1)*Math.sqrt(6/(n+tamanhos[l])))),b:Array(n).fill(0)}));
  return identificar({tipo,escala,camadas,epoca:0,perdas:[],assinatura:JSON.stringify(exemplos)});
}

function frente(m,a,b,silenciar=null){
  const x=[a/m.escala[0],b/m.escala[1]];
  if(m.tipo==="snn"){
    const ganho=Math.max(1,...x.map(Math.abs));
    const entrada=[Math.max(0,x[0]),Math.max(0,-x[0]),Math.max(0,x[1]),Math.max(0,-x[1])].map((v,i)=>silenciar?.[0]===0&&silenciar[1]===i?0:v/ganho);
    const acumulador=Array(4).fill(0),potencial=Array(m.camadas[0].w.length).fill(0),contagem=Array(m.camadas[0].w.length).fill(0),raster=[],tracos=[];
    for(let t=0;t<32;t++){
      const spikes=entrada.map((v,i)=>{acumulador[i]+=v;if(acumulador[i]>=1){acumulador[i]-=1;return 1}return 0});
      const ocultos=potencial.map((v,j)=>{if(silenciar?.[0]===1&&silenciar[1]===j){potencial[j]=0;return 0}v=v*.86+m.camadas[0].b[j]+spikes.reduce((s,z,i)=>s+z*m.camadas[0].w[j][i],0);const disparo=v>=1?1:0;potencial[j]=disparo?v-1:v;contagem[j]+=disparo;return disparo});
      raster.push([...spikes,...ocultos]);tracos.push([...potencial]);
    }
    const taxas=contagem.map(v=>v/32);const out=silenciar?.[0]===2?0:m.camadas[1].b[0]+taxas.reduce((s,v,i)=>s+v*m.camadas[1].w[0][i],0);
    return {ativacoes:[entrada,taxas,[out]],raster,tracos,valor:out*m.escala[2]*ganho,ganho,foraDaEscala:Math.abs(x[0])>1||Math.abs(x[1])>1};
  }
  const ativacoes=[x.map((v,i)=>silenciar?.[0]===0&&silenciar[1]===i?0:v)];for(let l=0;l<m.camadas.length;l++){const {w,b}=m.camadas[l],ant=ativacoes[l];ativacoes.push(w.map((linha,j)=>{const z=b[j]+linha.reduce((s,v,i)=>s+v*ant[i],0);return silenciar?.[0]===l+1&&silenciar[1]===j?0:l===m.camadas.length-1||m.ativacao==="linear"?z:Math.tanh(z)}))}
  return {ativacoes,valor:ativacoes.at(-1)[0]*m.escala[2]};
}

function epoca(m,exemplos,taxa){
  if(!exemplos.length)return;
  for(const e of exemplos){
    const f=frente(m,e.a,e.b),erro=f.ativacoes.at(-1)[0]-e.r/(m.escala[2]*(f.ganho||1));
    if(m.tipo==="snn"){
      const c=m.camadas[1];for(let i=0;i<c.w[0].length;i++)if(c.ativa?.[0]?.[i]!==false)c.w[0][i]-=taxa*erro*f.ativacoes[1][i];c.b[0]-=taxa*erro;
    }else{
      let delta=[erro];
      for(let l=m.camadas.length-1;l>=0;l--){const c=m.camadas[l],ant=f.ativacoes[l];const anterior=ant.map((v,i)=>delta.reduce((s,d,j)=>s+d*c.w[j][i],0)*(l===0||m.ativacao==="linear"?1:1-v*v));for(let j=0;j<c.w.length;j++){for(let i=0;i<ant.length;i++)if(c.ativa?.[j]?.[i]!==false)c.w[j][i]-=taxa*delta[j]*ant[i];c.b[j]-=taxa*delta[j]}delta=anterior}
    }
  }
  const mse=exemplos.reduce((s,e)=>s+((frente(m,e.a,e.b).valor-e.r)/m.escala[2])**2,0)/exemplos.length;
  if(!Number.isFinite(mse))throw Error("Treinamento instável.");
  m.epoca++;m.revisaoPendente=false;m.perdas.push(mse);if(m.perdas.length>300)m.perdas.shift();return mse;
}

function validarRede(m){
  if(!m||(m.ativacao!==undefined&&(m.tipo!=="mlp"||m.ativacao!=="linear"))||!["mlp","snn"].includes(m.tipo)||!Array.isArray(m.escala)||m.escala.length!==3||!m.escala.every(v=>Number.isFinite(v)&&v>=1&&v<=1e6)||!Number.isSafeInteger(m.epoca)||m.epoca<0||typeof m.assinatura!=="string"||m.assinatura.length>30000||!Array.isArray(m.perdas)||m.perdas.length>300||!m.perdas.every(v=>Number.isFinite(v)&&v>=0))return false;
  const t=m.tipo==="snn"?[4,m.camadas?.[0]?.w?.length,1]:[2,...(Array.isArray(m.camadas)?m.camadas.map(c=>c?.w?.length):[])];
  if(m.tipo==="snn"&&(!Number.isInteger(t[1])||t[1]<2||t[1]>16))return false;
  if(m.tipo==="mlp"&&(t.length<3||t.length>9||t.at(-1)!==1||!t.slice(1,-1).every(n=>Number.isInteger(n)&&n>=2&&n<=16)))return false;
  return Array.isArray(m.camadas)&&m.camadas.length===t.length-1&&validarIdentidade(m,t)&&validarPlasticidade(m)&&m.camadas.every((c,l)=>Array.isArray(c.w)&&c.w.length===t[l+1]&&c.w.every(r=>Array.isArray(r)&&r.length===t[l]&&r.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6))&&Array.isArray(c.b)&&c.b.length===t[l+1]&&c.b.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6));
}

function inspecionarUnidade(m,a,b,l,j,exemplos=[],anterior=null){
  const f=frente(m,a,b);
  if(!Number.isInteger(l)||!Number.isInteger(j)||!f.ativacoes[l]||j<0||j>=f.ativacoes[l].length)throw Error("Unidade inexistente.");
  const entrada=l===0,saida=l===f.ativacoes.length-1,impulso=m.tipo==="snn"&&!entrada&&!saida;
  const ativacao=f.ativacoes[l][j],camada=m.camadas[l-1],prox=m.camadas[l];
  const comparar=anterior?.tipo===m.tipo&&anterior.assinatura===m.assinatura&&anterior.epoca===m.epoca-1&&anterior.camadas.length===m.camadas.length&&anterior.camadas.every((c,i)=>c.w.length===m.camadas[i].w.length&&c.w[0].length===m.camadas[i].w[0].length&&JSON.stringify(c.ativa??null)===JSON.stringify(m.camadas[i].ativa??null));
  const delta=(c,i,k)=>comparar?m.camadas[c].w[i][k]-anterior.camadas[c].w[i][k]:null;
  const recebidas=entrada?[]:camada.w[j].map((peso,i)=>({l:l-1,j:i,peso,valor:f.ativacoes[l-1][i],contribuicao:impulso?null:peso*f.ativacoes[l-1][i],delta:delta(l-1,j,i),fixa:false})).filter(r=>camada.ativa?.[j]?.[r.j]!==false);
  const enviadas=saida?[]:prox.w.map((r,i)=>({l:l+1,j:i,peso:r[j],valor:ativacao,contribuicao:m.tipo==="snn"&&l===0?null:r[j]*ativacao,delta:delta(l,i,j),fixa:false})).filter(r=>prox.ativa?.[r.j]?.[j]!==false);
  const canal=entrada?(m.tipo==="snn"?["A positivo","A negativo","B positivo","B negativo"][j]:["A","B"][j]):null;
  const disparos=f.raster&&!saida?f.raster.map((r,t)=>r[(entrada?0:4)+j]?t+1:null).filter(t=>t!==null):null;
  const sem=frente(m,a,b,[l,j]).valor;
  const amostras=exemplos.map(e=>{const p=frente(m,e.a,e.b);return {...e,ativacao:p.ativacoes[l][j],previsao:p.valor}}).sort((x,y)=>Math.abs(y.ativacao)-Math.abs(x.ativacao)).slice(0,8);
  return {id:m.identidade?.ids?.[l]?.[j]??null,historico:m.identidade?.historico?.[m.identidade?.ids?.[l]?.[j]]||[],l,j,entrada,saida,impulso,canal,ativacao,bruto:entrada?(canal.startsWith("A")?a:b):null,funcao:entrada?(m.tipo==="snn"?"Codificação por taxa":"Normalização"):saida?"Linear":impulso?"Integração e disparo (LIF)":m.ativacao==="linear"?"Linear":"tanh",vies:camada?.b[j]??null,deltaVies:comparar&&camada?camada.b[j]-anterior.camadas[l-1].b[j]:null,z:camada&&!impulso?camada.b[j]+recebidas.reduce((s,r)=>s+r.contribuicao,0):null,recebidas,enviadas,disparos,potencial:impulso?f.tracos.map(t=>t[j]):null,ganho:f.ganho||1,resultado:f.valor,sem,diferenca:f.valor-sem,amostras,epoca:m.epoca};
}


const clonar=x=>JSON.parse(JSON.stringify(x));
function contagem(m){
  const unidades=(m.tipo==="snn"?4:2)+m.camadas.reduce((n,c)=>n+c.w.length,0);
  const possiveis=m.camadas.reduce((n,c)=>n+c.w.flat().length,0);
  const conexoes=m.camadas.reduce((n,c)=>n+c.w.reduce((s,r,j)=>s+r.filter((_,i)=>c.ativa?.[j]?.[i]!==false).length,0),0);
  return {unidades,conexoes,possiveis};
}
function validarPlasticidade(m){
  if(m.revisaoPendente!==undefined&&typeof m.revisaoPendente!=="boolean")return false;
  if(m.plasticidade!==undefined){
    const p=m.plasticidade;
    if(!p||typeof p!=="object"||!Number.isSafeInteger(p.tentativas)||p.tentativas<0||!Number.isSafeInteger(p.aceitas)||p.aceitas<0||p.aceitas>p.tentativas||!Array.isArray(p.eventos)||p.eventos.length>60||p.eventos.some(e=>!e||typeof e.tipo!=="string"||e.tipo.length>80||typeof e.detalhe!=="string"||e.detalhe.length>200||typeof e.aceita!=="boolean"||!Number.isSafeInteger(e.epoca)||e.epoca<0||![e.erroAntes,e.erroDepois].every(v=>Number.isFinite(v)&&v>=0)||[e.erroValidacaoControle,e.erroValidacaoCandidato].some(v=>v!==undefined&&(!Number.isFinite(v)||v<0))||![e.unidades,e.conexoes].every(v=>Number.isSafeInteger(v)&&v>=0)))return false;
  }
  return m.camadas.every(c=>c&&Array.isArray(c.w)&&(c.ativa===undefined||(Array.isArray(c.ativa)&&c.ativa.length===c.w.length&&c.ativa.every((r,j)=>Array.isArray(r)&&Array.isArray(c.w[j])&&r.length===c.w[j].length&&r.every((v,i)=>typeof v==="boolean"&&(v||c.w[j][i]===0))))));
}
function prepararPlasticidade(m){
  identificar(m);
  for(const c of m.camadas)c.ativa??=c.w.map(r=>r.map(()=>true));
  m.plasticidade??={tentativas:0,aceitas:0,eventos:[]};
  return m;
}
function erroRede(m,ex){return ex.reduce((s,e)=>s+((frente(m,e.a,e.b).valor-e.r)/m.escala[2])**2,0)/Math.max(1,ex.length)}
function adaptarExemplos(m,ex){
  const sig=JSON.stringify(ex);
  if(m.assinatura===sig)return identificar(m);
  const novo=clonar(m),e=[Math.max(1,...ex.map(x=>Math.abs(x.a))),Math.max(1,...ex.map(x=>Math.abs(x.b))),Math.max(1,...ex.map(x=>Math.abs(x.r)))];
  if(m.tipo==="mlp"){for(const r of novo.camadas[0].w)for(let i=0;i<r.length;i++)r[i]*=e[i]/m.escala[i];}
  else{e[0]=m.escala[0];e[1]=m.escala[1];}
  const c=novo.camadas.at(-1),f=m.escala[2]/e[2];c.w=c.w.map(r=>r.map(v=>v*f));c.b=c.b.map(v=>v*f);
  novo.escala=e;novo.assinatura=sig;novo.perdas=[];novo.revisaoPendente=true;
  return validarRede(novo)?novo:m;
}
function candidatos(m,ex){
  const ativos=[],ausentes=[],neuronios=[];
  const atividade=m.camadas.map(c=>Array(c.w.length).fill(0));
  for(const e of ex){const f=frente(m,e.a,e.b);atividade.forEach((r,l)=>r.forEach((_,j)=>r[j]+=Math.abs(f.ativacoes[l+1][j])/ex.length))}
  m.camadas.forEach((c,l)=>c.w.forEach((r,j)=>r.forEach((w,i)=>{
    if(c.ativa[j][i]){
      const entrada=c.ativa[j].filter(Boolean).length,saida=c.ativa.filter(row=>row[i]).length;
      if(entrada>1&&saida>1)ativos.push({l,j,i,s:Math.abs(w)});
    }else ausentes.push({l,j,i});
  })));
  for(let l=0;l<m.camadas.length-1;l++){
    const c=m.camadas[l],prox=m.camadas[l+1];
    if(c.w.length>2)for(let j=0;j<c.w.length;j++)neuronios.push({l,j,s:atividade[l][j]*prox.w.reduce((s,r)=>s+Math.abs(r[j]),0)});
  }
  ativos.sort((a,b)=>a.s-b.s);neuronios.sort((a,b)=>a.s-b.s);
  const opcoes=[];
  if(ativos.length){
    const {l,j,i}=ativos[0],n=clonar(m);n.camadas[l].ativa[j][i]=false;n.camadas[l].w[j][i]=0;
    opcoes.push({tipo:"Poda sináptica",detalhe:"C"+l+" N"+(i+1)+" → C"+(l+1)+" N"+(j+1),n});
  }
  if(neuronios.length){
    const {l,j}=neuronios[0],n=clonar(m),c=n.camadas[l],p=n.camadas[l+1];
    c.w.splice(j,1);c.b.splice(j,1);c.ativa.splice(j,1);delete n.identidade.historico[n.identidade.ids[l+1][j]];n.identidade.ids[l+1].splice(j,1);p.w.forEach(r=>r.splice(j,1));p.ativa.forEach(r=>r.splice(j,1));
    if(p.ativa.every(r=>r.some(Boolean))&&c.ativa.every((_,i)=>p.ativa.some(r=>r[i]))&&c.ativa[0].every((_,i)=>c.ativa.some(r=>r[i])))opcoes.push({tipo:"Poda neuronal",detalhe:"Remove unidade C"+(l+1)+" N"+(j+1),n});
  }
  if(ausentes.length){
    const {l,j,i}=ausentes[m.plasticidade.tentativas%ausentes.length],n=clonar(m);n.camadas[l].ativa[j][i]=true;
    opcoes.push({tipo:"Nova sinapse",detalhe:"C"+l+" N"+(i+1)+" → C"+(l+1)+" N"+(j+1),n});
  }
  const l=m.camadas.slice(0,-1).map((c,i)=>({i,n:c.w.length})).filter(c=>c.n<16).sort((a,b)=>a.n-b.n)[0]?.i;
  if(l!==undefined){
    const n=clonar(m),c=n.camadas[l],p=n.camadas[l+1],j=c.w.length,seed=m.epoca+m.plasticidade.tentativas*17+1;
    c.w.push(c.w[0].map((_,i)=>m.tipo==="snn"?.2+Math.abs(Math.sin(seed*1.73+i*2.37))*.65:Math.sin(seed*1.73+i*2.37)*.35));n.identidade.ids[l+1].push(novoId(n));c.b.push(0);c.ativa.push(c.w[0].map(()=>true));
    p.w.forEach(r=>r.push(0));p.ativa.forEach(r=>r.push(true));
    opcoes.push({tipo:"Neurogênese",detalhe:"Cria unidade C"+(l+1)+" N"+(j+1),n});
  }
  if(m.tipo==="snn"){
    const n=clonar(m),c=n.camadas[0],j=m.plasticidade.tentativas%c.w.length,i=Math.floor(m.plasticidade.tentativas/c.w.length)%4;
    if(c.ativa[j][i]){c.w[j][i]=Math.max(0,Math.min(2,c.w[j][i]+(m.plasticidade.tentativas%2?.05:-.05)));opcoes.push({tipo:"Plasticidade LIF",detalhe:"Ajusta peso de entrada "+n.identidade.ids[1][j],n})}
  }else{
    // Inserção identidade; em redes tanh é avaliada como uma aproximação.
    if(m.camadas.length<8){const n=clonar(m),l=n.camadas.length-1,k=n.camadas[l].w[0].length;
      n.camadas.splice(l,0,{w:Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>i===j?1:0)),b:Array(k).fill(0),ativa:Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>i===j))});
      n.identidade.ids.splice(l+1,0,Array.from({length:k},()=>novoId(n)));opcoes.push({tipo:"Nova camada",detalhe:"Insere camada oculta "+(l+1),n})}
    if(m.camadas.length>2){const n=clonar(m),l=n.camadas.length-2,c=n.camadas[l],p=n.camadas[l+1],w=p.w.map(r=>c.w[0].map((_,i)=>r.reduce((z,v,j)=>z+v*c.w[j][i],0))),b=p.b.map((v,j)=>v+p.w[j].reduce((z,x,i)=>z+x*c.b[i],0));
      p.w=w;p.b=b;p.ativa=w.map(r=>r.map(()=>true));n.camadas.splice(l,1);for(const id of n.identidade.ids[l+1])delete n.identidade.historico[id];n.identidade.ids.splice(l+1,1);opcoes.push({tipo:"Poda de camada",detalhe:"Combina camada "+(l+1)+" com a seguinte",n})}
  }
  return opcoes;
}
function evoluir(m,ex,taxa,validacao=[]){
  if(ex.length<3||!validacaoSeparada(ex,validacao))return m;
  prepararPlasticidade(m);
  const antes=erroRede(m,ex),base=contagem(m),p=m.plasticidade;
  // Compara cada mutação com treino equivalente sem mutação.
  const controle=clonar(m);for(let i=0;i<2;i++)epoca(controle,ex,taxa);
  const referencia=erroRede(controle,ex),referenciaVal=erroRede(controle,validacao);
  const opcoes=candidatos(m,ex);
  const simples=opcoes.filter(o=>o.tipo.startsWith("Poda")),crescer=opcoes.filter(o=>!o.tipo.startsWith("Poda"));
  const grupo=p.tentativas%3===2?crescer:simples;
  const especiais=opcoes.filter(o=>["Nova camada","Poda de camada","Plasticidade LIF"].includes(o.tipo));
  const escolha=p.tentativas%5===4&&especiais.length?especiais[Math.floor(p.tentativas/5)%especiais.length]:(grupo.length?grupo:opcoes)[Math.floor(p.tentativas/3)%Math.max(1,(grupo.length?grupo:opcoes).length)];
  if(!escolha)return m;
  const n=escolha.n;let falhou=false;try{for(let i=0;i<2;i++)epoca(n,ex,taxa)}catch{falhou=true}
  const medida=erroRede(n,ex),depois=Number.isFinite(medida)?medida:Number.MAX_VALUE,q=contagem(n);
  const reduz=q.conexoes<base.conexoes||q.unidades<base.unidades;
  // A poda admite tolerância absoluta pequena, com limite frente ao modelo original.
  const erroVal=erroRede(n,validacao),baseVal=erroRede(m,validacao);
  const aceita=!falhou&&validarRede(n)&&Number.isFinite(medida)&&Number.isFinite(erroVal)&&erroVal<=referenciaVal*1.01+1e-8&&erroVal<=baseVal*1.01+1e-8&&(reduz?depois<=referencia*1.03+0.00002&&depois<=antes*1.01+0.00002:depois<referencia*0.995&&depois<antes);
  const vencedor=aceita?n:controle;
  const resultado=contagem(vencedor);
  vencedor.plasticidade=clonar(p);vencedor.plasticidade.tentativas++;if(aceita)vencedor.plasticidade.aceitas++;
  vencedor.plasticidade.eventos.unshift({tipo:escolha.tipo,detalhe:escolha.detalhe,aceita,epoca:vencedor.epoca,erroAntes:referencia,erroDepois:depois,erroValidacaoControle:referenciaVal,erroValidacaoCandidato:Number.isFinite(erroVal)?erroVal:Number.MAX_VALUE,unidades:resultado.unidades,conexoes:resultado.conexoes});
  vencedor.plasticidade.eventos=vencedor.plasticidade.eventos.slice(0,60);
  registrarUnidades(m,vencedor);
  return vencedor;
}


function validacaoSeparada(ex,val){
  if(!Array.isArray(ex)||!Array.isArray(val)||val.length<2||val.length>50)return false;
  const chaves=new Set(ex.map(e=>JSON.stringify([e.a,e.b]))),vistos=new Set();
  return val.every(e=>{if(!e||![e.a,e.b,e.r].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))return false;const k=JSON.stringify([e.a,e.b]);if(chaves.has(k)||vistos.has(k))return false;vistos.add(k);return true});
}
function avaliarValidacao(m,ex,val){
  if(!validacaoSeparada(ex,val))return null;
  const erro=erroRede(m,val);
  const maximo=Math.max(...val.map(e=>Math.abs(frente(m,e.a,e.b).valor-e.r)/Math.max(1,Math.abs(e.r))));
  return {erro,maximo,total:val.length};
}


/* Uma hipótese linear é uma topologia real de pesos, não um atalho na resposta. */
function candidatoLinear(m,ex,val){
  if(m.tipo!=="mlp"||m.ativacao==="linear"||ex.length<4||!validacaoSeparada(ex,val))return m;
  const linhas=ex.map(e=>[1,e.a/m.escala[0],e.b/m.escala[1],e.r/m.escala[2]]);
  const A=Array.from({length:3},(_,i)=>Array.from({length:4},(_,j)=>linhas.reduce((s,r)=>s+r[i]*r[j],0)));
  for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;if(Math.abs(A[p][i])<1e-10)return m;
    [A[i],A[p]]=[A[p],A[i]];const d=A[i][i];A[i]=A[i].map(v=>v/d);for(let j=0;j<3;j++)if(j!==i){const f=A[j][i];A[j]=A[j].map((v,k)=>v-f*A[i][k])}}
  const coef=A.map(r=>r[3]);if(!linhas.every(r=>Math.abs(coef[0]+coef[1]*r[1]+coef[2]*r[2]-r[3])<1e-8))return m;
  const n=clonar(m);n.ativacao="linear";
  // Procura dois caminhos separados, mantendo as máscaras estruturais.
  function caminho(l,i,ocupados,falhas=new Set()){
    const chave=l+":"+i;if(falhas.has(chave))return null;
    const c=n.camadas[l];if(l===n.camadas.length-1)return c.ativa?.[0]?.[i]===false?null:[0];
    for(let j=0;j<c.w.length;j++){if(c.ativa?.[j]?.[i]===false||ocupados?.[l]===j)continue;const resto=caminho(l+1,j,ocupados,falhas);if(resto)return [j,...resto]}falhas.add(chave);return null;
  }
  const a=caminho(0,0),b=a&&caminho(0,1,a);if(!a||!b)return m;
  for(const c of n.camadas){c.w.forEach(r=>r.fill(0));c.b.fill(0)}
  for(const [input,rota] of [[0,a],[1,b]]){let i=input;rota.forEach((j,l)=>{n.camadas[l].w[j][i]=l===rota.length-1?coef[input+1]:1;i=j})}
  n.camadas.at(-1).b[0]=coef[0];
  const treino=erroRede(n,ex),v=erroRede(n,val),antes=erroRede(m,val);
  if(!validarRede(n)||treino>1e-12||!(v+1e-12<antes)||v>1e-12)return m;
  n.perdas=[...n.perdas.slice(-299),treino];n.revisaoPendente=false;return n;
}
function treinarSeguro(m,ex,taxa,val=[],mutar=false,somenteEvoluir=false){
  if(!validarRede(m)||!Array.isArray(ex)||!ex.length||!Number.isFinite(taxa)||taxa<=0||taxa>.1)throw Error("Rede ou taxa inválida.");
  const separado=validacaoSeparada(ex,val),base=erroRede(m,ex),baseVal=separado?erroRede(m,val):0;
  for(let tentativa=0;tentativa<4;tentativa++){
    const t=taxa/2**tentativa;let n=identificar(clonar(m));
    try{
      if(!somenteEvoluir)epoca(n,ex,t);
      if(mutar&&(somenteEvoluir||n.epoca%12===0))n=evoluir(n,ex,t,val);
      n=candidatoLinear(n,ex,val);
      const e=erroRede(n,ex),v=separado?erroRede(n,val):0;
      if(validarRede(n)&&e<=base*1.02+1e-8&&(!separado||v<=baseVal*1.03+1e-8)){registrarUnidades(m,n);return n;}
    }catch{}
  }
  throw Error("Treino revertido: o erro piorou. O último modelo foi preservado. Revise exemplos ou reduza a taxa.");
}


function novoId(m){return m.identidade.prefixo+"-"+(++m.identidade.proximo).toString(36)}
function identificar(m){
  if(m.identidade)return m;
  m.identidade={prefixo:"n"+Date.now().toString(36)+Math.random().toString(36).slice(2,9),proximo:0,ids:[],historico:{},retirados:[]};
  m.identidade.ids=[m.tipo==="snn"?4:2,...m.camadas.map(c=>c.w.length)].map(n=>Array.from({length:n},()=>novoId(m)));
  return m;
}
function validarIdentidade(m,t){
  const d=m.identidade;if(d===undefined)return true;
  if(!d||typeof d.prefixo!=="string"||!/^n[a-z0-9]{1,30}$/.test(d.prefixo)||!Number.isSafeInteger(d.proximo)||d.proximo<0||!Array.isArray(d.ids)||d.ids.length!==t.length||!d.ids.every((r,l)=>Array.isArray(r)&&r.length===t[l]&&r.every(i=>typeof i==="string"&&i.startsWith(d.prefixo+"-")&&/^[a-z0-9-]{1,48}$/.test(i))))return false;
  const todos=d.ids.flat();if(new Set(todos).size!==todos.length||!d.historico||typeof d.historico!=="object"||Object.keys(d.historico).length>256||!Array.isArray(d.retirados)||d.retirados.length>100)return false;
  if(todos.some(id=>{const v=parseInt(id.slice(d.prefixo.length+1),36);return !Number.isSafeInteger(v)||v<1||v>d.proximo}))return false;
  return Object.entries(d.historico).every(([id,h])=>todos.includes(id)&&Array.isArray(h)&&h.length<=8&&h.every(e=>e&&Number.isSafeInteger(e.epoca)&&e.epoca>=0&&Number.isFinite(e.norma)&&Number.isFinite(e.vies)))&&d.retirados.every(e=>e&&typeof e.id==="string"&&e.id.startsWith(d.prefixo+"-")&&Number.isSafeInteger(e.epoca)&&e.epoca>=0);
}
function registrarUnidades(anterior,n){
  identificar(n);
  const d=n.identidade,ativos=new Set(d.ids.flat());
  for(const id of anterior.identidade?.ids?.flat()||[])if(!ativos.has(id)&&!d.retirados.some(r=>r.id===id)){d.retirados.unshift({id,epoca:n.epoca});delete d.historico[id]}
  d.retirados=d.retirados.slice(0,100);
  d.ids.slice(1).forEach((r,l)=>r.forEach((id,j)=>{
    const c=n.camadas[l],h=d.historico[id]??=[],e={epoca:n.epoca,norma:Math.hypot(...c.w[j]),vies:c.b[j]};
    if(h[0]?.epoca===e.epoca)h[0]=e;else h.unshift(e);d.historico[id]=h.slice(0,8);
  }));
}

export { identificar, candidatoLinear, treinarSeguro, validacaoSeparada, avaliarValidacao, criar, frente, epoca, validarRede, inspecionarUnidade, contagem, prepararPlasticidade, adaptarExemplos, evoluir, erroRede };
