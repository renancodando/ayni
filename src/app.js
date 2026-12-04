/** @author RNCWEB — Renan Pereira Fabres | @version 1.0.0 | @copyright 2026 RNCWEB */
// Identidade de origem: 82.78.67.87.69.66
import {cerebroNovo,ensinar,ensinarFato,registrar,hipoteses,ensinarValidacao,ensinarTesteFinal} from "./cerebro.js";
import {abrir,carregarSeguro,salvar,listarCopias} from "./memoria.js";
import {migrarMemoria} from "./migration/memoria.js";
import {lerBackup,criarBackup} from "./migration/backup.js";
import {criarGenese,LIMITE_ENTRADA} from "./core/genese.js";
import {montarConsolidacao} from "./core/consolidacao/interface.js";
import {modelos} from "./language/modelos.js";
import {montarVisao} from "./multimodal/vision/interface.js";
import {montarDocumentos} from "./multimodal/documentos-ui.js";
import {montarHabilidades} from "./skills/interface.js";
import {montarSTDP} from "./neural/stdp-ui.js";
import {montarInvestigacaoMundo} from "./world/neural/executivo-ui.js";
import {montarMundoNeural} from "./world/neural/interface.js";
import {montarGrade} from "./experiments/grid-ui.js";
import {criarModeloLocal} from "./language/modelo-local.js";
import {formatarResposta} from "./ui/mensagem.js";
import {criarClienteNeural} from "./language/ayni-lm/cliente.js";
import {montarPainelNeural} from "./language/ayni-lm/painel.js";

import { DEMO_LAB, laboratorio } from "./laboratorio.js";
import {ensinarRelacao,cognicaoNova,curiosidade,deduzir,resolver,consultarIntegrado} from "./cognicao.js";
import {renderCognicao,renderMemorias} from "./cognicao-ui.js";
import {aprenderPontes} from "./modular.js";
import {renderModular} from "./modular-ui.js";
import {resumoLinguagem,ensinarIntencao} from "./linguagem.js";
import {montarObservatorio,montarPrevia} from "./observatorio.js";
import {resumoNucleo} from "./nucleo.js";
import {dadosDialogo,ensinarDialogo,resumoDialogo,aceitarTreino,gerarDialogo,configurarGeracao} from "./dialogo-neural.js";
import {resumoMemoriaAvancada,buscarEpisodios} from "./memoria-avancada.js";

const $=id=>document.getElementById(id);
let c=cerebroNovo(),bancoAberto=false,disponivel=false,fila=Promise.resolve(),atual,substituindo=false;
c.cognicao=cognicaoNova();
const genese=criarGenese(),motorLocal=criarModeloLocal(),motorNeural=criarClienteNeural();
let turno=null,cargaModelo=null;
const painelNeural=montarPainelNeural({
  motor:motorNeural,obter:()=>c,salvar:persistir,baixar,ocupado:()=>!!turno||substituindo||!disponivel,
});
const lab=laboratorio(()=>c,persistir);
montarSTDP();
const grade=montarGrade({obter:()=>c,salvar:persistir,baixar});
const mundoNeural=montarMundoNeural({obter:()=>c,salvar:persistir,baixar});
const investigarMundo=montarInvestigacaoMundo({
  obter:()=>c,salvar:persistir,ocupado:()=>!disponivel||!!turno||substituindo||grade.ocupado||mundoNeural.ocupado,
});
const habilidades=montarHabilidades({obter:()=>c,salvar:persistir});
const documentos=montarDocumentos();
const visao=montarVisao({guardar:(q,r)=>{
  if(!disponivel||substituindo)throw Error("Memória local indisponível.");
  ensinarFato(c,q,r);
  persistir();
}});
const consolidacao=montarConsolidacao({
  obter:()=>c,salvar:persistir,ocupado:()=>!disponivel||!!turno||!!motorWorker||substituindo||motorLocal.ocupado||motorNeural.ocupado||lab.ocupado||grade.ocupado||mundoNeural.ocupado||investigarMundo.ocupado||habilidades.ocupado||documentos.ocupado||visao.ocupado,
});
const observatorio=montarObservatorio(),tipoPrevia=montarPrevia();
const paineis=[...document.querySelectorAll(".painel")],painelPorId=new Map(paineis.map(p=>[p.id,p]));
const linksInicio=[...document.querySelectorAll("[data-secao]")],linksEstudio=[...document.querySelectorAll("[data-painel]")];
const secoesInicio=linksInicio.map(a=>$(a.dataset.secao));
const movimento=matchMedia("(prefers-reduced-motion: reduce)");
const NS="http://www.w3.org/2000/svg";
function estado(t,erro=false){$("estado").textContent=t;$("estado").dataset.estado=erro?"erro":"pronto"}
function elemento(tag,texto,classe){const e=document.createElement(tag);if(texto!==undefined)e.textContent=texto;if(classe)e.className=classe;return e}
function persistir({checkpoint=false,pulso=false}={}){
  if(substituindo)return;
  atualizar({pulso});
  if(!disponivel){estado("Memória indisponível",true);return}
  const copia=structuredClone(c);
  fila=fila.catch(()=>{}).then(()=>salvar(copia,{checkpoint})).then(()=>estado("Memória local salva")).catch(e=>estado(e?.message||"Erro ao salvar",true));
}
function mensagem(autor,texto,data=new Date(),tipo,origem){
  const pessoa=autor==="Você",box=elemento("div",undefined,"mensagem "+(pessoa?"voce":"ayni"));
  const avatar=elemento("span",undefined,"avatar"),icone=document.createElementNS(NS,"svg"),usar=document.createElementNS(NS,"use");
  icone.setAttribute("class","icone");icone.setAttribute("aria-hidden","true");usar.setAttribute("href",pessoa?"#i-pessoa":"#i-marca");icone.append(usar);avatar.append(icone);
  const corpo=elemento("div",undefined,"mensagem-corpo"),cab=elemento("small",autor),hora=elemento("time",data.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}));
  hora.dateTime=data.toISOString();cab.append(hora);
  corpo.append(cab,elemento("p",texto));box.append(avatar,corpo);$("mensagens").append(box);
  while($("mensagens").children.length>80)$("mensagens").firstElementChild.remove();
  $("mensagens").scrollTop=$("mensagens").scrollHeight;
  if(tipo==="geracao"){
    formatarResposta(corpo.querySelector("p"),texto);
    marcarGeracao(corpo,origem);
  }
  return corpo;
}

function menu(aberto){
  $("menu-inicio").classList.toggle("menu-aberto",aberto);
  const botao=$("menu-acionador");botao.setAttribute("aria-expanded",String(aberto));
  botao.setAttribute("aria-label",aberto?"Fechar menu":"Abrir menu");
}

function rota(id,{historico=false,foco=false,rolar=true,demonstracao=false}={}){
  const anterior=atual,estudio=painelPorId.has(id);
  const destino=estudio||secoesInicio.some(s=>s.id===id)?id:"inicio";
  if(historico&&location.hash!=="#"+destino)window.history.pushState(null,"","#"+destino);
  atual=estudio?destino:"inicio";
  document.body.dataset.vista=estudio?"estudio":"inicio";
  $("pagina").hidden=estudio;$("menu-inicio").hidden=estudio;$("topo-acoes").hidden=estudio;
  $("estudio").hidden=!estudio;$("topo-estudio").hidden=!estudio;
  $("pular").href=estudio?"#estudio":"#pagina";
  for(const p of paineis)p.hidden=p.id!==atual;
  for(const a of linksEstudio){if(a.dataset.painel===atual)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")}
  menu(false);
  if(anterior==="laboratorio"&&atual!=="laboratorio")lab.interromper();
  if(demonstracao)lab.abrirSelecao(DEMO_LAB,tipoPrevia());
  if(atual!==anterior||demonstracao)atualizar();
  if(!estudio)ativarSecao(destino);
  if(rolar){
    const titulo=$(destino).querySelector("h1,h2");
    if(foco&&titulo){titulo.tabIndex=-1;titulo.focus({preventScroll:true})}
    if(estudio||destino==="inicio")window.scrollTo({top:0,behavior:"instant"});
    else $(destino).scrollIntoView({block:"start",behavior:anterior==="inicio"&&!movimento.matches?"smooth":"instant"});
  }
}
function painel(id){rota(id,{historico:true,foco:true})}
function ativarSecao(id){
  for(const a of linksInicio){if(a.dataset.secao===id)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")}
}

$("menu-acionador").onclick=e=>menu(e.currentTarget.getAttribute("aria-expanded")!=="true");
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&$("menu-acionador").getAttribute("aria-expanded")==="true"){menu(false);$("menu-acionador").focus()}
});
document.addEventListener("click",e=>{
  if(!e.target.closest?.(".topo"))menu(false);
  const a=e.target.closest?.('a[href^="#"]');
  if(!a||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const id=a.getAttribute("href").slice(1);
  if(!painelPorId.has(id)&&!secoesInicio.some(s=>s.id===id))return;
  e.preventDefault();rota(id,{historico:true,foco:true,demonstracao:a.id==="previa-abrir"});
});
$("pular").onclick=e=>{
  e.preventDefault();const alvo=atual==="inicio"?$("pagina"):$(atual).querySelector("h1,h2");
  alvo.tabIndex=-1;alvo.focus();
};
for(const b of document.querySelectorAll("[data-ir-para]"))b.onclick=()=>{
  const alvo=$(b.dataset.irPara);alvo.querySelector("h1,h2").focus({preventScroll:true});alvo.scrollIntoView({block:"start",behavior:movimento.matches?"instant":"smooth"});
};
window.addEventListener("hashchange",()=>rota(location.hash.slice(1)));
let quadroScroll;
window.addEventListener("scroll",()=>{
  if(atual!=="inicio"||quadroScroll)return;
  quadroScroll=requestAnimationFrame(()=>{
    quadroScroll=0;
    if(atual!=="inicio")return;
    const limite=document.querySelector(".topo").offsetHeight+85;
    const secao=secoesInicio.findLast(s=>s.getBoundingClientRect().top<=limite);
    ativarSecao(secao?.id||"inicio");
  });
},{passive:true});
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
  const r=resumoLinguagem(c),root=$("ling-resumo"),p=$("ling-confirmacao"),pendente=c.conversaNeural?.pendente||c.nucleo?.pendente||c.memoriaAvancada?.pendente||r.pendente,proposta=pendente&&!["pergunta","solicitar-propriedade"].includes(pendente.tipo);
  p.hidden=!proposta;$("ling-proposta").textContent=proposta?c.cognicao?.ultima?.texto||"Você pode confirmar ou descartar.":"";
  root.replaceChildren();
  for(const [k,v] of [["Assunto",r.topico||"Nenhum"],["Vocabulário observado",r.palavras],["Amostras de intenção",r.amostras],["Erro de treino (CE)",r.perda.toFixed(4)],["Estilo",r.estilo==="breve"?"Breve":"Natural"]]){
    const b=elemento("div");b.append(elemento("small",k),elemento("strong",String(v)));root.append(b);
  }
}
function atualizarCognicao(){renderCognicao(c,{remover:r=>{if(!confirm("Remover esta relação?"))return;c.cognicao.relacoes=c.cognicao.relacoes.filter(x=>x!==r);registrar(c,"Revisão de conceito",r.s+" → "+r.o);persistir()},responder:responderCuriosidade,consultar:n=>{painel("conversa");$("texto").value="O que é "+n+"?";$("texto").focus()}})}
function atualizarModular(){renderModular(c,{abrirRede:k=>{painel("laboratorio");const i=k.lastIndexOf(":");lab.abrirSelecao(k.slice(0,i),k.slice(i+1))}})}
const grafoResponsivo=new ResizeObserver(entradas=>{
  for(const {target,contentRect} of entradas){
    const largura=Math.floor(contentRect.width),anterior=Number(target.dataset.largura||0);
    if(!largura||Math.abs(largura-anterior)<16)continue;
    target.dataset.largura=String(largura);
    if(target.id==="cog-grafo"&&atual==="cognicao")atualizarCognicao();
    if(target.id==="mod-grafo"&&atual==="modular")atualizarModular();
  }
});
for(const id of ["cog-grafo","mod-grafo"])grafoResponsivo.observe($(id));
function atualizar({pulso=false}={}){
  lab.atualizar();
  if(atual==="mundo-virtual"){grade.atualizar();mundoNeural.atualizar();investigarMundo.atualizar()}
  if(atual==="habilidades")habilidades.atualizar();
  if(atual==="ayni-lm"){painelNeural.atualizar();painelNeural.tabela()}
  if(atual==="consolidacao")consolidacao.atualizar();
  observatorio.atualizar(c,atual,{pulso});
  $("nops").textContent=Object.values(c.operacoes).filter(o=>hipoteses(o.exemplos).length).length;
  $("nfatos").textContent=c.fatos.length+(c.cognicao?.relacoes.length||0);
  $("ntestes").textContent=c.testes.total?c.testes.acertos+"/"+c.testes.total:"0";
  if(atual!=="cerebro"){if(atual==="motor")atualizarMotor();if(atual==="investigacao")atualizarNucleo();if(atual==="modular")atualizarModular();if(atual==="cognicao")atualizarCognicao();if(atual==="conversa"){atualizarLinguagem();}if(atual==="linguagem"){atualizarCuriosidade();atualizarLinguagem();}return}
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
  renderMemorias(c);
  atualizarMemoriaAvancada();
}
let motorWorker=null;
function atualizarMotor(){
 const d=dadosDialogo(c),r=resumoDialogo(c),met=$("motor-metricas");met.replaceChildren();
 for(const [k,v] of [["Exemplos de treino",r.treino],["Validação",r.validacao],["Épocas",r.epocas],["Vocabulário",r.vocabulario],["Parâmetros alocados",r.dimensoes.parametros],["Unidades recorrentes",r.dimensoes.recorrencia]]){const b=elemento("div",undefined,"superficie");b.append(elemento("small",k),elemento("strong",String(v)));met.append(b)}
 $("motor-auto").checked=r.automatico;$("motor-treinar").disabled=!!motorWorker;$("motor-parar").disabled=!motorWorker;
 const ex=$("motor-exemplos");ex.replaceChildren();for(const [dest,label] of [["treino","Treino"],["validacao","Validação"]])for(const e of d[dest].slice(-6).reverse()){const b=elemento("div",undefined,"registro");b.append(elemento("small",label),elemento("strong",e.entrada),elemento("p",e.saida));ex.append(b)}
 const perdas=$("motor-perdas");perdas.replaceChildren();
 if(r.perdas.length){perdas.append(elemento("p","Perda média de treino (entropia cruzada): "+r.perdas.at(-1).toFixed(4)));const max=Math.max(...r.perdas,1e-6),graf=elemento("div",undefined,"motor-grafico");for(const v of r.perdas.slice(-40)){const b=elemento("span");b.style.height=(v/max*100)+"%";b.title=v.toFixed(4);graf.append(b)}perdas.append(graf)}
 if(r.avaliacao)perdas.append(elemento("p","Validação reservada: perda "+r.avaliacao.perda.toFixed(4)+" · perplexidade "+r.avaliacao.perplexidade.toFixed(2)+" · "+r.avaliacao.tokens+" tokens (inclui desconhecidos)."));
 if(r.treinadoEm!==r.revisao)perdas.append(elemento("p","Os exemplos mudaram; o modelo precisa de novo treino."));
 const out=$("motor-geracao"),at=$("motor-atencao");out.replaceChildren();at.replaceChildren();
 if(r.ultima){const u=r.ultima;out.append(elemento("strong",u.texto||"Sem texto gerado."),elemento("p","Cobertura lexical "+Math.round(u.cobertura*100)+"% · "+(u.terminou?"Fim produzido":"Limite de tokens atingido")));for(const t of u.trilha.slice(0,16)){const b=elemento("div",undefined,"registro");b.append(elemento("strong",t.token+" · "+(t.peso*100).toFixed(2)+"%"),elemento("p",t.atencao.map((v,i)=>u.entrada[i]+": "+(v*100).toFixed(1)+"%").join(" · ")),elemento("p","Estado GRU: "+t.estado.map(v=>v.toFixed(2)).join(" ")));at.append(b)}}
}
function pararMotor(msg){if(motorWorker){motorWorker.terminate();motorWorker=null}$("motor-status").textContent=msg;atualizarMotor()}
$("motor-exemplo").addEventListener("submit",e=>{e.preventDefault();try{ensinarDialogo(c,$("motor-entrada").value,$("motor-saida").value,$("motor-destino").value);$("motor-entrada").value="";$("motor-saida").value="";$("motor-status").textContent="Exemplo guardado.";persistir()}catch(err){$("motor-status").textContent=err.message}});
$("motor-curriculo").onclick=()=>{if(!confirm("Adicionar exemplos sociais escritos manualmente? Não são pesos pré-treinados."))return;const d=dadosDialogo(c);const pares=[["oi","Oi! Que bom conversar com você."],["olá","Olá! Como você está?"],["bom dia","Bom dia! Como está seu dia?"],["tudo bem","Estou pronta para conversar. E você?"],["estou cansado","Podemos conversar sobre algo tranquilo."],["estou bem","Que bom! Sobre o que vamos conversar?"],["obrigado","De nada!"],["até logo","Até logo!"],["quero conversar","Claro! Qual assunto você gosta?"],["quero aprender","Vamos aprender juntos."]];const copia=structuredClone(d);try{for(const [q,r] of pares)if(![...copia.treino,...copia.validacao].some(e=>e.entrada.toLowerCase()===q))ensinarDialogo({conversaNeural:copia},q,r);c.conversaNeural=copia;$("motor-status").textContent="Exemplos iniciais guardados. Reserve exemplos diferentes e treine.";persistir()}catch(e){$("motor-status").textContent=e.message}};
$("motor-treino").addEventListener("submit",e=>{e.preventDefault();if(motorWorker)return;const origem=c,d=structuredClone(dadosDialogo(c));if(d.treino.length<2){$("motor-status").textContent="Ensine pelo menos dois exemplos.";return}try{motorWorker=new Worker(new URL("./dialogo-worker.js",import.meta.url),{type:"module"});const worker=motorWorker;worker.onmessage=ev=>{if(motorWorker!==worker)return;const m=ev.data;if(m.tipo==="progresso"){$("motor-progresso").value=m.epoca/m.total;$("motor-status").textContent="Época "+m.epoca+"/"+m.total+" · perda "+m.perda.toFixed(4);return}if(m.tipo==="concluido"){try{if(c!==origem)throw Error("A memória foi substituída.");const r=aceitarTreino(c,m.resultado);pararMotor("Modelo aceito · perda "+r.treino.perda.toFixed(4));persistir({checkpoint:true})}catch(err){pararMotor(err.message)}}else pararMotor(m.mensagem||"Treino interrompido.")};worker.onerror=()=>pararMotor("Não foi possível treinar no Web Worker.");$("motor-progresso").value=0;worker.postMessage({dados:d,epocas:$("motor-epocas").valueAsNumber});atualizarMotor()}catch(err){pararMotor(err.message)}});
$("motor-parar").onclick=()=>pararMotor("Treino interrompido. Modelo anterior preservado.");
$("motor-auto").onchange=e=>{configurarGeracao(c,e.target.checked);persistir()};
$("motor-gerar").addEventListener("submit",e=>{e.preventDefault();try{gerarDialogo(c,$("motor-prompt").value);atualizarMotor()}catch(err){$("motor-geracao").textContent=err.message}});
function atualizarNucleo(){
  const r=resumoNucleo(c,{curiosidade,deduzir,resolver,consultarIntegrado});
  const met=$("nuc-metricas");met.replaceChildren();
  for(const [k,v] of [["Ciclos de diálogo",r.ciclos],["Afirmações",r.afirmacoes.length],["Lacunas no plano",r.plano.length],["Assunto prioritário",r.foco||"Livre"]]){const b=elemento("div",undefined,"superficie");b.append(elemento("small",k),elemento("strong",String(v)));met.append(b)}
  const lista=(id,rows)=>{const root=$(id);root.replaceChildren();if(!rows.length)root.append(elemento("p","Nenhum registro disponível."));for(const [k,v] of rows){const b=elemento("div",undefined,"registro");b.append(elemento("strong",k),elemento("p",v));root.append(b)}};
  lista("nuc-plano",r.plano.map(x=>[x.pergunta,"Prioridade "+x.prioridade.toFixed(1)+" · "+x.motivo]));
  lista("nuc-afirmacoes",r.afirmacoes.slice(-30).reverse().map(a=>[a.s+" · "+a.t+" · "+a.o,a.positivo?"Confirmada":"Negada"]));
  lista("nuc-feedback",r.feedback.slice(0,15).map(x=>[x.pergunta,x.correto?"Avaliação positiva":"Revisão necessária"]));
  lista("nuc-transicoes",r.transicoes.slice(-8).reverse().map(x=>[x.de+" → "+x.para,x.contagem+" transições observadas"]));
  const root=$("nuc-ativacao");root.replaceChildren();
  for(const x of r.ativacoes){const b=elemento("div",undefined,"nuc-barra"),p=elemento("progress");p.max=1;p.value=x.ativacao;p.setAttribute("aria-label",x.tema);b.append(elemento("span",x.tema),p,elemento("small",(x.ativacao*100).toFixed(2)+"%"));root.append(b)}
  if(!r.ativacoes.length)root.append(elemento("p","Converse sobre um conceito para observar a propagação."));
}
$("nuc-foco").addEventListener("submit",e=>{e.preventDefault();const t=$("nuc-assunto").value.trim();if(t){painel("conversa");enviarMensagem("Vamos estudar "+t)}});
$("nuc-perguntar").onclick=()=>{painel("conversa");enviarMensagem("Me faça uma pergunta")};
$("nuc-avaliar").onclick=()=>{painel("conversa");enviarMensagem("Faça uma autoavaliação")};
function atualizarMemoriaAvancada(){
  const r=resumoMemoriaAvancada(c);
  const montar=(id,titulo,itens)=>{const raiz=$(id);raiz.replaceChildren(elemento("h3",titulo));if(!itens.length)raiz.append(elemento("p","Nenhum registro."));for(const [k,v] of itens){const b=elemento("div",undefined,"registro");b.append(elemento("strong",k),elemento("p",v));raiz.append(b)}};
  montar("mem-avancada-temas","Assuntos consolidados",r.temas.map(t=>[t.tema,t.visitas+" experiências · "+t.aprendizados+" aprendizados confirmados"]));
  montar("mem-avancada-sinonimos","Associações confirmadas",r.sinonimos.map(t=>[t.alias,t.alvo]));
  montar("mem-avancada-revisoes","Revisões confirmadas",r.revisoes.map(t=>[t.pergunta,"Antes: "+t.anterior+" · Atual: "+t.atual]));
  const raiz=$("mem-avancada-episodios");
  raiz.replaceChildren(elemento("h3","Arquivo de experiências · "+r.episodios));
  const campo=elemento("input");campo.type="search";campo.placeholder="Buscar assunto nas experiências";campo.setAttribute("aria-label","Buscar assunto nas experiências");
  const lista=elemento("div");campo.addEventListener("input",()=>{lista.replaceChildren();for(const e of buscarEpisodios(c,campo.value,8)){const b=elemento("div",undefined,"registro");b.append(elemento("small",new Date(e.data).toLocaleString("pt-BR")),elemento("strong",e.pergunta),elemento("p",e.resposta));lista.append(b)}if(campo.value&&!lista.children.length)lista.append(elemento("p","Nenhum resultado."))});
  raiz.append(campo,lista);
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
function marcarGeracao(box,origem){
  const rotulo=origem==="ayni-lm"?"AYNI-LM · geração experimental":"Geração experimental";
  box.append(elemento("span",rotulo,"origem-geracao"));
}
function mostrarEvidencias(box,res){
  if(!res.execucao)return;
  const detalhes=elemento("details",undefined,"evidencias-resposta"),lista=elemento("ul");
  detalhes.append(elemento("summary","Evidências e execução"),elemento("p",res.nivel||res.tipo),lista);
  for(const linha of res.detalhes||[])lista.append(elemento("li",linha));
  for(const e of res.execucao.etapas){
    lista.append(elemento("li",e.modulo+" · "+e.resultado+" · "+e.duracaoMs.toFixed(1)+" ms"));
  }
  box.append(detalhes);
}
async function enviarMensagem(t){
  t=String(t).trim().slice(0,LIMITE_ENTRADA);if(!t||turno||substituindo)return;
  consolidacao.atividade();
  investigarMundo.interromper();
  const origem=c,controle=new AbortController();
  turno=controle;
  mensagem("Você",t);
  $("texto").value="";
  const status=$("ayni-estado-conversa");
  status.textContent="Processando sua mensagem";status.dataset.reacao="processando";
  const usarNeural=!!globalThis.Worker&&c.ayniLM?.geracao!=="desligada";
  if(painelNeural.ocupado){
    painelNeural.interromper();
    motorNeural.fechar();
  }
  $("texto-enviar").disabled=true;
  let box;
  try{
    const res=usarNeural?await genese.responderNeural(origem,t,{
      motor:motorNeural,sinal:controle.signal,
      iniciarGeracao:()=>{$("texto-interromper").hidden=false},
      trecho:texto=>{
        if(!box){
          box=mensagem("Ayni","");box.setAttribute("aria-busy","true");
        }
        box.querySelector("p").textContent=texto;
        $("mensagens").scrollTop=$("mensagens").scrollHeight;
      },
    }):genese.responder(origem,t);
    if(c!==origem)return;
    box??=mensagem("Ayni",res.texto);
    const textoFinal=box.querySelector("p");
    if(res.tipo==="geracao")formatarResposta(textoFinal,res.texto);
    else textoFinal.textContent=res.texto;
    box.removeAttribute("aria-busy");
    if(res.tipo==="geracao")marcarGeracao(box,res.origem);
    if(navigator.clipboard){
      const copiar=elemento("button","Copiar resposta","copiar-resposta");
      copiar.type="button";
      copiar.onclick=async()=>{
        try{await navigator.clipboard.writeText(res.texto);copiar.textContent="Copiado"}
        catch{copiar.textContent="Selecione o texto para copiar"}
      };
      box.append(copiar);
    }
    mostrarEvidencias(box,res);
    if(res.tipo==="inferencia")feedback(box,res);
    const reacao=res.tipo==="ensino"?"aprendizado":res.tipo==="proposta"?"confirmacao":res.tipo==="desconhecido"?"duvida":"pronta";
    status.dataset.reacao=reacao;
    status.textContent=res.falhaGeracao?"Geração indisponível · motores próprios ativos":{aprendizado:"Aprendi algo novo",confirmacao:"Aguardando sua confirmação",duvida:"Preciso de mais contexto",pronta:"Pronta para conversar"}[reacao];
    persistir({pulso:true});
  }catch(err){
    box?.closest(".mensagem").remove();
    if(c===origem){
      status.dataset.reacao="pronta";
      status.textContent=controle.signal.aborted?"Resposta interrompida":"Erro ao processar";
      if(!controle.signal.aborted)mensagem("Ayni","Não consegui processar a mensagem: "+err.message);
    }
  }finally{
    turno=null;
    $("texto-enviar").disabled=false;
    if(document.activeElement===$("texto-interromper"))$("texto").focus();
    $("texto-interromper").hidden=true;
    atualizarModelos();
  }
}
$("pergunta").addEventListener("submit",e=>{e.preventDefault();enviarMensagem($("texto").value)});
$("texto").addEventListener("keydown",e=>{
  if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){
    e.preventDefault();e.currentTarget.form.requestSubmit();
  }
});
$("texto-interromper").onclick=()=>turno?.abort();

const perfil=() => modelos.find(m=>m.id===$("modelo-perfil").value);
const webGpu=!!(isSecureContext&&navigator.gpu&&globalThis.Worker);
for(const m of modelos){
  const opcao=elemento("option",m.perfil+" · Qwen2.5 "+m.tamanho+"B");
  opcao.value=m.id;
  $("modelo-perfil").append(opcao);
}
function atualizarModelos(){
  const m=perfil();
  $("modelo-origem").href=m.origem;
  $("modelo-licenca").href=m.licenca;
  $("modelo-requisitos").textContent="Download aproximado: "+m.downloadMB.toLocaleString("pt-BR")+
    " MB. VRAM estimada pelo runtime: "+m.vramMB.toLocaleString("pt-BR")+
    " MB. Requer WebGPU e Workers.";
  $("modelo-baixar").disabled=!webGpu||motorLocal.ocupado||!!turno;
  $("modelo-remover").disabled=!globalThis.caches||motorLocal.ocupado||!!turno;
  $("modelo-proprio").disabled=!motorLocal.modelo||motorLocal.ocupado;
  $("modelo-gerar").disabled=!motorLocal.modelo||motorLocal.ocupado;
  $("modelo-perfil").disabled=motorLocal.ocupado;
  $("modelo-tokens").max=String(motorLocal.modelo?.tokens||m.tokens);
  $("modelo-cancelar").hidden=!cargaModelo;
}
function mensagemModelo(texto){$("modelo-estado").textContent=texto}
$("modelo-perfil").onchange=atualizarModelos;
$("modelo-baixar").onclick=async()=>{
  const m=perfil(),controle=new AbortController(),progresso=$("modelo-progresso");
  cargaModelo=controle;
  progresso.hidden=false;progresso.value=0;
  mensagemModelo("Verificando WebGPU, armazenamento e arquivos disponíveis…");
  const tarefa=motorLocal.carregar(m,{sinal:controle.signal,atualizar:e=>{
    progresso.value=Number.isFinite(e.progresso)?Math.max(0,Math.min(1,e.progresso)):0;
    if(typeof e.texto==="string")mensagemModelo(e.texto);
  }});
  atualizarModelos();
  try{await tarefa;mensagemModelo("Modelo legado carregado · "+m.id)}
  catch(e){mensagemModelo((controle.signal.aborted?"Carregamento cancelado.":e.message)+" Experimento legado desativado.")}
  finally{cargaModelo=null;progresso.hidden=true;atualizarModelos()}
};
$("modelo-cancelar").onclick=()=>cargaModelo?.abort();
$("modelo-proprio").onclick=()=>{motorLocal.fechar();mensagemModelo("Experimento legado desativado.");atualizarModelos()};
$("modelo-remover").onclick=async()=>{
  const m=perfil();
  if(!confirm("Remover arquivos locais do perfil "+m.perfil+"?"))return;
  const tarefa=motorLocal.remover(m);atualizarModelos();
  try{await tarefa;mensagemModelo("Arquivos legados removidos.")}
  catch(e){mensagemModelo(e.message)}
  finally{atualizarModelos()}
};
if(!webGpu)mensagemModelo("WebGPU indisponível para o experimento legado.");
atualizarModelos();
$("modelo-teste").onsubmit=async e=>{
  e.preventDefault();
  if(!motorLocal.modelo||motorLocal.ocupado)return;
  const entrada=$("modelo-mensagem").value.trim();
  if(!entrada)return;
  const controle=new AbortController();
  cargaModelo=controle;
  const tarefa=motorLocal.gerar([{role:"user",content:entrada}],{
    sinal:controle.signal,trecho:t=>{$("modelo-saida").textContent=t},
    decodificacao:{tokens:$("modelo-tokens").valueAsNumber,temperatura:$("modelo-temperatura").valueAsNumber,topP:$("modelo-top-p").valueAsNumber},
  });
  atualizarModelos();
  try{$("modelo-saida").textContent=(await tarefa).texto||"Geração sem texto."}
  catch(err){$("modelo-saida").textContent=err.message}
  finally{cargaModelo=null;atualizarModelos()}
};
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
function baixar(texto,nome,tipo){
  const url=URL.createObjectURL(new Blob([texto],{type:tipo}));
  const a=elemento("a");a.href=url;a.download=nome;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$("exportar").addEventListener("click",async()=>{
  try{baixar(await criarBackup(c),"ayni-backup-v2.json","application/json")}
  catch(e){alert(e.message)}
});
async function substituirMemoria(novo,texto,{apagar=false}={}){
  if(substituindo||!bancoAberto)throw Error("A memória local está indisponível para esta operação.");
  turno?.abort();
  painelNeural.interromper();
  motorNeural.fechar();
  grade.interromper();
  mundoNeural.interromper();
  investigarMundo.interromper();
  habilidades.interromper();
  consolidacao.interromper();
  documentos.fechar();
  visao.limpar();
  lab.interromper();
  pararMotor("Treino interrompido pela operação de memória.");
  substituindo=true;
  $("estudio").inert=true;
  try{
    await fila;
    await salvar(novo,{checkpoint:!apagar,apagarCopias:apagar});
    c=novo;
    disponivel=true;
    $("lista-copias").replaceChildren();
    $("lista-copias").hidden=true;
    $("mensagens").replaceChildren();
    mensagem("Ayni",texto);
    estado("Memória local salva");
  }finally{
    substituindo=false;
    $("estudio").inert=false;
    consolidacao.iniciar();
    atualizar();
  }
}
$("importar").addEventListener("click",()=>$("arquivo").click());
$("arquivo").addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    const novo=await lerBackup(f);
    if(confirm("Substituir a memória atual pelo arquivo importado?")){
      await substituirMemoria(novo,"Cérebro restaurado.");
    }
  }catch(err){alert(err.message)}finally{e.target.value=""}
});
$("copias").addEventListener("click",async()=>{
  try{
    await fila;
    const copias=await listarCopias(),root=$("lista-copias");root.replaceChildren();root.hidden=false;
    if(!copias.length){root.append(elemento("p","Ainda não há cópias anteriores."));return}
    for(const copia of copias){
      const d=elemento("div",undefined,"registro");
      d.append(elemento("strong",new Date(copia.data).toLocaleString("pt-BR")));
      const b=elemento("button","Restaurar esta cópia");
      b.onclick=async()=>{
        try{
          const novo=migrarMemoria(copia.dados);
          if(confirm("Restaurar este estado? A versão atual será mantida em uma cópia local.")){
            await substituirMemoria(novo,"Estado anterior restaurado.");
          }
        }catch(err){alert(err.message)}
      };
      d.append(b);root.append(d);
    }
  }catch(e){alert(e.message)}
});
$("limpar").addEventListener("click",async()=>{
  if(!confirm("Apagar ensinamentos, conversas, pesos e cópias de recuperação deste navegador? Exporte antes se quiser guardar os dados."))return;
  try{await substituirMemoria(migrarMemoria(cerebroNovo()),"Começando novamente.",{apagar:true})}
  catch(e){alert(e.message)}
});
async function iniciar(){
  const controles=[...$("estudio").querySelectorAll("button,input,textarea,select")];controles.forEach(e=>e.disabled=true);
  try{await abrir();bancoAberto=true;const resultado=await carregarSeguro(migrarMemoria),dados=resultado.dados;if(dados)c=dados;disponivel=true;estado(resultado.recuperado?"Memória recuperada da cópia local":"Memória local pronta");if(dados){$("mensagens").replaceChildren();mensagem("Ayni",resultado.recuperado?"Recuperei uma cópia anterior após detectar uma memória inválida. Exporte uma cópia para garantir a recuperação.":"Bem-vindo de volta. Meus conhecimentos foram restaurados.");for(const e of (c.cognicao?.episodios||[]).slice(0,20).reverse()){const data=new Date(e.data);mensagem("Você",e.pergunta,data);mensagem("Ayni",e.resposta,data,e.tipo,e.origem)}}}
  catch(e){estado("Memória indisponível",true)}
  finally{controles.forEach(e=>e.disabled=false);atualizar();atualizarModelos();consolidacao.iniciar()}
}
rota(location.hash.slice(1));
iniciar();

const menuEstudio = document.getElementById("menu-estudio");
const fecharMenuEstudio = () => { if (menuEstudio.matches(":popover-open")) menuEstudio.hidePopover(); };
document.addEventListener("click", e => {
  const link = e.target.closest?.('a[href^="#"]');
  if (link && menuEstudio.matches(":popover-open")) fecharMenuEstudio();
});
window.addEventListener("hashchange", fecharMenuEstudio);
window.addEventListener("popstate", fecharMenuEstudio);


if("serviceWorker" in navigator){
  navigator.serviceWorker.register("./sw.js").catch(()=>{
    // Na árvore fonte, o manifesto offline ainda não foi compilado.
  });
}
