import {carregarModelo,carregarSemantica,removerArquivos} from "./catalogo.js";
import {carregarPonteiro} from "./ponteiro.js";
import {montarPrompt} from "./prompt.js";
import {gerar} from "./geracao.js";
import {deltaCompativel} from "./ajuste-local.js";

let ativo=null,tarefa=null,semantica=null,ponteiro=null;

async function modelo(perfil,sinal,enviar){
  if(ativo?.manifesto.profile===perfil)return ativo;
  ativo=null;
  ativo=await carregarModelo(perfil,{sinal,progresso:(bytes,total)=>enviar("progresso",{bytes,total})});
  return ativo;
}

self.onmessage=async ({data:m})=>{
  if(m?.tipo==="cancelar"){
    if(tarefa?.id===m.id)tarefa.controle.abort();
    return;
  }
  const enviar=(evento,campos)=>self.postMessage({id:m.id,evento,...campos});
  if(tarefa){enviar("erro",{mensagem:"O AYNI-LM está ocupado."});return}
  const controle=new AbortController(),sinal=controle.signal;
  tarefa={id:m.id,controle};
  try{
    if(m.tipo==="remover"){
      if(ativo?.manifesto.profile===m.perfil)ativo=null;
      if(m.perfil==="leve")semantica=null;
      enviar("ok",{removidos:await removerArquivos(m.perfil)});
    }else if(m.tipo==="analisar"){
      if(typeof m.entrada!=="string"||m.entrada.length>2400||!Array.isArray(m.registros)||!Array.isArray(m.relatos))throw Error("Consulta inválida.");
      semantica??=await carregarSemantica(sinal);
      const analise=semantica?.buscar(m.entrada,m.registros)||{intencao:null,memorias:[]};
      if(m.relatos.length){
        ponteiro??=await carregarPonteiro({sinal});
        analise.contexto=ponteiro.buscar(m.entrada,m.relatos);
      }
      sinal.throwIfAborted();
      enviar("ok",{analise});
    }else if(m.tipo==="carregar"||m.tipo==="gerar"){
      const {manifesto,tokenizador,inferencia}=await modelo(m.perfil,sinal,enviar);
      if(m.tipo==="carregar"){
        semantica??=await carregarSemantica(sinal);
        enviar("ok",{modelo:manifesto});
      }else{
        const {context}=inferencia.config,maxTokens=m.maxTokens;
        if(!Number.isInteger(maxTokens)||maxTokens<1||maxTokens>128||!m.contexto)throw Error("Limite de geração inválido.");
        const prompt=montarPrompt(tokenizador,m.contexto,context,maxTokens);
        const r=await gerar(inferencia,tokenizador,prompt.ids,{
          sinal,maxTokens,modo:m.modo,semente:m.semente,inspecionar:m.inspecionar===true,prefixo:m.contexto.prefixo||"",
          adaptar:m.contexto.adaptar===true,ajuste:deltaCompativel(m.contexto.ajuste,manifesto),
          trecho:texto=>enviar("trecho",{texto}),
        });
        enviar("ok",{modelo:manifesto,saida:{...r,omitidos:prompt.omitidos,turnos:prompt.turnos}});
      }
    }else throw Error("Operação do Worker desconhecida.");
  }catch(e){
    enviar(sinal.aborted?"cancelado":"erro",{mensagem:e.message});
  }finally{tarefa=null}
};
