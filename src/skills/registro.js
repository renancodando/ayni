import {normalizar} from "../cerebro.js";
import {avaliarHabilidade,executarHabilidade,listarNumeros,validarConjuntos} from "./sintese.js";

export function nomeHabilidade(nome){
  const texto=nome.trim();
  if(!/^[\p{L}\p{N}][\p{L}\p{N} -]{0,59}$/u.test(texto))throw Error("Use um nome de até 60 caracteres, com letras, números e espaços.");
  return texto;
}

export function validarHabilidade(e){
  if(!e||typeof e.nome!=="string"||nomeHabilidade(e.nome)!==e.nome||
      !Number.isInteger(e.versao)||e.versao<=0||e.versao>1e6||
      e.id!==normalizar(e.nome)||typeof e.data!=="string"||!Number.isFinite(Date.parse(e.data))||
      ![1,2].includes(e.esquema)||e.estado!=="aprovado"||
      (e.esquema===1?(e.origem!=="síntese por exemplos"||e.procedimento?.[0]==="sobre"):
        (e.origem!=="composição por exemplos"||e.procedimento?.[0]!=="sobre"||
          typeof e.dependencia?.id!=="string"||e.dependencia.id.length>60||
          !Number.isSafeInteger(e.dependencia.versao)||e.dependencia.versao<1))||
      !Number.isInteger(e.avaliados)||e.avaliados<1||e.avaliados>3200)throw Error("Registro de habilidade inválido.");
  validarConjuntos(e.exemplos||{});
  for(const chave of ["treino","validacao","teste"]){
    const m=avaliarHabilidade(e.procedimento,e.exemplos[chave]);
    if(m.acertos!==m.total||e.metricas?.[chave]?.acertos!==m.acertos||e.metricas[chave].total!==m.total){
      throw Error("Procedimento não passou na reavaliação dos exemplos.");
    }
  }
  return e;
}

export function salvarHabilidade(c,nome,exemplos,r,{data=new Date().toISOString()}={}){
  if(r.estado!=="aprovado")throw Error("A habilidade não foi aprovada.");
  const titulo=nomeHabilidade(nome),id=normalizar(titulo),lista=c.habilidades||[];
  const ultima=lista.find(e=>e.id===id);
  const nova=validarHabilidade({
    esquema:r.dependencia?2:1,id,nome:titulo,data,versao:(ultima?.versao||0)+1,
    origem:r.dependencia?"composição por exemplos":"síntese por exemplos",exemplos,...r,
  });
  c.habilidades=[nova,...lista].slice(0,50);
  return nova;
}

export function restaurarHabilidades(dados){
  if(dados===undefined)return [];
  if(!Array.isArray(dados)||dados.length>50)throw Error("Biblioteca de habilidades inválida.");
  const vistos=new Set();
  for(const item of dados){
    validarHabilidade(item);
    const chave=item.id+":"+item.versao;
    if(vistos.has(chave))throw Error("A biblioteca contém versões duplicadas.");
    vistos.add(chave);
  }
  return dados.slice().sort((a,b)=>b.versao-a.versao);
}

export function usarHabilidade(c,entrada){
  const m=entrada.match(/^(?:use|aplique|execute)\s+(.+?)\s+(?:em|na lista)\s+([\d+.,\s-]+)[?!]?$/iu);
  if(!m)return null;
  const id=normalizar(m[1]),item=c.habilidades?.find(e=>e.id===id);
  if(!item)return {tipo:"limite-habilidade",nivel:"Habilidade ausente",texto:"Ainda não tenho a habilidade «"+m[1]+"»."};
  try{
    const lista=listarNumeros(m[2]);
    const resultado=executarHabilidade(item.procedimento,lista);
    return {tipo:"habilidade",nivel:"Procedimento sintetizado",texto:item.nome+" → "+resultado.toLocaleString("pt-BR",{maximumSignificantDigits:12}),
      detalhes:["Versão "+item.versao+" · "+item.origem,"Teste reservado: "+item.metricas.teste.acertos+"/"+item.metricas.teste.total+" exemplos.",
        ...(item.dependencia?["Habilidade base: "+item.dependencia.id+" v"+item.dependencia.versao+"."]:[])]};
  }catch(e){return {tipo:"limite-habilidade",nivel:"Execução restrita",texto:e.message}}
}
