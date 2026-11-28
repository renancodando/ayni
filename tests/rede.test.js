/** @author RNCWEB — Renan Pereira Fabres | @version 0.3.1 */
import test from "node:test";
import assert from "node:assert/strict";
import { criar, frente, epoca, validarRede } from "../src/rede.js";
const exemplos=[{a:1,b:1,r:2},{a:2,b:1,r:3},{a:1,b:3,r:4},{a:-2,b:2,r:0},{a:3,b:3,r:6}];
for(const tipo of ["mlp","snn"]){
  test(tipo+" reduz erro e preserva estado válido",()=>{
    const m=criar(tipo,exemplos);
    const antes=epoca(m,exemplos,.03);
    for(let i=0;i<299;i++)epoca(m,exemplos,.03);
    assert.ok(m.perdas.at(-1)<antes);
    assert.ok(validarRede(JSON.parse(JSON.stringify(m))));
    if(tipo==="snn"){
      const f=frente(m,1,1);
      assert.equal(f.raster.length,32);
      assert.ok(f.raster.flat().every(v=>v===0||v===1));
    }
  });
}

test("arquitetura de seis camadas ocultas mantém estado válido",()=>{
  const m=criar("mlp",exemplos,[6,8,9,9,8,6]);
  assert.equal(m.camadas.length,7);
  for(let i=0;i<20;i++)epoca(m,exemplos,.03);
  assert.ok(validarRede(JSON.parse(JSON.stringify(m))));
});
