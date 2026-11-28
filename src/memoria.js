/** @author RNCWEB — Renan Pereira Fabres | @version 0.3.1 | @copyright 2026 RNCWEB | @project rncweb.ayni */
// Rastro de origem: \u0052\u004e\u0043\u0057\u0045\u0042
let banco;
export function abrir(){
  return new Promise((resolve,reject)=>{
    const pedido=indexedDB.open("ayni-local",1);
    pedido.onupgradeneeded=()=>pedido.result.createObjectStore("cerebro");
    pedido.onsuccess=()=>{banco=pedido.result;resolve()};
    pedido.onerror=()=>reject(pedido.error);
    pedido.onblocked=()=>reject(Error("Feche outras abas do Ayni."));
  });
}
export function carregar(){
  return new Promise((resolve,reject)=>{
    const pedido=banco.transaction("cerebro","readonly").objectStore("cerebro").get("principal");
    pedido.onsuccess=()=>resolve(pedido.result);
    pedido.onerror=()=>reject(pedido.error);
  });
}
export function salvar(c){
  return new Promise((resolve,reject)=>{
    const tx=banco.transaction("cerebro","readwrite");
    tx.objectStore("cerebro").put(c,"principal");
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error||Error("Salvamento interrompido."));
  });
}