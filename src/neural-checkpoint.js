import {validarRede} from "./rede.js";

export function restaurarCheckpointRede(checkpoint,estado){
  if(checkpoint===undefined||checkpoint===null)return null;
  if(checkpoint.versao!==1||typeof checkpoint.chave!=="string"||typeof checkpoint.data!=="string"||
      !Number.isFinite(Date.parse(checkpoint.data))||!validarRede(checkpoint.rede)){
    throw Error("Checkpoint de evolução inválido.");
  }
  const ativa=Object.hasOwn(estado.redes||{},checkpoint.chave)?estado.redes[checkpoint.chave]:null;
  if(!ativa||ativa.tipo!==checkpoint.rede.tipo||ativa.assinatura!==checkpoint.rede.assinatura||
      (ativa.plasticidade?.aceitas||0)<=(checkpoint.rede.plasticidade?.aceitas||0))return null;
  return checkpoint;
}

export function guardarAnterior(estado,chave,antes,depois){
  if((depois.plasticidade?.aceitas||0)<=(antes.plasticidade?.aceitas||0))return false;
  estado.checkpointRede={versao:1,chave,data:new Date().toISOString(),rede:structuredClone(antes)};
  return true;
}

export function reverterRede(estado,chave){
  const checkpoint=restaurarCheckpointRede(estado.checkpointRede,estado);
  if(checkpoint?.chave!==chave)return false;
  estado.redes[chave]=structuredClone(checkpoint.rede);
  estado.checkpointRede=null;
  return true;
}
