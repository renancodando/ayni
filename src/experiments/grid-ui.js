import {grade,largura,meta,inicio} from "../world/gridworld.js";
import {validarRegistroGrid,gridCsv} from "./grid-registro.js";

const $=id=>document.getElementById("grid-"+id);
const num=n=>n.toLocaleString("pt-BR",{maximumFractionDigits:2});

export function montarGrade({obter,salvar,baixar}){
  let worker,timer,indice=0;

  function parar(texto){
    worker?.terminate();
    worker=null;
    clearTimeout(timer);
    $("executar").disabled=false;
    $("cancelar").hidden=true;
    if(texto)$("estado").textContent=texto;
  }

  function desenhar(item){
    const plano=item?.resultado.planos;
    const caminho=new Set(plano?.verificado?plano.aprendido.passos.map(p=>p.para):[]);
    const corpo=document.createElement("tbody");
    for(const [y,linha] of grade.entries()){
      const tr=document.createElement("tr");
      for(const [x,local] of Array.from(linha).entries()){
        const td=document.createElement("td"),pos=y*largura+x;
        const nome=pos===inicio?"Partida":pos===meta?"Meta":local==="#"?"Obstáculo":caminho.has(pos)?"Trajeto verificado":"Livre";
        td.dataset.tipo=nome;
        td.textContent={Partida:"I",Meta:"M",Obstáculo:"■","Trajeto verificado":"●",Livre:"·"}[nome];
        td.setAttribute("aria-label",nome);
        tr.append(td);
      }
      corpo.append(tr);
    }
    $("mapa").tBodies[0]?.remove();
    $("mapa").append(corpo);
  }

  function atualizar(){
    const dados=obter().gridWorld||[];
    const item=dados[indice];
    $("historico").replaceChildren();
    for(const [i,e] of dados.entries()){
      const opcao=document.createElement("option");
      opcao.value=i;
      opcao.textContent=new Date(e.data).toLocaleString("pt-BR")+" · semente "+e.resultado.configuracao.semente;
      $("historico").append(opcao);
    }
    $("historico").disabled=!dados.length;
    $("historico").value=indice;
    for(const id of ["json","csv","reproduzir"])$(id).disabled=!item;
    $("resultado").replaceChildren();
    desenhar(item);
    if(!item)return;
    const {avaliacao,previsao,planos,configuracao,treino}=item.resultado;
    const linhas=[
      ["Política","Sucessos","Recompensa média","Passos médios"],
      ["Aleatória",avaliacao.aleatoria.sucessos+"/100",num(avaliacao.aleatoria.recompensaMedia),num(avaliacao.aleatoria.passosMedios)],
      ["Q-learning",avaliacao.treinada.sucessos+"/100",num(avaliacao.treinada.recompensaMedia),num(avaliacao.treinada.passosMedios)],
    ];
    const tabela=document.createElement("table"),cab=document.createElement("thead"),corpo=document.createElement("tbody");
    for(const [i,linha] of linhas.entries()){
      const tr=document.createElement("tr");
      for(const texto of linha){
        const celula=document.createElement(i===0?"th":"td");celula.textContent=texto;tr.append(celula);
      }
      (i===0?cab:corpo).append(tr);
    }
    tabela.append(cab,corpo);
    $("resultado").append(tabela);
    for(const texto of [
      configuracao.episodios+" episódios de treino, "+treino.transicoes+" transições observadas · "+num(item.duracaoMs)+" ms no Worker.",
      "Previsão: "+previsao.acertos+"/"+previsao.avaliadas+" transições corretas; "+previsao.cobertas+" observadas no treino.",
      planos.verificado?"Plano aprendido verificado em "+planos.aprendido.custo+" passos. Ótimo com o mapa: "+planos.mapa.custo+" passos.":
        "O modelo de transições ainda não encontrou um plano verificável. Ótimo com o mapa: "+planos.mapa.custo+" passos.",
    ]){
      const p=document.createElement("p");p.textContent=texto;$("resultado").append(p);
    }
  }

  $("form").onsubmit=e=>{
    e.preventDefault();
    if(worker)return;
    const origem=obter();
    try{
      worker=new Worker(new URL("../world/worker.js",import.meta.url),{type:"module"});
      const tarefa=worker;
      $("estado").textContent="Treinando e avaliando políticas…";
      $("executar").disabled=true;
      $("cancelar").hidden=false;
      timer=setTimeout(()=>parar("O experimento excedeu o limite de 15 segundos."),15_000);
      worker.onerror=()=>parar("Falha ao iniciar o Worker da simulação.");
      worker.onmessage=({data})=>{
        if(tarefa!==worker)return;
        if(data.erro||obter()!==origem){parar(data.erro||"A memória foi substituída.");return}
        try{
          const item=validarRegistroGrid({data:new Date().toISOString(),...data});
          origem.gridWorld=[item,...origem.gridWorld||[]].slice(0,20);
          indice=0;
          parar("Experimento concluído.");
          atualizar();
          salvar();
        }catch(e){parar(e.message)}
      };
      worker.postMessage({semente:$("semente").valueAsNumber,episodios:$("episodios").valueAsNumber});
    }catch(e){parar(e.message)}
  };
  $("cancelar").onclick=()=>parar("Experimento interrompido.");
  $("historico").onchange=()=>{indice=Number($("historico").value);atualizar()};
  $("reproduzir").onclick=()=>{
    const c=obter().gridWorld?.[indice]?.resultado.configuracao;
    if(!c)return;
    $("semente").value=c.semente;
    $("episodios").value=c.episodios;
    $("form").requestSubmit();
  };
  $("json").onclick=()=>{
    const item=obter().gridWorld?.[indice];
    if(item)baixar(JSON.stringify(item,null,2),"ayni-gridworld.json","application/json");
  };
  $("csv").onclick=()=>{
    const item=obter().gridWorld?.[indice];
    if(item)baixar(gridCsv(item),"ayni-gridworld.csv","text/csv");
  };
  return {get ocupado(){return !!worker},atualizar,interromper:()=>{if(worker)parar("Experimento interrompido.");indice=0}};
}
