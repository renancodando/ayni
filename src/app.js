/** @author RNCWEB — Renan Pereira Fabres | @version 0.7.0 | @copyright 2026 RNCWEB */
// Identidade de origem: 82.78.67.87.69.66
import {cerebroNovo,ensinar,ensinarFato,registrar,hipoteses,ensinarValidacao,ensinarTesteFinal} from "./cerebro.js";
import {abrir,carregarSeguro,salvar,listarCopias} from "./memoria.js";

import { laboratorio, restaurarRedes } from "./laboratorio.js";
import {conversar,ensinarRelacao,restaurarCognicao,cognicaoNova,curiosidade} from "./cognicao.js";
import {renderCognicao,renderMemorias} from "./cognicao-ui.js";
import {restaurarModular,aprenderPontes} from "./modular.js";
import {renderModular} from "./modular-ui.js";
import {restaurarLinguagem,resumoLinguagem,ensinarIntencao} from "./linguagem.js";

const $=id=>document.getElementById(id);
let c=cerebroNovo(),disponivel=false,fila=Promise.resolve(),atual="conversa";
c.cognicao=cognicaoNova();
const lab=laboratorio(()=>c,persistir);
function estado(t){$("estado").textContent=t}
function elemento(tag,texto,classe){const e=document.createElement(tag);if(texto!==undefined)e.textContent=texto;if(classe)e.className=classe;return e}
function persistir({checkpoint=false}={}){
  atualizar();
  if(!disponivel){estado("Memória indisponível — exporte seu cérebro");return}
  const copia=structuredClone(c);
  fila=fila.catch(()=>{}).then(()=>salvar(copia,{checkpoint})).then(()=>estado("Memória local salva")).catch(e=>estado((e?.message||"Erro ao salvar")+" — exporte seu cérebro"));
}
function mensagem(autor,texto){
  const box=elemento("div",undefined,"mensagem "+(autor==="Você"?"voce":"ayni"));
  box.append(elemento("small",autor),elemento("p",texto));
  $("mensagens").append(box);
  while($("mensagens").children.length>80)$("mensagens").firstElementChild.remove();
  $("mensagens").scrollTop=$("mensagens").scrollHeight;
  return box
}
function painel(id){
  atual=id;
  if(id!=="laboratorio")lab.interromper();
  document.body.classList.toggle("lab-aberto",id==="laboratorio"||id==="modular");
  for(const p of document.querySelectorAll(".painel"))p.hidden=p.id!==id;
  for(const b of document.querySelectorAll("[data-painel]"))b.setAttribute("aria-pressed",String(b.dataset.painel===id));
  lab.atualizar();
  if(id==="modular")atualizarModular();if(id==="cognicao")atualizarCognicao();if(id==="cerebro")atualizar();if(id==="conversa"){atualizarCuriosidade();atualizarLinguagem();}
}
function responderCuriosidade(item){
  if(item.acao==="revisar"){painel("cognicao");return}
  painel("ensino");
  if(item.acao==="operacao"){$("nome").value=item.nome;$("a").focus()}
  else if(item.acao==="conceito"){$("rel-s").value=item.nome;$("rel-o").focus()}
  else{$("chave").value=item.texto;$("valor").focus()}
}
function atualizarCuriosidade(){
  const item=curiosidade(c)[0],box=$("cog-pergunta-ativa");box.hidden=!item;
  if(item){$("cog-pergunta-texto").textContent=item.texto;$("cog-pergunta-acao").textContent=item.acao==="revisar"?"Revisar":"Ensinar";$("cog-pergunta-acao").onclick=()=>responderCuriosidade(item)}
}
function atualizarLinguagem(){
  const r=resumoLinguagem(c),root=$("ling-resumo"),p=$("ling-confirmacao"),proposta=r.pendente&&r.pendente.tipo!=="pergunta";
  p.hidden=!proposta;$("ling-proposta").textContent=proposta?c.cognicao?.ultima?.texto||"Você pode confirmar ou descartar.":"";
  root.replaceChildren();
  for(const [k,v] of [["Assunto",r.topico||"Nenhum"],["Vocabulário observado",r.palavras],["Amostras de intenção",r.amostras],["Erro de treino (CE)",r.perda.toFixed(4)],["Estilo",r.estilo==="breve"?"Breve":"Natural"]]){
    const b=elemento("div");b.append(elemento("small",k),elemento("strong",String(v)));root.append(b);
  }
  const scores=$("ling-pontuacoes");scores.replaceChildren();
  if(r.ultima){scores.append(elemento("p","Última classificação: "+r.ultima.frase));for(const e of r.ultima.scores){const b=elemento("div",undefined,"ling-score"),barra=elemento("progress");barra.max=1;barra.value=e.score;barra.setAttribute("aria-label",e.intencao);b.append(elemento("small",e.intencao),barra,elemento("small",(e.score*100).toFixed(1)+"%"));scores.append(b)}}
}
function atualizarCognicao(){renderCognicao(c,{remover:r=>{if(!confirm("Remover esta relação?"))return;c.cognicao.relacoes=c.cognicao.relacoes.filter(x=>x!==r);registrar(c,"Revisão de conceito",r.s+" → "+r.o);persistir()},responder:responderCuriosidade})}
function atualizarModular(){renderModular(c,{abrirRede:k=>{painel("laboratorio");const i=k.lastIndexOf(":");$("lab-op").value=k.slice(0,i);$("lab-tipo").value=k.slice(i+1);lab.atualizar()}})}
function atualizar(){
  lab.atualizar();
  $("nops").textContent=Object.values(c.operacoes).filter(o=>hipoteses(o.exemplos).length).length;
  $("nfatos").textContent=c.fatos.length+(c.cognicao?.relacoes.length||0);
  $("ntestes").textContent=c.testes.total?c.testes.acertos+"/"+c.testes.total:"0";
  if(atual!=="cerebro"){if(atual==="modular")atualizarModular();if(atual==="cognicao")atualizarCognicao();if(atual==="conversa"){atualizarCuriosidade();atualizarLinguagem();}return}
  const modelos=$("modelos"),memorias=$("memorias"),historico=$("historico");
  modelos.replaceChildren();memorias.replaceChildren();historico.replaceChildren();
  for(const [nome,o] of Object.entries(c.operacoes)){
    const d=elemento("div",undefined,"registro");
    d.append(elemento("strong",nome),elemento("p",o.exemplos.length+" exemplos · "+(hipoteses(o.exemplos).length?"hipótese aprendida":"aguardando exemplos variados")+" · "+(o.validacao?.length||0)+" reservados para validação · "+(o.testeFinal?.length||0)+" teste final"));
    if(o.pesos)d.append(elemento("div",o.pesos.map((v,i)=>["viés","a","b","a × b"][i]+": "+Number(v.toPrecision(6))).join("   |   "),"pesos"));
    if(!o.pesos){const h=hipoteses(o.exemplos)[0];if(h)d.append(elemento("div","Hipótese: "+h.tipo,"pesos"))}
    const ult=o.exemplos.slice(-5).map(e=>e.a+", "+e.b+" → "+e.r).join(" · ");
    d.append(elemento("small",ult));modelos.append(d);
  }
  for(const f of c.fatos){const d=elemento("div",undefined,"registro");d.append(elemento("strong",f.pergunta),elemento("p",f.resposta));memorias.append(d)}
  for(const h of c.historico.slice(0,40)){const d=elemento("div",undefined,"registro");d.append(elemento("small",h.tipo+" · "+new Date(h.data).toLocaleString("pt-BR")),elemento("p",h.texto));historico.append(d)}
  if(!modelos.children.length)modelos.append(elemento("p","Nenhuma operação ensinada."));
  if(!memorias.children.length)memorias.append(elemento("p","Nenhuma memória."));
  if(!historico.children.length)historico.append(elemento("p","Nenhuma experiência registrada."));
  if(atual==="cognicao")atualizarCognicao();if(atual==="cerebro")renderMemorias(c);if(atual==="conversa")atualizarCuriosidade();
}
function feedback(box,res){
  if(res.tipo!=="inferencia")return;
  const origem=c,acoes=elemento("div",undefined,"acoes");
  const sim=elemento("button","Acertou"),nao=elemento("button","Corrigir");
  sim.addEventListener("click",()=>{
    if(c!==origem)return;
    c.testes.total++;c.testes.acertos++;registrar(c,"Teste confirmado",res.nome+" → "+res.valor);acoes.remove();persistir();
  });
  nao.addEventListener("click",()=>{
    if(c!==origem)return;
    const r=window.prompt("Qual é o resultado correto?");
    if(r===null||!r.trim())return;
    const valor=Number(r.replace(",","."));
    try{ensinar(c,res.nome,res.a,res.b,valor);c.testes.total++;registrar(c,"Correção",res.nome+" → "+valor);acoes.remove();persistir();mensagem("Ayni","Obrigado. Reajustei minha hipótese com a correção.")}
    catch(e){alert(e.message)}
  });
  acoes.append(sim,nao);box.append(acoes);
}
for(const b of document.querySelectorAll("[data-painel]"))b.addEventListener("click",()=>painel(b.dataset.painel));
function enviarMensagem(t){
  t=String(t).trim().slice(0,300);if(!t)return;
  mensagem("Você",t);let res;try{res=conversar(c,t)}catch(err){res={texto:"Não consegui processar: "+err.message,tipo:"desconhecido"}}const box=mensagem("Ayni",res.texto);if(res.nivel)box.append(elemento("small",res.nivel,"cog-etiqueta"));if(res.detalhes?.length){const d=elemento("details",undefined,"resposta-prova");d.append(elemento("summary","Ver raciocínio"));for(const passo of res.detalhes)d.append(elemento("p",passo));box.append(d)}feedback(box,res);$("texto").value="";persistir();
}
$("pergunta").addEventListener("submit",e=>{e.preventDefault();enviarMensagem($("texto").value)});
$("ling-sim").onclick=()=>enviarMensagem("Sim");
$("ling-nao").onclick=()=>enviarMensagem("Não");
$("ling-treinar").addEventListener("submit",e=>{e.preventDefault();try{ensinarIntencao(c,$("ling-frase").value,$("ling-intencao").value);$("ling-frase").value="";mensagem("Ayni","Aprendi uma nova maneira de reconhecer essa intenção.");persistir()}catch(err){alert(err.message)}});
for(const b of document.querySelectorAll("[data-exemplo]"))b.onclick=()=>{$("texto").value=b.dataset.exemplo;$("texto").focus()};
$("relacao").addEventListener("submit",e=>{e.preventDefault();try{const r=ensinarRelacao(c,$("rel-s").value,$("rel-tipo").value,$("rel-o").value);persistir();e.target.reset();mensagem("Ayni","Aprendi: "+r.s+(r.tipo==="isa"?" é ":" não é ")+r.o+".")}catch(err){alert(err.message)}});
$("treino").addEventListener("submit",e=>{
  e.preventDefault();
  try{
    const p=ensinar(c,$("nome").value,$("a").valueAsNumber,$("b").valueAsNumber,$("r").valueAsNumber);
    persistir();mensagem("Ayni",p?"Encontrei uma hipótese compatível com os exemplos. Teste números que ainda não vi.":"Aprendi este exemplo. Preciso de mais exemplos variados para generalizar.");
    $("a").value="";$("b").value="";$("r").value="";$("a").focus();
  }catch(err){alert(err.message)}
});
$("mod-aprender").addEventListener("submit",e=>{e.preventDefault();lab.interromper();try{const p=aprenderPontes(c,$("mod-alvo").value);persistir();$("mod-status").textContent=p?"Ponte aprovada: "+p.fontes.length+" conexões treinadas.":"Candidatos rejeitados; a ponte anterior não foi substituída."}catch(err){$("mod-status").textContent=err.message}});
$("validacao").addEventListener("submit",e=>{e.preventDefault();try{const final=$("val-destino").value==="teste";const n=(final?ensinarTesteFinal:ensinarValidacao)(c,$("val-nome").value,$("val-a").valueAsNumber,$("val-b").valueAsNumber,$("val-r").valueAsNumber);registrar(c,final?"Teste final":"Validação","Amostra reservada");persistir();$("val-a").value="";$("val-b").value="";$("val-r").value="";mensagem("Ayni","Exemplo reservado. Esta operação possui "+n+(final?" exemplos de teste final.":" exemplos de validação."));}catch(err){alert(err.message)}});
$("fato").addEventListener("submit",e=>{
  e.preventDefault();try{ensinarFato(c,$("chave").value,$("valor").value);persistir();e.target.reset();mensagem("Ayni","Guardei essa informação na memória.")}catch(err){alert(err.message)}
});
$("exportar").addEventListener("click",()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:"application/json"}));
  const a=elemento("a");a.href=url;a.download="ayni-cerebro.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
function validar(d){
  if(d?.versao!==1||!d.operacoes||typeof d.operacoes!=="object"||Array.isArray(d.operacoes)||!Array.isArray(d.fatos)||d.fatos.length>1000||Object.keys(d.operacoes).length>1000)throw Error("Arquivo incompatível.");
  const novo=cerebroNovo();
  for(const [nome,op] of Object.entries(d.operacoes)){
    if(!op||!Array.isArray(op.exemplos)||!op.exemplos.length||op.exemplos.length>200)throw Error("Operação inválida.");
    for(const e of op.exemplos)ensinar(novo,nome,e.a,e.b,e.r,{restaurando:true});
    if(op.validacao!==undefined){if(!Array.isArray(op.validacao)||op.validacao.length>50)throw Error("Validação inválida.");for(const e of op.validacao)ensinarValidacao(novo,nome,e.a,e.b,e.r)}
    if(op.testeFinal!==undefined){if(!Array.isArray(op.testeFinal)||op.testeFinal.length>50)throw Error("Teste final inválido.");for(const e of op.testeFinal)ensinarTesteFinal(novo,nome,e.a,e.b,e.r)}
  }
  for(const f of d.fatos)ensinarFato(novo,f.pergunta,f.resposta);
  if(Number.isSafeInteger(d.testes?.total)&&Number.isSafeInteger(d.testes?.acertos)&&d.testes.total>=d.testes.acertos&&d.testes.acertos>=0)novo.testes=d.testes;
  if(Array.isArray(d.historico))novo.historico=d.historico.filter(h=>typeof h?.tipo==="string"&&typeof h.texto==="string"&&typeof h.data==="string"&&Number.isFinite(Date.parse(h.data))).slice(0,200).map(h=>({tipo:h.tipo.slice(0,80),texto:h.texto.slice(0,2000),data:h.data}));
  restaurarRedes(d,novo);
  if(d.redes&&Object.keys(d.redes).length!==Object.keys(novo.redes).length)throw Error("Há redes inválidas no arquivo. A memória original foi mantida.");
  restaurarCognicao(d,novo);
  restaurarModular(d,novo);
  restaurarLinguagem(d,novo);
  return novo;
}
$("importar").addEventListener("click",()=>$("arquivo").click());
$("arquivo").addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  try{if(f.size>25e6)throw Error("Arquivo muito grande.");const novo=validar(JSON.parse(await f.text()));if(confirm("Substituir a memória atual pelo arquivo importado?")){lab.interromper();c=novo;$("mensagens").replaceChildren();mensagem("Ayni","Cérebro restaurado.");persistir({checkpoint:true})}}catch(err){alert(err.message)}finally{e.target.value=""}
});
$("copias").addEventListener("click",async()=>{
  try{
    await fila.catch(()=>{});const copias=await listarCopias(),root=$("lista-copias");root.replaceChildren();root.hidden=false;
    if(!copias.length){root.append(elemento("p","Ainda não há cópias anteriores."));return}
    for(const copia of copias){const d=elemento("div",undefined,"registro");d.append(elemento("strong",new Date(copia.data).toLocaleString("pt-BR")));const b=elemento("button","Restaurar esta cópia");b.onclick=()=>{try{const novo=validar(copia.dados);if(!confirm("Restaurar este estado? A versão atual será mantida em uma cópia local."))return;lab.interromper();c=novo;root.hidden=true;$("mensagens").replaceChildren();mensagem("Ayni","Estado anterior restaurado.");persistir({checkpoint:true})}catch(err){alert(err.message)}};d.append(b);root.append(d)}
  }catch(e){alert(e.message)}
});
$("limpar").addEventListener("click",()=>{
  if(!confirm("Apagar todos os ensinamentos? Exporte uma cópia antes."))return;
  lab.interromper();c=cerebroNovo();c.cognicao=cognicaoNova();$("mensagens").replaceChildren();mensagem("Ayni","Começando novamente.");persistir({checkpoint:true});
});
async function iniciar(){
  const controles=[...document.querySelectorAll("button,input,textarea,select")];controles.forEach(e=>e.disabled=true);
  try{await abrir();const resultado=await carregarSeguro(validar),dados=resultado.dados;if(dados)c=dados;disponivel=true;estado(resultado.recuperado?"Memória recuperada da cópia local":"Memória local pronta");if(dados){$("mensagens").replaceChildren();mensagem("Ayni",resultado.recuperado?"Recuperei uma cópia anterior após detectar uma memória inválida. Exporte uma cópia para garantir a recuperação.":"Bem-vindo de volta. Meus conhecimentos foram restaurados.");for(const e of (c.cognicao?.episodios||[]).slice(0,20).reverse()){mensagem("Você",e.pergunta);mensagem("Ayni",e.resposta)}}}
  catch(e){estado("Memória indisponível — exporte para preservar")}
  finally{atualizar();controles.forEach(e=>e.disabled=false)}
}
iniciar();
