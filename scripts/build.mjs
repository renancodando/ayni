import {createHash} from "node:crypto";
import {cp,mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {build} from "esbuild";

const destino="dist";
await rm(destino,{recursive:true,force:true});
await mkdir(destino);
for(const item of ["index.html","metadata.json","src","models"])await cp(item,join(destino,item),{recursive:true});
await build({
  entryPoints:["src/language/modelo-worker.js"],
  outfile:join(destino,"src/language/modelo-worker.js"),
  bundle:true,minify:true,platform:"browser",format:"esm",
  legalComments:"eof",
});
await cp("node_modules/@mlc-ai/web-llm/LICENSE",join(destino,"webllm-LICENSE.txt"));

const recursos=[];
for(const caminho of (await readdir(destino,{recursive:true,withFileTypes:true}))
  .filter(e=>e.isFile()).map(e=>join(e.parentPath,e.name).slice(destino.length+1)).sort()){
  // Pesos e o runtime legado só entram em cache após uso explícito/roteamento local.
  if(caminho.startsWith("models/catalogo/")&&caminho.endsWith(".bin")||caminho==="src/language/modelo-worker.js")continue;
  const bytes=await readFile(join(destino,caminho));
  const integridade="sha256-"+createHash("sha256").update(bytes).digest("base64");
  recursos.push({caminho,integridade});
}
const worker=await readFile("public/offline.js","utf8");
const manifesto=JSON.stringify(recursos);
const versao=createHash("sha256").update(manifesto).update(worker).digest("hex").slice(0,20);
await writeFile(join(destino,"sw.js"),
  "const VERSAO="+JSON.stringify(versao)+";\nconst RECURSOS="+manifesto+";\n"+worker);
console.log("Ayni · "+recursos.length+" recursos · cache "+versao);
