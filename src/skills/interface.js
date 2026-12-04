import {nomeHabilidade,salvarHabilidade} from "./registro.js";
import {descreverHabilidade,executarHabilidade,lerExemplos,listarNumeros} from "./sintese.js";

const $=id=>document.getElementById("skill-"+id);

export function montarHabilidades({obter,salvar}){
  let worker,timer;
  const status=texto=>{$("estado").textContent=texto};
  function parar(){
    worker?.terminate();
    clearTimeout(timer);
    worker=null;
    $("sintetizar").disabled=false;
    $("cancelar").hidden=true;
  }

  function atualizar(){
    const lista=obter().habilidades||[];
    const anterior=$("lista").value,base=$("base"),selecionada=base.value;
    const vazia=document.createElement("option");vazia.value="";vazia.textContent="Buscar uma fórmula";
    base.replaceChildren(vazia);
    $("lista").replaceChildren();
    for(const [i,e] of lista.entries()){
      const opcao=document.createElement("option");
      opcao.value=i;
      opcao.textContent=e.nome+" · v"+e.versao;
      $("lista").append(opcao);
      const b=opcao.cloneNode(true);b.value=e.id+"|"+e.versao;base.append(b);
    }
    if([...base.options].some(b=>b.value===selecionada))base.value=selecionada;
    if(anterior&&lista[Number(anterior)])$("lista").value=anterior;
    const ativa=lista[Number($("lista").value)];
    $("procedimento").textContent=ativa?descreverHabilidade(ativa.procedimento):"Nenhuma habilidade sintetizada.";
    $("executar").disabled=!ativa;
  }

  $("sintese").onsubmit=e=>{
    e.preventDefault();
    if(worker)return;
    try{
      const origem=obter(),nome=nomeHabilidade($("nome").value);
      const exemplos=Object.fromEntries(["treino","validacao","teste"].map(chave=>[chave,lerExemplos($(chave).value)]));
      worker=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
      const tarefa=worker;
      $("sintetizar").disabled=true;
      $("cancelar").hidden=false;
      status("Buscando procedimentos e avaliando exemplos…");
      timer=setTimeout(()=>{parar();status("A síntese excedeu 15 segundos.")},15_000);
      worker.onerror=()=>{parar();status("Falha no Worker de síntese.")};
      worker.onmessage=({data})=>{
        if(worker!==tarefa)return;
        parar();
        if(origem!==obter()||data.erro){status(data.erro||"A memória foi substituída.");return}
        const r=data.resultado;
        if(r.estado!=="aprovado"){
          status(r.estado==="reprovado no teste"?
            "O candidato acertou "+r.metricas.teste.acertos+" de "+r.metricas.teste.total+" no teste final. Nenhuma habilidade salva.":
            "Nenhum procedimento passou treino e validação entre "+r.avaliados+" candidatos.");
          return;
        }
        try{
          const nova=salvarHabilidade(origem,nome,exemplos,r);
          atualizar();
          $("lista").value="0";
          $("procedimento").textContent=descreverHabilidade(nova.procedimento);
          status(nova.nome+" v"+nova.versao+" aprovada em "+r.metricas.teste.total+" exemplos de teste final.");
          salvar();
        }catch(err){status(err.message)}
      };
      const base=origem.habilidades?.find(e=>e.id+"|"+e.versao===$("base").value);
      worker.postMessage({exemplos,base});
    }catch(e){parar();status(e.message)}
  };
  $("cancelar").onclick=()=>{parar();status("Síntese interrompida.")};
  $("lista").onchange=atualizar;
  $("aplicar").onsubmit=e=>{
    e.preventDefault();
    const item=obter().habilidades?.[Number($("lista").value)];
    if(!item)return;
    try{
      const valor=executarHabilidade(item.procedimento,listarNumeros($("entrada").value));
      $("saida").textContent=valor.toLocaleString("pt-BR",{maximumSignificantDigits:12});
    }catch(err){$("saida").textContent=err.message}
  };
  return {get ocupado(){return !!worker},atualizar,interromper:()=>{if(worker){parar();status("Síntese interrompida.")}}};
}
