import {prepararResposta,concluirResposta} from "../cognicao.js";
import {usarHabilidade} from "../skills/registro.js";
import {verificarMatematica} from "../cognition/matematica.js";
import {vincularRelatos} from "../cognition/vinculos.js";
import {criarBarramento} from "./eventos.js";
import {recuperarEvidencias} from "../language/atencao.js";
import {montarContexto} from "../language/contexto.js";
import {orcamentoResposta,validarPreferenciasNeurais} from "../language/ayni-lm/preferencias.js";
import {contextoCriativo,criticarResposta,estrategiaNeural,responderRelato} from "../language/ayni-lm/estrategia.js";
import {normalizarTrecho} from "../language/ayni-lm/ponteiro.js";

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
    const resposta=preparar(c,texto,ciclo);
    const v=vinculoRecente(c,texto,resposta,ciclo);
    if(v)registrarVinculo(c,resposta,v);
    return finalizar(c,texto,ciclo,resposta);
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

  function janelaRecente(c){
    return (c.cognicao?.episodios||[]).slice(0,20).map(e=>e.pergunta).reverse();
  }

  function vinculoRecente(c,texto,resposta,ciclo,relatos=janelaRecente(c)){
    if(resposta.resultado.tipo!=="desconhecido"||!relatos.length)return null;
    return ciclo.executar("vínculo de entidades",()=>vincularRelatos(texto,relatos,relatos.at(-1)));
  }

  function registrarVinculo(c,resposta,vinculo,ponteiro){
    const conferido=ponteiro?.trecho&&ponteiro.trecho.turno===vinculo.turno&&
      normalizarTrecho(ponteiro.trecho.texto)===normalizarTrecho(vinculo.valor);
    resposta.resultado={tipo:"contexto",origem:"vinculo-contextual",texto:vinculo.valor,
      nivel:"Relato do usuário · vínculo contextual",detalhes:["Trecho da conversa: «"+vinculo.trecho+"».",
        "Relação identificada: "+vinculo.tipo+(vinculo.sujeito?" · "+vinculo.sujeito:"")+".",
        ...(conferido?["O ponteiro neural local selecionou o mesmo trecho."]:[])]};
    if(c.linguagem?.pendente?.tipo==="pergunta")c.linguagem.pendente=null;
  }

  async function responderNeural(c,entrada,{motor,sinal,trecho,iniciarGeracao,semGeracao=false}={}){
    const ciclo=iniciar(entrada,sinal),texto=entrada.trim();
    const resposta=preparar(c,texto,ciclo),r=resposta.resultado;
    const relatos=janelaRecente(c),vinculo=vinculoRecente(c,texto,resposta,ciclo,relatos);
    const perfil=validarPreferenciasNeurais(c.ayniLM);
    let estrategia=!semGeracao&&motor?estrategiaNeural(perfil,c,r):null;
    if(!estrategia){
      if(vinculo)registrarVinculo(c,resposta,vinculo);
      return finalizar(c,texto,ciclo,resposta);
    }

    const inicio=performance.now();
    let resultado="sem resposta";
    let analise=null;
    const etapas=[];
    try{
      iniciarGeracao?.();
      const fontes=ciclo.executar("atenção contextual",()=>recuperarEvidencias(c,texto));
      if(motor.analisar&&estrategia.tipo!=="criacao"){
        const registros=fontes.filter(f=>f.origem==="memória ensinada"&&f.sinais.lexical>0).map((f,id)=>({id,texto:f.titulo.slice(0,440)}));
        try{
          ({analise}=await motor.analisar(perfil.perfil,texto,registros,{
            sinal,relatos:vinculo||texto.endsWith("?")?relatos:[],
          }));
          sinal?.throwIfAborted();
          if(analise?.intencao){
            const i=analise.intencao;
            etapas.push("Encoder próprio · "+i.classe+" · cosseno "+i.score.toFixed(2)+" · margem "+i.margem.toFixed(2)+".");
          }
        }catch(e){
          if(sinal?.aborted)throw e;
          etapas.push("Análise neural indisponível.");
        }
      }
      if(vinculo){
        registrarVinculo(c,resposta,vinculo,analise?.contexto);
        resultado="trecho do relato";
      }else{
        estrategia=estrategiaNeural(perfil,c,r,analise?.intencao)||estrategia;
        const historico=(c.cognicao?.episodios||[]).filter(e=>e.tipo!=="proposta").map(e=>e.tipo==="desconhecido"?{...e,resposta:""}:e);
        const fatos=fontes.filter(e=>e.origem==="memória ensinada"&&e.sinais.lexical>0);
        const sem=new Map((analise?.memorias||[]).map(m=>[m.id,m.score]));
        const evidencias=fatos.map((e,i)=>({e,score:.40*e.sinais.pontuacao+.60*((sem.get(i)||0)+1)/2}))
          .sort((a,b)=>b.score-a.score).map(({e})=>e.titulo+" "+e.trecho);
        const apontado=analise?.contexto?.trecho;
        const fala=apontado&&relatos[apontado.turno];
        const memoriaCandidata=fala&&fala.normalize("NFC").includes(apontado.texto)?fala.slice(0,320):null;
        const contexto={entrada:texto,historico:historico.slice(0,8),evidencias:[...
          evidencias,...(memoriaCandidata?["Mensagem anterior do usuário: "+memoriaCandidata]:[])],
          adaptar:estrategia.tipo==="criacao",ajuste:c.ajusteNeural?.autorizado?c.ajusteNeural.ativo:null};
        if(estrategia.classe==="cansaco")contexto.evidencias.unshift("O usuário relata cansaço. Responda a esse relato.");
        const prefixo=estrategia.tipo==="criacao"?contextoCriativo(texto):"";
        const opcoes={...orcamentoResposta(perfil,c.linguagem?.estilo),sinal,trecho:t=>{
          if(!criticarResposta(t,texto,estrategia,{prefixo,evidencias}))trecho?.(t);
        }};
        let {saida,modelo}=await motor.gerar(perfil.perfil,{...contexto,prefixo},opcoes);
        let rejeicao=criticarResposta(saida.texto,texto,estrategia,{evidencias,prefixo});
        if(rejeicao&&prefixo&&performance.now()-inicio<18_000){
          ({saida,modelo}=await motor.gerar(perfil.perfil,{...contexto,prefixo},{...opcoes,semente:2647}));
          rejeicao=criticarResposta(saida.texto,texto,estrategia,{evidencias,prefixo});
        }
        sinal?.throwIfAborted();
        if(!rejeicao){
          resultado="concluído";
          const detalhes=[
            modelo.label+" · pesos próprios · "+saida.uso.tokens+" tokens gerados.",
            "Contexto utilizado: "+saida.uso.promptTokens+" tokens em "+saida.turnos+" turnos anteriores.",
            "Inferência: "+saida.uso.porSegundo.toFixed(1)+" tokens/s.",
            "O texto gerado permanece no histórico como hipótese linguística.",
            ...etapas,
          ];
          if(prefixo)detalhes.push("Continuação neural a partir de um trecho do assunto solicitado.");
          if(contexto.adaptar&&modelo.estilo)detalhes.push("LoRA do cabeçote aplicada ao registro da conversa.");
          if(saida.omitidos)detalhes.push("Orçamento de contexto omitiu "+saida.omitidos+" tokens da entrada original.");
          for(const e of fatos)detalhes.push("Fonte local incluída: "+e.titulo);
          if(memoriaCandidata)detalhes.push("Trecho contextual candidato recuperado pelo ponteiro próprio.");
          resposta.resultado={tipo:"geracao",origem:"ayni-lm",texto:saida.texto,nivel:modelo.label+" experimental",detalhes};
          if(c.linguagem?.pendente?.tipo==="pergunta")c.linguagem.pendente=null;
        }else{
          const relato=responderRelato(texto,estrategia);
          const detalhes=[...(r.detalhes||[]),"Geração descartada: "+rejeicao+".",...etapas];
          resposta.resultado=relato?{tipo:"conversa",origem:"intencao-neural",texto:relato,nivel:"Interpretação local de relato",detalhes}:
            {...r,detalhes};
        }
      }
    }catch(e){
      if(sinal?.aborted)throw e;
      resultado="erro";
      resposta.resultado={...r,falhaGeracao:true,detalhes:[...(r.detalhes||[]),"AYNI-LM indisponível: "+String(e.message).slice(0,200)]};
    }finally{
      ciclo.etapas.push(eventos.publicar("modulo",{
        id:ciclo.id,modulo:vinculo?"análise do contexto":"AYNI-LM",duracaoMs:performance.now()-inicio,resultado,
      }));
    }
    return finalizar(c,texto,ciclo,resposta);
  }

  return {ouvir:eventos.ouvir,responder,responderHibrido,responderNeural};
}
