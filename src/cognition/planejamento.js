// A* com custos não negativos. O chamador deve fornecer uma heurística admissível.
export function planejar({inicio,objetivo,sucessores,heuristica=()=>0,limite=500,sinal}){
  const abertos=new Map([[inicio,heuristica(inicio)]]),custos=new Map([[inicio,0]]),origens=new Map();
  let expandidos=0;
  while(abertos.size&&expandidos<limite){
    sinal?.throwIfAborted();
    let estado,prioridade=Infinity;
    for(const [candidato,estimativa] of abertos){
      if(estimativa<prioridade){estado=candidato;prioridade=estimativa}
    }
    abertos.delete(estado);
    const custoAcumulado=custos.get(estado);
    if(estado===objetivo){
      const passos=[];
      for(let atual=estado;atual!==inicio;){
        const passo=origens.get(atual);
        passos.push(passo);
        atual=passo.de;
      }
      return {estado:"encontrado",custo:custoAcumulado,expandidos,passos:passos.reverse()};
    }
    expandidos++;
    for(const {para,acao,custo} of sucessores(estado)){
      const g=custoAcumulado+custo;
      if(!Number.isFinite(g)||custo<0)throw Error("Custo de transição inválido.");
      if(g>=(custos.get(para)??Infinity))continue;
      const f=g+heuristica(para);
      if(!Number.isFinite(f))throw Error("Estimativa de custo inválida.");
      origens.set(para,{de:estado,para,acao,custo});
      custos.set(para,g);
      abertos.set(para,f);
    }
  }
  return {estado:abertos.size?"limite":"bloqueado",custo:null,expandidos,passos:[]};
}
