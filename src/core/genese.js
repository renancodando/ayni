import {prepararResposta,concluirResposta} from "../cognicao.js";
import {usarHabilidade} from "../skills/registro.js";
import {verificarMatematica} from "../cognition/matematica.js";
import {criarBarramento} from "./eventos.js";
import {recuperarEvidencias} from "../language/atencao.js";
import {montarContexto} from "../language/contexto.js";
import {orcamentoResposta,validarPreferenciasNeurais} from "../language/ayni-lm/preferencias.js";
import {estrategiaNeural,respostaAceitavel} from "../language/ayni-lm/estrategia.js";

export const LIMITE_ENTRADA=2400;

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

  function finalizar(c,texto,ciclo,resposta){
    const resultado=ciclo.executar("registro de experiência",()=>concluirResposta(c,texto,resposta));
    eventos.publicar("resposta",{id:ciclo.id,resultado:resultado.tipo});
    return {...resultado,execucao:Object.freeze({versao:1,id:ciclo.id,etapas:Object.freeze(ciclo.etapas)})};
  }

  function preparar(c,texto,ciclo){
    const resposta=prepararResposta(c,texto,ciclo);
    const r=resposta.resultado;
    if(r.tipo==="desconhecido"&&/^(?:use|aplique|execute)\s/iu.test(texto)){
      const habilidade=ciclo.executar("biblioteca de habilidades",()=>usarHabilidade(c,texto));
      if(habilidade)resposta.resultado=habilidade;
    }
    if(["desconhecido","inferencia","memoria","contradicao"].includes(resposta.resultado.tipo)){
      const verificado=ciclo.executar("verificação matemática",()=>verificarMatematica(texto,r));
      if(verificado)resposta.resultado=verificado;
    }
    return resposta;
  }

  function responder(c,entrada,{sinal}={}){
    const ciclo=iniciar(entrada,sinal);
    const texto=entrada.trim();
    return finalizar(c,texto,ciclo,preparar(c,texto,ciclo));
  }

  async function responderHibrido(c,entrada,{motor,sinal,trecho}={}){
    const ciclo=iniciar(entrada,sinal);
    const texto=entrada.trim();
    const resposta=preparar(c,texto,ciclo);
    const r=resposta.resultado;
    const modelo=motor?.modelo;
    const protegido=r.nome||r.detalhes?.length&&r.nivel!=="Curiosidade contextual"||
      c.nucleo?.pendente||c.memoriaAvancada?.pendente||c.conversaNeural?.pendente||
      (c.linguagem?.pendente&&c.linguagem.pendente.tipo!=="pergunta");
    if(!modelo||r.tipo!=="desconhecido"||protegido){
      return finalizar(c,texto,ciclo,resposta);
    }

    const evidencias=ciclo.executar("atenção contextual",()=>recuperarEvidencias(c,texto));
    const contexto=montarContexto(c,texto,evidencias);
    const inicio=performance.now();
    let resultado="erro";
    let geracao;
    try{
      geracao=await motor.gerar(contexto,{sinal,trecho,breve:c.linguagem?.estilo==="breve"});
      sinal?.throwIfAborted();
      resultado=geracao.texto?"concluído":"sem resposta";
    }catch(e){
      if(sinal?.aborted)throw e;
      resposta.resultado={...r,falhaGeracao:true,detalhes:[...(r.detalhes||[]),"Falha na geração local: "+String(e.message).slice(0,300)]};
    }finally{
      ciclo.etapas.push(eventos.publicar("modulo",{
        id:ciclo.id,modulo:"geração local",duracaoMs:performance.now()-inicio,resultado,
      }));
    }

    if(geracao?.texto){
      if(c.linguagem?.pendente?.tipo==="pergunta")c.linguagem.pendente=null;
      const detalhes=["Geração experimental de "+modelo.id+". Afirmações sem verificação independente."];
      if(Number.isFinite(geracao.uso?.tokens))detalhes.push("Tokens gerados: "+geracao.uso.tokens);
      if(Number.isFinite(geracao.uso?.porSegundo))detalhes.push("Decodificação: "+geracao.uso.porSegundo.toFixed(1)+" tokens/s.");
      for(const e of evidencias){
        const s=e.sinais;
        detalhes.push(e.origem+" · "+e.titulo+" · lexical "+s.lexical.toFixed(2)+
          " · trigramas "+s.caracteres.toFixed(2)+" · recência "+s.recencia.toFixed(2)+
          " · origem "+s.prioridade+" · relevância "+s.pontuacao.toFixed(2));
      }
      resposta.resultado={tipo:"geracao",origem:"webllm-legado",texto:geracao.texto,nivel:"Modelo generativo local",detalhes};
    }
    return finalizar(c,texto,ciclo,resposta);
  }

  async function responderNeural(c,entrada,{motor,sinal,trecho,iniciarGeracao,semGeracao=false}={}){
    const ciclo=iniciar(entrada,sinal),texto=entrada.trim();
    const resposta=preparar(c,texto,ciclo),r=resposta.resultado;
    const perfil=validarPreferenciasNeurais(c.ayniLM);
    const estrategia=!semGeracao&&motor?estrategiaNeural(perfil,c,r):null;
    if(!estrategia)return finalizar(c,texto,ciclo,resposta);

    const inicio=performance.now();
    let resultado="sem resposta";
    const etapas=[];
    try{
      iniciarGeracao?.();
      const fontes=ciclo.executar("atenção contextual",()=>recuperarEvidencias(c,texto));
      if(perfil.perfil==="leve"&&motor.analisar){
        const registros=c.fatos.map((f,id)=>({id,texto:f.pergunta.slice(0,440)}));
        const {analise}=await motor.analisar(perfil.perfil,texto,registros,{sinal});
        sinal?.throwIfAborted();
        if(analise?.intencao){
          const i=analise.intencao;
          etapas.push("Encoder próprio · "+i.classe+" · cosseno "+i.score.toFixed(2)+
            " · margem "+i.margem.toFixed(2)+".");
        }
        for(const m of analise?.memorias||[]){
          const f=c.fatos[m.id];
          if(f)etapas.push("Associação semântica candidata · "+f.pergunta+" · cosseno "+m.score.toFixed(2)+".");
        }
      }
      const historico=(c.cognicao?.episodios||[]).filter(e=>!["desconhecido","proposta"].includes(e.tipo));
      // Somente evidências lexicais da memória ensinada entram no prompt. O encoder é inspecionável.
      const evidencias=fontes.filter(e=>e.origem==="memória ensinada").map(e=>e.titulo+" "+e.trecho);
      const contexto={entrada:texto,historico:historico.slice(0,5),evidencias};
      const {saida,modelo}=await motor.gerar(perfil.perfil,contexto,{
        ...orcamentoResposta(perfil,c.linguagem?.estilo),sinal,trecho,
      });
      sinal?.throwIfAborted();
      if(respostaAceitavel(saida.texto)){
        resultado="concluído";
        const detalhes=[
          modelo.label+" · pesos próprios · "+saida.uso.tokens+" tokens gerados.",
          "Contexto utilizado: "+saida.uso.promptTokens+" tokens em "+saida.turnos+" turnos anteriores.",
          "Inferência: "+saida.uso.porSegundo.toFixed(1)+" tokens/s; triagem por repetição e caracteres.",
          "O texto gerado permanece no histórico como hipótese linguística.",
          ...etapas,
        ];
        if(saida.omitidos)detalhes.push("Orçamento de contexto omitiu "+saida.omitidos+" tokens da entrada original.");
        for(const e of fontes.filter(e=>e.origem==="memória ensinada"))detalhes.push("Fonte local incluída: "+e.titulo);
        resposta.resultado={tipo:"geracao",origem:"ayni-lm",texto:saida.texto,nivel:modelo.label+" experimental",detalhes};
        if(c.linguagem?.pendente?.tipo==="pergunta")c.linguagem.pendente=null;
      }else{
        resposta.resultado={...r,detalhes:[...(r.detalhes||[]),"A geração foi descartada pelo filtro de qualidade.",...etapas]};
      }
    }catch(e){
      if(sinal?.aborted)throw e;
      resultado="erro";
      resposta.resultado={...r,falhaGeracao:true,detalhes:[...(r.detalhes||[]),"AYNI-LM indisponível: "+String(e.message).slice(0,200)]};
    }finally{
      ciclo.etapas.push(eventos.publicar("modulo",{
        id:ciclo.id,modulo:"AYNI-LM",duracaoMs:performance.now()-inicio,resultado,
      }));
    }
    return finalizar(c,texto,ciclo,resposta);
  }

  return {ouvir:eventos.ouvir,responder,responderHibrido,responderNeural};
}
