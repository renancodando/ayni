import {normalizar} from "../../cerebro.js";
import {treinarCandidato} from "../../dialogo-neural.js";
import {avaliarSequencia} from "../../sequencia.js";

export function revisarMemoria({fatos,relacoes,dialogo}){
  const definicoes=new Set();
  let repetidas=0;
  for(const f of fatos){
    const chave=JSON.stringify([normalizar(f.pergunta),normalizar(f.resposta)]);
    if(definicoes.has(chave))repetidas++;
    definicoes.add(chave);
  }
  const pares=new Map();
  for(const r of relacoes){
    const chave=JSON.stringify([r.s,r.o]),bit=r.tipo==="isa"?1:2;
    pares.set(chave,(pares.get(chave)||0)|bit);
  }
  const contradicoes=[...pares.values()].filter(sinal=>sinal===3).length;
  let replay=null;
  if(dialogo?.modelo&&dialogo.treino.length>=2&&dialogo.validacao.length>=2){
    const validacao=avaliarSequencia(dialogo.modelo,dialogo.validacao);
    const treino=avaliarSequencia(dialogo.modelo,dialogo.treino);
    try{
      const candidato=treinarCandidato(dialogo,2);
      replay={estado:"avaliado",treino:{antes:treino.perda,depois:candidato.treino.perda},
        validacao:{antes:validacao.perda,depois:candidato.validacao.perda},
        exemplos:dialogo.treino.length,reservados:dialogo.validacao.length};
    }catch{
      replay={estado:"rejeitado",treino:{antes:treino.perda,depois:null},
        validacao:{antes:validacao.perda,depois:null},
        exemplos:dialogo.treino.length,reservados:dialogo.validacao.length};
    }
  }
  return {fatos:fatos.length,relacoes:relacoes.length,repetidas,contradicoes,replay};
}

export function restaurarConsolidacao(d){
  if(d===undefined)return {versao:1,automatica:false,historico:[]};
  const dentro=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  const perda=n=>Number.isFinite(n)&&n>=0;
  if(d?.versao!==1||typeof d.automatica!=="boolean"||!Array.isArray(d.historico)||d.historico.length>20){
    throw Error("Configuração de consolidação inválida.");
  }
  for(const e of d.historico){
    if(typeof e?.data!=="string"||!Number.isFinite(Date.parse(e.data))||
        !["manual","ociosidade"].includes(e.origem)||!perda(e.duracaoMs)||
        !dentro(e.fatos,1000)||!dentro(e.relacoes,1000)||!dentro(e.repetidas,e.fatos)||
        !dentro(e.contradicoes,e.relacoes))throw Error("Relatório de consolidação inválido.");
    if(e.replay!==null){
      const r=e.replay;
      if(!r||!["avaliado","rejeitado"].includes(r.estado)||!dentro(r.exemplos,64)||!dentro(r.reservados,16)||
          ![r.treino,r.validacao].every(m=>m&&perda(m.antes)&&(r.estado==="avaliado"?perda(m.depois):m.depois===null))){
        throw Error("Métricas de replay inválidas.");
      }
    }
  }
  return d;
}
