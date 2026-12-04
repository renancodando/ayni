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

function analisar(tokens,variaveis=[]){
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
    }else if(variaveis.includes(token))esquerda={variavel:token};
    else if(/^\d/.test(token||""))esquerda={literal:token};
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

const zero=fracao(0n),um=fracao(1n);
const somar=(a,b)=>binaria("+",a,b),subtrair=(a,b)=>binaria("-",a,b);
const mult=(a,b)=>binaria("*",a,b),div=(a,b)=>binaria("/",a,b);
const escalar=(v,k)=>v.map(n=>mult(n,k));
const constante=v=>v[0].n===0n&&v[1].n===0n;

function formaLinear(no){
  if(no.variavel)return [no.variavel==="x"?um:zero,no.variavel==="y"?um:zero,zero];
  if(no.literal)return [zero,zero,numero(no.literal)];
  const v=formaLinear(no.direita);
  if(!no.esquerda){
    if(no.op==="-")return escalar(v,fracao(-1n));
    if(no.op==="+")return v;
    throw Error("Use coeficientes racionais na equação.");
  }
  const u=formaLinear(no.esquerda);
  if(no.op==="+"||no.op==="-")return u.map((n,i)=>binaria(no.op,n,v[i]));
  if(no.op==="*"&&(constante(u)||constante(v)))return constante(u)?escalar(v,u[2]):escalar(u,v[2]);
  if(no.op==="/"&&constante(v))return escalar(u,div(um,v[2]));
  throw Error("A equação precisa ser linear em x e y.");
}

function equacao(texto){
  const partes=texto.split("=");
  if(partes.length!==2)throw Error("Use um sinal de igualdade por equação.");
  const ler=t=>{
    if(!/^[\dxy\s.,+*/()\-]+$/.test(t))throw Error("Use somente x, y e operações racionais.");
    const tokens=tokenizar(t),explicitos=[];
    for(const [i,atual] of tokens.entries()){
      const anterior=tokens[i-1]||"";
      if(/[\dxy)]$/.test(anterior)&&/^[xy(]/.test(atual))explicitos.push("*");
      explicitos.push(atual);
    }
    return formaLinear(analisar(explicitos,["x","y"]));
  };
  const a=ler(partes[0]),b=ler(partes[1]);
  return [subtrair(a[0],b[0]),subtrair(a[1],b[1]),subtrair(b[2],a[2])];
}

export function resolverSistema(texto){
  const partes=texto.trim().toLowerCase().replace(/[×·]/g,"*").replace(/÷/g,"/").replace(/−/g,"-").split(/[;\n]+/).filter(s=>s.trim());
  if(partes.length<1||partes.length>2)throw Error("Use uma equação ou duas equações separadas por ponto e vírgula.");
  const formas=partes.map(equacao),[[a,b,c]]=formas;
  const passos=formas.map(([u,v,w])=>formatar(u)+"·x + "+formatar(v)+"·y = "+formatar(w));
  if(formas.some(([u,v,w])=>u.n===0n&&v.n===0n&&w.n!==0n)){
    return {estado:"impossivel",passos};
  }
  const ativas=formas.filter(([u,v])=>u.n!==0n||v.n!==0n);
  if(!ativas.length)return {estado:"indeterminado",passos};
  if(ativas.length===1){
    const [u,v,w]=ativas[0];
    if(u.n!==0n&&v.n!==0n)return {estado:"indeterminado",passos};
    const valor=div(w,u.n===0n?v:u),s=u.n===0n?"y":"x";
    return {estado:"solucao",texto:s+" = "+formatar(valor),passos};
  }
  const [, [d,e,f]]=ativas;
  const det=subtrair(mult(a,e),mult(b,d)),detX=subtrair(mult(c,e),mult(b,f)),detY=subtrair(mult(a,f),mult(c,d));
  passos.push("Determinante = "+formatar(det));
  if(det.n===0n)return {estado:detX.n===0n&&detY.n===0n?"indeterminado":"impossivel",passos};
  const x=div(detX,det),y=div(detY,det);
  if(formas.some(([u,v,w])=>subtrair(somar(mult(u,x),mult(v,y)),w).n!==0n)){
    throw Error("A solução falhou na verificação por substituição.");
  }
  passos.push("Substituição validada nas duas equações.");
  return {estado:"solucao",texto:"x = "+formatar(x)+" e y = "+formatar(y),passos};
}

const unidades=Object.freeze({
  km:["comprimento",fracao(1000n)],m:["comprimento",um],cm:["comprimento",fracao(1n,100n)],
  mm:["comprimento",fracao(1n,1000n)],kg:["massa",fracao(1000n)],g:["massa",um],
  mg:["massa",fracao(1n,1000n)],h:["tempo",fracao(3600n)],min:["tempo",fracao(60n)],s:["tempo",um],
  l:["volume",um],ml:["volume",fracao(1n,1000n)],
});

function verificarExtensoes(texto){
  const t=texto.trim().toLowerCase().replace(/[?!]+$/,"");
  const m=t.match(/^(?:resolva|solucione)(?: (?:a equa[cç][aã]o|o sistema))?\s*:?\s+(.+)$/s);
  if(m&&m[1].includes("=")&&/[xy]/.test(m[1])){
    const r=resolverSistema(m[1]);
    const saida={impossivel:"O sistema é incompatível.",indeterminado:"O sistema tem infinitas soluções.",solucao:r.texto+"."};
    return {tipo:"calculo",nivel:"Álgebra linear racional",texto:saida[r.estado],detalhes:r.passos};
  }
  const conv=t.match(/^(?:converta|quanto (?:é|são)) ([+-]?\d+(?:[.,]\d+)?) ?([a-z]{1,3}) (?:em|para) ([a-z]{1,3})$/u);
  if(conv&&Object.hasOwn(unidades,conv[2])&&Object.hasOwn(unidades,conv[3])){
    const [,s,a,b]=conv,u=unidades[a],v=unidades[b];
    if(u[0]!==v[0])throw Error("As unidades têm dimensões incompatíveis.");
    const n=s.startsWith("-")?mult(numero(s.slice(1)),fracao(-1n)):numero(s.replace(/^\+/,""));
    return {tipo:"calculo",nivel:"Conversão racional",texto:formatar(div(mult(n,u[1]),v[1]))+" "+b+".",
      detalhes:["Unidade-base: "+u[0],"Fatores exatos "+formatar(u[1])+" e "+formatar(v[1])+"."]};
  }
  const prob=t.match(/^(?:qual (?:é )?a )?probabilidade (?:de )?(\d+) (?:em|de) (\d+)$/u);
  if(prob){
    const a=numero(prob[1]),b=numero(prob[2]);
    if(b.n===0n||a.n>b.n)throw Error("Informe entre zero e o total de resultados equiprováveis.");
    const r=div(a,b);
    return {tipo:"calculo",nivel:"Probabilidade em resultados equiprováveis",
      texto:formatar(mult(r,fracao(100n)))+"%.",detalhes:["Resultados favoráveis divididos pelos resultados equiprováveis."]};
  }
  return null;
}

export function verificarMatematica(texto,proprio){
  try{
    const extensao=verificarExtensoes(texto);
    if(extensao)return extensao;
  }catch(e){
    return {tipo:"limite-matematico",nivel:"Expressão sem resultado",texto:e.message,detalhes:[texto]};
  }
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
