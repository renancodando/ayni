import {revisarMemoria} from "./revisar.js";

self.onmessage=({data})=>{
  const inicio=performance.now();
  try{
    const r=revisarMemoria(data);
    self.postMessage({relatorio:{...r,duracaoMs:performance.now()-inicio}});
  }catch(e){self.postMessage({erro:e.message})}
};
