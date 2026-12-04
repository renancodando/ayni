import {revisarMemoria} from "./revisar.js";
import {treinarDuranteSono} from "./promocao.js";
import {carregarModelo} from "../../language/ayni-lm/catalogo.js";
import {avaliarAjusteLocal} from "../../language/ayni-lm/ajuste-local.js";

self.onmessage=async ({data})=>{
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
    let ajuste=null,erroAjuste=null;
    if(data.ajuste){
      try{
        etapa("ajuste");
        const modelo=await carregarModelo(data.ajuste.perfil);
        ajuste=avaliarAjusteLocal(modelo,data.dialogo,data.ajuste.ativo);
      }catch(e){erroAjuste=e.message}
    }
    self.postMessage({relatorio:{...r,duracaoMs:performance.now()-inicio},candidato,ajuste,erroAjuste});
  }catch(e){self.postMessage({erro:e.message})}
};
