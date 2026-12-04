import {ensaioSTDP} from "./stdp.js";

const $=id=>document.getElementById("stdp-"+id);
export function montarSTDP(){
  $("form").onsubmit=e=>{
    e.preventDefault();
    try{
      const pares=$("pares").valueAsNumber,intervalo=$("intervalo").valueAsNumber;
      const amostras=[
        ["Pré antes de pós",ensaioSTDP({pares,intervalo})],
        ["Pós antes de pré",ensaioSTDP({ordem:"pos-pre",pares,intervalo})],
        ["Controle sem ajuste",ensaioSTDP({pares,intervalo,plasticidade:false})],
      ];
      const t=$("resultados");t.replaceChildren();
      const f=n=>n.toLocaleString("pt-BR",{maximumFractionDigits:4});
      for(const [nome,r] of amostras){
        const tr=document.createElement("tr");
        for(const [i,txt] of [nome,f(r.inicioPeso),f(r.peso),String(r.disparos)].entries()){
          const td=document.createElement(i===0?"th":"td");
          if(i===0)td.scope="row";
          td.textContent=txt;tr.append(td);
        }
        t.append(tr);
      }
      const trilha=$("trilha");trilha.replaceChildren();
      for(const e of amostras[0][1].trilha){
        const li=document.createElement("li");
        li.textContent="Passo "+e.passo+" · Pré "+e.pre+" · Pós "+e.pos+" · Potencial "+f(e.potencial)+
          " · Refratário "+e.refratario+" · Δw "+f(e.delta);
        trilha.append(li);
      }
      $("estado").textContent="Ensaio concluído. O estímulo externo marca a janela para medir a regra de atualização.";
    }catch(err){$("estado").textContent=err.message}
  };
}
