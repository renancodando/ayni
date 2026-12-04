import {aceitarTreino,treinarCandidato} from "../../dialogo-neural.js";
import {avaliarSequencia,validarSequencia} from "../../sequencia.js";

const tolerancia=.02;

function particoes(dialogo){
  if(!validarSequencia(dialogo?.modelo)||dialogo.treino.length<2||dialogo.validacao.length<4)return null;
  return {
    validacao:dialogo.validacao.filter((_,i)=>i%2===0),
    retencao:dialogo.validacao.filter((_,i)=>i%2===1),
  };
}

function comparar(anterior,candidato,exemplos){
  return {antes:avaliarSequencia(anterior,exemplos).perda,depois:avaliarSequencia(candidato,exemplos).perda};
}

function analisar(dialogo,candidato,p){
  const treino=comparar(dialogo.modelo,candidato,dialogo.treino);
  const validacao=comparar(dialogo.modelo,candidato,p.validacao);
  const retencao=comparar(dialogo.modelo,candidato,p.retencao);
  const elegivel=treino.depois<=treino.antes&&validacao.depois<validacao.antes*.998&&
    retencao.depois<=retencao.antes+tolerancia;
  return {treino,validacao,retencao,elegivel,exemplos:dialogo.treino.length,
    reservados:p.validacao.length,reservadosRetencao:p.retencao.length};
}

export function treinarDuranteSono(dialogo,etapa=()=>{}){
  const p=particoes(dialogo);
  if(!p)return {relatorio:null,candidato:null};
  etapa("replay");
  const snapshot={...dialogo,validacao:p.validacao};
  let r;
  etapa("aprendizado");
  try{r=treinarCandidato(snapshot,2)}
  catch{
    return {relatorio:{estado:"rejeitado",fase:"aprendizado",
      exemplos:dialogo.treino.length,reservados:p.validacao.length,
      treino:{antes:avaliarSequencia(dialogo.modelo,dialogo.treino).perda,depois:null},
      validacao:{antes:avaliarSequencia(dialogo.modelo,p.validacao).perda,depois:null},
      retencao:{antes:avaliarSequencia(dialogo.modelo,p.retencao).perda,depois:null},
      reservadosRetencao:p.retencao.length},candidato:null};
  }
  etapa("retencao");
  const m=analisar(dialogo,r.modelo,p);
  return {relatorio:{...m,estado:m.elegivel?"elegivel":"rejeitado",fase:"retencao"},
    candidato:m.elegivel?{...r,epocaAnterior:dialogo.modelo.epocas}:null};
}

export function promoverSono(c,candidato){
  const d=c.conversaNeural,p=particoes(d);
  if(!c.consolidacao?.promover||!p||!candidato||d.revisao!==candidato.revisao||
      d.modelo.epocas!==candidato.epocaAnterior||!validarSequencia(candidato.modelo)||
      candidato.modelo.epocas!==d.modelo.epocas+2){
    throw Error("Estado ou autorização mudaram durante a consolidação.");
  }
  const m=analisar(d,candidato.modelo,p);
  if(!m.elegivel)throw Error("O candidato falhou na verificação de retenção.");
  const ck={versao:1,data:new Date().toISOString(),modelo:structuredClone(d.modelo),
    treinadoEm:d.treinadoEm,revisao:d.revisao,epocaPromovida:candidato.modelo.epocas};
  aceitarTreino(c,candidato);
  c.consolidacao.checkpoint=ck;
  return m;
}

export function restaurarCheckpointSono(ck){
  if(ck==null)return null;
  if(ck.versao!==1||!Number.isFinite(Date.parse(ck.data))||!validarSequencia(ck.modelo)||
      !Number.isSafeInteger(ck.revisao)||ck.revisao<0||
      (ck.treinadoEm!==null&&(!Number.isSafeInteger(ck.treinadoEm)||ck.treinadoEm<0||ck.treinadoEm>ck.revisao))||
      ck.epocaPromovida!==ck.modelo.epocas+2)throw Error("Checkpoint da consolidação inválido.");
  return ck;
}

export function podeReverterSono(c){
  const ck=c.consolidacao?.checkpoint,d=c.conversaNeural;
  return !!ck&&!!d&&d.revisao===ck.revisao&&d.modelo?.epocas===ck.epocaPromovida;
}

export function reverterSono(c){
  if(!podeReverterSono(c))return false;
  const ck=restaurarCheckpointSono(c.consolidacao.checkpoint),d=c.conversaNeural;
  d.modelo=ck.modelo;
  d.treinadoEm=ck.treinadoEm;
  d.ultima=null;
  c.consolidacao.checkpoint=null;
  return true;
}
