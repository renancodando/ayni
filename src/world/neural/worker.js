import {rodarMundoNeural} from "./experimento.js";

self.onmessage=({data})=>{
  try{self.postMessage({resultado:rodarMundoNeural(data)})}
  catch(e){self.postMessage({erro:e.message})}
};
