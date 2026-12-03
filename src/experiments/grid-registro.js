import {acoes,estados,meta,TESTE,verificarRota} from "../world/gridworld.js";
import {versaoExperimento} from "../world/experimento.js";

const inteiro=(n,limite)=>Number.isInteger(n)&&n>=0&&n<=limite;
const medido=n=>typeof n==="number"&&Number.isFinite(n);
const totalAcoes=(estados.length-1)*acoes.length;

export function validarRegistroGrid(item){
  const r=item?.resultado;
  if(typeof item?.data!=="string"||!Number.isFinite(Date.parse(item.data))||
      !medido(item.duracaoMs)||item.duracaoMs<0||r?.versao!==versaoExperimento||
      !inteiro(r.configuracao?.semente,0xffffffff)||!inteiro(r.configuracao?.episodios,5000)||
      r.configuracao.episodios===0)throw Error("Registro de GridWorld inválido.");
  const {configuracao,treino,avaliacao,previsao,planos,politica}=r;
  if(configuracao.maxPassos!==80||configuracao.alpha!==.25||configuracao.gamma!==.95||
      configuracao.exploracaoInicial!==.45||configuracao.exploracaoMinima!==.08||
      !inteiro(treino?.transicoes,configuracao.episodios*80)||!inteiro(treino?.sucessos,configuracao.episodios)||
      !medido(treino?.recompensaMedia)||!Array.isArray(politica)||
      politica.length!==(meta+1)*acoes.length||!politica.every(medido)||
      previsao?.avaliadas!==totalAcoes||!inteiro(previsao?.cobertas,totalAcoes)||
      !inteiro(previsao?.acertos,previsao.cobertas))throw Error("Métricas de GridWorld inválidas.");
  for(const p of [avaliacao?.aleatoria,avaliacao?.treinada]){
    if(!p||p.tentativas!==100||!inteiro(p.sucessos,p.tentativas)||
        !medido(p.recompensaMedia)||!medido(p.passosMedios)||p.passosMedios<1||p.passosMedios>80){
      throw Error("Avaliação de GridWorld inválida.");
    }
  }
  if(!Array.isArray(avaliacao.partidas)||avaliacao.partidas.length!==TESTE.length||
      !TESTE.every((e,i)=>avaliacao.partidas[i]===e))throw Error("Partidas de avaliação inválidas.");
  for(const plano of [planos?.mapa,planos?.aprendido]){
    if(!plano||!["encontrado","limite","bloqueado"].includes(plano.estado)||
        !inteiro(plano.expandidos,estados.length)||!Array.isArray(plano.passos)||
        plano.passos.length>estados.length||
        (plano.estado==="encontrado"?plano.custo!==plano.passos.length||plano.passos.some(p=>!p):
          plano.custo!==null||plano.passos.length!==0))throw Error("Plano de GridWorld inválido.");
  }
  if(!verificarRota(planos.mapa)||planos.verificado!==verificarRota(planos.aprendido)){
    throw Error("Os planos de GridWorld não correspondem à simulação.");
  }
  return item;
}

export function restaurarGrid(dados){
  if(dados===undefined)return [];
  if(!Array.isArray(dados)||dados.length>20)throw Error("Histórico de GridWorld inválido.");
  return dados.map(validarRegistroGrid);
}

export function gridCsv(item){
  const {configuracao:{semente,episodios},avaliacao,previsao,planos}=validarRegistroGrid(item).resultado;
  const linhas=[
    ["data","semente","episodios","politica","tentativas","sucessos","recompensa_media","passos_medios",
      "transicoes_avaliadas","transicoes_cobertas","transicoes_corretas","custo_plano_aprendido","duracao_ms"],
    ...["aleatoria","treinada"].map(tipo=>{
      const p=avaliacao[tipo];
      return [new Date(item.data).toISOString(),semente,episodios,tipo,p.tentativas,p.sucessos,p.recompensaMedia,
        p.passosMedios,previsao.avaliadas,previsao.cobertas,previsao.acertos,planos.aprendido.custo??"",item.duracaoMs];
    }),
  ];
  return linhas.map(linha=>linha.join(",")).join("\n")+"\n";
}
