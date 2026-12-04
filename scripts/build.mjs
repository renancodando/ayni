import {createHash} from "node:crypto";
import {cp,mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {build} from "esbuild";
import {perfisTreinados,validarManifesto} from "../src/language/ayni-lm/catalogo.js";
import {validarManifestoPonteiro} from "../src/language/ayni-lm/ponteiro.js";

async function conferir(dir,desc){
  const b=await readFile(join(dir,desc.file));
  const hash=createHash("sha256").update(b).digest("hex");
  if(b.byteLength!==desc.bytes||hash!==desc.sha256)throw Error("Artefato incompatível: "+join(dir,desc.file));
  return b.byteLength;
}
let bytesDistribuidos=0;
for(const perfil of perfisTreinados){
  const dir=join("models","catalogo",perfil);
  const m=validarManifesto(JSON.parse(await readFile(join(dir,"manifesto.json"),"utf8")),perfil);
  for(const d of [m.weights,m.tokenizer,m.semantic?.weights,m.estilo?.weights].filter(Boolean))bytesDistribuidos+=await conferir(dir,d);
}
const visao=JSON.parse(await readFile("models/visao/manifesto.json","utf8"));
bytesDistribuidos+=await conferir("models/visao",visao.weights);
const contexto=validarManifestoPonteiro(JSON.parse(await readFile("models/contexto/manifesto.json","utf8")));
bytesDistribuidos+=await conferir("models/contexto",contexto.weights);
const lexemas=await readFile("models/lexemas-contexto.json");
if(createHash("sha256").update(lexemas).digest("hex")!==contexto.lexemasSha256)throw Error("Vocabulário do ponteiro divergente.");
if(bytesDistribuidos>8_000_000)throw Error("O catálogo excedeu o orçamento de distribuição de 8 MB.");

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
  if((caminho.startsWith("models/catalogo/")&&caminho.endsWith(".bin"))||caminho==="src/language/modelo-worker.js")continue;
  const bytes=await readFile(join(destino,caminho));
  const integridade="sha256-"+createHash("sha256").update(bytes).digest("base64");
  recursos.push({caminho,integridade});
}
const worker=await readFile("public/offline.js","utf8");
const manifesto=JSON.stringify(recursos);
const versao=createHash("sha256").update(manifesto).update(worker).digest("hex").slice(0,20);
await writeFile(join(destino,"sw.js"),
  "const VERSAO="+JSON.stringify(versao)+";\nconst RECURSOS="+manifesto+";\n"+worker);
console.log("Ayni · "+recursos.length+" recursos · cache "+versao+" · "+bytesDistribuidos+" bytes verificados no catálogo");
