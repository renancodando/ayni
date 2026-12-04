const magic="AYNISEM1";

export function cosseno(v,w){
  let soma=0;
  for(let i=0;i<v.length;i++)soma+=v[i]*w[i];
  return soma;
}

export function criarSemantica(config,buffer,tokenizador){
  const {version,dim,vocab,classes,parameters}=config;
  if(version!==1||config.precision!=="fp32"||!Number.isInteger(dim)||dim<8||dim>128||
      vocab!==tokenizador.size||!Array.isArray(classes)||classes.length<2||classes.length>64||
      new Set(classes).size!==classes.length||classes.some(k=>typeof k!=="string"||!/^[a-z-]{1,40}$/.test(k))){
    throw Error("Encoder semântico incompatível.");
  }
  const n=vocab*dim+dim*dim+dim+classes.length*dim;
  if(parameters!==n||buffer.byteLength!==8+4*n||
      new TextDecoder().decode(new Uint8Array(buffer,0,8))!==magic)throw Error("Pesos semânticos inválidos.");
  const v=new DataView(buffer);
  const valores=Float32Array.from({length:n},(_,i)=>v.getFloat32(8+4*i,true));
  if(!valores.every(x=>Number.isFinite(x)&&Math.abs(x)<=100))throw Error("Valor não finito no encoder.");
  const emb=valores.subarray(0,vocab*dim);
  const proj=valores.subarray(emb.length,emb.length+dim*dim);
  const bias=valores.subarray(emb.length+proj.length,emb.length+proj.length+dim);
  const prototipos=valores.subarray(emb.length+proj.length+bias.length);

  function representar(texto){
    const ids=tokenizador.codificar(texto.toLowerCase().normalize("NFC")).slice(0,128);
    if(!ids.length)return null;
    const media=new Float32Array(dim),saida=new Float32Array(dim);
    for(const id of ids)for(let j=0;j<dim;j++)media[j]+=emb[id*dim+j]/ids.length;
    for(let i=0;i<dim;i++){
      let s=bias[i];
      for(let j=0;j<dim;j++)s+=proj[i*dim+j]*media[j];
      saida[i]=Math.tanh(s);
    }
    const norma=Math.hypot(...saida)||1;
    for(let i=0;i<dim;i++)saida[i]/=norma;
    return saida;
  }

  function classificar(vetor){
    const scores=classes.map((classe,i)=>({classe,cosseno:cosseno(vetor,prototipos.subarray(i*dim,(i+1)*dim))}));
    scores.sort((a,b)=>b.cosseno-a.cosseno);
    const {classe,cosseno:score}=scores[0],margem=score-scores[1].cosseno;
    return {classe,score,margem,aceito:score>=.38&&margem>=.10};
  }

  const indice=new Map();
  function buscar(consulta,registros){
    const q=representar(consulta);
    if(!q)return {intencao:null,memorias:[]};
    const candidatos=[];
    for(const r of registros.slice(0,1100)){
      if(!r||typeof r.texto!=="string"||r.texto.length>440||!Number.isInteger(r.id))continue;
      let valor=indice.get(r.texto);
      if(!valor){
        valor=representar(r.texto);
        if(!valor)continue;
        if(indice.size>=1200)indice.delete(indice.keys().next().value);
        indice.set(r.texto,valor);
      }
      const pontuacao=cosseno(q,valor);
      if(pontuacao>=.55)candidatos.push({id:r.id,score:pontuacao});
    }
    candidatos.sort((a,b)=>b.score-a.score);
    return {intencao:classificar(q),memorias:candidatos.slice(0,4)};
  }

  return {representar,classificar,buscar};
}
