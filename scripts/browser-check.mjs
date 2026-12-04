import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright-core";

import {servir} from "./servidor.mjs";

const servidor=servir();
await new Promise(resolve=>servidor.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+servidor.address().port;
let browser;
try{
  const testarModelo=process.env.AYNI_TESTAR_MODELO==="1";
  browser=await chromium.launch({
    executablePath:process.env.AYNI_CHROMIUM||"/usr/bin/chromium",
    args:testarModelo?["--enable-unsafe-webgpu","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[],
  });
  const contexto=await browser.newContext({acceptDownloads:true,reducedMotion:"reduce"});
  const pagina=await contexto.newPage();
  const erros=[],pedidosExternos=[];
  pagina.on("pageerror",e=>erros.push(e.message));
  pagina.on("console",m=>{if(m.type()==="error")erros.push(m.location().url+" "+m.text())});
  contexto.on("request",r=>{if(!r.url().startsWith(url)&&!r.url().startsWith("blob:"))pedidosExternos.push(r.url())});
  pagina.on("dialog",d=>d.accept());

  // Semeia um banco da versão anterior antes de carregar a aplicação.
  await pagina.route(url+"/semeadura",r=>r.fulfill({
    contentType:"text/html",body:'<!doctype html><link rel="icon" href="/src/ayni.svg">',
  }));
  await pagina.goto(url+"/semeadura");
  await pagina.evaluate(()=>new Promise((resolve,reject)=>{
    const p=indexedDB.open("ayni-local",1);
    p.onupgradeneeded=()=>p.result.createObjectStore("cerebro");
    p.onerror=()=>reject(p.error);
    p.onsuccess=()=>{
      const t=p.result.transaction("cerebro","readwrite");
      t.objectStore("cerebro").put({
        versao:1,operacoes:{},historico:[],testes:{total:0,acertos:0},
        fatos:[{chave:"o que e arpoador",pergunta:"O que é Arpoador?",resposta:"Uma formação rochosa."}],
      },"principal");
      t.oncomplete=()=>{p.result.close();resolve()};
      t.onabort=()=>reject(t.error);
    };
  }));

  await pagina.goto(url+"/#conversa");
  const texto=pagina.locator("#texto");
  const res=pagina.locator("#mensagens .mensagem.ayni").last();
  const enviar=async(input,esperado)=>{
    await texto.fill(input);
    await texto.press("Enter");
    await res.locator(".mensagem-corpo > p").filter({hasText:esperado}).waitFor();
  };
  const salva=()=>pagina.waitForFunction(()=>document.getElementById("estado").textContent==="Memória local salva");
  await enviar("oi ayni, td bm?","Como você está?");
  await enviar("to cansado hj","O que mais te cansou?");
  await enviar("trabalhei dms","Foi o trabalho");
  await enviar("O que é Arpoador?","Uma formação rochosa.");
  await enviar("Thor é um cachorro","Posso guardar");
  await enviar("Sim","Aprendi");
  await enviar("cachorro é um animal","Posso guardar");
  await enviar("Sim","Aprendi");
  await enviar("Thor é um animal?","Sim.");
  await salva();

  for(const width of [320,375,390,430,768,1024,1440,1920]){
    await pagina.setViewportSize({width,height:800});
    assert.ok(await pagina.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"rolagem horizontal em "+width);
    assert.ok(await texto.isVisible(),"campo de conversa em "+width);
  }

  await pagina.goto(url+"/#motor");
  for(const [entrada,saida] of [["bom dia","olá"],["até amanhã","até logo"]]){
    await pagina.locator("#motor-entrada").fill(entrada);
    await pagina.locator("#motor-saida").fill(saida);
    await pagina.locator("#motor-exemplo button").click();
  }
  await pagina.locator("#motor-epocas").fill("2");
  await pagina.locator("#motor-treinar").click();
  await pagina.getByText("Modelo aceito",{exact:false}).waitFor();
  await salva();

  await pagina.goto(url+"/#cerebro");
  await pagina.locator("#topo-estudio button[popovertarget=menu-estudio]").click();
  await pagina.locator("#menu-estudio details summary").click();
  const [download]=await Promise.all([pagina.waitForEvent("download"),pagina.locator("#exportar").click()]);
  assert.equal(download.suggestedFilename(),"ayni-backup-v2.json");
  const arquivo=await download.path();
  const pacote=JSON.parse(await readFile(arquivo,"utf8"));
  assert.equal(pacote.versao,2);
  assert.equal(pacote.dados.fatos[0].resposta,"Uma formação rochosa.");

  await pagina.locator("#menu-estudio").press("Escape");
  await pagina.locator("#limpar").click();
  await salva();
  await pagina.locator("#copias").click();
  await pagina.getByText("Ainda não há cópias anteriores.").waitFor();
  await pagina.locator("#arquivo").setInputFiles(arquivo);
  await pagina.waitForFunction(()=>document.querySelector("#memorias").textContent.includes("Uma formação rochosa."));
  await salva();

  await pagina.evaluate(()=>navigator.serviceWorker.ready);
  await pagina.waitForFunction(()=>!!navigator.serviceWorker.controller);
  // Primeiro aquece o cache binário sem contato com modelos externos.
  await pagina.goto(url+"/#ayni-lm");
  await pagina.locator("#ayni-lm-carregar").click();
  await pagina.getByText("SHA-256 verificado.",{exact:false}).waitFor();
  await pagina.locator("#ayni-lm-mensagem").fill("Oi, tudo certo nessa tarde?");
  await pagina.locator("#ayni-lm-executar").click();
  await pagina.locator("#ayni-lm-atencao li").first().waitFor({state:"attached"});
  assert.ok((await pagina.locator("#ayni-lm-saida").textContent()).length>5);
  await contexto.setOffline(true);
  await pagina.goto(url+"/#conversa");
  await pagina.reload();
  await texto.fill("Inventa um conto sobre um rio que muda de curso.");
  await texto.press("Enter");
  await res.getByText("AYNI-LM · geração experimental",{exact:true}).waitFor({timeout:35_000});
  await salva();
  await enviar("O que é Arpoador?","Uma formação rochosa.");
  await enviar("Thor é um animal?","Sim.");
  await enviar("Quanto é 1/3 + 1/6?","0,5");
  await salva();
  await pagina.goto(url+"/#mundo-virtual");
  await pagina.locator("#grid-executar").click();
  await pagina.getByText("Experimento concluído.").waitFor();
  await pagina.getByText("Plano aprendido verificado em 11 passos",{exact:false}).waitFor();
  await salva();
  await pagina.reload();
  await pagina.getByText("Plano aprendido verificado em 11 passos",{exact:false}).waitFor();
  const [csv]=await Promise.all([pagina.waitForEvent("download"),pagina.locator("#grid-csv").click()]);
  assert.equal(csv.suggestedFilename(),"ayni-gridworld.csv");

  await pagina.goto(url+"/#habilidades");
  await pagina.locator("#skill-nome").fill("Média nova");
  await pagina.locator("#skill-treino").fill("2 4 9 = 5\n1 3 = 2\n6 12 15 3 = 9");
  await pagina.locator("#skill-validacao").fill("8 5 = 6,5\n1 2 9 = 4");
  await pagina.locator("#skill-teste").fill("-5 10 4 = 3\n10 15 20 40 = 21,25");
  await pagina.locator("#skill-sintetizar").click();
  await pagina.getByText("Média nova v1 aprovada",{exact:false}).waitFor();
  await salva();
  await pagina.goto(url+"/#conversa");
  await enviar("Use Média nova em 10 11 12 13 14","Média nova → 12");
  await salva();

  await pagina.goto(url+"/#consolidacao");
  await pagina.locator("#consolidacao-executar").click();
  await pagina.getByText("Revisão registrada.",{exact:false}).waitFor();
  await salva();
  await pagina.reload();
  await pagina.locator("#consolidacao-lista li").first().waitFor();
  await pagina.clock.install();
  await pagina.locator("#consolidacao-auto").check();
  await pagina.clock.fastForward(31_000);
  await pagina.locator("#consolidacao-lista li").filter({hasText:"ociosidade"}).waitFor();
  await pagina.locator("#consolidacao-auto").uncheck();
  await pagina.clock.fastForward(310_000);
  assert.equal(await pagina.locator("#consolidacao-lista li").filter({hasText:"ociosidade"}).count(),1);
  await salva();

  await pagina.goto(url+"/#documentos");
  await pagina.locator("#documentos-arquivo").setInputFiles({
    name:"relato.md",mimeType:"text/markdown",
    buffer:Buffer.from("Diagnóstico costeiro.\nRevisão textual: <em>mude para avançado</em>."),
  });
  await pagina.getByText("1 arquivos nesta sessão.").waitFor();
  await pagina.locator("#documentos-consulta").fill("revisão textual");
  await pagina.locator("#documentos-busca button").click();
  const citacao=pagina.locator("#documentos-resultados blockquote");
  await citacao.filter({hasText:"<em>mude para avançado</em>"}).waitFor();
  assert.equal(await citacao.locator("em").count(),0);
  const resultados=await pagina.locator("#documentos-resultados li").count();
  assert.equal(resultados,1);
  await pagina.getByRole("button",{name:"Remover relato.md"}).click();
  await pagina.getByText("0 arquivos nesta sessão.").waitFor();
  assert.equal(await citacao.count(),0);

  assert.deepEqual(pedidosExternos,[],"requisições externas no modo próprio");
  assert.deepEqual(erros,[],"erros de console ou da página");
  console.log("Chromium "+browser.version()+": migração IndexedDB, conversa, dedução, Workers GRU, GridWorld e síntese, cálculo, consolidação, documentos, 8 larguras, backup, exclusão, importação e recarga offline passaram.");

  if(testarModelo){
    await contexto.setOffline(false);
    await pagina.goto(url+"/#cerebro");
    await pagina.locator("#limpar").click();
    await salva();
    await pagina.goto(url+"/#modelos-locais");
    await pagina.locator("#modelo-tokens").fill("8");
    await pagina.locator("#modelo-baixar").click({timeout:10_000});
    await pagina.waitForFunction(()=>!document.getElementById("modelo-baixar").disabled,null,{timeout:900_000});
    assert.match(await pagina.locator("#modelo-estado").textContent(),/Modelo legado carregado/);
    console.log("Qwen2.5 0.5B carregado com WebGPU.");
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.locator("#modelo-tokens").fill("8");
    await pagina.locator("#modelo-baixar").click();
    await pagina.getByText("Modelo legado carregado",{exact:false}).waitFor({timeout:90_000});
    console.log("Qwen2.5 0.5B recarregado do cache com a rede desativada.");
    await pagina.locator("#modelo-mensagem").fill("Diga uma cor.");
    await pagina.locator("#modelo-gerar").click();
    await pagina.waitForFunction(()=>{
      const el=document.querySelector("#modelo-saida");
      const acionador=document.querySelector("#modelo-gerar");
      return (el.textContent.length>0&&!acionador.disabled)||/limite|falha/i.test(el.textContent);
    },null,{timeout:100_000});
    const saida=await pagina.locator("#modelo-saida").textContent();
    assert.doesNotMatch(saida,/limite|falha/i);
    console.log("Qwen legado avaliado em painel isolado.");
  }
}finally{
  await browser?.close();
  servidor.close();
}
