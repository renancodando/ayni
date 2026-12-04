// LIF discreto com STDP por traços, excitação e inibição com sinal fixo.
export function ensaioSTDP({ordem="pre-pos",pares=16,intervalo=5,plasticidade=true}={}){
  if(!["pre-pos","pos-pre"].includes(ordem)||!Number.isInteger(pares)||pares<1||pares>60||
      !Number.isInteger(intervalo)||intervalo<1||intervalo>8||typeof plasticidade!=="boolean"){
    throw Error("Configuração STDP fora do intervalo.");
  }
  const inicioPeso=.35,decaimento=.78,janelas=24,refratarioPassos=3,pesoInibitorio=-.20;
  const antes=ordem==="pre-pos",tPre=antes?5:5+intervalo,tProfessor=antes?5+intervalo:5;
  let peso=inicioPeso,preTrace=0,posTrace=0,potencial=0,refratario=0,disparos=0;
  const trilha=[],pesos=[];
  for(let ep=0;ep<pares;ep++){
    const ciclo=[];
    for(let t=0;t<janelas;t++){
      const pre=t===tPre?1:0,inibicao=t===2||t===18?1:0,professor=t===tProfessor?1.25:0;
      preTrace*=.79;posTrace*=.79;
      let pos=0;
      if(refratario>0){refratario--;potencial=0}
      else{
        potencial=decaimento*potencial+peso*pre+pesoInibitorio*inibicao+professor;
        if(potencial>=1){pos=1;disparos++;potencial=0;refratario=refratarioPassos}
      }
      const delta=plasticidade?.035*preTrace*pos-.036*posTrace*pre:0;
      peso=Math.max(.02,Math.min(.95,peso+delta));
      preTrace+=pre;
      posTrace+=pos;
      if(ep===pares-1)ciclo.push({passo:t,pre,pos,potencial,refratario,inibicao,professor:!!professor,peso,delta});
    }
    pesos.push(peso);
    if(ep===pares-1)trilha.push(...ciclo);
  }
  return {ordem,pares,intervalo,inicioPeso,peso,pesoInibitorio,disparos,pesos,trilha,plasticidade};
}
