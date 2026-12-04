// Subconjunto de Markdown renderizado com nós DOM e sem interpretar HTML.
function emLinha(pai,texto){
  const padrao=/(`([^`\n]+)`|\*\*([^*\n]+)\*\*|\$([^$\n]+)\$)/g;
  let pos=0;
  for(const r of texto.matchAll(padrao)){
    pai.append(document.createTextNode(texto.slice(pos,r.index)));
    const n=document.createElement(r[3]?"strong":"code");
    n.textContent=r[2]||r[3]||r[4];
    if(r[4]){n.className="formula-inline";n.setAttribute("aria-label","Expressão "+r[4])}
    pai.append(n);pos=r.index+r[0].length;
  }
  pai.append(document.createTextNode(texto.slice(pos)));
}

function celulas(linha){
  return linha.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(t=>t.trim());
}

export function dividirMensagem(texto){
  const linhas=texto.split(/\r?\n/u),partes=[];
  let i=0;
  while(i<linhas.length){
    const atual=linhas[i];
    const delimitador=atual.match(/^\s*```[A-Za-z0-9+-]{0,20}\s*$/);
    if(delimitador){
      const codigo=[];i++;
      while(i<linhas.length&&!/^\s*```\s*$/.test(linhas[i]))codigo.push(linhas[i++]);
      if(i<linhas.length)i++;
      partes.push({tipo:"codigo",texto:codigo.join("\n")});
    }else if(atual.includes("|")&&linhas[i+1]?.includes("|")&&celulas(linhas[i+1]).every(t=>/^:?-{3,}:?$/.test(t))){
      const cab=celulas(atual),separador=celulas(linhas[i+1]);
      if(cab.length<2||cab.length>10||cab.length!==separador.length){
        partes.push({tipo:"texto",texto:atual});i++;continue;
      }
      const dados=[];i+=2;
      while(i<linhas.length&&linhas[i].includes("|")&&dados.length<30){
        const row=celulas(linhas[i]);
        if(row.length!==cab.length)break;
        dados.push(row);i++;
      }
      partes.push({tipo:"tabela",cab,dados});
    }else{
      partes.push({tipo:"texto",texto:atual});
      i++;
    }
  }
  return partes;
}

export function formatarResposta(p,texto){
  if(!/\n|`|\*\*|\$/.test(texto)){p.textContent=texto;return}
  const saida=document.createDocumentFragment();
  const partes=dividirMensagem(texto);
  if(partes.every(b=>b.tipo==="texto")){
    p.replaceChildren();
    emLinha(p,texto);
    return;
  }
  for(const b of partes){
    if(b.tipo==="codigo"){
      const pre=document.createElement("pre"),code=document.createElement("code");
      code.textContent=b.texto;pre.append(code);saida.append(pre);
    }else if(b.tipo==="tabela"){
      const wrap=document.createElement("div"),t=document.createElement("table");
      wrap.className="tabela-resposta";wrap.tabIndex=0;wrap.setAttribute("aria-label","Tabela da resposta");
      const cab=t.createTHead(),corpo=t.createTBody();
      for(const [i,linha] of [b.cab,...b.dados].entries()){
        const tr=(i===0?cab:corpo).insertRow();
        for(const valor of linha){
          const n=document.createElement(i===0?"th":"td");
          if(i===0)n.scope="col";
          emLinha(n,valor);tr.append(n);
        }
      }
      wrap.append(t);saida.append(wrap);
    }else if(b.texto.trim()){
      const paragrafo=document.createElement("p");
      emLinha(paragrafo,b.texto);saida.append(paragrafo);
    }
  }
  p.replaceWith(saida);
}
