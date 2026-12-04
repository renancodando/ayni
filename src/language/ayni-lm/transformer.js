import {validarConfig} from "./formato.js";

function linear(m,x,out){
  const {dados,escalas,linhas,colunas}=m;
  for(let linha=0;linha<linhas;linha++){
    let soma=0;
    const offset=linha*colunas;
    for(let col=0;col<colunas;col++)soma+=dados[offset+col]*x[col];
    out[linha]=escalas?soma*escalas[linha]:soma;
  }
}

function normalizar(x,escala,out){
  let quadrados=0;
  for(let i=0;i<x.length;i++)quadrados+=x[i]*x[i];
  const rms=1/Math.sqrt(quadrados/x.length+1e-5);
  for(let i=0;i<x.length;i++)out[i]=x[i]*rms*escala[i];
}

function rotacionar(qkv,d,dh,seno,cosseno,base){
  for(let offset=0;offset<2*d;offset+=dh){
    for(let i=0;i<dh;i+=2){
      const a=qkv[offset+i],b=qkv[offset+i+1],j=base+i/2;
      qkv[offset+i]=a*cosseno[j]-b*seno[j];
      qkv[offset+i+1]=a*seno[j]+b*cosseno[j];
    }
  }
}

function atencao(qkv,cache,d,dh,pos,escores,atendido,inspecao){
  const offset=pos*d;
  cache.k.set(qkv.subarray(d,2*d),offset);
  cache.v.set(qkv.subarray(2*d),offset);
  atendido.fill(0);
  const escala=1/Math.sqrt(dh);
  for(let h=0;h<d;h+=dh){
    let maximo=-Infinity;
    for(let t=0;t<=pos;t++){
      let produto=0;
      for(let j=h;j<h+dh;j++)produto+=qkv[j]*cache.k[t*d+j];
      escores[t]=produto*escala;
      maximo=Math.max(maximo,escores[t]);
    }
    let total=0;
    for(let t=0;t<=pos;t++){
      escores[t]=Math.exp(escores[t]-maximo);
      total+=escores[t];
    }
    for(let t=0;t<=pos;t++){
      const peso=escores[t]/total;
      for(let j=h;j<h+dh;j++)atendido[j]+=peso*cache.v[t*d+j];
    }
    if(inspecao)inspecao.push(Array.from(escores.subarray(0,pos+1),w=>w/total));
  }
}

export function criarInferencia(config,pesos,{estilo}={}){
  const {dim:d,ff,heads,layers,vocab,context}=validarConfig(config),dh=d/heads;
  const seno=new Float32Array(context*dh/2),cosseno=new Float32Array(seno.length);
  for(let pos=0;pos<context;pos++){
    for(let i=0;i<dh/2;i++){
      const fase=pos*10000**(-2*i/dh);
      seno[pos*dh/2+i]=Math.sin(fase);
      cosseno[pos*dh/2+i]=Math.cos(fase);
    }
  }
  const embedding=pesos["emb.weight"];
  const blocos=Array.from({length:layers},(_,i)=>Object.fromEntries(
    ["ln1","qkv","proj","ln2","up","down"].map(k=>[k,pesos["blocks."+i+"."+k+".weight"]]),
  ));

  function sessao({adaptar=false}={}){
    let pos=0;
    const x=new Float32Array(d),n=new Float32Array(d),qkv=new Float32Array(3*d);
    const visto=new Float32Array(d),out=new Float32Array(d),f=new Float32Array(ff);
    const escores=new Float64Array(context),predicao=new Float32Array(vocab);
    const cache=blocos.map(()=>({k:new Float32Array(context*d),v:new Float32Array(context*d)}));
    const aplicarEstilo=adaptar?estilo?.():null;
    return {
      get posicao(){return pos},
      passo(id,{logits=true,inspecionar=false}={}){
        if(!Number.isInteger(id)||id<0||id>=vocab||pos>=context)throw Error("Token ou posição inválida.");
        const escala=embedding.escalas?.[id]??1;
        for(let j=0;j<d;j++)x[j]=embedding.dados[id*d+j]*escala;
        const trilha=inspecionar?[]:null;
        for(const [i,b] of blocos.entries()){
          normalizar(x,b.ln1,n);
          linear(b.qkv,n,qkv);
          rotacionar(qkv,d,dh,seno,cosseno,pos*dh/2);
          const cabecas=trilha?[]:null;
          atencao(qkv,cache[i],d,dh,pos,escores,visto,cabecas);
          linear(b.proj,visto,out);
          for(let j=0;j<d;j++)x[j]+=out[j];
          normalizar(x,b.ln2,n);
          linear(b.up,n,f);
          for(let j=0;j<ff;j++){
            const z=f[j];
            f[j]=.5*z*(1+Math.tanh(.7978845608028654*(z+.044715*z*z*z)));
          }
          linear(b.down,f,out);
          for(let j=0;j<d;j++)x[j]+=out[j];
          if(trilha)trilha.push({camada:i+1,cabecas});
        }
        pos++;
        normalizar(x,pesos["norm.weight"],n);
        if(logits){
          linear(embedding,n,predicao);
          aplicarEstilo?.(n,predicao);
        }
        return {
          logits:logits?predicao:null,
          atencao:trilha,
          estado:inspecionar?n.slice():null,
        };
      },
    };
  }

  return {config:{dim:d,ff,heads,layers,vocab,context},sessao};
}
