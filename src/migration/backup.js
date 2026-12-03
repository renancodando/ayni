import {migrarMemoria} from "./memoria.js";

const formato="rncweb.ayni.backup";
const limiteBytes=25_000_000;

async function sha256(texto){
  if(!globalThis.crypto?.subtle)throw Error("A verificação de backups requer HTTPS ou localhost.");
  const bytes=new TextEncoder().encode(texto);
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export async function criarBackup(c){
  const dados=structuredClone(c);
  const integridade=await sha256(JSON.stringify(dados));
  const texto=JSON.stringify({formato,versao:2,sha256:integridade,dados});
  if(new Blob([texto]).size>limiteBytes)throw Error("O backup excede o limite de 25 MB.");
  return texto;
}

export async function lerBackup(arquivo){
  if(arquivo.size>limiteBytes)throw Error("O backup excede o limite de 25 MB.");
  let pacote;
  try{pacote=JSON.parse(await arquivo.text())}
  catch{throw Error("Não consegui ler o backup JSON.")}
  if(pacote?.versao===1&&!Object.hasOwn(pacote,"formato"))return migrarMemoria(pacote);
  if(pacote?.formato!==formato||pacote.versao!==2||typeof pacote.sha256!=="string"||
      !/^[a-f0-9]{64}$/.test(pacote.sha256)||!pacote.dados){
    throw Error("Formato ou versão de backup incompatível.");
  }
  if(await sha256(JSON.stringify(pacote.dados))!==pacote.sha256){
    throw Error("A verificação de integridade do backup falhou.");
  }
  return migrarMemoria(pacote.dados);
}
