import {revisarMemoria} from "./revisar.js";
import {treinarDuranteSono} from "./promocao.js";

self.onmessage=({data})=>{
  const inicio=performance.now();
  try{
    const etapa=fase=>self.postMessage({fase});
    etapa("revisao");
    const r=revisarMemoria(data.promover?{...data,dialogo:null}:data);
    let candidato=null;
    if(data.promover){
      const s=treinarDuranteSono(data.dialogo,etapa);
      r.replay=s.relatorio;
      candidato=s.candidato;
    }
    self.postMessage({relatorio:{...r,duracaoMs:performance.now()-inicio},candidato});
  }catch(e){self.postMessage({erro:e.message})}
};
