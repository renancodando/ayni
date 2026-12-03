const LIMITE_TOKENS=100;
const LIMITE_BITS=512;
const precedencia={"+":1,"-":1,"*":2,"/":2,"^":4,"de":2,"%":5};

function mdc(a,b){
  if(a<0n)a=-a;
  while(b!==0n)[a,b]=[b,a%b];
  return a;
}

function fracao(n,d=1n){
  if(d===0n)throw Error("Divisão por zero.");
  if(d<0n){n=-n;d=-d}
  const divisor=mdc(n,d);
  n/=divisor;d/=divisor;
  if(n.toString(2).replace("-","").length>LIMITE_BITS||d.toString(2).length>LIMITE_BITS){
    throw Error("O valor intermediário excede o limite do cálculo.");
  }
  return {n,d};
}

function numero(texto){
  const [inteiro,decimal=""]=texto.split(/[.,]/);
  if(inteiro.length+decimal.length>36)throw Error("Número com mais de 36 algarismos.");
  return fracao(BigInt(inteiro+decimal),10n**BigInt(decimal.length));
}

const aproximar=v=>v.aprox??Number(v.n)/Number(v.d);

function aproximacao(valor){
  if(!Number.isFinite(valor))throw Error("Resultado fora do domínio numérico real.");
  return {aprox:valor};
}

function raizInteira(n){
  if(n<2n)return n;
  let x=1n<<BigInt(Math.ceil(n.toString(2).length/2));
  while(true){
    const y=(x+n/x)/2n;
    if(y>=x)return x;
    x=y;
  }
}

function raiz(v){
  if(v.n<0n||v.aprox<0)throw Error("Raiz quadrada de número negativo.");
  if(v.aprox===undefined){
    const n=raizInteira(v.n),d=raizInteira(v.d);
    if(n*n===v.n&&d*d===v.d)return fracao(n,d);
  }
  return aproximacao(Math.sqrt(aproximar(v)));
}

function binaria(op,a,b){
  if(op==="de")op="*";
  if(op==="^"){
    const e=aproximar(b);
    if(b.d!==1n||Math.abs(e)>32)throw Error("Use expoentes inteiros entre −32 e 32.");
    if(e===0&&aproximar(a)===0)throw Error("Zero elevado a zero está indefinido neste motor.");
    if(a.aprox!==undefined)return aproximacao(a.aprox**e);
    const p=BigInt(Math.abs(e));
    return e<0?fracao(a.d**p,a.n**p):fracao(a.n**p,a.d**p);
  }
  if(op==="/"&&aproximar(b)===0)throw Error("Divisão por zero.");
  if(a.aprox!==undefined||b.aprox!==undefined){
    const x=aproximar(a),y=aproximar(b);
    const operacoes={"+":()=>x+y,"-":()=>x-y,"*":()=>x*y,"/":()=>x/y};
    return aproximacao(operacoes[op]());
  }
  switch(op){
    case "+":return fracao(a.n*b.d+b.n*a.d,a.d*b.d);
    case "-":return fracao(a.n*b.d-b.n*a.d,a.d*b.d);
    case "*":return fracao(a.n*b.n,a.d*b.d);
    case "/":return fracao(a.n*b.d,a.d*b.n);
    default:throw Error("Operação desconhecida.");
  }
}

function tokenizar(texto){
  if(texto.length>300)throw Error("Expressão muito longa.");
  const tokens=texto.match(/\d+(?:[.,]\d+)?|raiz quadrada de|sqrt|de|[+*/^%()\-√]|\S/gu)||[];
  if(!tokens.length||tokens.length>LIMITE_TOKENS)throw Error("Quantidade de termos fora do limite.");
  return tokens;
}

function analisar(tokens){
  let pos=0;
  function expressao(minimo,profundidade){
    if(profundidade>24)throw Error("A expressão tem parênteses ou operadores aninhados demais.");
    const token=tokens[pos++];
    let esquerda;
    if(token==="("){
      esquerda=expressao(0,profundidade+1);
      if(tokens[pos++]!==")")throw Error("Feche os parênteses da expressão.");
    }else if(["-","+","√","sqrt","raiz quadrada de"].includes(token)){
      esquerda={op:token,direita:expressao(3,profundidade+1)};
    }else if(/^\d/.test(token||""))esquerda={literal:token};
    else throw Error("Use somente números e operadores matemáticos permitidos.");

    while(Object.hasOwn(precedencia,tokens[pos])&&precedencia[tokens[pos]]>=minimo){
      const op=tokens[pos++];
      if(op==="%"){esquerda={op,direita:esquerda};continue}
      if(op==="de"&&esquerda.op!=="%")throw Error("Use «porcentagem de valor», como 10% de 25.");
      esquerda={op,esquerda,direita:expressao(precedencia[op]+(op==="^"?0:1),profundidade+1)};
    }
    return esquerda;
  }
  const arvore=expressao(0,0);
  if(pos!==tokens.length)throw Error("Há termos fora da expressão.");
  return arvore;
}

function avaliar(no,passos){
  if(no.literal)return numero(no.literal);
  const b=avaliar(no.direita,passos);
  let resultado;
  if(no.esquerda)resultado=binaria(no.op,avaliar(no.esquerda,passos),b);
  else if(no.op==="%")resultado=binaria("/",b,fracao(100n));
  else if(no.op==="-")resultado=binaria("*",fracao(-1n),b);
  else if(no.op==="+")resultado=b;
  else resultado=raiz(b);
  passos.push(no.op+" → "+formatar(resultado));
  return resultado;
}

function formatar(v){
  if(v.aprox!==undefined)return v.aprox.toLocaleString("pt-BR",{maximumSignificantDigits:12,useGrouping:false});
  if(v.d===1n)return String(v.n);
  let escala=1n;
  for(let i=1;i<=12;i++){
    escala*=10n;
    if(escala%v.d===0n){
      const n=(v.n<0n?-v.n:v.n)*(escala/v.d);
      const texto=String(n).padStart(i+1,"0");
      return (v.n<0n?"-":"")+texto.slice(0,-i)+","+texto.slice(-i);
    }
  }
  return v.n+"/"+v.d;
}

export function calcular(expressao){
  const fonte=expressao.toLowerCase().replace(/[×·]/g,"*").replace(/÷/g,"/").replace(/−/g,"-")
    .replace(/²/g,"^2").replace(/³/g,"^3");
  const passos=[];
  const v=avaliar(analisar(tokenizar(fonte)),passos);
  return {texto:formatar(v),valor:aproximar(v),exato:v.aprox===undefined,passos};
}

export function verificarMatematica(texto,proprio){
  const expressao=texto.trim().replace(/^(?:quanto (?:é|da|dá)|calcule|calcular|qual (?:é )?o resultado de)\s+/iu,"")
    .replace(/[?!]+$/,"");
  if(!/^(?:[-+(√\d]|sqrt\b|raiz quadrada de\b)/iu.test(expressao)||
      !/[+*/^%×·÷−²³√-]|sqrt|raiz/i.test(expressao)||/[=;:]/.test(expressao)||
      !/^[\d\s.,+*/^%()×·÷−²³√-]+$/u.test(expressao.replace(/\b(?:raiz quadrada de|sqrt|de)\b/gi,"")))return null;
  try{
    const r=calcular(expressao);
    const detalhes=["Expressão: "+expressao,...r.passos.slice(0,24)];
    if(Number.isFinite(proprio.valor)&&Math.abs(proprio.valor-r.valor)>1e-9*Math.max(1,Math.abs(r.valor))){
      detalhes.push("Motor aprendido: "+proprio.valor+".");
      return {tipo:"contradicao",nivel:"Divergência numérica",texto:"O cálculo dá "+r.texto+
        ", mas a operação aprendida estimou "+proprio.valor+". Posso revisar os exemplos com você.",detalhes};
    }
    if(Number.isFinite(proprio.valor)){
      return {...proprio,detalhes:[...(proprio.detalhes||[]),"Verificação independente: "+r.texto+"."]};
    }
    return {tipo:"calculo",nivel:r.exato?"Cálculo racional exato":"Aproximação numérica",
      texto:(r.exato?"O resultado é ":"O resultado aproximado é ")+r.texto+".",detalhes};
  }catch(e){
    return {tipo:"limite-matematico",nivel:"Expressão sem resultado",texto:e.message,detalhes:[expressao]};
  }
}
