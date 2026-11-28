/** @author RNCWEB — Renan Pereira Fabres | @version 0.6.1 */
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {laboratorio,criarDemonstracao,DEMO_LAB} from "../src/laboratorio.js";
import {criar,epoca,frente,validarRede} from "../src/rede.js";

test("demonstração usa exemplos distintos e produz pesos e perdas reais",()=>{
  const d=criarDemonstracao(),o=d.operacoes[DEMO_LAB];
  const todos=[...o.exemplos,...o.validacao,...o.testeFinal];
  assert.equal(new Set(todos.map(e=>JSON.stringify([e.a,e.b]))).size,todos.length);
  for(const tipo of ["mlp","snn"]){
    const m=criar(tipo,o.exemplos);const antes=JSON.stringify(m.camadas);
    for(let i=0;i<12;i++)epoca(m,o.exemplos,.025);
    assert.equal(m.perdas.length,12);assert.notEqual(JSON.stringify(m.camadas),antes);assert.ok(validarRede(m));
    assert.ok(Number.isFinite(frente(m,1,1).valor));
  }
});
test("laboratório vazio desenha redes e gráficos em oito combinações sem tocar na memória",async()=>{
  const html=readFileSync(new URL("../index.html",import.meta.url),"utf8"),ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  let els,seletor;
  class E{
    constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.events={};this.attrs={};this.value="";this.checked=true;this.width=440;this.height=160;this.open=false;this.textContent="";this.hidden=false;this.draws=[]}
    get options(){return this.children}
    get valueAsNumber(){return this.value===""?NaN:Number(this.value)}
    append(...v){this.children.push(...v);if(!this.value&&v[0]?.value)this.value=v[0].value}
    replaceChildren(...v){this.children=v;if(this.tag==="select")this.value=v[0]?.value||""}
    setAttribute(k,v){this.attrs[k]=v}
    removeAttribute(k){delete this.attrs[k]}
    addEventListener(k,v){this.events[k]=v}
    closest(s){if(s==="#laboratorio")return els.laboratorio;if(s===".lab-seletor")return seletor;if(s==="[hidden]")return els.laboratorio.hidden?els.laboratorio:null;return null}
    getContext(){return new Proxy({}, {get:(_,k)=>(...v)=>this.draws.push([k,...v]),set:()=>true})}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  els=Object.fromEntries(ids.map(id=>[id,new E(id)]));seletor=new E("div");
  for(const id of ["op","tipo","modo","layer","unit"])els["lab-"+id].tag="select";
  for(const [id,v] of Object.entries({a:1,b:1,taxa:.03,vel:10,zoom:1,"signal-speed":1,tipo:"mlp",modo:"rede",layer:0,unit:0}))els["lab-"+id].value=String(v);
  const buttons=["rede","fluxo","organico","cientifico"].map(m=>{const e=new E();e.dataset.modoLab=m;return e});
  const doc={getElementById:id=>els[id],querySelectorAll:()=>buttons,createElement:t=>new E(t),createElementNS:(n,t)=>new E(t),addEventListener:()=>{},hidden:false};
  const globals={document:doc,window:{addEventListener:()=>{}},confirm:()=>true,matchMedia:()=>({matches:false}),Worker:undefined};
  const orig=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
  try{
    const c={operacoes:{},redes:{}};let saves=0;const ctl=laboratorio(()=>c,()=>{saves++});ctl.atualizar();
    const all=e=>[e,...e.children.flatMap(all)];
    const epocas=()=>Number(els["lab-metricas"].children.find(e=>e.children[1].textContent==="Épocas").children[0].textContent);
    for(const tipo of ["mlp","snn"]){
      els["lab-tipo"].value=tipo;els["lab-tipo"].events.change();
      for(const modo of ["rede","fluxo","organico","cientifico"]){
        const graficos=["loss","pesos","pesos2","raster","potencial","dist","taxas","previsoes","erro-amostras"];
        const antes=graficos.map(id=>els["lab-"+id].draws.length);
        buttons.find(b=>b.dataset.modoLab===modo).onclick();
        assert.equal(all(els["lab-rede"]).filter(e=>e.tag==="g"&&e.attrs.role==="button").length,17);
        graficos.forEach((id,i)=>assert.ok(els["lab-"+id].draws.length>antes[i]));
      }
      const antes=epocas();await els["lab-passo"].onclick();assert.ok(epocas()>antes);
      els["lab-layer"].value="1";els["lab-layer"].events.change();els["lab-unit"].value="2";els["lab-open-unit"].onclick();
      const dialog=els.laboratorio.children.find(e=>e.tag==="dialog");assert.ok(dialog.open);dialog.close();
      els["lab-teste-final"].onclick();assert.match(els["lab-resultado-final"].textContent,/3 amostras/);
    }
    assert.equal(saves,0);assert.deepEqual(c.redes,{});
    c.operacoes.somar={exemplos:[{a:1,b:1,r:2},{a:2,b:1,r:3},{a:1,b:3,r:4}]};ctl.atualizar();
    els["lab-op"].value="somar";els["lab-op"].events.change();assert.ok(c.redes["somar:snn"]);assert.equal(saves,1);
  }finally{for(const [k,v] of Object.entries(orig)){if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k]}}
});
