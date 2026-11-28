/** @author RNCWEB — Renan Pereira Fabres | @version 0.6.0 */
import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo,ensinar,ensinarValidacao} from "../src/cerebro.js";
import {criar,frente,epoca,validarRede,evoluir,contagem,candidatoLinear,inspecionarUnidade} from "../src/rede.js";
import {aprenderPontes,consultarPonte,restaurarModular,resumoModular} from "../src/modular.js";
import {conversar} from "../src/cognicao.js";
const ex=[{a:1,b:1,r:2},{a:2,b:1,r:3},{a:1,b:3,r:4},{a:-2,b:2,r:0},{a:3,b:3,r:6}],val=[{a:2,b:2,r:4},{a:0,b:1,r:1}];
test("transferência usa uma saída neural real em tarefa distinta e mantém ponte persistente",()=>{
  const c=cerebroNovo(),m=criar("mlp",[{a:3,b:3,r:1}],[3]);
  for(const [a,b] of [[-3,-3],[-3,3],[3,-3],[3,3],[0,0],[1,1],[-1,2],[2,-1]]){
    const v=frente(m,a,b).valor;ensinar(c,"origem",a,b,v);ensinar(c,"destino",a,b,2*v+3);
  }
  m.assinatura=JSON.stringify(c.operacoes.origem.exemplos);epoca(m,c.operacoes.origem.exemplos,.03);c.redes={"origem:mlp":m};
  for(const [a,b] of [[1,2],[-2,1]]){const v=frente(m,a,b).valor;ensinarValidacao(c,"origem",a,b,v);ensinarValidacao(c,"destino",a,b,2*v+3)}
  const p=aprenderPontes(c,"destino");assert.ok(p);const r=conversar(c,"destino de 2 e 2");
  assert.equal(r.modelo,"ponte");assert.ok(Math.abs(r.valor-(2*frente(m,2,2).valor+3))<1e-6);
  assert.ok(c.modular.fluxo.some(e=>e.origem==="origem:mlp"&&e.destino==="ponte:destino"));
  const n=JSON.parse(JSON.stringify(c));restaurarModular(n,n);assert.ok(consultarPonte(n,"destino",2,2));
  assert.equal(consultarPonte(n,"destino",4,4),null);
  epoca(m,c.operacoes.origem.exemplos,.03);assert.equal(consultarPonte(c,"destino",2,2),null);
});
test("memória temporal reutiliza o resultado anterior sem alterar ensinamentos",()=>{
  const c=cerebroNovo();for(const e of [[1,1,2],[2,1,3],[1,3,4]])ensinar(c,"somar",...e);
  assert.equal(conversar(c,"somar de 2 e 3").valor,5);
  assert.equal(conversar(c,"somar(último resultado; 5)").valor,10);
  assert.equal(conversar(c,"último resultado?").valor,10);
  assert.equal(c.operacoes.somar.exemplos.length,3);
});
test("plasticidade SNN mantém identidades, máscaras e histórico persistente",()=>{
  let m=criar("snn",ex);const entrada=m.identidade.ids[0].slice(),saida=m.identidade.ids.at(-1)[0];
  for(let i=0;i<40;i++){epoca(m,ex,.03);m=evoluir(m,ex,.03,val);assert.ok(validarRede(m))}
  assert.ok(m.plasticidade.eventos.some(e=>e.tipo==="Plasticidade LIF"));
  assert.ok(m.plasticidade.aceitas>0);assert.deepEqual(m.identidade.ids[0],entrada);assert.equal(m.identidade.ids.at(-1)[0],saida);
  assert.ok(inspecionarUnidade(m,1,2,1,0,ex).historico.length>0);assert.ok(validarRede(JSON.parse(JSON.stringify(m))));
});
test("MLP avalia mudanças de camada sem reutilizar identificadores",()=>{
  let m=criar("mlp",ex);for(let i=0;i<100;i++)epoca(m,ex,.03);m=candidatoLinear(m,ex,val);
  const entrada=m.identidade.ids[0].slice(),saida=m.identidade.ids.at(-1)[0];
  for(let i=0;i<30;i++){m=evoluir(m,ex,.03,val);assert.ok(validarRede(m))}
  assert.ok(m.plasticidade.eventos.some(e=>["Nova camada","Poda de camada"].includes(e.tipo)));
  assert.deepEqual(m.identidade.ids[0],entrada);assert.equal(m.identidade.ids.at(-1)[0],saida);
  const ativos=new Set(m.identidade.ids.flat());assert.equal(ativos.size,contagem(m).unidades);
  assert.ok(m.identidade.retirados.every(r=>!ativos.has(r.id)));
});
test("inventário global conta unidades reais sem confundir capacidade com uso",()=>{
  const c=cerebroNovo();c.redes={};for(let i=0;i<16;i++)c.redes["op"+i+":mlp"]=criar("mlp",ex);
  const r=resumoModular(c);assert.equal(r.unidades,272);assert.equal(r.capacidade,256);assert.equal(r.conexoesEntreRedes,0);
});
