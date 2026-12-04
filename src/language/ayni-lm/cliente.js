export function criarClienteNeural(){
  let worker,job,id=0,modelo=null;

  function fechar(erro=new DOMException("Operação interrompida.","AbortError")){
    worker?.terminate();
    worker=null;
    modelo=null;
    job?.terminar(erro);
  }

  function executar(tipo,campos,{sinal,progresso,trecho}={}){
    if(job)return Promise.reject(Error("Outro trabalho neural está ativo."));
    if(sinal?.aborted)return Promise.reject(sinal.reason);
    const atual=++id;
    return new Promise((resolve,reject)=>{
      let forcado;
      const timer=setTimeout(()=>fechar(Error("O AYNI-LM excedeu 35 segundos.")),35_000);
      const abortar=()=>{
        worker?.postMessage({tipo:"cancelar",id:atual});
        forcado=setTimeout(()=>fechar(sinal.reason),1_000);
      };
      job={terminar(erro,dados){
        clearTimeout(timer);
        clearTimeout(forcado);
        sinal?.removeEventListener("abort",abortar);
        job=null;
        if(erro)reject(erro);else resolve(dados);
      }};
      try{
        worker??=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
        worker.onerror=()=>fechar(Error("Falha no Worker do AYNI-LM."));
        worker.onmessageerror=()=>fechar(Error("Erro ao ler evento do AYNI-LM."));
        worker.onmessage=({data:m})=>{
          if(m?.id!==atual||!job)return;
          if(m.evento==="progresso"&&!sinal?.aborted)progresso?.(m.bytes,m.total);
          else if(m.evento==="trecho"&&!sinal?.aborted)trecho?.(m.texto);
          else if(m.evento==="ok"||m.evento==="erro"||m.evento==="cancelado"){
            if(m.modelo)modelo=m.modelo;
            if(tipo==="remover"&&modelo?.profile===campos.perfil)modelo=null;
            const erro=sinal?.aborted?sinal.reason:m.evento==="ok"?null:Error(m.mensagem);
            job.terminar(erro,m);
          }
        };
        sinal?.addEventListener("abort",abortar,{once:true});
        worker.postMessage({id:atual,tipo,...campos});
      }catch(e){fechar(e)}
    });
  }

  return {
    get modelo(){return modelo},
    get ocupado(){return !!job},
    fechar,
    carregar:(perfil,opcoes)=>executar("carregar",{perfil},opcoes),
    remover:perfil=>executar("remover",{perfil}),
    analisar:(perfil,entrada,registros,{relatos=[],...opcoes}={})=>executar("analisar",{perfil,entrada,registros,relatos},opcoes),
    gerar:(perfil,contexto,{maxTokens=48,modo={},semente=1729,inspecionar=false,...opcoes}={})=>
      executar("gerar",{perfil,contexto,maxTokens,modo,semente,inspecionar},opcoes),
  };
}
