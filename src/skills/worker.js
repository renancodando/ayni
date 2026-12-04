import {sintetizar} from "./sintese.js";

self.onmessage=({data})=>{
  try{self.postMessage({resultado:sintetizar(data.exemplos,data.base)})}
  catch(e){self.postMessage({erro:e.message})}
};
