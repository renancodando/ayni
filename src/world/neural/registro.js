import {PARAMETROS_TRANSICAO} from "./transicao.js";

const inteiro=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const perda=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0;

export function restaurarMundosNeurais(listagem){
  if(listagem==null)return [];
  if(!Array.isArray(listagem)||listagem.length>12)throw Error("Histórico neural de mundo inválido.");
  for(const {data,resultado:r} of listagem){
    const w=r?.pesos,contagens={w1:384,b1:24,w2:96,b2:4},tot=r?.resumo?.total;
    if(!Number.isFinite(Date.parse(data))||r?.versao!==1||!inteiro(r.semente,0xffffffff)||
        r.parametros!==PARAMETROS_TRANSICAO||!inteiro(r.parametrosAlterados,r.parametros)||
        !inteiro(r.epocas,50)||r.epocas===0||!inteiro(r.melhorEpoca,r.epocas)||!r.melhorEpoca||
        !Array.isArray(r.curva)||r.curva.length!==r.epocas||!r.curva.every((p,i)=>p.epoca===i+1&&perda(p.treino)&&perda(p.validacao))||
        !perda(r.perdaInicial)||!perda(r.tempoMs)||!inteiro(r.transicoesTreino,5000)||
        !inteiro(tot,3600)||!Array.isArray(r.resultados)||r.resultados.length!==8||
        !["estados","baseline","termino","acertos"].every(k=>inteiro(r.resumo[k],tot))||
        !["planos","aleatoria","heuristica"].every(k=>inteiro(r.resumo[k],8))||
        !Object.entries(contagens).every(([k,n])=>Array.isArray(w?.[k])&&w[k].length===n&&w[k].every(v=>Number.isFinite(v)&&Math.abs(v)<100))){
      throw Error("Registro neural de mundo inválido.");
    }
    const sementes=[r.treino,r.validacao,r.teste];
    if(!sementes.every((s,i)=>Array.isArray(s)&&s.length===[12,4,8][i]&&s.every(n=>inteiro(n,0xffffffff)))||
        new Set(sementes.flat()).size!==24)throw Error("Partições do mundo neural inválidas.");
    for(const [i,a] of r.resultados.entries()){
      if(a?.semente!==r.teste[i]||![8,9].includes(a.lado)||!inteiro(a.previsao?.total,400)||
          !["estados","baseline","termino","acertos"].every(k=>inteiro(a.previsao[k],a.previsao.total))||
          !["nll","brier","erroRecompensa"].every(k=>perda(a.previsao[k]))||
          typeof a.plano?.confirmado!=="boolean"||!inteiro(a.plano.passos,100)||
          ![a.heuristica,a.aleatoria].every(p=>typeof p?.sucesso==="boolean"&&inteiro(p.passos,80)&&Number.isFinite(p.recompensa))){
        throw Error("Resultado por mapa inválido.");
      }
    }
  }
  return listagem;
}
