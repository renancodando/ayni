import {podeReverterSono,promoverSono,reverterSono} from "./promocao.js";
import {restaurarConsolidacao} from "./revisar.js";
import {restaurarAjusteLocal} from "../../language/ayni-lm/ajuste-local.js";

const $=id=>document.getElementById("consolidacao-"+id);
const espera=30_000;
const intervalo=300_000;

export function montarConsolidacao({obter,salvar,ocupado}){
  let worker,timer,limite,nonce=0,ultimaTentativa=0;
  const estado=()=>obter().consolidacao??=restaurarConsolidacao();
  const ajuste=()=>obter().ajusteNeural??=restaurarAjusteLocal();
  const status=texto=>{$("estado").textContent=texto};

  function atualizar(){
    const d=estado();
    $("auto").checked=d.automatica;
    $("promover").checked=d.promover;
    $("reverter").disabled=!!worker||!podeReverterSono(obter());
    const a=ajuste(),u=a.ultimo;
    $("ayni").checked=a.autorizado;
    $("ayni-reverter").disabled=!!worker||!a.ativo||u?.estado==="revertido";
    if(u){
      const num=n=>n.toLocaleString("pt-BR",{maximumFractionDigits:3});
      $("ayni-resultado").textContent="Ajuste "+u.perfil+" · "+u.estado+" · "+u.alterados+" coeficientes modificados · "+
        "validação "+u.validacao.map(num).join(" → ")+" · retenção "+u.retencao.map(num).join(" → ")+" nats.";
    }else $("ayni-resultado").textContent="O ajuste precisa de exemplos de treino e de validação. O navegador pode baixar os pesos do perfil selecionado.";
    $("executar").disabled=!!worker;
    $("cancelar").hidden=!worker;
    $("lista").replaceChildren();
    for(const r of d.historico){
      const li=document.createElement("li");
      const num=n=>n?.toLocaleString("pt-BR",{maximumFractionDigits:4})??"—";
      const replay=r.replay?
        " · replay "+r.replay.estado+" em "+r.replay.exemplos+" exemplos, com "+r.replay.reservados+
        " reservados. Perda de validação "+num(r.replay.validacao.antes)+" → "+num(r.replay.validacao.depois)+
        (r.replay.retencao?" · retenção "+num(r.replay.retencao.antes)+" → "+num(r.replay.retencao.depois):"")+".":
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
    const perfil=c.ayniLM?.perfil||"leve",d=c.conversaNeural,a=ajuste();
    const novoAjuste=a.autorizado&&d?.treino?.length>=2&&d.validacao?.length>=2&&
      (a.ultimo?.revisao!==d.revisao||a.ultimo?.perfil!==perfil);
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
        if(data.fase){
          const fases={revisao:"Revisando a memória…",replay:"Reunindo pares de replay…",
            aprendizado:"Treinando uma cópia da GRU…",retencao:"Medindo validação e retenção…",
            ajuste:"Treinando e avaliando coeficientes de saída do AYNI-LM…"};
          status(fases[data.fase]||"Avaliando…");
          return;
        }
        interromper();
        if(c!==obter()||data.erro){status(data.erro||"A memória foi substituída.");agendar();return}
        try{
          let promovido=false,observacao="";
          if(data.candidato){
            try{
              promoverSono(c,data.candidato);
              promovido=true;
              data.relatorio.replay.estado="promovido";
            }catch(e){
              data.relatorio.replay.estado="rejeitado";
              observacao=" "+e.message;
            }
          }
          if(data.ajuste&&ajuste().autorizado&&data.ajuste.medidas.revisao===c.conversaNeural?.revisao&&
              data.ajuste.medidas.perfil===(c.ayniLM?.perfil||"leve")){
            const anterior=ajuste(),{delta,medidas}=data.ajuste;
            c.ajusteNeural=restaurarAjusteLocal({...anterior,ultimo:medidas,...(delta?{ativo:delta,anterior:anterior.ativo}:{})});
            promovido||=!!delta;
          }
          if(data.erroAjuste)observacao+=" Ajuste do AYNI-LM: "+data.erroAjuste;
          const historico=[{...data.relatorio,data:new Date().toISOString(),origem},...estado().historico].slice(0,20);
          c.consolidacao=restaurarConsolidacao({...estado(),historico});
          status((promovido?"Revisão registrada. Candidato aprovado e promovido com checkpoint.":"Revisão registrada.")+observacao);
          atualizar();
          salvar({checkpoint:promovido});
        }catch(e){status(e.message)}
        agendar();
      };
      worker.postMessage({fatos:c.fatos,relacoes:c.cognicao?.relacoes||[],dialogo:d,promover:estado().promover,
        ajuste:novoAjuste?{perfil,ativo:a.ativo}:null});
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
  $("promover").onchange=()=>{
    estado().promover=$("promover").checked;
    if(worker)interromper("Consolidação pausada para aplicar a configuração.");
    agendar();
    salvar();
  };
  $("ayni").onchange=()=>{
    ajuste().autorizado=$("ayni").checked;
    if(worker)interromper("Consolidação pausada para aplicar a autorização.");
    agendar();salvar();
  };
  $("ayni-reverter").onclick=()=>{
    const a=ajuste();
    if(!a.ativo||a.ultimo?.estado==="revertido")return;
    a.ativo=a.anterior;a.anterior=null;
    a.ultimo={...a.ultimo,estado:"revertido"};
    salvar({checkpoint:true});
  };
  $("reverter").onclick=()=>{
    if(!podeReverterSono(obter())||!confirm("Restaurar os pesos da GRU anteriores à consolidação?"))return;
    if(reverterSono(obter())){
      status("Pesos anteriores da GRU restaurados.");
      atualizar();salvar({checkpoint:true});
    }
  };
  $("executar").onclick=()=>executar("manual");
  $("cancelar").onclick=()=>{interromper("Consolidação interrompida.");agendar()};
  return {atualizar,atividade,interromper:()=>{clearTimeout(timer);interromper()},iniciar:agendar};
}
