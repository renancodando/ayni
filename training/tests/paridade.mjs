import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {lerPesos} from "../../src/language/ayni-lm/formato.js";
import {criarInferencia} from "../../src/language/ayni-lm/transformer.js";
import {criarTokenizador} from "../../src/language/ayni-lm/tokenizador.js";

const pasta=process.argv[2];
const fixture=JSON.parse(await readFile(join(pasta,"fixture.json"),"utf8"));
const tokenizer=criarTokenizador(fixture.tokenizador);
for(const a of fixture.amostras){
  assert.deepEqual(tokenizer.codificar(a.texto),a.ids,JSON.stringify(a.texto));
  assert.equal(tokenizer.decodificar(a.ids),a.texto);
}

for(const precisao of ["fp32","int8"]){
  const bin=await readFile(join(pasta,precisao+".bin"));
  const pesos=lerPesos(Uint8Array.from(bin).buffer,fixture.config,precisao);
  const sessao=criarInferencia(fixture.config,pesos).sessao();
  let erro=0;
  for(const [i,id] of fixture.prompt.entries()){
    const r=sessao.passo(id,{inspecionar:true});
    for(const [j,v] of r.logits.entries())erro=Math.max(erro,Math.abs(v-fixture[precisao][i][j]));
    for(const {cabecas} of r.atencao){
      for(const c of cabecas){
        assert.equal(c.length,i+1);
        assert.ok(Math.abs(c.reduce((a,b)=>a+b,0)-1)<1e-6);
      }
    }
  }
  assert.ok(erro<.00002,precisao+" desviou "+erro);
  console.log(precisao+": erro máximo dos logits contra PyTorch = "+erro.toExponential(3));
}
