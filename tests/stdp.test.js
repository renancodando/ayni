import test from "node:test";
import assert from "node:assert/strict";
import {ensaioSTDP} from "../src/neural/stdp.js";

test("STDP modifica a conexão conforme ordem causal e mantém controle fixo",()=>{
  const a=ensaioSTDP(),b=ensaioSTDP({ordem:"pos-pre"}),c=ensaioSTDP({plasticidade:false});
  assert.ok(a.peso>a.inicioPeso);
  assert.ok(b.peso<b.inicioPeso);
  assert.equal(c.peso,c.inicioPeso);
  assert.equal(a.pesoInibitorio,-.2);
  assert.equal(a.trilha.filter(p=>p.pos).length,1);
  const t=a.trilha.findIndex(p=>p.pos);
  assert.ok(a.trilha.slice(t+1,t+4).every(p=>p.potencial===0));
  assert.throws(()=>ensaioSTDP({pares:1000}),/intervalo/);
});
