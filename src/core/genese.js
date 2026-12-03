import {prepararResposta,concluirResposta} from "../cognicao.js";
import {criarBarramento} from "./eventos.js";

export const LIMITE_ENTRADA=300;

export function criarGenese(){
  const eventos=criarBarramento();
  let sequencia=0;

  function iniciar(entrada,sinal){
    sinal?.throwIfAborted();
    if(typeof entrada!=="string"||!entrada.trim()||entrada.length>LIMITE_ENTRADA){
      throw Error("Escreva uma mensagem de até "+LIMITE_ENTRADA+" caracteres.");
    }
    const id=++sequencia,etapas=[];
    const executar=(modulo,acao)=>{
      sinal?.throwIfAborted();
      const inicio=performance.now();
      let resultado="erro";
      try{
        const dado=acao();
        resultado=dado?.tipo||(dado?"concluído":"sem resposta");
        return dado;
      }finally{
        etapas.push(eventos.publicar("modulo",{id,modulo,duracaoMs:performance.now()-inicio,resultado}));
      }
    };
    return {id,etapas,executar};
  }

  function responder(c,entrada,{sinal}={}){
    const ciclo=iniciar(entrada,sinal);
    const texto=entrada.trim();
    const resposta=prepararResposta(c,texto,ciclo);
    const resultado=ciclo.executar("registro de experiência",()=>concluirResposta(c,texto,resposta));
    eventos.publicar("resposta",{id:ciclo.id,resultado:resultado.tipo});
    return {...resultado,execucao:Object.freeze({versao:1,id:ciclo.id,etapas:Object.freeze(ciclo.etapas)})};
  }

  return {ouvir:eventos.ouvir,responder};
}
