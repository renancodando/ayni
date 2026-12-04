import {avaliarHipoteseMundo,novoPlanoMundo,registrarEnsaio} from "./investigacao.js";

const $=id=>document.getElementById("investigar-mundo-"+id);
const num=n=>(n*100).toLocaleString("pt-BR",{maximumFractionDigits:2});

export function montarInvestigacaoMundo({obter,salvar,ocupado}){
  let worker,timer;
  const status=t=>{$("estado").textContent=t};
  const encerrado=p=>!p||p.estado==="concluido"||p.estado==="cancelado";

  function atualizar(){
    const plano=obter().investigacaoMundo,ativo=plano?.estado==="executando";
    $("pausar").disabled=!worker;
    $("retomar").disabled=ativo||encerrado(plano);
    $("cancelar").disabled=encerrado(plano);
    $("criar").disabled=!!worker||!encerrado(plano);
    $("progresso").value=plano?.resultados.length||0;
    $("lista").replaceChildren();
    for(const [i,s] of (plano?.ordem||[]).entries()){
      const li=document.createElement("li"),r=plano.resultados[i];
      li.textContent="Semente "+s+" · "+(r?r.estados+"/"+r.total+" previsões de estado corretas":"pendente");
      $("lista").append(li);
    }
    const a=avaliarHipoteseMundo(plano);
    $("conclusao").textContent=a?
      (a.passou?"A hipótese foi sustentada nas três sementes. ":"A hipótese não foi sustentada em todos os ensaios. ")+
      "Ganho médio de "+num(a.media)+" pontos percentuais (desvio "+num(a.desvio)+"). "+
      a.sucesso+"/24 trajetos verificados nos mesmos oito mapas reservados.":"";
  }

  function parar(motivo,estado="pausado"){
    worker?.terminate();worker=null;clearTimeout(timer);
    const p=obter().investigacaoMundo;
    if(!encerrado(p)){
      p.estado=estado;
      status(motivo);
      salvar();
    }
    atualizar();
  }

  function rodar(){
    const c=obter(),p=c.investigacaoMundo;
    if(p?.estado!=="executando"||worker)return;
    try{
      const atual=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
      worker=atual;
      timer=setTimeout(()=>parar("A investigação atingiu o limite de 15 s por ensaio.","falha"),15_000);
      atual.onerror=()=>parar("Falha no Worker da investigação.","falha");
      atual.onmessage=({data})=>{
        if(atual!==worker)return;
        atual.terminate();worker=null;clearTimeout(timer);
        if(c!==obter())return;
        try{
          if(data.erro)throw Error(data.erro);
          c.investigacaoMundo=registrarEnsaio(p,data.resultado);
          status(c.investigacaoMundo.estado==="concluido"?"Investigação concluída.":"Ensaio registrado.");
          salvar();
          if(c.investigacaoMundo.estado==="executando")rodar();else atualizar();
        }catch(e){parar(e.message,"falha")}
      };
      atual.postMessage({semente:p.ordem[p.resultados.length],epocas:12});
      atualizar();
    }catch(e){parar(e.message,"falha")}
  }

  function iniciar(){
    const p=obter().investigacaoMundo;
    if(encerrado(p)||worker||ocupado())return;
    p.estado="executando";
    status("Avaliando três inicializações no simulador…");
    salvar();
    rodar();
  }

  $("form").onsubmit=e=>{
    e.preventDefault();
    if(worker||!encerrado(obter().investigacaoMundo)||ocupado())return;
    try{
      obter().investigacaoMundo=novoPlanoMundo($("semente").valueAsNumber);
      iniciar();
    }catch(err){status(err.message)}
  };
  $("pausar").onclick=()=>parar("Pausado. Os ensaios concluídos foram guardados.");
  $("retomar").onclick=iniciar;
  $("cancelar").onclick=()=>parar("Investigação cancelada. Os ensaios concluídos foram guardados.","cancelado");
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&worker)parar("Pausado porque a página ficou oculta.")});
  return {atualizar,get ocupado(){return !!worker},interromper:()=>{if(worker)parar("Pausado para priorizar a interação.")}};
}
