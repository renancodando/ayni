import {acoes,estados,inicio,meta,transicao,rota,verificarRota,TESTE} from "./gridworld.js";

export const versaoExperimento=1;
const maxPassos=80;
const indice=(e,a)=>e*acoes.length+a;

function gerador(semente){
  let estado=semente>>>0;
  return ()=>{
    estado=(estado+0x6d2b79f5)>>>0;
    let t=Math.imul(estado^(estado>>>15),1|estado);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

function gulosa(q,e,aleatorio){
  const valores=acoes.map((_,a)=>q[indice(e,a)]);
  const maior=Math.max(...valores),empates=valores.flatMap((v,a)=>v===maior?[a]:[]);
  return empates[Math.floor(aleatorio()*empates.length)];
}

function avaliar(escolher){
  let sucessos=0,recompensa=0,passos=0;
  const tentativas=100;
  for(let ep=0;ep<tentativas;ep++){
    let estado=TESTE[ep%TESTE.length];
    for(let t=0;t<maxPassos;t++){
      const efeito=transicao(estado,escolher(estado));
      estado=efeito.estado;
      recompensa+=efeito.recompensa;
      passos++;
      if(efeito.terminal){sucessos++;break}
    }
  }
  return {tentativas,sucessos,recompensaMedia:recompensa/tentativas,passosMedios:passos/tentativas};
}

export function rodarExperimento({semente,episodios}){
  if(!Number.isInteger(semente)||semente<0||semente>0xffffffff||
      !Number.isInteger(episodios)||episodios<1||episodios>5000)throw Error("Use uma semente inteira e 1 a 5.000 episódios.");
  const treinamento=gerador(semente);
  const q=new Float64Array((meta+1)*acoes.length);
  const previsoes=new Int16Array(q.length).fill(-1);
  const partidas=estados.filter(e=>e!==meta&&!TESTE.includes(e));
  const alpha=.25,gamma=.95,exploracaoInicial=.45,exploracaoMinima=.08;
  let transicoes=0,treinoSucessos=0,treinoRecompensa=0;
  for(let ep=0;ep<episodios;ep++){
    let estado=partidas[Math.floor(treinamento()*partidas.length)];
    const epsilon=Math.max(exploracaoMinima,exploracaoInicial*(1-ep/episodios));
    for(let t=0;t<maxPassos;t++){
      const acao=treinamento()<epsilon?Math.floor(treinamento()*acoes.length):gulosa(q,estado,treinamento);
      const proximo=transicao(estado,acao);
      const i=indice(estado,acao);
      previsoes[i]=proximo.estado;
      const futuro=proximo.terminal?0:Math.max(...acoes.map((_,a)=>q[indice(proximo.estado,a)]));
      q[i]+=alpha*(proximo.recompensa+gamma*futuro-q[i]);
      transicoes++;
      treinoRecompensa+=proximo.recompensa;
      estado=proximo.estado;
      if(proximo.terminal){treinoSucessos++;break}
    }
  }

  const rngA=gerador(semente^0x9b3081),rngQ=gerador(semente^0x721a64);
  const aleatoria=avaliar(()=>Math.floor(rngA()*acoes.length));
  const treinada=avaliar(e=>gulosa(q,e,rngQ));
  let avaliadas=0,acertos=0,cobertas=0;
  for(const e of estados){
    if(e===meta)continue;
    for(let a=0;a<acoes.length;a++){
      const esperado=previsoes[indice(e,a)];
      avaliadas++;
      if(esperado>=0)cobertas++;
      if(esperado===transicao(e,a).estado)acertos++;
    }
  }
  const mapa=rota((e,a)=>transicao(e,a).estado);
  const aprendido=rota((e,a)=>previsoes[indice(e,a)]);
  return {
    versao:versaoExperimento,
    configuracao:{semente,episodios,maxPassos,alpha,gamma,exploracaoInicial,exploracaoMinima},
    treino:{transicoes,sucessos:treinoSucessos,recompensaMedia:treinoRecompensa/episodios},
    avaliacao:{aleatoria,treinada,partidas:[...TESTE]},
    previsao:{avaliadas,cobertas,acertos},
    planos:{mapa,aprendido,verificado:verificarRota(aprendido,inicio)},
    politica:Array.from(q),
  };
}
