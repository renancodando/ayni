import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {carregarVision,dimensoesPNG,parametrosVision} from "../src/multimodal/vision/convnet.js";
import {hashBytes} from "../src/language/ayni-lm/formato.js";

test("CNN visual própria reproduz logits de PyTorch e valida seu artefato",async()=>{
  const ref=JSON.parse(await readFile(new URL("fixtures/visao-ref.json",import.meta.url),"utf8"));
  const raiz=new URL("../models/visao/",import.meta.url);
  const m=JSON.parse(await readFile(new URL("manifesto.json",raiz),"utf8"));
  const w=Uint8Array.from(await readFile(new URL("pesos.bin",raiz))).buffer;
  assert.equal(m.parameters,parametrosVision);
  assert.equal(m.alterados,parametrosVision);
  assert.equal(await hashBytes(w),m.weights.sha256);
  const modelo=carregarVision(w),p=modelo(Float32Array.from(ref.pixels));
  assert.ok(p.logits.every((v,i)=>Math.abs(v-ref.logits[i])<.00002));
  assert.throws(()=>modelo(new Float32Array(100)),/Pixels/);
});

test("leitura de cabeçalho limita bytes e dimensões antes de decodificar a imagem",()=>{
  const b=new ArrayBuffer(24),p=new DataView(b);
  for(const [i,n] of [0x89504e47,0x0d0a1a0a,13,0x49484452,1080,1080].entries())p.setUint32(i*4,n);
  assert.deepEqual(dimensoesPNG(b,2048),{w:1080,h:1080});
  p.setUint32(16,10000);
  assert.throws(()=>dimensoesPNG(b,2048),/Dimensões/);
  assert.throws(()=>dimensoesPNG(b,4_000_000),/3 MB/);
  assert.throws(()=>dimensoesPNG(new ArrayBuffer(24),2048),/PNG/);
});
