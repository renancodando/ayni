export function criarModeloLocal(){
  let worker,job,contador=0,modelo=null;

  function fechar(motivo=new DOMException("Operação interrompida.","AbortError")){
    worker?.terminate();
    worker=null;
    modelo=null;
    job?.terminar(motivo);
  }

  function iniciar(tipo,campos,{sinal,atualizar,limiteMs}){
    if(job)return Promise.reject(Error("O motor local já está em uso."));
    if(sinal?.aborted)return Promise.reject(sinal.reason);
    return new Promise((resolve,reject)=>{
      const id=++contador;
      const abortar=()=>fechar(sinal.reason);
      const timer=setTimeout(()=>fechar(Error("O motor local excedeu o tempo limite.")),limiteMs);
      job={
        terminar(erro,dados){
          clearTimeout(timer);
          sinal?.removeEventListener("abort",abortar);
          job=null;
          if(erro)reject(erro);
          else resolve(dados);
        },
      };
      sinal?.addEventListener("abort",abortar,{once:true});
      try{
        worker??=new Worker(new URL("./modelo-worker.js",import.meta.url),{type:"module"});
        worker.onerror=()=>fechar(Error("Falha no Worker do modelo local. Confira se está usando a versão compilada."));
        worker.onmessageerror=()=>fechar(Error("Comunicação com o modelo local interrompida."));
        worker.onmessage=({data})=>{
          if(data?.id!==id||!job)return;
          if(data.evento==="erro")fechar(Error(data.mensagem));
          else if(data.evento==="concluido")job.terminar(null,data);
          else if(["trecho","progresso"].includes(data.evento))atualizar?.(data);
        };
        worker.postMessage({id,tipo,...campos});
      }catch(e){fechar(e)}
    });
  }

  return {
    get modelo(){return modelo},
    get ocupado(){return !!job},
    fechar,
    async carregar(m,{sinal,atualizar}={}){
      if(job)throw Error("O motor local já está em uso.");
      modelo=null;
      await iniciar("carregar",{modelo:m.id},{sinal,atualizar,limiteMs:900_000});
      modelo=m;
    },
    async remover(m){
      if(job)throw Error("O motor local já está em uso.");
      modelo=null;
      await iniciar("remover",{modelo:m.id},{limiteMs:30_000});
    },
    async gerar(mensagens,{sinal,breve,trecho,decodificacao}={}){
      let texto="";
      const r=await iniciar("gerar",{mensagens,breve,decodificacao},{
        sinal,limiteMs:90_000,
        atualizar:e=>{
          const parte=typeof e.texto==="string"?e.texto.slice(0,2000-texto.length):"";
          texto+=parte;
          if(parte)trecho?.(texto);
        },
      });
      return {texto:texto.trim(),uso:r.uso};
    },
  };
}
