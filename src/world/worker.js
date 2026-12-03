import {rodarExperimento} from "./experimento.js";

self.onmessage=({data})=>{
  const inicio=performance.now();
  try{
    const resultado=rodarExperimento(data);
    self.postMessage({resultado,duracaoMs:performance.now()-inicio});
  }catch(e){self.postMessage({erro:e.message})}
};
