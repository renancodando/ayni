import test from "node:test";
import assert from "node:assert/strict";
import {executarHabilidade,lerExemplos,sintetizar} from "../src/skills/sintese.js";
import {salvarHabilidade,restaurarHabilidades} from "../src/skills/registro.js";
import {migrarMemoria} from "../src/migration/memoria.js";
import {cerebroNovo} from "../src/cerebro.js";
import {criarGenese} from "../src/core/genese.js";

const amostras=()=>({
  treino:lerExemplos("2 4 9 = 5\n1 3 = 2\n6 12 15 3 = 9"),
  validacao:lerExemplos("8 5 = 6,5\n1 2 9 = 4"),
  teste:lerExemplos("-5 10 4 = 3\n10 15 20 40 = 21,25"),
});

test("síntese aprende média, persiste programa aprovado e reutiliza pelo chat",()=>{
  const c=cerebroNovo(),exemplos=amostras(),r=sintetizar(exemplos);
  assert.equal(r.estado,"aprovado");
  assert.deepEqual(r.procedimento,["/",["soma"],["contagem"]]);
  assert.equal(executarHabilidade(r.procedimento,[10,11,12,13,14]),12);
  salvarHabilidade(c,"Média nova",exemplos,r);
  const resposta=criarGenese().responder(migrarMemoria(c),"Use Média nova em 10 11 12 13 14");
  assert.equal(resposta.tipo,"habilidade");
  assert.equal(resposta.texto,"Média nova → 12");
});

test("falha no teste final rejeita o candidato e nunca seleciona nova hipótese no teste",()=>{
  const e=amostras(),aprovado=sintetizar(e);
  e.teste[0].saida=99;
  const r=sintetizar(e);
  assert.equal(r.estado,"reprovado no teste");
  assert.deepEqual(r.procedimento,aprovado.procedimento);
  assert.equal(r.avaliados,aprovado.avaliados);
  const c=cerebroNovo();
  assert.throws(()=>salvarHabilidade(c,"Média",e,r),/não foi aprovada/);
  assert.equal(c.habilidades,undefined);
  e.teste[0].entrada=e.treino[0].entrada;
  assert.throws(()=>sintetizar(e),/precisam ser distintas/);
});

test("DSL recusa operações estranhas, tipos inesperados e procedimentos acima do limite",()=>{
  assert.throws(()=>executarHabilidade(["abrir arquivo"],[9]),/fora da DSL/);
  assert.throws(()=>executarHabilidade(["soma"],["1"]),/números/);
  assert.throws(()=>executarHabilidade(["/",["soma"],["mínimo"]],[0,1]),/zero/);
  const procedimento=["+",["+",["soma"],["contagem"]],["+",["máximo"],["mínimo"]]];
  assert.throws(()=>executarHabilidade(procedimento,[1,2]),/limite/);
  const c=cerebroNovo(),e=amostras(),item=salvarHabilidade(c,"Média",e,sintetizar(e));
  item.procedimento[0]="abrir arquivo";
  assert.throws(()=>restaurarHabilidades(c.habilidades),/não passou/);
});

test("síntese compõe filtro com versão aprovada e conserva o procedimento após migração",()=>{
  const c=cerebroNovo(),ex=amostras();
  const base=salvarHabilidade(c,"Média simples",ex,sintetizar(ex));
  const positivos={
    treino:lerExemplos("-4 2 8 = 5\n2 -2 4 0 = 3\n-7 1 -1 = 1"),
    validacao:lerExemplos("0 4 -9 6 = 5\n1 5 -8 = 3"),
    teste:lerExemplos("-5 2 -2 11 = 6,5\n7 8 0 -7 9 = 8"),
  };
  const r=sintetizar(positivos,base);
  assert.deepEqual(r.procedimento.slice(0,2),["sobre",["filtrar",">",0]]);
  const cab=salvarHabilidade(c,"Média positiva",positivos,r);
  assert.equal(cab.esquema,2);
  assert.deepEqual(cab.dependencia,{id:base.id,versao:base.versao});
  assert.equal(executarHabilidade(migrarMemoria(c).habilidades[0].procedimento,[-2,5,7,0]),6);
  assert.throws(()=>executarHabilidade(cab.procedimento,[-3,0]),/1 a 32/);
  assert.throws(()=>executarHabilidade(["sobre",["filtrar","script",0],["contagem"]],[1,2]),/fora da DSL/);
});
