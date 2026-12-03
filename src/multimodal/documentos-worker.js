import {abrirDocumento,buscarDocumentos} from "./documentos.js";

const documentos=new Map();
let proximo=0;

function listar(){
  return Array.from(documentos,([id,d])=>({id,nome:d.nome,bytes:d.bytes}));
}

self.onmessage=async({data})=>{
  try{
    if(data.tipo==="importar"){
      if(documentos.size>=8)throw Error("Remova um arquivo antes de adicionar outro. Limite de oito.");
      documentos.set(++proximo,await abrirDocumento(data.arquivo));
      self.postMessage({lista:listar()});
    }else if(data.tipo==="buscar"){
      self.postMessage({resultados:buscarDocumentos(documentos.values(),data.consulta)});
    }else if(data.tipo==="remover"){
      documentos.delete(data.documento);
      self.postMessage({lista:listar()});
    }
  }catch(e){self.postMessage({erro:e.message})}
};
