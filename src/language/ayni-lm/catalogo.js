import {dimensoesArtefato,hashBytes,lerPesos,validarConfig} from "./formato.js";
import {criarInferencia} from "./transformer.js";
import {criarTokenizador} from "./tokenizador.js";
import {criarSemantica} from "./semantica.js";

export const perfisTreinados=Object.freeze(["leve","micro"]);
const nomeCache="ayni-modelos-proprios-v1";
const raiz=new URL("../../../models/catalogo/",import.meta.url);
const decoder=new TextDecoder("utf-8",{fatal:true});

function pasta(perfil){
  if(!perfisTreinados.includes(perfil))throw Error("Perfil sem pesos disponíveis.");
  return new URL(perfil+"/",raiz);
}

export function validarArquivo(a,nome,tamanho){
  if(!a||a.file!==nome||!Number.isInteger(a.bytes)||a.bytes<1||a.bytes>tamanho||
      !/^[a-f0-9]{64}$/.test(a.sha256))throw Error("Descritor de modelo inválido.");
}

export function validarManifesto(m,perfil){
  if(!m||m.version!==1||m.profile!==perfil||m.state!=="experimental"||
      m.format!=="AYNILM01"||m.architecture!=="decoder-rope-rmsnorm-gelu"||
      typeof m.label!=="string"||m.label.length>64||m.id!=="ayni-lm-"+perfil+"-pt-v1"){
    throw Error("Manifesto AYNI-LM incompatível.");
  }
  const d=dimensoesArtefato(validarConfig(m.config),m.precision);
  validarArquivo(m.weights,"pesos.bin",32_000_000);
  validarArquivo(m.tokenizer,"tokenizador.json",500_000);
  if(d.bytes!==m.weights.bytes||d.parametros!==m.parameters||m.weights.bytes>32_000_000){
    throw Error("Tensores não correspondem ao manifesto.");
  }
  return m;
}

async function recebido(response,maximo,{progresso,sinal}={}){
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

export async function manifestoPerfil(perfil,sinal){
  const resposta=await fetch(new URL("manifesto.json",pasta(perfil)),{signal:sinal,redirect:"error"});
  return validarManifesto(JSON.parse(decoder.decode(await recebido(resposta,100_000,{sinal}))),perfil);
}

async function obterCache(){
  try{return await globalThis.caches?.open(nomeCache)}
  catch{return null}
}

export async function obterArquivo(perfil,a,{sinal,progresso,cachear=false}={}){
  const url=new URL(a.file,pasta(perfil));
  const chave=new URL(url);
  chave.searchParams.set("sha256",a.sha256);
  const cache=cachear?await obterCache():null;
  const local=await cache?.match(chave);
  if(local){
    try{
      const b=await recebido(local,a.bytes,{sinal,progresso});
      if(b.byteLength===a.bytes&&await hashBytes(b)===a.sha256)return b;
    }catch(e){sinal?.throwIfAborted()}
    await cache.delete(chave);
  }
  const r=await fetch(url,{signal:sinal,redirect:"error"});
  const bytes=await recebido(r,a.bytes,{sinal,progresso});
  if(bytes.byteLength!==a.bytes||await hashBytes(bytes)!==a.sha256)throw Error("SHA-256 ou tamanho do artefato divergente.");
  sinal?.throwIfAborted();
  await cache?.put(chave,new Response(bytes,{headers:{"content-type":"application/octet-stream"}})).catch(()=>{});
  return bytes;
}

export async function carregarModelo(perfil,{sinal,progresso}={}){
  const manifesto=await manifestoPerfil(perfil,sinal);
  const tokenBytes=await obterArquivo(perfil,manifesto.tokenizer,{sinal});
  const tokenizador=criarTokenizador(JSON.parse(decoder.decode(tokenBytes)));
  if(tokenizador.size!==manifesto.config.vocab)throw Error("Pesos e tokenizador incompatíveis.");
  const buffer=await obterArquivo(perfil,manifesto.weights,{sinal,progresso,cachear:true});
  const pesos=lerPesos(buffer,manifesto.config,manifesto.precision);
  let semantica=null;
  if(manifesto.semantic){
    const s=manifesto.semantic;
    if(s.tokenizerSha256!==manifesto.tokenizer.sha256)throw Error("Vocabulário semântico incompatível.");
    validarArquivo(s.weights,"semantica.bin",1_000_000);
    const sem=await obterArquivo(perfil,s.weights,{sinal,cachear:true});
    semantica=criarSemantica(s,sem,tokenizador);
  }
  return {manifesto,tokenizador,inferencia:criarInferencia(manifesto.config,pesos),semantica};
}

export async function removerArquivos(perfil){
  const url=pasta(perfil).href,cache=await obterCache();
  if(!cache)return 0;
  const escolhidos=(await cache.keys()).filter(req=>req.url.startsWith(url));
  await Promise.all(escolhidos.map(req=>cache.delete(req)));
  return escolhidos.length;
}
