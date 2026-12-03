import {MLCEngine,deleteModelAllInfoInCache,hasModelInCache} from "@mlc-ai/web-llm";
import {modelos} from "./modelos.js";

const config={
  model_list:modelos.map(m=>({
    model_id:m.id,model:m.modelo,model_lib:m.wasm,
    overrides:{context_window_size:4096},
  })),
  cacheBackend:"cache",
};
let engine,selecionado,ocupado=false;

self.onmessage=async ({data:{id,tipo,modelo,mensagens,breve,decodificacao}})=>{
  const enviar=(evento,campos={})=>self.postMessage({id,evento,...campos});
  if(ocupado){enviar("erro",{mensagem:"O motor local está ocupado."});return}
  ocupado=true;
  try{
    const m=modelos.find(item=>item.id===modelo);
    if(tipo==="carregar"||tipo==="remover"){
      if(!m)throw Error("Modelo fora do catálogo.");
      await engine?.unload();
      engine=selecionado=null;
      if(tipo==="remover"){
        await deleteModelAllInfoInCache(m.id,config);
      }else{
        if(!navigator.gpu||!await navigator.gpu.requestAdapter())throw Error("Nenhum adaptador WebGPU compatível está disponível.");
        const cache=await hasModelInCache(m.id,config);
        const {quota,usage}=await navigator.storage.estimate();
        if(!cache&&Number.isFinite(quota-usage)&&quota-usage<m.downloadMB*1e6){
          throw Error("Espaço estimado insuficiente para baixar este modelo.");
        }
        engine=new MLCEngine({
          appConfig:config,logLevel:"ERROR",
          initProgressCallback:p=>enviar("progresso",{progresso:p.progress,texto:p.text}),
        });
        await engine.reload(m.id);
        selecionado=m;
      }
      enviar("concluido");
    }else if(tipo==="gerar"&&selecionado){
      const limite=breve?Math.min(84,selecionado.tokens):selecionado.tokens;
      const limitar=(n,min,max,valor)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):valor;
      const tokens=Math.round(limitar(decodificacao?.tokens,8,limite,limite));
      const stream=await engine.chat.completions.create({
        messages:mensagens,stream:true,max_tokens:tokens,
        temperature:limitar(decodificacao?.temperatura,0,1.5,.55),
        top_p:limitar(decodificacao?.topP,.05,1,.9),repetition_penalty:1.1,
        stream_options:{include_usage:true},
      });
      let uso;
      for await(const parte of stream){
        const texto=parte.choices[0]?.delta.content;
        if(texto)enviar("trecho",{texto});
        if(parte.usage)uso=parte.usage;
      }
      enviar("concluido",{uso:{tokens:uso?.completion_tokens,porSegundo:uso?.extra?.decode_tokens_per_s}});
    }else throw Error("Carregue um modelo antes de gerar uma resposta.");
  }catch(e){
    enviar("erro",{mensagem:e instanceof Error?e.message:String(e)});
  }finally{ocupado=false}
};
