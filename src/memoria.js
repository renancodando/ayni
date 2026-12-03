/** @author RNCWEB — Renan Pereira Fabres | @version 0.6.0 | @copyright 2026 RNCWEB */
let banco,revisao=0;
const LIMITE=5,INTERVALO=60000;
export function abrir(){
  return new Promise((resolve,reject)=>{
    const p=indexedDB.open("ayni-local",1);
    p.onupgradeneeded=()=>{if(!p.result.objectStoreNames.contains("cerebro"))p.result.createObjectStore("cerebro")};
    p.onsuccess=()=>{banco=p.result;banco.onversionchange=()=>banco.close();resolve()};
    p.onerror=()=>reject(p.error);p.onblocked=()=>reject(Error("Feche outras abas da Ayni."));
  });
}
function ler(){
  return new Promise((resolve,reject)=>{
    const t=banco.transaction("cerebro","readonly"),s=t.objectStore("cerebro"),p=s.get("principal"),h=s.get("copias-seguras"),r=s.get("revisao");
    t.oncomplete=()=>resolve({principal:p.result,copias:Array.isArray(h.result)?h.result.slice(0,LIMITE):[],revisao:Number.isSafeInteger(r.result)?r.result:0});
    t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error("Leitura interrompida."));
  });
}
export function escolherRecuperacao(principal,copias,validar){
  if(principal!==undefined&&principal!==null){try{return {dados:validar(principal),recuperado:false}}catch{}}
  for(const c of copias){try{if(c&&c.dados)return {dados:validar(c.dados),recuperado:true,data:c.data}}catch{}}
  if(principal==null&&!copias.length)return {dados:null,recuperado:false};
  throw Error("Nenhuma memória válida encontrada. Os registros originais foram mantidos.");
}
export function atualizarCopias(anterior,copias,agora,forcar=false){
  const antigas=Array.isArray(copias)?copias.filter(c=>c&&Number.isFinite(c.data)&&c.dados).slice(0,LIMITE):[];
  if(!anterior||(!forcar&&antigas.length&&agora-antigas[0].data<INTERVALO))return antigas;
  return [{data:agora,dados:anterior},...antigas].slice(0,LIMITE);
}
export async function carregarSeguro(validar){
  const r=await ler();revisao=r.revisao;return escolherRecuperacao(r.principal,r.copias,validar);
}
export async function carregar(){const r=await ler();revisao=r.revisao;return r.principal}
export async function listarCopias(){const r=await ler();return r.copias}
export function salvar(c,{checkpoint=false,apagarCopias=false}={}){
  return new Promise((resolve,reject)=>{
    const t=banco.transaction("cerebro","readwrite"),s=t.objectStore("cerebro"),p=s.get("principal"),h=s.get("copias-seguras"),r=s.get("revisao");
    let proxima=null,falha=null,prontos=0;
    const pronto=()=>{
      if(++prontos!==3)return;
      try{
        const atual=Number.isSafeInteger(r.result)?r.result:0;
        if(atual!==revisao)throw Error("Conflito entre abas: exporte esta memória e recarregue antes de salvar.");
        proxima=atual+1;
        if(apagarCopias)s.delete("copias-seguras");
        else s.put(atualizarCopias(p.result,h.result,Date.now(),checkpoint),"copias-seguras");
        s.put(c,"principal");s.put(proxima,"revisao");
      }catch(e){falha=e;t.abort()}
    };
    p.onsuccess=h.onsuccess=r.onsuccess=pronto;
    t.oncomplete=()=>{revisao=proxima;resolve()};
    t.onerror=()=>reject(falha||t.error);
    t.onabort=()=>reject(falha||t.error||Error("Salvamento interrompido; cópia anterior preservada."));
  });
}
