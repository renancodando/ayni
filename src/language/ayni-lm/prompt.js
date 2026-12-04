import {TOKENS} from "./tokenizador.js";

export function montarPrompt(tokenizador,{entrada,historico=[],evidencias=[]},contexto,saida){
  const orcamento=contexto-saida;
  if(orcamento<4)throw Error("Não há espaço para o prompt.");
  const mensagem=tokenizador.codificar(entrada);
  // A entrada recente tem prioridade. O número omitido acompanha a resposta.
  const atuais=mensagem.slice(-Math.max(1,orcamento-3));
  let saldo=orcamento-3-atuais.length;
  const notas=[];
  for(const texto of evidencias.slice(0,4)){
    if(!saldo||saldo<6)break;
    const ids=tokenizador.codificar(texto);
    const n=Math.min(ids.length,72,saldo-2);
    if(n){
      notas.push(TOKENS.CONTEXTO,...ids.slice(0,n),TOKENS.EOS);
      saldo-=n+2;
    }
  }
  const turnos=[];
  for(const h of historico.slice(0,5)){
    if(saldo<6)break;
    const q=tokenizador.codificar(h.pergunta).slice(0,60);
    const r=tokenizador.codificar(h.resposta).slice(0,44);
    if(!q.length||!r.length||q.length+r.length+3>saldo)continue;
    turnos.unshift([TOKENS.USUARIO,...q,TOKENS.AYNI,...r,TOKENS.EOS]);
    saldo-=q.length+r.length+3;
  }
  return {
    ids:[TOKENS.BOS,...notas,...turnos.flat(),TOKENS.USUARIO,...atuais,TOKENS.AYNI],
    omitidos:mensagem.length-atuais.length,turnos:turnos.length,
  };
}
