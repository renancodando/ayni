/** @author RNCWEB — Renan Pereira Fabres | @version 1.0.0 */
import {treinarCandidato} from "./dialogo-neural.js";
self.onmessage=e=>{try{const r=treinarCandidato(e.data.dados,e.data.epocas,{progresso:p=>self.postMessage({tipo:"progresso",...p})});self.postMessage({tipo:"concluido",resultado:r})}catch(err){self.postMessage({tipo:"erro",mensagem:err.message})}};
