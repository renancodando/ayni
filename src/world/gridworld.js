import {planejar} from "../cognition/planejamento.js";

export const grade=Object.freeze([
  ".......",
  ".###...",
  "...#...",
  "...##..",
  ".#.....",
  ".......",
]);
export const largura=grade[0].length;
export const meta=41;
export const inicio=0;
export const TESTE=Object.freeze([inicio,6,35,15,26]);
const deslocamentos=[[0,-1],[1,0],[0,1],[-1,0]];
export const acoes=Object.freeze(["norte","leste","sul","oeste"]);
export const estados=Object.freeze(grade.flatMap((linha,y)=>Array.from(linha,(c,x)=>c==="."?y*largura+x:null)).filter(e=>e!==null));
const validos=new Set(estados);

export function transicao(estado,acao){
  if(!validos.has(estado)||!Number.isInteger(acao)||acao<0||acao>=acoes.length)throw Error("Estado ou ação inválida.");
  if(estado===meta)return {estado,recompensa:0,terminal:true};
  const [dx,dy]=deslocamentos[acao];
  const x=estado%largura+dx,y=Math.floor(estado/largura)+dy;
  const destino=grade[y]?.[x]==="."?y*largura+x:estado;
  return {estado:destino,recompensa:destino===meta?20:destino===estado?-3:-1,terminal:destino===meta};
}

export function rota(prever,partida=inicio){
  return planejar({
    inicio:partida,objetivo:meta,limite:estados.length,
    heuristica:e=>Math.abs(e%largura-meta%largura)+Math.abs(Math.floor(e/largura)-Math.floor(meta/largura)),
    sucessores:e=>acoes.flatMap((acao,i)=>{
      const para=prever(e,i);
      return validos.has(para)&&para!==e?[{acao,para,custo:1}]:[];
    }),
  });
}

export function verificarRota(plano,partida=inicio){
  if(plano.estado!=="encontrado")return false;
  let estado=partida;
  for(const passo of plano.passos){
    if(passo.de!==estado||!acoes.includes(passo.acao)||passo.custo!==1)return false;
    estado=transicao(estado,acoes.indexOf(passo.acao)).estado;
    if(passo.para!==estado)return false;
  }
  return estado===meta;
}
