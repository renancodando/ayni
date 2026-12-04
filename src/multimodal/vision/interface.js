const $=id=>document.getElementById("visao-"+id);

export function montarVisao({guardar}){
  let worker,timer,emCurso=false,candidato;
  const status=t=>{$("status").textContent=t};

  function cancelar(motivo){
    worker?.terminate();worker=null;
    clearTimeout(timer);emCurso=false;
    $("cancelar").hidden=true;$("guardar").disabled=true;candidato=null;
    if(motivo)status(motivo);
  }

  $("arquivo").onchange=e=>{
    const f=e.target.files[0];e.target.value="";
    if(!f)return;
    if(emCurso){status("Aguarde a análise anterior.");return}
    candidato=null;$("guardar").disabled=true;
    try{
      worker??=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
      const atual=worker;
      emCurso=true;
      $("cancelar").hidden=false;
      status("Analisando pixels com a rede própria…");
      timer=setTimeout(()=>cancelar("A rede visual excedeu 10 segundos."),10_000);
      worker.onerror=()=>cancelar("Falha no Worker da visão.");
      worker.onmessage=({data})=>{
        if(worker!==atual)return;
        clearTimeout(timer);emCurso=false;$("cancelar").hidden=true;
        if(data.erro){status(data.erro);return}
        const r=data.resultado;
        const nome=f.name.replace(/[\u0000-\u001f]/gu,"").slice(0,90);
        candidato={nome,classe:r.classe,id:r.id};
        $("guardar").disabled=false;
        status((r.incerto?"Predição incerta: ":"Forma prevista: ")+r.classe+". "+
          r.largura+"×"+r.altura+" px. Margem entre as duas primeiras classes: "+
          r.margem.toLocaleString("pt-BR",{maximumFractionDigits:2})+".");
      };
      worker.postMessage(f);
    }catch(err){cancelar(err.message)}
  };
  $("cancelar").onclick=()=>cancelar("Análise interrompida.");
  $("guardar").onclick=()=>{
    if(!candidato)return;
    const {nome,classe,id}=candidato;
    if(!confirm("Você confirma que a figura em "+nome+" é um "+classe+"?"))return;
    try{
      guardar("O que há na imagem "+nome+" "+id+"?","Forma confirmada pelo usuário: "+classe+". Sugestão inicial do AYNI-Vision.");
      status("Observação guardada como fato confirmado. Consulte pelo nome da imagem e pelo código "+id+".");
      $("guardar").disabled=true;candidato=null;
    }catch(e){status(e.message)}
  };
  return {get ocupado(){return emCurso},limpar:()=>cancelar("")};
}
