const LIMITE=3200;
const operacoes=Object.freeze(["+","-","*","/"]);
const agregados=Object.freeze(["soma","contagem","mínimo","máximo","primeiro","último"]);
const constantes=Object.freeze([0,1,2,3,4,10,100]);

export function validarLista(lista){
  if(!Array.isArray(lista)||lista.length<1||lista.length>32||
      !Array.from(lista).every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6)){
    throw Error("Use de 1 a 32 números com magnitude de até 1 milhão.");
  }
  return lista;
}

function atributos(lista){
  return {
    soma:lista.reduce((a,b)=>a+b,0),contagem:lista.length,mínimo:Math.min(...lista),
    máximo:Math.max(...lista),primeiro:lista[0],último:lista.at(-1),
  };
}

// DSL tipada: somente agregados da lista, constantes permitidas e aritmética escalar.
function interpretar(no,entrada,orcamento){
  if(--orcamento.restante<0||!Array.isArray(no))throw Error("Procedimento inválido ou acima do limite de passos.");
  const [op,a,b]=no;
  if(no.length===1&&agregados.includes(op))return entrada[op];
  if(no.length===2&&op==="constante"&&constantes.includes(a))return a;
  if(no.length!==3||!operacoes.includes(op))throw Error("Operação fora da DSL.");
  const x=interpretar(a,entrada,orcamento),y=interpretar(b,entrada,orcamento);
  if(op==="/"&&y===0)throw Error("Divisão por zero na habilidade.");
  const valor=op==="+"?x+y:op==="-"?x-y:op==="*"?x*y:x/y;
  if(!Number.isFinite(valor)||Math.abs(valor)>1e12)throw Error("Resultado fora do limite da habilidade.");
  return valor;
}

function transformar(lista,regra){
  if(!Array.isArray(regra))throw Error("Transformação fora da DSL.");
  const [op,condicao,limiar]=regra;
  if(op==="ordenar"&&regra.length===2&&["crescente","decrescente"].includes(condicao)){
    return lista.slice().sort((a,b)=>condicao==="crescente"?a-b:b-a);
  }
  if(op==="filtrar"&&regra.length===3&&[">","<","≥","≤"].includes(condicao)&&
      Number.isFinite(limiar)&&Math.abs(limiar)<=1e6){
    return lista.filter(v=>condicao===">"?v>limiar:condicao==="<"?v<limiar:condicao==="≥"?v>=limiar:v<=limiar);
  }
  throw Error("Filtro ou ordenação fora da DSL.");
}

export function executarHabilidade(procedimento,lista){
  let atual=validarLista(lista),no=procedimento,n=0;
  while(Array.isArray(no)&&no[0]==="sobre"){
    if(no.length!==3||++n>3)throw Error("Limite de composições da habilidade.");
    atual=validarLista(transformar(atual,no[1]));
    no=no[2];
  }
  return interpretar(no,atributos(atual),{restante:5});
}

export function listarNumeros(texto){
  const tokens=texto.trim().split(/\s+/);
  if(tokens.some(t=>!/^[-+]?\d+(?:[.,]\d+)?$/.test(t)))throw Error("Separe números válidos com espaços.");
  return validarLista(tokens.map(t=>Number(t.replace(",","."))));
}

export function lerExemplos(texto){
  if(texto.length>16_384)throw Error("Lista de exemplos muito grande.");
  return texto.trim().split(/\r?\n/).filter(linha=>linha.trim()).map(linha=>{
    const partes=linha.split("=");
    if(partes.length!==2)throw Error("Use uma lista e um resultado por linha, como 1 3 = 2.");
    const saida=partes[1].trim();
    if(!/^[-+]?\d+(?:[.,]\d+)?$/.test(saida))throw Error("O resultado do exemplo deve ser numérico.");
    return {entrada:listarNumeros(partes[0]),saida:Number(saida.replace(",","."))};
  });
}

export function validarConjuntos({treino,validacao,teste}){
  const vistos=new Set();
  for(const [lista,minimo] of [[treino,3],[validacao,2],[teste,2]]){
    if(!Array.isArray(lista)||lista.length<minimo||lista.length>20)throw Error("Forneça 3 exemplos de treino, 2 de validação e 2 de teste, no mínimo.");
    for(const e of lista){
      validarLista(e.entrada);
      if(!Number.isFinite(e.saida)||Math.abs(e.saida)>1e12)throw Error("Resultado esperado inválido.");
      const chave=JSON.stringify(e.entrada);
      if(vistos.has(chave))throw Error("As entradas dos três conjuntos precisam ser distintas.");
      vistos.add(chave);
    }
  }
}

export function avaliarHabilidade(procedimento,exemplos){
  let acertos=0;
  for(const exemplo of exemplos){
    try{
      const previsto=executarHabilidade(procedimento,exemplo.entrada);
      if(Math.abs(previsto-exemplo.saida)<=1e-9*Math.max(1,Math.abs(exemplo.saida)))acertos++;
    }catch{} // O candidato fica sem acerto em entradas nas quais a DSL não produz um número válido.
  }
  return {acertos,total:exemplos.length};
}

function* enumerar(){
  const simples=[...agregados.map(op=>[op]),...constantes.map(v=>["constante",v])];
  yield* simples;
  const compostos=[];
  for(const esquerda of simples){
    for(const direita of simples){
      for(const op of operacoes){
        if((op==="+"||op==="*")&&JSON.stringify(esquerda)>JSON.stringify(direita))continue;
        const no=[op,esquerda,direita];
        compostos.push(no);
        yield no;
      }
    }
  }
  for(const no of compostos){
    for(const simplesNo of simples){
      for(const op of operacoes){
        yield [op,no,simplesNo];
        if(op==="-"||op==="/")yield [op,simplesNo,no];
      }
    }
  }
}

function* enumerarComposicoes(base,{treino}){
  const valores=[...new Set(treino.flatMap(e=>e.entrada))].sort((a,b)=>Math.abs(a)-Math.abs(b)||a-b).slice(0,24);
  for(const ordem of ["crescente","decrescente"])yield ["sobre",["ordenar",ordem],base.procedimento];
  for(const limiar of new Set([0,1,-1,...valores])){
    for(const condicao of [">","<","≥","≤"])yield ["sobre",["filtrar",condicao,limiar],base.procedimento];
  }
}

export function sintetizar(conjuntos,base=null){
  validarConjuntos(conjuntos);
  const {treino,validacao,teste}=conjuntos;
  let avaliados=0;
  const dependencia=base?{id:base.id,versao:base.versao}:undefined;
  const candidatos=base?enumerarComposicoes(base,conjuntos):enumerar();
  for(const candidato of candidatos){
    if(++avaliados>LIMITE)return {estado:"sem candidato",avaliados:LIMITE};
    const ajuste=avaliarHabilidade(candidato,treino);
    if(ajuste.acertos!==ajuste.total)continue;
    const selecao=avaliarHabilidade(candidato,validacao);
    if(selecao.acertos!==selecao.total)continue;
    // O primeiro candidato que passa treino e validação é a única escolha avaliada no teste final.
    const final=avaliarHabilidade(candidato,teste);
    return {estado:final.acertos===final.total?"aprovado":"reprovado no teste",
      procedimento:candidato,avaliados,...(dependencia?{dependencia}:{}),metricas:{treino:ajuste,validacao:selecao,teste:final}};
  }
  return {estado:"sem candidato",avaliados};
}

export function descreverHabilidade([op,a,b]){
  if(op==="sobre"){
    const [tipo,condicao,limiar]=a;
    const regra=tipo==="ordenar"?"ordenar "+condicao:"filtrar valores "+condicao+" "+limiar;
    return regra+" → "+descreverHabilidade(b);
  }
  if(b!==undefined)return "("+descreverHabilidade(a)+" "+op+" "+descreverHabilidade(b)+")";
  if(a!==undefined)return String(a);
  return op+"(lista)";
}
