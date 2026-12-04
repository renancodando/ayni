import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";

const config=JSON.parse(await readFile(new URL("../vercel.json",import.meta.url),"utf8"));
const headers=Object.fromEntries(config.headers[0].headers.map(h=>[h.key,h.value]));
const tipos={".js":"text/javascript",".html":"text/html",".json":"application/json",".css":"text/css",
  ".bin":"application/octet-stream",".woff2":"font/woff2",".svg":"image/svg+xml",".txt":"text/plain"};
const raiz=fileURLToPath(new URL("../dist/",import.meta.url)).replace(/\/$/,"");

export function servir(){
  return createServer(async(req,res)=>{
    const url=new URL(req.url,"http://localhost");
    const caminho=resolve(raiz,"."+url.pathname.replace(/\/$/,"/index.html"));
    if(!caminho.startsWith(raiz+sep)){res.writeHead(404).end();return}
    try{
      const blob=await readFile(caminho);
      res.writeHead(200,{...headers,"content-type":tipos[extname(caminho)]||"application/octet-stream"});
      res.end(blob);
    }catch{res.writeHead(404).end()}
  });
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const porta=Number(process.env.AYNI_PORT||3000);
  servir().listen(porta,"0.0.0.0",()=>console.log("Ayni · porta "+porta));
}
