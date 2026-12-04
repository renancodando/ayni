import {aleatorioComSemente} from "../../language/ayni-lm/geracao.js";

export const direcoes=Object.freeze([[0,-1],[1,0],[0,1],[-1,0]].map(Object.freeze));
export const movimentos=Object.freeze(["norte","leste","sul","oeste"]);
export const recompensas=Object.freeze([-3,-1,-2,20]);

export function criarMapa({semente,lado=7,densidade=.27}){
  if(!Number.isInteger(semente)||semente<0||semente>0xffffffff||!Number.isInteger(lado)||lado<5||lado>10||
      !Number.isFinite(densidade)||densidade<0||densidade>.55)throw Error("Configuração inválida do mapa.");
  const rand=aleatorioComSemente(semente);
  const grade=Uint8Array.from({length:lado*lado},()=>{
    const x=rand();return x<densidade?1:x<densidade+.15?2:0;
  });
  // Um corredor leste/sul aleatório garante conectividade entre a partida e a meta.
  const meio=Math.floor(lado/2);
  const mx=meio+Math.floor(rand()*(lado-meio)),my=meio+Math.floor(rand()*(lado-meio));
  const meta=my*lado+mx;
  let pos=0;
  while(pos!==meta){
    grade[pos]=0;
    const chegaLeste=pos%lado<mx,chegaSul=Math.floor(pos/lado)<my;
    pos+=chegaLeste&&(!chegaSul||rand()<.5)?1:lado;
  }
  grade[meta]=3;
  const percorriveis=Array.from(grade.keys()).filter(i=>grade[i]!==1&&i!==meta);

  function adjacente(e,a){
    const [dx,dy]=direcoes[a],x=e%lado+dx,y=Math.floor(e/lado)+dy;
    return x<0||x>=lado||y<0||y>=lado?-1:y*lado+x;
  }

  function observar(estado){
    if(!Number.isInteger(estado)||estado<0||estado>=grade.length)throw Error("Posição inválida.");
    const adj=direcoes.map((_,a)=>adjacente(estado,a));
    return [
      ...adj.map(i=>Number(i<0||grade[i]===1)),
      ...adj.map(i=>Number(i===meta)),
      ...adj.map(i=>Number(grade[i]===2)),
    ];
  }

  function transicao(e,a){
    if(!Number.isInteger(e)||e<0||e>=grade.length||grade[e]===1||
      !Number.isInteger(a)||a<0||a>=4)throw Error("Estado ou ação inválida no simulador.");
    if(e===meta)return {estado:e,recompensa:0,terminal:true,classe:3};
    const destino=adjacente(e,a);
    const classe=destino<0||grade[destino]===1?0:destino===meta?3:grade[destino]===2?2:1;
    return {estado:classe?destino:e,recompensa:recompensas[classe],terminal:classe===3,classe};
  }

  const distancia=e=>Math.abs(e%lado-mx)+Math.abs(Math.floor(e/lado)-my);
  return {semente,lado,densidade,meta,distancia,observar,transicao,adjacente,percorriveis};
}
