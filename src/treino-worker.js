/** @author RNCWEB — Renan Pereira Fabres | @version 0.5.1 */
import {epoca,evoluir,validarRede} from "./rede.js";
self.onmessage=({data:d})=>{
  try{
    let m=d.modelo;
    if(!validarRede(m)||!Array.isArray(d.exemplos)||!d.exemplos.length||!Number.isFinite(d.taxa)||d.taxa<.001||d.taxa>.1)throw Error("Treinamento inválido.");
    if(!d.somenteEvoluir)epoca(m,d.exemplos,d.taxa);
    if(d.evoluir&&(d.somenteEvoluir||m.epoca%12===0))m=evoluir(m,d.exemplos,d.taxa,d.validacao);
    if(!validarRede(m))throw Error("Treinamento instável.");
    self.postMessage({modelo:m});
  }catch(e){self.postMessage({erro:e.message})}
};
