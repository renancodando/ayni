const $=id=>document.getElementById("documentos-"+id);

export function montarDocumentos(){
  let worker,timer,emCurso=false;
  const status=texto=>{$("status").textContent=texto};

  function fechar(){
    worker?.terminate();
    worker=null;
    clearTimeout(timer);
    emCurso=false;
    $("arquivo").value="";
    $("lista").replaceChildren();
    $("resultados").replaceChildren();
    $("status").textContent="";
  }

  function resultados(itens){
    $("resultados").replaceChildren();
    if(!itens.length){status("Nenhum trecho encontrado.");return}
    for(const r of itens){
      const li=document.createElement("li"),fonte=document.createElement("strong"),trecho=document.createElement("blockquote");
      fonte.textContent=r.nome+" · linha "+r.linha;
      trecho.textContent=r.texto;
      li.append(fonte,trecho);
      $("resultados").append(li);
    }
    status(itens.length+" trechos encontrados.");
  }

  function enviar(dados){
    if(emCurso){status("Aguarde a operação atual.");return}
    emCurso=true;
    try{
      worker??=new Worker(new URL("./documentos-worker.js",import.meta.url),{type:"module"});
      const atual=worker;
      const falha=()=>{
        fechar();status("O Worker foi interrompido. Importe novamente os arquivos para consultar.");
      };
      timer=setTimeout(falha,10_000);
      worker.onerror=falha;
      worker.onmessage=({data})=>{
        if(atual!==worker)return;
        clearTimeout(timer);
        emCurso=false;
        if(data.erro){status(data.erro);return}
        if(data.resultados){resultados(data.resultados);return}
        if(data.lista){
          $("lista").replaceChildren();
          $("resultados").replaceChildren();
          for(const d of data.lista){
            const li=document.createElement("li"),texto=document.createElement("span"),b=document.createElement("button");
            texto.textContent=d.nome+" · "+d.bytes.toLocaleString("pt-BR")+" bytes";
            b.type="button";b.textContent="Remover";
            b.setAttribute("aria-label","Remover "+d.nome);
            b.onclick=()=>enviar({tipo:"remover",documento:d.id});
            li.append(texto,b);
            $("lista").append(li);
          }
          status(data.lista.length+" arquivos nesta sessão.");
        }
      };
      worker.postMessage(dados);
    }catch(e){fechar();status(e.message)}
  }

  $("arquivo").onchange=e=>{
    const arquivo=e.target.files[0];e.target.value="";
    if(!arquivo)return;
    enviar({tipo:"importar",arquivo});
  };
  $("busca").onsubmit=e=>{
    e.preventDefault();
    enviar({tipo:"buscar",consulta:$("consulta").value});
  };
  $("limpar").onclick=()=>{fechar();status("Documentos removidos desta sessão.")};
  return {fechar,get ocupado(){return emCurso}};
}
