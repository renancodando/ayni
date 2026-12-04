import assert from "node:assert/strict";
import test from "node:test";
import {cerebroNovo} from "../src/cerebro.js";
import {ensinarDialogo,treinarCandidato,aceitarTreino,dadosDialogo} from "../src/dialogo-neural.js";
import {revisarMemoria,restaurarConsolidacao} from "../src/core/consolidacao/revisar.js";
import {abrirDocumento,buscarDocumentos,LIMITE_DOCUMENTO} from "../src/multimodal/documentos.js";

test("replay da GRU mede conjuntos separados em uma cópia e detecta pares conflitantes",()=>{
  const c=cerebroNovo();
  ensinarDialogo(c,"bom dia","olá");
  ensinarDialogo(c,"até logo","tchau");
  ensinarDialogo(c,"olá pessoa","como está","validacao");
  ensinarDialogo(c,"até breve","até mais","validacao");
  const dialogo=dadosDialogo(c);
  aceitarTreino(c,treinarCandidato(dialogo,2));
  const copia=structuredClone(dialogo.modelo);
  const d=revisarMemoria({
    fatos:[{pergunta:"A",resposta:"B"},{pergunta:"a",resposta:"b"}],
    relacoes:[{s:"a",o:"b",tipo:"isa"},{s:"a",o:"b",tipo:"nao"}],
    dialogo,
  });
  assert.equal(d.repetidas,1);
  assert.equal(d.contradicoes,1);
  assert.equal(d.replay.exemplos,2);
  assert.equal(d.replay.reservados,2);
  assert.deepEqual(dialogo.modelo,copia);
  const estado={versao:1,automatica:true,historico:[{...d,duracaoMs:1,data:new Date().toISOString(),origem:"manual"}]};
  assert.deepEqual(restaurarConsolidacao(estado),{...estado,versao:2,promover:false,checkpoint:null});
});

test("documentos retornam citações textuais locais por linha e rejeitam entradas inválidas",async()=>{
  const arquivo=new File(["Tópico independente\nO estuário é costeiro.\nEstuário e marés interagem."],"costa.md");
  const doc=await abrirDocumento(arquivo);
  const r=buscarDocumentos([doc],"estuário marés");
  assert.equal(r[0].linha,3);
  assert.equal(r[0].nome,"costa.md");
  assert.equal(buscarDocumentos([doc],"neurônio").length,0);
  await assert.rejects(abrirDocumento(new File(["conteúdo"],"arquivo.pdf")),/compatível/);
  await assert.rejects(abrirDocumento(new File([new Uint8Array([0xff])],"arquivo.txt")),/UTF-8/);
  await assert.rejects(abrirDocumento({name:"grande.txt",size:LIMITE_DOCUMENTO+1}),/128.000/);
});
