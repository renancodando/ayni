/** @author RNCWEB — Renan Pereira Fabres | @version 0.5.2 */
import test from "node:test";
import assert from "node:assert/strict";
import {escolherRecuperacao,atualizarCopias} from "../src/memoria.js";
const validar=d=>{if(!d||!Number.isInteger(d.valor))throw Error("Inválido");return d};
test("recuperação usa cópia válida mais recente e não altera dados originais",()=>{
  const copias=[{data:3,dados:{quebrado:true}},{data:2,dados:{valor:2}},{data:1,dados:{valor:1}}];
  const antes=JSON.stringify(copias);
  assert.deepEqual(escolherRecuperacao({valor:4},copias,validar),{dados:{valor:4},recuperado:false});
  assert.deepEqual(escolherRecuperacao({quebrado:true},copias,validar),{dados:{valor:2},recuperado:true,data:2});
  assert.equal(JSON.stringify(copias),antes);
  assert.throws(()=>escolherRecuperacao({quebrado:true},[],validar));
  assert.deepEqual(escolherRecuperacao(undefined,[],validar),{dados:null,recuperado:false});
});
test("checkpoints limitam a cinco cópias e respeitam intervalo",()=>{
  let c=[];for(let i=0;i<10;i++)c=atualizarCopias({valor:i},c,i*1000,true);
  assert.equal(c.length,5);assert.equal(c[0].dados.valor,9);
  assert.deepEqual(atualizarCopias({valor:10},c,10000),c);
  assert.equal(atualizarCopias({valor:10},c,80000)[0].dados.valor,10);
});
