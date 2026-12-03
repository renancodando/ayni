import assert from "node:assert/strict";
import test from "node:test";
import {cerebroNovo,ensinar} from "../src/cerebro.js";
import {criar,epoca} from "../src/rede.js";
import {guardarAnterior,reverterRede} from "../src/neural-checkpoint.js";
import {migrarMemoria} from "../src/migration/memoria.js";

test("checkpoint restaura pesos, arquitetura e época sem alterar ensinamentos",()=>{
  const estado=cerebroNovo();
  ensinar(estado,"somar",1,2,3);
  ensinar(estado,"somar",2,2,4);
  ensinar(estado,"somar",2,5,7);
  const ex=estado.operacoes.somar.exemplos,chave="somar:mlp";
  const antes=criar("mlp",ex,[4,3]),candidato=criar("mlp",ex,[5,3]);
  epoca(antes,ex,.025);
  epoca(candidato,ex,.025);
  candidato.plasticidade={tentativas:1,aceitas:1,eventos:[]};
  estado.redes={[chave]:candidato};
  assert.equal(guardarAnterior(estado,chave,antes,candidato),true);
  const migrado=migrarMemoria(estado);
  assert.equal(reverterRede(migrado,"outra:mlp"),false);
  assert.equal(reverterRede(migrado,chave),true);
  assert.deepEqual(migrado.redes[chave].camadas,antes.camadas);
  assert.deepEqual(migrado.operacoes,estado.operacoes);
  assert.equal(migrado.checkpointRede,null);
});
