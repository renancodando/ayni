import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo} from "../src/cerebro.js";
import {dadosDialogo,ensinarDialogo,treinarCandidato,aceitarTreino} from "../src/dialogo-neural.js";
import {treinarDuranteSono,promoverSono,reverterSono} from "../src/core/consolidacao/promocao.js";
import {restaurarConsolidacao} from "../src/core/consolidacao/revisar.js";
import {migrarMemoria} from "../src/migration/memoria.js";

function preparar(){
  const c=cerebroNovo();
  for(const [entrada,saida] of [
    ["oi amigo","olá"],["bom dia","olá"],["até logo","tchau"],["vou embora","tchau"],
  ])ensinarDialogo(c,entrada,saida);
  for(const [entrada,saida] of [
    ["oi","olá"],["até","tchau"],["dia bom","olá"],["embora","tchau"],
  ])ensinarDialogo(c,entrada,saida,"validacao");
  aceitarTreino(c,treinarCandidato(dadosDialogo(c),2));
  c.consolidacao=restaurarConsolidacao();
  return c;
}

test("sono mede reservas separadas, promove somente com autorização e restaura checkpoint",()=>{
  const c=preparar(),fases=[],anterior=structuredClone(c.conversaNeural.modelo);
  const s=treinarDuranteSono(c.conversaNeural,e=>fases.push(e));
  assert.deepEqual(fases,["replay","aprendizado","retencao"]);
  assert.equal(s.relatorio.reservados,2);
  assert.equal(s.relatorio.reservadosRetencao,2);
  assert.equal(s.relatorio.elegivel,true);
  assert.throws(()=>promoverSono(c,s.candidato),/autorização/);
  c.consolidacao.promover=true;
  promoverSono(c,s.candidato);
  assert.equal(c.conversaNeural.modelo.epocas,4);
  assert.notDeepEqual(c.conversaNeural.modelo.p,anterior.p);
  const salvo=migrarMemoria(c);
  assert.ok(reverterSono(salvo));
  assert.deepEqual(salvo.conversaNeural.modelo,anterior);
  assert.equal(salvo.consolidacao.checkpoint,null);
});

test("candidato fica inelegível após edição dos exemplos ou sem reserva suficiente",()=>{
  const c=preparar(),s=treinarDuranteSono(c.conversaNeural);
  c.consolidacao.promover=true;
  ensinarDialogo(c,"mais tarde","tchau");
  assert.throws(()=>promoverSono(c,s.candidato),/mudaram/);
  c.conversaNeural.validacao.pop();
  assert.equal(treinarDuranteSono(c.conversaNeural).candidato,null);
});
