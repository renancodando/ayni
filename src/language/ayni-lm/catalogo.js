import {dimensoesArtefato,hashBytes,lerPesos,recebido,validarConfig} from "./formato.js";
import {criarInferencia} from "./transformer.js";
import {criarTokenizador} from "./tokenizador.js";
import {criarSemantica} from "./semantica.js";
import {criarAdaptador,validarAdaptador} from "./adaptador.js";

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
      typeof m.label!=="string"||m.label.length>64||![1,2].some(v=>m.id==="ayni-lm-"+perfil+"-pt-v"+v)){
    throw Error("Manifesto AYNI-LM incompatível.");
  }
  const d=dimensoesArtefato(validarConfig(m.config),m.precision);
  validarArquivo(m.weights,"pesos.bin",32_000_000);
  validarArquivo(m.tokenizer,"tokenizador.json",500_000);
  if(d.bytes!==m.weights.bytes||d.parametros!==m.parameters||m.weights.bytes>32_000_000){
    throw Error("Tensores não correspondem ao manifesto.");
  }
  if(m.estilo)validarAdaptador(m.estilo,m);
  return m;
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

async function lerTokenizador(perfil,manifesto,sinal){
  const tokenBytes=await obterArquivo(perfil,manifesto.tokenizer,{sinal});
  const tokenizador=criarTokenizador(JSON.parse(decoder.decode(tokenBytes)));
  if(tokenizador.size!==manifesto.config.vocab)throw Error("Pesos e tokenizador incompatíveis.");
  return tokenizador;
}

export async function carregarSemantica(sinal){
  const perfil="leve",m=await manifestoPerfil(perfil,sinal);
  if(!m.semantic)return null;
  const tokenizer=await lerTokenizador(perfil,m,sinal);
  const s=m.semantic;
  if(s.tokenizerSha256!==m.tokenizer.sha256)throw Error("Vocabulário semântico incompatível.");
  validarArquivo(s.weights,"semantica.bin",1_000_000);
  const sem=await obterArquivo(perfil,s.weights,{sinal,cachear:true});
  return criarSemantica(s,sem,tokenizer);
}

export async function carregarModelo(perfil,{sinal,progresso}={}){
  const manifesto=await manifestoPerfil(perfil,sinal);
  const tokenizador=await lerTokenizador(perfil,manifesto,sinal);
  const buffer=await obterArquivo(perfil,manifesto.weights,{sinal,progresso,cachear:true});
  const pesos=lerPesos(buffer,manifesto.config,manifesto.precision);
  const estilo=manifesto.estilo?criarAdaptador(manifesto.estilo,manifesto,
    await obterArquivo(perfil,manifesto.estilo.weights,{sinal,cachear:true})):null;
  return {manifesto,tokenizador,inferencia:criarInferencia(manifesto.config,pesos,{estilo})};
}

export async function removerArquivos(perfil){
  const url=pasta(perfil).href,cache=await obterCache();
  if(!cache)return 0;
  const escolhidos=(await cache.keys()).filter(req=>req.url.startsWith(url));
  await Promise.all(escolhidos.map(req=>cache.delete(req)));
  return escolhidos.length;
}
