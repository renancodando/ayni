export const TOKENS=Object.freeze({PAD:0,BOS:1,EOS:2,USUARIO:3,AYNI:4,CONTEXTO:5});
const especiais=["<pad>","<bos>","<eos>","<usuario>","<ayni>","<contexto>"];
const segmentos=/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\p{White_Space}\p{L}\p{N}]+|\p{White_Space}+(?![^\p{White_Space}])|\p{White_Space}+/gu;
const codificador=new TextEncoder();

export function criarTokenizador(dados){
  const {version,special,byteIds,merges,size}=dados;
  if(version!==1||!Number.isInteger(size)||size<262||size>8192||
      !Array.isArray(special)||special.length!==especiais.length||!especiais.every((s,i)=>special[i]===s)||
      !Array.isArray(byteIds)||byteIds.length!==256||new Set(byteIds).size!==256||
      !Array.isArray(merges)||merges.length>2*size){
    throw Error("Vocabulário BPE inválido.");
  }
  const tabela=Array(size),pares=new Map(),cache=new Map();
  const valido=id=>Number.isInteger(id)&&id>=especiais.length&&id<size;
  byteIds.forEach((id,byte)=>{
    if(!valido(id))throw Error("Byte sem token válido.");
    tabela[id]=Uint8Array.of(byte);
  });
  for(const [ordem,m] of merges.entries()){
    if(!Array.isArray(m)||m.length!==3||!m.every(valido))throw Error("Fusão BPE inválida.");
    const [a,b,id]=m,x=tabela[a],y=tabela[b],chave=a*size+b;
    if(!x||!y||x.length+y.length>512||pares.has(chave))throw Error("Ordem de fusão BPE inválida.");
    const bytes=new Uint8Array(x.length+y.length);
    bytes.set(x);bytes.set(y,x.length);
    const anterior=tabela[id];
    if(anterior&&(anterior.length!==bytes.length||anterior.some((v,i)=>v!==bytes[i]))){
      throw Error("Fusão BPE incompatível com vocabulário.");
    }
    tabela[id]=bytes;
    pares.set(chave,{ordem,id});
  }
  for(let id=especiais.length;id<size;id++){
    if(!tabela[id])throw Error("Vocabulário BPE incompleto.");
  }

  function codificarSegmento(texto){
    if(cache.has(texto))return cache.get(texto);
    const ids=Array.from(codificador.encode(texto),byte=>byteIds[byte]);
    while(ids.length>1){
      let indice=-1,melhor;
      for(let i=0;i<ids.length-1;i++){
        const par=pares.get(ids[i]*size+ids[i+1]);
        if(par&&(!melhor||par.ordem<melhor.ordem)){
          melhor=par;
          indice=i;
        }
      }
      if(indice<0)break;
      ids.splice(indice,2,melhor.id);
    }
    if(texto.length<=32){
      if(cache.size>=2048)cache.delete(cache.keys().next().value);
      cache.set(texto,ids);
    }
    return ids;
  }

  return {
    size,
    comecaSeparado:id=>[32,9,10,33,44,46,58,59,63].includes(tabela[id]?.[0]),
    codificar(texto){
      if(typeof texto!=="string"||texto.length>8192)throw Error("Texto fora do limite do tokenizador.");
      return (texto.match(segmentos)||[]).flatMap(codificarSegmento);
    },
    decodificador(){
      const decoder=new TextDecoder("utf-8",{ignoreBOM:true});
      return {
        token:id=>tabela[id]?decoder.decode(tabela[id],{stream:true}):"",
        finalizar:()=>decoder.decode(),
      };
    },
    decodificar(ids){
      const decoder=this.decodificador();
      return Array.from(ids,decoder.token).join("")+decoder.finalizar();
    },
  };
}
