/** @author RNCWEB — Renan Pereira Fabres | @version 0.5.2 */
import test from "node:test";
import assert from "node:assert/strict";
import { criar, frente, epoca, validarRede, inspecionarUnidade, contagem, evoluir, adaptarExemplos, avaliarValidacao, candidatoLinear, treinarSeguro } from "../src/rede.js";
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

for(const tipo of ["mlp","snn"]){
  test(tipo+" inspeção de todas as unidades e ablação sem mutação",()=>{
    const m=criar(tipo,exemplos),anterior=JSON.parse(JSON.stringify(m));
    epoca(m,exemplos,.03);
    const antes=JSON.stringify(m),f=frente(m,1,2);
    f.ativacoes.forEach((col,l)=>col.forEach((v,j)=>{
      const i=inspecionarUnidade(m,1,2,l,j,exemplos,anterior);
      assert.equal(i.ativacao,v);
      assert.equal(i.sem,frente(m,1,2,[l,j]).valor);
      assert.ok(Number.isFinite(i.diferenca));
      if(i.z!==null)assert.ok(Math.abs((i.saida?i.z:Math.tanh(i.z))-v)<1e-9);
    }));
    assert.equal(JSON.stringify(m),antes);
  });
}

test("plasticidade altera a topologia, mantém máscaras e preserva a memória",()=>{
  let m=criar("mlp",exemplos);const inicial=contagem(m);
  for(let i=0;i<200;i++){
    epoca(m,exemplos,.03);
    if(i%10===9)m=evoluir(m,exemplos,.03,[{a:2,b:2,r:4},{a:0,b:1,r:1},{a:1,b:2,r:3}]);
    assert.ok(validarRede(m));
    for(const c of m.camadas)c.ativa?.forEach((r,j)=>r.forEach((ativa,k)=>{if(!ativa)assert.equal(c.w[j][k],0)}));
  }
  assert.ok(m.plasticidade.aceitas>0);
  assert.notEqual(contagem(m).conexoes,inicial.conexoes);
  assert.ok(validarRede(JSON.parse(JSON.stringify(m))));
  const n=adaptarExemplos(m,[...exemplos,{a:100,b:100,r:200}]);
  assert.ok(Math.abs(frente(m,1,2).valor-frente(n,1,2).valor)<1e-9);
  assert.equal(contagem(m).conexoes,contagem(n).conexoes);
});

test("crescimento autônomo pode ser aceito em uma tarefa não linear",()=>{
  const ex=[],val=[];for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)((a===0&&b===0)||(a===2&&b===1)?val:ex).push({a,b,r:a*b+2*Math.sin(a*2+b)});
  let m=criar("mlp",ex,[2]);
  for(let i=0;i<160;i++){epoca(m,ex,.03);if(i%8===7)m=evoluir(m,ex,.03,val)}
  assert.ok(m.plasticidade.eventos.length>0);
  assert.ok(m.plasticidade.eventos.every(e=>Number.isFinite(e.erroValidacaoControle)&&Number.isFinite(e.erroValidacaoCandidato)));
  assert.ok(validarRede(m));
});

test("SNN mantém pesos de entrada e épocas após novos exemplos",()=>{const m=criar("snn",exemplos);epoca(m,exemplos,.03);const n=adaptarExemplos(m,[...exemplos,{a:10,b:10,r:20}]);assert.equal(n.epoca,m.epoca);assert.deepEqual(n.camadas[0],m.camadas[0]);assert.equal(n.revisaoPendente,true);assert.equal(frente(n,100,100).foraDaEscala,true);assert.ok(validarRede(n))});
test("plasticidade não usa exemplos de treino como validação",()=>{const m=criar("mlp",exemplos);assert.equal(evoluir(m,exemplos,.03),m);assert.equal(evoluir(m,exemplos,.03,exemplos),m);assert.equal(avaliarValidacao(m,exemplos,exemplos),null)});

test("MLP pode selecionar ativação linear sem alterar pesos anteriores",()=>{
  const ex=exemplos,val=[{a:2,b:2,r:4},{a:0,b:1,r:1}];
  const m=criar("mlp",ex);for(let i=0;i<300;i++)epoca(m,ex,.03);
  const antes=JSON.stringify(m),n=candidatoLinear(m,ex,val);
  assert.equal(n.ativacao,"linear");assert.ok(Math.abs(frente(n,20,20).valor-40)<1e-8);
  assert.equal(JSON.stringify(m),antes);assert.ok(validarRede(n));
  const i=inspecionarUnidade(n,2,3,1,0,ex);assert.equal(i.funcao,"Linear");assert.ok(Math.abs(i.z-i.ativacao)<1e-10);
  assert.equal(candidatoLinear(m,ex,[{a:2,b:2,r:99},{a:0,b:1,r:1}]),m);
});
test("SNN não recorta magnitudes superiores à escala e preserva respostas anteriores",()=>{
  const m=criar("snn",exemplos);for(let i=0;i<100;i++)epoca(m,exemplos,.03);
  const a=frente(m,10,10),b=frente(m,20,20);
  assert.ok(a.ganho>1);assert.notEqual(a.valor,b.valor);assert.ok(Math.abs(b.valor-2*a.valor)<1e-9);
  const n=adaptarExemplos(m,[...exemplos,{a:20,b:20,r:40}]);
  assert.deepEqual(n.escala.slice(0,2),m.escala.slice(0,2));
  assert.ok(Math.abs(frente(n,1,1).valor-frente(m,1,1).valor)<1e-8);
  assert.equal(n.revisaoPendente,true);assert.ok(validarRede(n));
});
test("treino protegido não altera a rede anterior, mesmo se rejeitado",()=>{
  const m=criar("mlp",exemplos),antes=JSON.stringify(m);
  try{const n=treinarSeguro(m,exemplos,.03);assert.ok(validarRede(n))}catch(e){assert.ok(e.message.includes("revertido"))}
  assert.equal(JSON.stringify(m),antes);
  assert.throws(()=>treinarSeguro(m,exemplos,99));assert.equal(JSON.stringify(m),antes);
});
