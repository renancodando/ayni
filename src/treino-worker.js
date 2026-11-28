/** @author RNCWEB — Renan Pereira Fabres | @version 0.5.2 */
import {treinarSeguro,validarRede} from "./rede.js";
self.onmessage=({data:d})=>{
  try{
    let m=d.modelo;
    if(!validarRede(m)||!Array.isArray(d.exemplos)||!d.exemplos.length||!Number.isFinite(d.taxa)||d.taxa<.001||d.taxa>.1)throw Error("Treinamento inválido.");
    m=treinarSeguro(m,d.exemplos,d.taxa,d.validacao,d.evoluir,d.somenteEvoluir);
    if(!validarRede(m))throw Error("Treinamento instável.");
    self.postMessage({modelo:m});
  }catch(e){self.postMessage({erro:e.message})}
};
