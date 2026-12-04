import {restaurarMundosNeurais} from "./registro.js";

const $=id=>document.getElementById("mundo-neural-"+id);
const num=n=>n.toLocaleString("pt-BR",{maximumFractionDigits:3});

export function montarMundoNeural({obter,salvar,baixar}){
  let worker,timer;
  const status=t=>{$("status").textContent=t};
  function parar(motivo){
    clearTimeout(timer);worker?.terminate();worker=null;
    $("executar").disabled=false;$("cancelar").hidden=true;
    if(motivo)status(motivo);
  }
  function atualizar(){
    const item=obter().mundosNeurais?.[0];
    $("baixar").disabled=!item;
    $("resultados").replaceChildren();
    if(!item)return;
    const {resumo,perdaInicial,curva,melhorEpoca,transicoesTreino,resultados}=item.resultado;
    for(const texto of [
      "Treino em 12 mapas, validação em 4, teste em 8 mapas inéditos. "+num(transicoesTreino)+" transições de treino.",
      "Perda de validação "+num(perdaInicial)+" → "+num(curva[melhorEpoca-1].validacao)+".",
      "Próximo estado correto em "+resumo.estados+"/"+resumo.total+" transições. Baseline sem previsão de obstáculos: "+resumo.baseline+"/"+resumo.total+".",
      "Gestão de metas: "+resumo.planos+"/8 planos neurais verificados, "+resumo.heuristica+"/8 metas pela heurística local, "+resumo.aleatoria+"/8 pelo agente aleatório.",
    ]){
      const p=document.createElement("p");p.textContent=texto;$("resultados").append(p);
    }
    const d=document.createElement("details"),s=document.createElement("summary"),lista=document.createElement("ul");
    s.textContent="Métricas por mapa reservado";
    for(const a of resultados){
      const li=document.createElement("li"),r=a.previsao;
      li.textContent="Semente "+a.semente+" · "+a.lado+"×"+a.lado+" · estado "+r.estados+"/"+r.total+
        " · Brier "+num(r.brier)+" · erro de recompensa "+num(r.erroRecompensa)+" · "+
        (a.plano.confirmado?a.plano.passos+" passos verificados":"trajeto sem confirmação");
      lista.append(li);
    }
    d.append(s,lista);$("resultados").append(d);
  }

  $("form").onsubmit=e=>{
    e.preventDefault();
    if(worker)return;
    const c=obter();
    try{
      const atual=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
      worker=atual;
      $("executar").disabled=true;$("cancelar").hidden=false;
      status("Treinando a rede e verificando trajetos…");
      timer=setTimeout(()=>parar("Experimento interrompido após 15 segundos."),15_000);
      atual.onerror=()=>parar("Falha no Worker.");
      atual.onmessage=({data})=>{
        if(atual!==worker)return;
        if(data.erro||c!==obter()){parar(data.erro||"A memória foi substituída.");return}
        try{
          const reg={data:new Date().toISOString(),resultado:data.resultado};
          c.mundosNeurais=restaurarMundosNeurais([reg,...c.mundosNeurais||[]].slice(0,12));
          parar("Experimento neural concluído.");
          atualizar();salvar();
        }catch(err){parar(err.message)}
      };
      atual.postMessage({semente:$("seed").valueAsNumber,epocas:$("epocas").valueAsNumber});
    }catch(err){parar(err.message)}
  };
  $("cancelar").onclick=()=>parar("Treino interrompido.");
  $("baixar").onclick=()=>{
    const item=obter().mundosNeurais?.[0];
    if(item)baixar(JSON.stringify(item,null,2),"ayni-mundo-neural.json","application/json");
  };
  return {atualizar,get ocupado(){return !!worker},interromper:()=>{if(worker)parar("Treino interrompido.")}};
}
