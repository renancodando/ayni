const magia="AYNILOR1";

export function validarAdaptador(descritor,modelo){
  const r=descritor?.rank,{dim,vocab}=modelo.config;
  const n=(dim+vocab)*r;
  if(descritor?.version!==1||descritor.format!==magia||![8,12,16,24].includes(r)||
      descritor.parameters!==n||descritor.baseSha256!==modelo.weights.sha256||
      descritor.weights?.file!=="estilo.bin"||descritor.weights.bytes!==8+4*n||
      !/^[a-f0-9]{64}$/.test(descritor.weights.sha256))throw Error("Adaptador incompatível com os pesos ativos.");
  return descritor;
}

export function criarAdaptador(m,base,buffer){
  validarAdaptador(m,base);
  const {rank}=m,{dim,vocab}=base.config;
  if(buffer.byteLength!==m.weights.bytes||new TextDecoder().decode(new Uint8Array(buffer,0,8))!==magia){
    throw Error("Tensor de estilo inválido.");
  }
  const data=new DataView(buffer),p=Float32Array.from({length:m.parameters},(_,i)=>data.getFloat32(8+4*i,true));
  if(!p.every(x=>Number.isFinite(x)&&Math.abs(x)<100))throw Error("Parâmetro de estilo inválido.");
  const a=p.subarray(0,dim*rank),b=p.subarray(dim*rank);
  return ()=>{
    const z=new Float32Array(rank);
    return (h,logits)=>{
      for(let i=0;i<rank;i++){
        let soma=0;
        for(let j=0;j<dim;j++)soma+=a[i*dim+j]*h[j];
        z[i]=soma;
      }
      for(let i=0;i<vocab;i++){
        let delta=0;
        for(let j=0;j<rank;j++)delta+=b[i*rank+j]*z[j];
        logits[i]+=delta;
      }
    };
  };
}
