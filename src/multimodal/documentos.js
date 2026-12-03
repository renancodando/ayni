import {normalizar} from "../cerebro.js";
import {expandirInformal} from "../language/informal.js";

export const LIMITE_DOCUMENTO=128_000;
const ignorar=new Set("o a os as um uma de da do das dos para com que e em por sobre me eu voce se isso mais onde esta como qual".split(" "));
const termos=t=>(normalizar(expandirInformal(t)).match(/[a-z0-9]+/g)||[]).filter(p=>p.length>1&&!ignorar.has(p));

export async function abrirDocumento(arquivo){
  if(!/\.(txt|md|csv|json|log|js|py)$/i.test(arquivo.name)){
    throw Error("Selecione um arquivo textual compatível.");
  }
  if(!arquivo.size||arquivo.size>LIMITE_DOCUMENTO)throw Error("O arquivo deve ter de 1 a 128.000 bytes.");
  let texto;
  try{texto=new TextDecoder("utf-8",{fatal:true}).decode(await arquivo.arrayBuffer())}
  catch{throw Error("O arquivo precisa estar em UTF-8.")}
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(texto)||!texto.trim()){
    throw Error("O arquivo contém dados binários ou está vazio.");
  }
  const segmentos=[];
  let numero=0;
  for(const linha of texto.split(/\r?\n/)){
    numero++;
    if(!linha.trim())continue;
    for(const parte of linha.match(/.{1,500}/gu)||[]){
      segmentos.push({linha:numero,parte,termos:termos(parte)});
    }
    if(segmentos.length>4000)throw Error("O arquivo excede 4.000 segmentos indexáveis.");
  }
  return {nome:arquivo.name.slice(0,160),bytes:arquivo.size,segmentos};
}

export function buscarDocumentos(documentos,consulta){
  if(typeof consulta!=="string"||consulta.length>180)throw Error("Use até 180 caracteres na consulta.");
  const busca=[...new Set(termos(consulta))];
  if(!busca.length)return [];
  const candidatos=[];
  for(const d of documentos){
    for(const s of d.segmentos){
      const unicos=new Set(s.termos);
      const encontradas=busca.filter(p=>unicos.has(p)).length;
      if(!encontradas)continue;
      const relevancia=encontradas/Math.sqrt(busca.length*unicos.size);
      candidatos.push({nome:d.nome,linha:s.linha,texto:s.parte,relevancia,encontradas});
    }
  }
  candidatos.sort((a,b)=>b.encontradas-a.encontradas||b.relevancia-a.relevancia);
  return candidatos.slice(0,8);
}
