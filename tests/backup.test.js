import test from "node:test";
import assert from "node:assert/strict";
import {cerebroNovo,ensinar,ensinarValidacao,ensinarFato} from "../src/cerebro.js";
import {conversar,ensinarRelacao,deduzir} from "../src/cognicao.js";
import {criar,frente,epoca} from "../src/rede.js";
import {ensinarDialogo,treinarCandidato,aceitarTreino,dadosDialogo} from "../src/dialogo-neural.js";
import {migrarMemoria} from "../src/migration/memoria.js";
import {criarBackup,lerBackup} from "../src/migration/backup.js";

test("backup 1.0 e envelope 2 preservam pesos, fatos, grafo, contexto e amostras reservadas",async()=>{
  const c=cerebroNovo();
  ensinarFato(c,"O que é o Ayni?","Um projeto experimental.");
  ensinarRelacao(c,"Thor","isa","cachorro");
  ensinarRelacao(c,"cachorro","isa","animal");
  for(const [a,b] of [[0,0],[0,1],[1,0],[1,1]])ensinar(c,"soma",a,b,a+b);
  ensinarValidacao(c,"soma",0,2,2);
  const exemplos=c.operacoes.soma.exemplos,rede=criar("mlp",exemplos);
  epoca(rede,exemplos,.025);
  c.redes={"soma:mlp":rede};
  ensinarDialogo(c,"oi amiga","olá");
  ensinarDialogo(c,"até amanhã","até amanhã");
  aceitarTreino(c,treinarCandidato(dadosDialogo(c),2));
  conversar(c,"Thor é um animal?");
  const imagem=structuredClone(c);
  for(const arquivo of [JSON.stringify(c),await criarBackup(c)]){
    const novo=await lerBackup(new Blob([arquivo]));
    assert.deepEqual(novo.fatos,c.fatos);
    assert.deepEqual(novo.operacoes,c.operacoes);
    assert.deepEqual(novo.cognicao.episodios,c.cognicao.episodios);
    assert.deepEqual(novo.conversaNeural.modelo.p,c.conversaNeural.modelo.p);
    assert.equal(frente(novo.redes["soma:mlp"],1,1).valor,frente(rede,1,1).valor);
    assert.equal(deduzir(novo,"Thor","animal").estado,"sim");
  }
  migrarMemoria(c);
  assert.deepEqual(c,imagem);
});

test("recusa envelope adulterado, versões futuras e arquivos excessivos",async()=>{
  const pacote=JSON.parse(await criarBackup(cerebroNovo()));
  pacote.dados.fatos.push({pergunta:"teste",resposta:"alterada"});
  await assert.rejects(lerBackup(new Blob([JSON.stringify(pacote)])),/integridade/);
  pacote.versao=3;
  await assert.rejects(lerBackup(new Blob([JSON.stringify(pacote)])),/incompatível/);
  await assert.rejects(lerBackup({size:25_000_001,text:()=>assert.fail("leitura")}),/25 MB/);
});
