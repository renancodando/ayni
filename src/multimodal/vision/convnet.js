const lado=24;
const classes=Object.freeze(["círculo","quadrado","triângulo"]);
export const parametrosVision=2255;

function convPool(x,w,b,nEntrada,nSaida,l){
  const m=l/2,h=new Float32Array(nSaida*m*m);
  for(let c=0;c<nSaida;c++){
    for(let y=0;y<m;y++){
      for(let j=0;j<m;j++){
        let maximo=0;
        for(let p=0;p<4;p++){
          const cy=y*2+(p>>1),cx=j*2+(p%2);
          let valor=b[c];
          for(let a=0;a<nEntrada;a++){
            const offset=(c*nEntrada+a)*9;
            for(let ky=0;ky<3;ky++){
              const yy=cy+ky-1;
              if(yy<0||yy>=l)continue;
              for(let kx=0;kx<3;kx++){
                const xx=cx+kx-1;
                if(xx>=0&&xx<l)valor+=w[offset+ky*3+kx]*x[(a*l+yy)*l+xx];
              }
            }
          }
          maximo=Math.max(maximo,valor);
        }
        h[(c*m+y)*m+j]=maximo;
      }
    }
  }
  return h;
}

export function carregarVision(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==8+parametrosVision*4||
      new TextDecoder().decode(new Uint8Array(buffer,0,8))!=="AYNIVIS1")throw Error("Pesos visuais inválidos.");
  const view=new DataView(buffer);
  const p=Float32Array.from({length:parametrosVision},(_,i)=>view.getFloat32(8+i*4,true));
  if(!p.every(t=>Number.isFinite(t)&&Math.abs(t)<=100))throw Error("Tensor visual inválido.");
  const w1=p.subarray(0,72),b1=p.subarray(72,80);
  const w2=p.subarray(80,944),b2=p.subarray(944,956);
  const w3=p.subarray(956,2252),b3=p.subarray(2252);
  return pixels=>{
    if(pixels.length!==lado*lado||!Array.from(pixels).every(v=>Number.isFinite(v)&&v>=0&&v<=1)){
      throw Error("Pixels fora do domínio do modelo.");
    }
    const h1=convPool(pixels,w1,b1,1,8,lado);
    const h2=convPool(h1,w2,b2,8,12,lado/2);
    const logits=classes.map((_,i)=>{
      let s=b3[i];
      for(let j=0;j<h2.length;j++)s+=w3[i*h2.length+j]*h2[j];
      return s;
    });
    const ordem=classes.map((classe,i)=>({classe,logit:logits[i]})).sort((a,b)=>b.logit-a.logit);
    const margem=ordem[0].logit-ordem[1].logit;
    return {classe:ordem[0].classe,margem,logits,incerto:margem<.55};
  };
}

export function dimensoesPNG(header,tamanho){
  if(!Number.isInteger(tamanho)||tamanho<33||tamanho>3_000_000||
      header.byteLength<24)throw Error("Use um PNG válido de até 3 MB.");
  const h=new DataView(header);
  if(h.getUint32(0)!==0x89504e47||h.getUint32(4)!==0x0d0a1a0a||
      h.getUint32(8)!==13||h.getUint32(12)!==0x49484452)throw Error("O arquivo precisa ser PNG.");
  const w=h.getUint32(16),hh=h.getUint32(20);
  if(w<12||hh<12||w>4096||hh>4096||w*hh>4_000_000)throw Error("Dimensões de imagem fora do limite.");
  return {w,h:hh};
}

export function pixelsEmTonsEscuros(rgba){
  if(rgba.length!==lado*lado*4)throw Error("Amostragem incompatível com o modelo visual.");
  return Float32Array.from({length:lado*lado},(_,i)=>
    Math.max(0,Math.min(1,1-(.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2])/255)),
  );
}
