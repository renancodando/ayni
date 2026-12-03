import {restaurarConsolidacao} from "./revisar.js";

const $=id=>document.getElementById("consolidacao-"+id);
const espera=30_000;
const intervalo=300_000;

export function montarConsolidacao({obter,salvar,ocupado}){
  let worker,timer,limite,nonce=0,ultimaTentativa=0;
  const estado=()=>obter().consolidacao??=restaurarConsolidacao();
  const status=texto=>{$("estado").textContent=texto};

  function atualizar(){
    const d=estado();
    $("auto").checked=d.automatica;
    $("executar").disabled=!!worker;
    $("cancelar").hidden=!worker;
    $("lista").replaceChildren();
    for(const r of d.historico){
      const li=document.createElement("li");
      const num=n=>n?.toLocaleString("pt-BR",{maximumFractionDigits:4})??"—";
      const replay=r.replay?
        " · replay "+r.replay.estado+" em "+r.replay.exemplos+" exemplos, com "+r.replay.reservados+
        " reservados. Perda de validação "+num(r.replay.validacao.antes)+" → "+num(r.replay.validacao.depois)+".":
        " · sem conjunto suficiente para replay com reserva.";
      li.textContent=new Date(r.data).toLocaleString("pt-BR")+" · "+r.origem+" · "+num(r.duracaoMs)+" ms · "+
        r.fatos+" fatos · "+r.relacoes+" relações · "+r.repetidas+" repetições · "+r.contradicoes+
        " pares contraditórios"+replay;
      $("lista").append(li);
    }
  }

  function agendar(){
    clearTimeout(timer);
    if(!obter().consolidacao?.automatica||document.hidden)return;
    const desde=Date.now()-ultimaTentativa;
    timer=setTimeout(()=>{
      if(worker||ocupado()){agendar();return}
      executar("ociosidade");
    },Math.max(espera,intervalo-desde));
  }

  function interromper(motivo){
    clearTimeout(limite);
    if(!worker)return;
    nonce++;
    worker.terminate();
    worker=null;
    if(motivo)status(motivo);
    atualizar();
  }

  function executar(origem){
    if(worker||ocupado()||document.hidden){status("Aguarde a tarefa atual para iniciar a consolidação.");return}
    clearTimeout(timer);
    ultimaTentativa=Date.now();
    const c=obter(),id=++nonce;
    try{
      worker=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
      status("Revisando a memória e avaliando replay…");
      atualizar();
      limite=setTimeout(()=>{
        interromper("Consolidação interrompida pelo limite de 10 segundos.");agendar();
      },10_000);
      worker.onerror=()=>{interromper("O Worker da consolidação apresentou uma falha.");agendar()};
      worker.onmessage=({data})=>{
        if(id!==nonce||!worker)return;
        interromper();
        if(c!==obter()||data.erro){status(data.erro||"A memória foi substituída.");agendar();return}
        try{
          const historico=[{...data.relatorio,data:new Date().toISOString(),origem},...estado().historico].slice(0,20);
          c.consolidacao=restaurarConsolidacao({...estado(),historico});
          status("Revisão registrada. Os pesos avaliados foram mantidos apenas no experimento.");
          atualizar();
          salvar();
        }catch(e){status(e.message)}
        agendar();
      };
      worker.postMessage({fatos:c.fatos,relacoes:c.cognicao?.relacoes||[],dialogo:c.conversaNeural});
    }catch(e){interromper();status(e.message);agendar()}
  }

  function atividade(){
    if(worker)interromper("Consolidação interrompida pela interação.");
    agendar();
  }
  document.addEventListener("visibilitychange",atividade);
  document.addEventListener("keydown",e=>{if(!e.target.closest?.("#consolidacao"))atividade()},true);
  document.addEventListener("pointerdown",e=>{if(!e.target.closest?.("#consolidacao"))atividade()},true);
  $("auto").onchange=()=>{
    estado().automatica=$("auto").checked;
    if(!estado().automatica)interromper("Consolidação automática pausada.");
    agendar();
    salvar();
  };
  $("executar").onclick=()=>executar("manual");
  $("cancelar").onclick=()=>{interromper("Consolidação interrompida.");agendar()};
  return {atualizar,atividade,interromper:()=>{clearTimeout(timer);interromper()},iniciar:agendar};
}
