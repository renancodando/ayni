/** @author RNCWEB — Renan Pereira Fabres
 * @version 0.6.1
 * @copyright 2026 RNCWEB
 * @module laboratorio
 */
import { criar, frente, epoca, validarRede, inspecionarUnidade, contagem, adaptarExemplos, evoluir, avaliarValidacao, validacaoSeparada, treinarSeguro, identificar } from "./rede.js";
import {guardarAnterior,restaurarCheckpointRede,reverterRede} from "./neural-checkpoint.js";
import { mapaExperimento } from "./mapa-neural.js";
import { criarVisorNeural, ligarPausaRotacao } from "./visual-neural.js";
const $=id=>document.getElementById("lab-"+id);
const NS="http://www.w3.org/2000/svg";
export function restaurarRedes(d,novo){
  novo.redes={};
  if(!d?.redes||typeof d.redes!=="object")return;
  for(const [k,m] of Object.entries(d.redes).slice(0,2000)){
    const i=k.lastIndexOf(":");const nome=k.slice(0,i);
    if(Object.hasOwn(novo.operacoes,nome)&&validarRede(m)&&k===nome+":"+m.tipo){const ex=novo.operacoes[nome].exemplos,n=adaptarExemplos(m,ex);novo.redes[k]=identificar(n);}
  }
}
export const DEMO_LAB="__laboratorio_demo__";
export function criarDemonstracao(){
  const exemplos=[[-3,-2,-5],[-2,2,0],[-1,-1,-2],[0,0,0],[0,3,3],[1,1,2],[2,-1,1],[2,3,5],[3,0,3],[3,3,6]].map(([a,b,r])=>({a,b,r}));
  return {operacoes:{[DEMO_LAB]:{exemplos,validacao:[{a:-2,b:-1,r:-3},{a:1,b:2,r:3},{a:2,b:2,r:4}],testeFinal:[{a:-3,b:1,r:-2},{a:0,b:2,r:2},{a:3,b:1,r:4}]}},redes:{}};
}
export function prepararModeloDemonstracao(tipo,exemplos){
  const modelo=criar(tipo,exemplos);
  for(let i=0;i<12;i++)epoca(modelo,exemplos,.025);
  return modelo;
}
export function laboratorio(obterReal,salvarReal){
  const demo=criarDemonstracao();
  const emDemo=()=>$("op").value===DEMO_LAB;
  const obter=()=>emDemo()?demo:obterReal();
  const salvar=opcoes=>{if(!emDemo())salvarReal(opcoes);};
  let ultimaOperacao=null;
  let timer=null,selecionado=[1,0],animar=false,ultimo=null,ref=null;
  const visor=criarVisorNeural($("cena"),{
    selecionar:u=>abrirInspecao(u.camada,u.indice),
    selecionarSinapse:(a,b)=>abrirInspecao(b.camada,b.indice,{l:a.camada,i:a.indice,j:b.indice}),
  });
  ligarPausaRotacao($("pausa"),visor);
  const anteriores=new WeakMap();
  let rodando=false,worker=null,pendente=null,geracao=0,ocupado=false,ultimoRender=0;
  const validacao=()=>obter().operacoes[$("op").value]?.validacao||[];
  const chave=()=>$("op").value+":"+$("tipo").value;
  const exemplos=()=>obter().operacoes[$("op").value]?.exemplos||[];
  function modelo(criarNovo=false){
    const c=obter(),ex=exemplos();if(!ex.length)return null;
    c.redes??={};const k=chave(),m=c.redes[k];
    if(m?.assinatura===JSON.stringify(ex))return m;
    if(m){const n=adaptarExemplos(m,ex);if(n.assinatura===JSON.stringify(ex)){c.redes[k]=n;return n}return null}
    if(criarNovo){const tipo=$("tipo").value,n=emDemo()?prepararModeloDemonstracao(tipo,ex):criar(tipo,ex);c.redes[k]=n;return n}
    return null;
  }
  function parar(){rodando=false;geracao++;clearTimeout(timer);timer=null;if(worker){worker.terminate();worker=null}if(pendente){pendente(null);pendente=null}ocupado=false;$("treinar").textContent="Treinar"}
  function atualizar(){
    if(ref!==obterReal()){parar();ref=obterReal();ultimo=null}
    const op=$("op"),anterior=op.value,nomes=[...Object.keys(obterReal().operacoes),DEMO_LAB];
    if(nomes.join("|")!==[...op.options].map(o=>o.value).join("|")){
      op.replaceChildren();for(const nome of nomes){const o=document.createElement("option");o.value=nome;o.textContent=nome===DEMO_LAB?"Demonstração isolada · soma":nome;op.append(o)}
      op.value=nomes.includes(anterior)?anterior:nomes[0];
    }
    for(const [k,m] of Object.entries(obterReal().redes||{})){const nome=k.slice(0,k.lastIndexOf(":")),ex=obterReal().operacoes[nome]?.exemplos;if(ex?.length)obterReal().redes[k]=adaptarExemplos(m,ex)}
    if($("rede").closest("#laboratorio").hidden)return;
    ultimaOperacao=op.value;modelo(true);desenhar();
  }
  function entrada(){
    const a=$("a").valueAsNumber,b=$("b").valueAsNumber;
    if(![a,b].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))throw Error("Entradas inválidas.");
    return [a,b];
  }
  function calcular(m,ex,taxa,val,mutar,somenteEvoluir){
    if(typeof Worker==="undefined")return new Promise((resolve,reject)=>setTimeout(()=>{try{resolve(treinarSeguro(m,ex,taxa,val,mutar,somenteEvoluir))}catch(e){reject(e)}},0));
    return new Promise((resolve,reject)=>{
      try{
        worker??=new Worker(new URL("./treino-worker.js",import.meta.url),{type:"module"});
        pendente=resolve;
        worker.onmessage=e=>{pendente=null;if(e.data.erro)reject(Error(e.data.erro));else resolve(e.data.modelo)};
        worker.onerror=e=>{pendente=null;worker?.terminate();worker=null;reject(Error(e.message||"Falha no worker de treino."))};
        worker.postMessage({modelo:m,exemplos:ex,taxa,validacao:val,evoluir:mutar,somenteEvoluir});
      }catch(e){pendente=null;reject(e)}
    });
  }
  async function passo(somenteEvoluir=false){
    if(ocupado)return;
    const m=modelo(true);if(!m)throw Error("Ensine uma operação ou revise a rede preservada.");
    const taxa=$("taxa").valueAsNumber,ex=exemplos(),val=validacao();
    if(!Number.isFinite(taxa)||taxa<.001||taxa>.1)throw Error("Taxa entre 0,001 e 0,1.");
    if(somenteEvoluir&&(ex.length<3||!validacaoSeparada(ex,val)))throw Error("Evolução exige três exemplos de treino e dois exemplos separados de validação.");
    const id=geracao,k=chave(),origem=obter();ocupado=true;
    try{
      const copia=await calcular(m,ex,taxa,val,somenteEvoluir||$("plasticidade").checked,somenteEvoluir);
      if(!copia||id!==geracao||k!==chave()||origem!==obter()||JSON.stringify(exemplos())!==copia.assinatura)return;
      if(!validarRede(copia))throw Error("Treinamento instável.");
      anteriores.set(copia,{tipo:m.tipo,assinatura:m.assinatura,epoca:m.epoca,camadas:m.camadas});origem.redes[k]=copia;ultimo=null;
      if(!emDemo()&&guardarAnterior(origem,k,m,copia))salvar({checkpoint:true});
      if(!rodando||performance.now()-ultimoRender>=200){ultimoRender=performance.now();desenhar()}
    }finally{if(id===geracao)ocupado=false}
  }
  async function loop(){
    const id=geracao;
    try{await passo();if(id!==geracao||!rodando)return;if(modelo().epoca%10===0)salvar();timer=setTimeout(loop,1000/Number($("vel").value))}
    catch(e){if(id!==geracao)return;parar();salvar();$("status").textContent=e.message}
  }
  function interromper(){if(rodando||ocupado){parar();salvar();desenhar()}}
  function invalidarCheckpoint(){
    const c=obter();
    if(c.checkpointRede?.chave===chave())c.checkpointRede=null;
  }
  function arquitetura(delta){
    interromper();const m=modelo(true);if(!m||m.tipo!=="mlp"){ $("status").textContent="Camadas configuráveis apenas na MLP.";return }
    const ocultas=m.camadas.slice(0,-1).map(c=>c.w.length);
    if(delta>0&&ocultas.length<7)ocultas.push(8);else if(delta<0&&ocultas.length>1)ocultas.pop();else return;
    if(!confirm("Alterar a arquitetura reinicia somente a rede experimental selecionada. Continuar?"))return;
    invalidarCheckpoint();obter().redes[chave()]=criar("mlp",exemplos(),ocultas);ultimo=null;selecionado=[1,0];salvar();desenhar();
  }
  $("evoluir").onclick=async()=>{interromper();try{await passo(true);salvar();desenhar()}catch(e){$("status").textContent=e.message}};
  $("reverter").onclick=()=>{
    interromper();
    if(!confirm("Restaurar a rede anterior à última mutação aceita? Os ajustes posteriores desta rede serão substituídos."))return;
    if(reverterRede(obter(),chave())){
      ultimo=null;selecionado=[1,0];salvar({checkpoint:true});desenhar();
      $("status").textContent="Rede anterior restaurada.";
    }
  };
  $("teste-final").onclick=()=>{
    interromper();const m=modelo(),ex=exemplos(),val=validacao(),teste=obter().operacoes[$("op").value]?.testeFinal||[],r=$("resultado-final");r.hidden=false;
    if(!m||!m.epoca){r.textContent="Treine a rede antes do teste final.";return}
    const resultado=avaliarValidacao(m,[...ex,...val],teste);
    if(!resultado){r.textContent="Reserve ao menos dois pares inéditos para o teste final em Ensinar.";return}
    r.textContent=$("op").value+" · "+m.tipo.toUpperCase()+" · época "+m.epoca+" · "+resultado.total+" amostras · MSE normalizado "+fmt(resultado.erro)+" · maior erro relativo "+(resultado.maximo*100).toFixed(2)+"%. Resultado experimental, não usado para seleção nem treino.";
  };
  $("plasticidade").addEventListener("change",()=>desenhar());
  $("deep").onclick=()=>{interromper();const m=modelo(true);if(!m||m.tipo!=="mlp")return;if(!confirm("Criar uma arquitetura profunda com seis camadas ocultas? A rede experimental será reiniciada."))return;invalidarCheckpoint();obter().redes[chave()]=criar("mlp",exemplos(),[6,8,9,9,8,6]);ultimo=null;selecionado=[1,0];salvar();desenhar()};
  $("add").onclick=()=>arquitetura(1);$("remove").onclick=()=>arquitetura(-1);
  $("treinar").onclick=()=>{if(rodando||ocupado){interromper();return}try{if(!modelo(true))throw Error("Ensine uma operação antes.");rodando=true;$("treinar").textContent="Pausar";loop()}catch(e){$("status").textContent=e.message}};
  $("passo").onclick=async()=>{interromper();try{await passo();salvar()}catch(e){$("status").textContent=e.message}};
  $("reiniciar").onclick=()=>{interromper();if(!exemplos().length)return;if(confirm("Reiniciar apenas esta rede experimental?")){invalidarCheckpoint();delete obter().redes?.[chave()];ultimo=null;modelo(true);salvar();desenhar()}};
  $("estimular").onclick=()=>{try{const m=modelo(true);if(!m)throw Error("Ensine uma operação antes.");ultimo=frente(m,...entrada());salvar();animar=true;desenhar();animar=false}catch(e){$("status").textContent=e.message}};
  for(const id of ["op","tipo"]){$(id).addEventListener("change",()=>{$("resultado-final").hidden=true;const estavaTreinando=rodando||ocupado,eraReal=ultimaOperacao!==DEMO_LAB;parar();ultimo=null;selecionado=[1,0];ultimaOperacao=$("op").value;modelo(true);if(estavaTreinando&&eraReal&&emDemo())salvarReal();else salvar();desenhar()})}
  for(const id of ["modo","zoom","a","b","sinais","linhas","brilho","signal-speed"]){$(id).addEventListener("change",()=>{ultimo=null;desenhar()})}
  for(const b of document.querySelectorAll("[data-modo-lab]"))b.onclick=()=>{ $("modo").value=b.dataset.modoLab;ultimo=null;desenhar() };
  $("rot-esq").onclick=()=>visor?.girar(-.28,0);
  $("rot-dir").onclick=()=>visor?.girar(.28,0);
  $("rot-up").onclick=()=>visor?.girar(0,-.18);
  $("rot-down").onclick=()=>visor?.girar(0,.18);
  $("fit").onclick=()=>{visor?.ajustar();$("zoom").value=1;desenhar()};
  $("full").onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.getElementById("laboratorio").requestFullscreen)await document.getElementById("laboratorio").requestFullscreen();else $("status").textContent="Tela cheia indisponível neste navegador."}catch(e){$("status").textContent="Tela cheia indisponível neste navegador."}};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)interromper()});
  function svg(tag,attrs={},parent){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(parent)parent.append(e);return e}
  function texto(parent,x,y,t){const e=svg("text",{x,y,fill:"#b4c5c1","font-size":11,"text-anchor":"middle"},parent);e.textContent=t;return e}
  function fmt(v){return Number(v.toPrecision(4)).toString()}
  function grafico(id){const c=$(id),g=c.getContext("2d");if(!g)throw Error("Canvas 2D indisponível neste navegador.");g.clearRect(0,0,c.width,c.height);g.fillStyle="#0b1b22";g.fillRect(0,0,c.width,c.height);return [g,c.width,c.height]}
  function vazio(g,w,h,t){g.fillStyle="#a6b5a9";g.font="13px system-ui";g.textAlign="center";g.fillText(t,w/2,h/2);g.textAlign="start"}
  function linha(id,valores){
    const [g,w,h]=grafico(id);if(!valores?.length){vazio(g,w,h,"Sem dados");return}
    const min=Math.min(0,...valores),max=Math.max(1e-9,...valores),range=max-min||1;
    g.strokeStyle="#34463f";g.beginPath();g.moveTo(25,h-20);g.lineTo(w-10,h-20);g.stroke();
    g.strokeStyle="#7ee6cf";g.lineWidth=2;g.beginPath();valores.forEach((v,i)=>{const x=25+(w-35)*i/Math.max(1,valores.length-1),y=8+(h-28)*(max-v)/range;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();const ultimo=valores.at(-1),xx=25+(w-35)*(valores.length-1)/Math.max(1,valores.length-1),yy=8+(h-28)*(max-ultimo)/range;g.fillStyle="#7ee6cf";g.beginPath();g.arc(xx,yy,3,0,Math.PI*2);g.fill();g.fillStyle="#a6b5a9";g.font="11px monospace";g.fillText(fmt(max),2,12);g.fillText(fmt(min),2,h-5);
  }
  function barras(id,vs){const [g,w,h]=grafico(id);if(!vs?.length){vazio(g,w,h,"Sem dados");return}const max=Math.max(1e-9,...vs.map(Math.abs));const dx=(w-20)/vs.length;g.strokeStyle="#52645e";g.beginPath();g.moveTo(10,h/2);g.lineTo(w-10,h/2);g.stroke();vs.forEach((v,i)=>{g.fillStyle=v<0?"#cda46b":"#66cdb6";const y=v/max*(h/2-12);g.fillRect(10+i*dx,y>=0?h/2-y:h/2,Math.max(1,dx-2),Math.abs(y))})}
  function graficos(m,f){
    linha("loss",m?(m.perdas.length?m.perdas:[exemplos().reduce((s,e)=>s+((frente(m,e.a,e.b).valor-e.r)/m.escala[2])**2,0)/Math.max(1,exemplos().length)]):null);
    const pesos=m?.camadas.flatMap(c=>c.w.flatMap((r,j)=>r.filter((_,i)=>c.ativa?.[j]?.[i]!==false)))||[];
    for(const [id,c] of [["pesos",m?.camadas[0]],["pesos2",m?.camadas.at(-1)]]){
      const [g,w,h]=grafico(id);if(!c){vazio(g,w,h,"Sem pesos");continue}
      const cols=c.w[0].length,rows=c.w.length,max=Math.max(1e-9,...c.w.flat().map(Math.abs)),dx=(w-20)/cols,dy=(h-20)/rows;
      c.w.forEach((r,j)=>r.forEach((p,i)=>{if(c.ativa?.[j]?.[i]===false)return;const v=Math.abs(p)/max;g.fillStyle=p<0?"hsl(35 78% "+(20+v*46)+"%)":"hsl(174 66% "+(17+v*49)+"%)";g.fillRect(10+i*dx,10+j*dy,Math.max(1,dx-1),Math.max(1,dy-1))}));
    }
    const [r,rw,rh]=grafico("raster");if(f?.raster){const dx=rw/f.raster.length,dy=rh/f.raster[0].length;f.raster.forEach((col,t)=>col.forEach((v,j)=>{if(v){r.fillStyle=j<4?"#e2b16a":"#73dbc2";r.fillRect(t*dx,j*dy,Math.max(1,dx-2),Math.max(1,dy-2))}}))}else vazio(r,rw,rh,"Disponível no modelo LIF");
    const traces=f?.tracos,indice=selecionado[0]===1&&selecionado[1]< (traces?.[0]?.length||0)?selecionado[1]:0;linha("potencial",traces?.map(t=>t[indice]));$("potencial-titulo").textContent=traces?"Potencial de membrana · N"+String(indice+1).padStart(2,"0"):"Potencial de membrana · exclusivo da SNN";$("raster-titulo").textContent=traces?"Raster de impulsos · 32 passos":"Raster de impulsos · exclusivo da SNN";
    const bins=Array(12).fill(0);const max=Math.max(1e-9,...pesos.map(Math.abs));for(const p of pesos)bins[Math.min(11,Math.max(0,Math.floor((p/max+1)*6)))]++;barras("dist",pesos.length?bins:[]);barras("taxas",f?.ativacoes.flat());
    const ex=m?exemplos():[],pred=ex.map(e=>frente(m,e.a,e.b).valor);barras("erro-amostras",ex.map((e,i)=>pred[i]-e.r));
    const [g,w,h]=grafico("previsoes");if(!ex.length){vazio(g,w,h,"Sem exemplos");return}const maximo=Math.max(1e-9,...ex.map(e=>Math.abs(e.r)),...pred.map(Math.abs)),dx=(w-24)/ex.length;g.strokeStyle="#52645e";g.beginPath();g.moveTo(12,h/2);g.lineTo(w-12,h/2);g.stroke();ex.forEach((e,i)=>{for(const [k,v,cor] of [[0,e.r,"#d9aa67"],[1,pred[i],"#68d8c4"]]){const y=v/maximo*(h/2-12);g.fillStyle=cor;g.fillRect(12+i*dx+k*dx*.42,y>=0?h/2-y:h/2,Math.max(1,dx*.38),Math.abs(y));}});
  }
  function seletorUnidades(m){
    const layer=$("layer"),unit=$("unit"),wrap=layer.closest(".lab-seletor");
    wrap.hidden=!m;if(!m)return;
    const sizes=[m.tipo==="snn"?4:2,...m.camadas.map(c=>c.w.length)];
    const antes=Number(layer.value)||0;
    if(layer.options.length!==sizes.length){layer.replaceChildren();sizes.forEach((_,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=i===0?"Entrada":i===sizes.length-1?"Saída":"Camada "+i;layer.append(o)});layer.value=String(Math.min(antes,sizes.length-1))}
    const l=Number(layer.value)||0,n=sizes[l],j=Number(unit.value)||0;
    if(unit.options.length!==n){unit.replaceChildren();for(let i=0;i<n;i++){const o=document.createElement("option");o.value=String(i);o.textContent="N"+String(i+1).padStart(2,"0");unit.append(o)}unit.value=String(Math.min(j,n-1))}
  }
  $("layer").addEventListener("change",()=>seletorUnidades(modelo()));
  $("open-unit").onclick=()=>{if(modelo())abrirInspecao(Number($("layer").value),Number($("unit").value))};
  function desenhar(){
    const m=modelo(),wrap=$("rede"),metricas=$("metricas"),modo=$("modo").value;seletorUnidades(m);$("demo-aviso").hidden=!emDemo();
    const checkpoint=obter().checkpointRede;
    $("reverter").disabled=checkpoint?.chave!==chave()||!restaurarCheckpointRede(checkpoint,obter());
    const organico=modo==="organico"&&visor;
    $("pausa").hidden=!organico||!m;
    $("morfologia").hidden=true;wrap.hidden=false;
    for(const b of document.querySelectorAll("[data-modo-lab]"))b.setAttribute("aria-pressed",String(b.dataset.modoLab===modo));
    $("deep").disabled=$("add").disabled=$("remove").disabled=!m||m.tipo!=="mlp";$("plasticidade").disabled=$("evoluir").disabled=!m;
    $("rede").closest("#laboratorio").dataset.modo=modo;wrap.replaceChildren();metricas.replaceChildren();
    if(!m){$("status").textContent=obter().redes?.[chave()]?"Rede anterior preservada, mas a reescala excede os limites. Exporte antes de reiniciar.":exemplos().length?"Clique em Treinar ou Propagar para criar a rede.":"Ensine uma operação para começar.";$("inspecao").textContent="Nenhuma rede experimental ativa.";graficos(null,null);mostrarEvolucao(null);return}
    let f,aa,bb;try{[aa,bb]=entrada()}catch(e){$("status").textContent=e.message+" · preencha A e B para atualizar a rede.";wrap.append(el("p","Informe entradas numéricas válidas para propagar.",null));graficos(m,null);return}f=ultimo||frente(m,aa,bb);
    const amostras=exemplos(),acertos=amostras.filter(e=>Math.abs(frente(m,e.a,e.b).valor-e.r)<=.05*m.escala[2]).length;
    const {unidades:total,conexoes,possiveis}=contagem(m);mostrarEvolucao(m);
    const medidaValidacao=avaliarValidacao(m,amostras,validacao()),fora=["a","b"].some((k,i)=>[aa,bb][i]<Math.min(...amostras.map(e=>e[k]))||[aa,bb][i]>Math.max(...amostras.map(e=>e[k])));
    for(const [k,v] of [["Unidades",total],["Conexões ativas",conexoes],["Possíveis",possiveis],["Mutações aceitas",m.plasticidade?.aceitas??0],["Épocas",m.epoca],["Erro treino",m.perdas.length?fmt(m.perdas.at(-1)):fmt(amostras.reduce((s,e)=>s+((frente(m,e.a,e.b).valor-e.r)/m.escala[2])**2,0)/Math.max(1,amostras.length))],["Acerto treino ±5% escala",acertos===null?"—":Math.round(100*acertos/amostras.length)+"%"],["Validação (MSE)",medidaValidacao?fmt(medidaValidacao.erro):"Sem amostras"],["Saída experimental",fora?"Fora do domínio":fmt(f.valor)],["Impulsos",f.raster?f.raster.flat().reduce((s,v)=>s+v,0):"—"]]){const d=document.createElement("div"),s=document.createElement("strong"),l=document.createElement("small");s.textContent=v;l.textContent=k;d.append(s,l);metricas.append(d)}
    $("status").textContent=m.tipo==="snn"?"LIF · leitura treinável e entrada adaptável por mutações · "+($("plasticidade").checked?"plasticidade ativada":"plasticidade pausada"):"MLP · "+($("plasticidade").checked?(validacaoSeparada(amostras,validacao())?"plasticidade ativa · avaliação a cada 12 épocas":"plasticidade aguarda 2 amostras de validação"):"estrutura estável · pesos treináveis");
    if(emDemo())$("status").textContent+=" · sessão de demonstração, sem alterar a memória real.";if(m.revisaoPendente)$("status").textContent+=" · novos exemplos: retreine a rede.";if(m.ativacao==="linear")$("status").textContent+=" · ativação linear selecionada por validação.";if(f.ganho>1)$("status").textContent+=" · ganho de faixa "+fmt(f.ganho)+".";if(fora)$("status").textContent+=" · entrada fora do domínio: previsão experimental, não confiável."
    $("legenda").textContent=organico?"Morfologia 3D · pesos e ativações do modelo":modo==="fluxo"?"Fluxo das contribuições reais":"Arquitetura computacional";
    if(organico){
      $("morfologia").hidden=false;wrap.hidden=true;
      const mapa=mapaExperimento(m,f);
      visor.opcoes({zoom:Number($("zoom").value),sinais:$("sinais").checked,linhas:$("linhas").checked,brilho:$("brilho").checked,velocidade:Number($("signal-speed").value),continuo:rodando});
      visor.dados(mapa,{pulso:animar,manterPulsos:true});
      const [l,j]=selecionado;
      visor.selecionar(mapa.camadas[l]?.[j]&&dialog.open?mapa.camadas.slice(0,l).reduce((n,c)=>n+c.length,0)+j:-1);
      inspecionar(m,f);graficos(m,f);return;
    }
    const S=svg("svg",{viewBox:"0 0 760 440",width:(Number($("zoom").value)*100)+"%",role:"group","aria-label":"Rede experimental com "+total+" unidades"},wrap);
    const pos=f.ativacoes.map((col,l)=>col.map((v,j)=>({x:60+l*640/(f.ativacoes.length-1),y:50+(j+1)*340/(col.length+1),v})));
    const filtro=$("brilho").checked&&conexoes<400?"drop-shadow(0 0 4px #56dccc)":"none";
    const mostrarLinhas=$("linhas").checked,mostrarSinais=$("sinais").checked;
    m.camadas.forEach((c,l)=>c.w.forEach((linha,j)=>linha.forEach((w,i)=>{
      if(c.ativa?.[j]?.[i]===false)return;
      const a=pos[l][i],b=pos[l+1][j],cor=w<0?"#d9a55f":"#65d9c4",forca=Math.abs(w*a.v);
      const d="M "+a.x+" "+a.y+" L "+b.x+" "+b.y;
      const edge=svg("path",{d,fill:"none",stroke:cor,visibility:mostrarLinhas?"visible":"hidden","stroke-opacity":Math.min(.85,.13+Math.abs(w)*.42),"stroke-width":Math.min(4,.5+Math.abs(w)*1.3)},S);
      const title=svg("title",{},edge);title.textContent="Peso "+fmt(w);
      if(mostrarLinhas){
        const hit=svg("path",{d,fill:"none",stroke:"transparent","stroke-width":9,"pointer-events":"stroke",style:"cursor:pointer"},S);
        hit.addEventListener("click",()=>abrirInspecao(l+1,j,{l,i,j}));
      }
      if(mostrarSinais&&(modo==="fluxo"||animar||rodando)&&forca>1e-5&&(conexoes<=300||(l+j+i)%Math.ceil(conexoes/300)===0)){
        const qtd=modo==="fluxo"&&!rodando?Math.min(conexoes>300?1:3,1+Math.floor(forca*4)):1;
        for(let k=0;k<qtd;k++){const p=svg("circle",{r:Math.min(3.5,1.7+forca),fill:modo==="fluxo"?(l%2?"#ecf956":"#16e3ee"):cor,opacity:.9,"pointer-events":"none",style:"filter:"+filtro},S);
          const fase=((k+1)/(qtd+1)+m.epoca*.13)%1;
          if((animar||modo==="fluxo"||rodando)&&!matchMedia("(prefers-reduced-motion: reduce)").matches)svg("animateMotion",{path:d,dur:((.65+l*.15)/Number($("signal-speed").value))+"s",begin:(-fase*.65/Number($("signal-speed").value))+"s",repeatCount:modo==="fluxo"||rodando?"indefinite":"1",fill:"freeze"},p);
          else{p.setAttribute("cx",a.x+(b.x-a.x)*fase);p.setAttribute("cy",a.y+(b.y-a.y)*fase)}
        }
      }
    })));
    pos.forEach((col,l)=>{texto(S,col[0].x,24,l===0?"ENTRADA":l===pos.length-1?"SAÍDA":"CAMADA "+l);col.forEach((p,j)=>{
      const n=svg("g",{role:"button",tabindex:0,"aria-label":"Inspecionar "+nomeUnidade(l,j)},S);
      svg("circle",{cx:p.x,cy:p.y,r:17,fill:"transparent","pointer-events":"all"},n);
      svg("circle",{cx:p.x,cy:p.y,r:7,style:"filter:"+filtro,fill:Math.abs(p.v)>.01?"#72d9bd":"#263b3c",stroke:selecionado[0]===l&&selecionado[1]===j?"#fff":"#6b9e94","stroke-width":1.5},n);
      if(col.length<=8)texto(n,p.x,p.y+20,fmt(p.v));
      const t=svg("title",{},n);t.textContent="Ativação "+fmt(p.v);
      const select=()=>abrirInspecao(l,j);n.addEventListener("click",select);n.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select()}});
    })});
    inspecionar(m,f);graficos(m,f);
  }

  function mostrarEvolucao(m){
    const root=$("evolucao"),lista=$("eventos");lista.replaceChildren();
    root.hidden=!m;if(root.hidden)return;
    const p=m.plasticidade; $("evolucao-resumo").textContent=p?p.aceitas+" mudanças aceitas em "+p.tentativas+" avaliações.":"Nenhuma mutação avaliada. Treine ou use Avaliar evolução.";
    for(const e of (p?.eventos||[]).slice(0,20)){
      const d=document.createElement("div"),t=document.createElement("strong"),r=document.createElement("small");
      t.textContent=(e.aceita?"ACEITA · ":"REJEITADA · ")+e.tipo+" · "+e.detalhe;
      r.textContent="Época "+e.epoca+" · erro controle "+fmt(e.erroAntes)+" → candidato "+fmt(e.erroDepois)+" · rede mantida: "+e.unidades+" unidades, "+e.conexoes+" conexões"+(Number.isFinite(e.erroValidacaoControle)?" · validação "+fmt(e.erroValidacaoControle)+" → "+fmt(e.erroValidacaoCandidato):"");
      d.dataset.aceita=String(e.aceita);d.append(t,r);lista.append(d);
    }
  }
  function nomeUnidade(l,j){return "C"+l+" · N"+String(j+1).padStart(2,"0")}
  const dialog=document.createElement("dialog");dialog.className="neuro-dialog";dialog.setAttribute("aria-labelledby","neuro-titulo");
  const cab=document.createElement("div");cab.className="neuro-cab";
  const titulo=document.createElement("h2");titulo.id="neuro-titulo";titulo.textContent="Inspetor neural";
  const fechar=document.createElement("button");fechar.type="button";fechar.textContent="Fechar ×";fechar.onclick=()=>{if(typeof dialog.close==="function")dialog.close();else dialog.removeAttribute("open");};cab.append(titulo,fechar);
  const corpo=document.createElement("div");corpo.className="neuro-corpo";dialog.append(cab,corpo);document.getElementById("laboratorio").append(dialog);
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close()});
  function el(tag,t,cls,p){const x=document.createElement(tag);if(t!==null)x.textContent=t;if(cls)x.className=cls;if(p)p.append(x);return x}
  const nfmt=v=>v===null||v===undefined?"—":Number(v.toPrecision(7)).toString();
  function botao(p,t,fn){const b=el("button",t,null,p);b.type="button";b.onclick=fn;return b}
  function bloco(t){const b=el("section",null,"neuro-bloco",corpo);el("h3",t,null,b);return b}
  function metrica(p,k,v){const e=el("div",null,null,p);el("small",k,null,e);el("strong",String(v),null,e)}
  function tabela(p,colunas,linhas){
    const wrap=el("div",null,"neuro-tabela",p),t=el("table",null,null,wrap),head=el("thead",null,null,t),tr=el("tr",null,null,head);
    colunas.forEach(k=>el("th",k,null,tr));const tb=el("tbody",null,null,t);
    for(const row of linhas){const tr=el("tr",null,null,tb);for(const v of row){const td=el("td",null,null,tr);if(typeof v==="object"&&v!==null)botao(td,v.t,v.fn);else td.textContent=String(v)}}
  }
  function abrirInspecao(l,j,sinapse=null){
    interromper();const m=modelo();if(!m)return;
    try{
      selecionado=[l,j];ultimo=null;desenhar();$("layer").value=String(l);seletorUnidades(m);$("unit").value=String(j);const [a,b]=entrada();
      const info=inspecionarUnidade(m,a,b,l,j,exemplos(),anteriores.get(m));corpo.replaceChildren();
      titulo.textContent="Inspetor · "+nomeUnidade(l,j);
      const topo=el("div",null,"neuro-identidade",corpo);
      el("small", $("op").value+" / "+m.tipo.toUpperCase()+" / ÉPOCA "+m.epoca,null,topo);
      el("h3",info.entrada?"Canal de entrada "+info.canal:info.saida?"Unidade de saída":"Neurônio da camada "+l,null,topo);
      el("p",info.entrada?"Recebe o valor do estímulo e o codifica para a rede.":info.saida?"Combina os sinais recebidos e produz a resposta experimental.":info.impulso?"Integra impulsos de entrada e dispara quando seu potencial atinge o limiar.":info.funcao==="Linear"?"Combina as entradas ponderadas sem saturação tanh.":"Combina as entradas ponderadas e transforma a soma com tanh.",null,topo);
      const nav=el("div",null,"neuro-nav",corpo);
      const tam=frente(m,a,b).ativacoes[l].length;
      if(j>0)botao(nav,"← Neurônio anterior",()=>abrirInspecao(l,j-1));
      if(j<tam-1)botao(nav,"Próximo neurônio →",()=>abrirInspecao(l,j+1));
      const val=bloco("O que existe nesta unidade"),grade=el("div",null,"neuro-grade",val);
      metrica(grade,"Identidade permanente",info.id||"Não registrada");metrica(grade,"Ativação atual",nfmt(info.ativacao));metrica(grade,"Função",info.funcao);if(info.ganho>1)metrica(grade,"Ganho de faixa SNN",nfmt(info.ganho));
      metrica(grade,"Viés",nfmt(info.vies));metrica(grade,"Soma antes da ativação",nfmt(info.z));
      metrica(grade,"Conexões recebidas",info.recebidas.length);metrica(grade,"Conexões de saída",info.enviadas.length);
      if(info.entrada)metrica(grade,"Valor original",nfmt(info.bruto));
      if(info.disparos!==null)metrica(grade,"Disparos / 32 passos",info.disparos.length+"/32");
      el("p","Estímulo atual: A = "+nfmt(a)+" · B = "+nfmt(b)+". Os valores internos são normalizados/codificados conforme o modelo.",null,val);
      if(sinapse){
        const e=info.recebidas.find(r=>r.j===sinapse.i),p=bloco("Sinapse selecionada");if(!e)throw Error("Esta conexão foi modificada pela evolução. Selecione outra.");
        el("p",nomeUnidade(sinapse.l,sinapse.i)+" → "+nomeUnidade(l,j),null,p);
        const g=el("div",null,"neuro-grade",p);metrica(g,"Peso",nfmt(e.peso));metrica(g,"Ativação de origem",nfmt(e.valor));metrica(g,"Contribuição",nfmt(e.contribuicao));metrica(g,"Mudança na última época",nfmt(e.delta));
      }
      for(const [label,rows] of [["Informações recebidas",info.recebidas],["Informações transmitidas",info.enviadas]]){
        const p=bloco(label);
        if(!rows.length){el("p","Não há conexões nesta direção.",null,p);continue}
        tabela(p,["Unidade","Valor","Peso","Produto","Δ peso"],rows.map(r=>[{t:nomeUnidade(r.l,r.j),fn:()=>abrirInspecao(r.l,r.j)},nfmt(r.valor),nfmt(r.peso)+(r.fixa?" (fixo)":""),nfmt(r.contribuicao),nfmt(r.delta)]));
        el("p","Produto = ativação × peso; em conexões de impulsos, o sinal é temporal e não é representado por um produto único.",null,p);
      }
      if(info.disparos!==null){
        const p=bloco("Atividade elétrica simulada"),r=el("div",null,"neuro-raster",p);
        for(let i=1;i<=32;i++){const cell=el("span",String(i),"",r);cell.dataset.spike=String(info.disparos.includes(i));cell.title="Passo "+i+(info.disparos.includes(i)?": disparou":": sem disparo")}
        if(info.potencial){el("p","Potencial após cada passo (inclui reinício após disparo):",null,p);el("p",info.potencial.map(nfmt).join(" · "),"neuro-mono",p)}
      }
      const ab=bloco("Influência na resposta"),abg=el("div",null,"neuro-grade",ab);
      metrica(abg,"Resposta original",nfmt(info.resultado));metrica(abg,"Com unidade silenciada",nfmt(info.sem));metrica(abg,"Diferença",nfmt(info.diferenca));
      el("p","Teste de ablação real: uma segunda passagem com a saída desta unidade igual a zero. Nenhum peso ou memória é modificado.",null,ab);
      const hist=bloco("Mudança na última época");
      el("p",anteriores.has(m)?"Variação do viés: "+nfmt(info.deltaVies)+". As variações dos pesos estão nas tabelas acima.":"Não há comparação registrada nesta sessão. Treine uma época e abra novamente.",null,hist);
      const hp=bloco("Histórico persistente da unidade");if(info.historico.length)tabela(hp,["Época","Norma dos pesos","Viés"],info.historico.map(e=>[e.epoca,nfmt(e.norma),nfmt(e.vies)]));else el("p","Nenhum checkpoint desta unidade.",null,hp);
      const am=bloco("Ensinamentos que mais ativam esta unidade");
      el("p","Até oito exemplos da operação, ordenados pela magnitude da ativação atual. São associações calculadas, não memórias armazenadas dentro de uma bolinha.",null,am);
      if(info.amostras.length)tabela(am,["Exemplo A, B","Ensinado","Ativação","Previsão"],info.amostras.map(e=>[{t:e.a+", "+e.b,fn:()=>{$("a").value=String(e.a);$("b").value=String(e.b);abrirInspecao(l,j)}},nfmt(e.r),nfmt(e.ativacao),nfmt(e.previsao)]));
      if(!dialog.open){if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");}
      corpo.scrollTop=0;
    }catch(e){$("status").textContent="Inspeção: "+e.message}
  }

  function inspecionar(m,f){let [l,j]=selecionado;if(!f.ativacoes[l]?.length||j>=f.ativacoes[l].length){l=1;j=0;selecionado=[l,j]}const camada=m.camadas[l-1];$("inspecao").textContent="Camada "+l+" · unidade "+j+" · ativação "+fmt(f.ativacoes[l][j])+(camada?" · viés "+fmt(camada.b[j])+" · pesos ["+camada.w[j].filter((_,i)=>camada.ativa?.[j]?.[i]!==false).map(fmt).join(", ")+"]":" · entrada codificada")}
  function abrirSelecao(nome,tipo){
    parar();
    $("op").value=nome;$("tipo").value=tipo;
    $("resultado-final").hidden=true;ultimo=null;selecionado=[1,0];
    ultimaOperacao=nome;modelo(true);desenhar();
  }
  return {get ocupado(){return rodando||ocupado},atualizar,interromper,abrirSelecao};
}
