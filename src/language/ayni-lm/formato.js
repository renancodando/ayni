const magia=[65,89,78,73,76,77,48,49]; // AYNILM01
const dimensoes={dim:[16,512],heads:[1,16],layers:[1,8],ff:[32,4096],vocab:[262,8192],context:[16,2048]};
const littleEndian=new Uint8Array(Uint32Array.of(1).buffer)[0]===1;

export function validarConfig(c){
  if(!c||Object.entries(dimensoes).some(([k,[a,b]])=>!Number.isInteger(c[k])||c[k]<a||c[k]>b)||
      c.dim%4||c.dim%(2*c.heads)||c.ff%4)throw Error("Dimensões AYNI-LM incompatíveis.");
  return Object.fromEntries(Object.keys(dimensoes).map(k=>[k,c[k]]));
}

export function* tensores(config){
  const {vocab,dim:d,ff,layers}=validarConfig(config);
  yield ["emb.weight",vocab,d];
  for(let i=0;i<layers;i++){
    const p="blocks."+i+".";
    yield [p+"ln1.weight",d];
    yield [p+"qkv.weight",3*d,d];
    yield [p+"proj.weight",d,d];
    yield [p+"ln2.weight",d];
    yield [p+"up.weight",ff,d];
    yield [p+"down.weight",d,ff];
  }
  yield ["norm.weight",d];
}

export function dimensoesArtefato(config,precisao){
  if(!["fp32","int8"].includes(precisao))throw Error("Precisão de pesos incompatível.");
  let parametros=0,bytes=magia.length;
  for(const [,linhas,colunas] of tensores(config)){
    const n=linhas*(colunas??1);
    parametros+=n;
    bytes+=precisao==="int8"&&colunas?n+4*linhas:4*n;
  }
  return {parametros,bytes};
}

export function lerPesos(buffer,config,precisao){
  const {bytes}=dimensoesArtefato(config,precisao);
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==bytes||
      !magia.every((v,i)=>new Uint8Array(buffer,0,magia.length)[i]===v)){
    throw Error("Cabeçalho ou tamanho de pesos inválido.");
  }
  let pos=magia.length;
  const pesos=Object.create(null),view=new DataView(buffer);
  const f32=n=>{
    const valores=littleEndian?new Float32Array(buffer,pos,n):
      Float32Array.from({length:n},(_,i)=>view.getFloat32(pos+4*i,true));
    pos+=4*n;
    if(!valores.every(v=>Number.isFinite(v)&&Math.abs(v)<=100))throw Error("Tensor com valor fora do limite.");
    return valores;
  };
  for(const [nome,linhas,colunas] of tensores(config)){
    if(precisao==="int8"&&colunas){
      const escalas=f32(linhas);
      if(!escalas.every(v=>v>0&&v<=1))throw Error("Escalas de quantização inválidas.");
      const dados=new Int8Array(buffer,pos,linhas*colunas);
      pos+=dados.length;
      pesos[nome]={dados,escalas,linhas,colunas};
    }else if(colunas){
      pesos[nome]={dados:f32(linhas*colunas),linhas,colunas};
    }else pesos[nome]=f32(linhas);
  }
  return pesos;
}

export async function hashBytes(bytes){
  if(!globalThis.crypto?.subtle)throw Error("A integridade de pesos precisa de HTTPS ou localhost.");
  const hash=await globalThis.crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
}

export async function recebido(response,maximo,{progresso,sinal}={}){
  if(!response.ok)throw Error("Artefato indisponível (HTTP "+response.status+").");
  if(Number(response.headers.get("Content-Length"))>maximo)throw Error("Artefato excedeu o tamanho declarado.");
  if(!response.body)throw Error("Resposta sem dados binários.");
  const reader=response.body.getReader(),buffer=new Uint8Array(maximo);
  let n=0,completo=false;
  try{
    while(true){
      sinal?.throwIfAborted();
      const {value,done}=await reader.read();
      if(done){completo=true;break}
      if(n+value.byteLength>maximo)throw Error("Artefato excedeu o tamanho declarado.");
      buffer.set(value,n);
      n+=value.byteLength;
      progresso?.(n,maximo);
    }
    return n===maximo?buffer.buffer:buffer.buffer.slice(0,n);
  }finally{
    if(!completo)await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
