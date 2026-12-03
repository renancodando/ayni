// Eventos contêm medições do ciclo, sem texto privado da conversa.
export function criarBarramento(){
  const eventos=new EventTarget();
  return {
    ouvir(tipo,ouvinte,opcoes){
      const handler=evento=>ouvinte(evento.detail);
      eventos.addEventListener(tipo,handler,opcoes);
      return ()=>eventos.removeEventListener(tipo,handler);
    },
    publicar(tipo,{id,modulo,duracaoMs,resultado}){
      const detail=Object.freeze({versao:1,tipo,id,modulo,duracaoMs,resultado});
      eventos.dispatchEvent(new CustomEvent(tipo,{detail}));
      return detail;
    }
  };
}
