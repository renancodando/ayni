import {hashBytes} from "../../language/ayni-lm/formato.js";
import {carregarVision,dimensoesPNG,parametrosVision,pixelsEmTonsEscuros} from "./convnet.js";

const raiz=new URL("../../../models/visao/",import.meta.url);
let modelo;
async function modeloAutorizado(){
  if(modelo)return modelo;
  const r=await fetch(new URL("manifesto.json",raiz),{redirect:"error"});
  if(!r.ok)throw Error("Manifesto do modelo visual indisponível.");
  const m=await r.json();
  if(m?.version!==1||m.id!=="ayni-vision-formas-v1"||m.parameters!==parametrosVision||
      m.weights?.bytes!==8+parametrosVision*4||!/^[a-f0-9]{64}$/.test(m.weights.sha256)){
    throw Error("Manifesto do modelo visual inválido.");
  }
  const p=await fetch(new URL("pesos.bin",raiz),{redirect:"error"});
  if(!p.ok||Number(p.headers.get("Content-Length"))>m.weights.bytes)throw Error("Pesos visuais indisponíveis.");
  const b=await p.arrayBuffer();
  if(b.byteLength!==m.weights.bytes||await hashBytes(b)!==m.weights.sha256)throw Error("SHA-256 visual divergente.");
  modelo=carregarVision(b);
  return modelo;
}

self.onmessage=async ({data:arquivo})=>{
  let bitmap;
  try{
    const {w,h}=dimensoesPNG(await arquivo.slice(0,24).arrayBuffer(),arquivo.size);
    const escala=24/Math.max(w,h),canva=new OffscreenCanvas(24,24),ctx=canva.getContext("2d",{willReadFrequently:true});
    const l=Math.max(1,Math.round(w*escala)),a=Math.max(1,Math.round(h*escala));
    if(!ctx)throw Error("Renderização local indisponível.");
    bitmap=await createImageBitmap(arquivo,{resizeWidth:l,resizeHeight:a,resizeQuality:"high"});
    ctx.fillStyle="#fff";ctx.fillRect(0,0,24,24);
    ctx.drawImage(bitmap,(24-l)/2,(24-a)/2);
    const pixels=pixelsEmTonsEscuros(ctx.getImageData(0,0,24,24).data);
    if(Math.max(...pixels)-Math.min(...pixels)<.25)throw Error("A imagem tem contraste insuficiente para o domínio avaliado.");
    const inferir=await modeloAutorizado(),resultado=inferir(pixels);
    const hash=await hashBytes(await arquivo.arrayBuffer());
    self.postMessage({resultado:{...resultado,largura:w,altura:h,id:hash.slice(0,12)}});
  }catch(e){self.postMessage({erro:e.message})}
  finally{bitmap?.close()}
};
