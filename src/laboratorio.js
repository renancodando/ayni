/** @author RNCWEB — Renan Pereira Fabres
 * @version 0.3.0
 * @copyright 2026 RNCWEB
 * @module laboratorio
 */
import { criar, frente, epoca, validarRede } from "./rede.js";
const $=id=>document.getElementById("lab-"+id);
const NS="http://www.w3.org/2000/svg";
export function restaurarRedes(d,novo){
  novo.redes={};
  if(!d?.redes||typeof d.redes!=="object")return;
  for(const [k,m] of Object.entries(d.redes).slice(0,200)){
    const i=k.lastIndexOf(":");const nome=k.slice(0,i);
    if(Object.hasOwn(novo.operacoes,nome)&&validarRede(m)&&k===nome+":"+m.tipo&&m.assinatura===JSON.stringify(novo.operacoes[nome].exemplos))novo.redes[k]=m;
  }
}
export function laboratorio(obter,salvar){
  let timer=null,selecionado=[1,0],animar=false,ultimo=null,ref=null;
  const chave=()=>$("op").value+":"+$("tipo").value;
  const exemplos=()=>obter().operacoes[$("op").value]?.exemplos||[];
  function modelo(criarNovo=false){
    const c=obter(),ex=exemplos();if(!ex.length)return null;
    c.redes??={};const k=chave(),m=c.redes[k];
    if(m?.assinatura===JSON.stringify(ex))return m;
    if(criarNovo){c.redes[k]=criar($("tipo").value,ex);return c.redes[k]}
    return null;
  }
  function parar(){clearTimeout(timer);timer=null;$("treinar").textContent="Treinar"}
  function atualizar(){
    if(ref!==obter()){parar();ref=obter();ultimo=null}
    const op=$("op"),anterior=op.value,nomes=Object.keys(obter().operacoes);
    if(nomes.join("|")!==[...op.options].map(o=>o.value).join("|")){
      op.replaceChildren();for(const nome of nomes){const o=document.createElement("option");o.value=nome;o.textContent=nome;op.append(o)}
      if(nomes.includes(anterior))op.value=anterior;
    }
    if($("rede").closest("[hidden]"))return;
    desenhar();
  }
  function entrada(){
    const a=$("a").valueAsNumber,b=$("b").valueAsNumber;
    if(![a,b].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))throw Error("Entradas inválidas.");
    return [a,b];
  }
  function passo(){
    const m=modelo(true);if(!m)throw Error("Ensine uma operação antes.");
    const taxa=$("taxa").valueAsNumber;
    if(!Number.isFinite(taxa)||taxa<.001||taxa>.1)throw Error("Taxa entre 0,001 e 0,1.");
    const copia=structuredClone(m);
    epoca(copia,exemplos(),taxa);if(!validarRede(copia))throw Error("Treinamento instável.");
    obter().redes[chave()]=copia;ultimo=null;desenhar();
  }
  function loop(){
    try{passo();if(modelo().epoca%10===0)salvar();timer=setTimeout(loop,1000/Number($("vel").value))}
    catch(e){parar();$("status").textContent=e.message;salvar()}
  }
  function interromper(){if(timer!==null){parar();salvar()}}
  $("treinar").onclick=()=>{if(timer!==null){interromper();return}try{if(!modelo(true))throw Error("Ensine uma operação antes.");$("treinar").textContent="Pausar";loop()}catch(e){$("status").textContent=e.message}};
  $("passo").onclick=()=>{interromper();try{passo();salvar()}catch(e){$("status").textContent=e.message}};
  $("reiniciar").onclick=()=>{interromper();if(!exemplos().length)return;if(confirm("Reiniciar apenas esta rede experimental?")){delete obter().redes?.[chave()];ultimo=null;modelo(true);salvar();desenhar()}};
  $("estimular").onclick=()=>{try{const m=modelo(true);if(!m)throw Error("Ensine uma operação antes.");ultimo=frente(m,...entrada());salvar();animar=true;desenhar();animar=false}catch(e){$("status").textContent=e.message}};
  for(const id of ["op","tipo"]){$(id).addEventListener("change",()=>{interromper();ultimo=null;selecionado=[1,0];desenhar()})}
  for(const id of ["modo","zoom","a","b"]){$(id).addEventListener("change",()=>{ultimo=null;desenhar()})}
  document.addEventListener("visibilitychange",()=>{if(document.hidden)interromper()});
  function svg(tag,attrs={},parent){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(parent)parent.append(e);return e}
  function texto(parent,x,y,t){const e=svg("text",{x,y,fill:"#b4c5c1","font-size":11,"text-anchor":"middle"},parent);e.textContent=t;return e}
  function fmt(v){return Number(v.toPrecision(4)).toString()}
  function grafico(id){const c=$(id),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);g.fillStyle="#101819";g.fillRect(0,0,c.width,c.height);return [g,c.width,c.height]}
  function vazio(g,w,h,t){g.fillStyle="#a6b5a9";g.font="13px system-ui";g.textAlign="center";g.fillText(t,w/2,h/2);g.textAlign="start"}
  function linha(id,valores){
    const [g,w,h]=grafico(id);if(!valores?.length){vazio(g,w,h,"Sem dados");return}
    const min=Math.min(0,...valores),max=Math.max(1e-9,...valores),range=max-min||1;
    g.strokeStyle="#34463f";g.beginPath();g.moveTo(25,h-20);g.lineTo(w-10,h-20);g.stroke();
    g.strokeStyle="#7ee6cf";g.lineWidth=2;g.beginPath();valores.forEach((v,i)=>{const x=25+(w-35)*i/Math.max(1,valores.length-1),y=8+(h-28)*(max-v)/range;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.fillStyle="#a6b5a9";g.font="11px monospace";g.fillText(fmt(max),2,12);g.fillText(fmt(min),2,h-5);
  }
  function barras(id,vs){const [g,w,h]=grafico(id);if(!vs?.length){vazio(g,w,h,"Sem dados");return}const max=Math.max(1e-9,...vs.map(Math.abs));const dx=(w-20)/vs.length;g.strokeStyle="#52645e";g.beginPath();g.moveTo(10,h/2);g.lineTo(w-10,h/2);g.stroke();vs.forEach((v,i)=>{g.fillStyle=v<0?"#cda46b":"#66cdb6";const y=v/max*(h/2-12);g.fillRect(10+i*dx,y>=0?h/2-y:h/2,Math.max(1,dx-2),Math.abs(y))})}
  function graficos(m,f){
    linha("loss",m?.perdas);
    const pesos=m?.camadas.flatMap(c=>c.w.flat())||[];
    const [g,w,h]=grafico("pesos");if(pesos.length){const cols=Math.ceil(Math.sqrt(pesos.length*2)),rows=Math.ceil(pesos.length/cols),max=Math.max(1e-9,...pesos.map(Math.abs));pesos.forEach((p,i)=>{g.fillStyle=p<0?"rgba(235,167,79,"+(.12+.88*Math.abs(p)/max)+")":"rgba(72,218,186,"+(.12+.88*Math.abs(p)/max)+")";g.fillRect(i%cols*w/cols,Math.floor(i/cols)*h/rows,w/cols-1,h/rows-1)})}else vazio(g,w,h,"Sem pesos");
    const [r,rw,rh]=grafico("raster");if(f?.raster){const dx=rw/f.raster.length,dy=rh/f.raster[0].length;f.raster.forEach((col,t)=>col.forEach((v,j)=>{if(v){r.fillStyle=j<4?"#e2b16a":"#73dbc2";r.fillRect(t*dx,j*dy,Math.max(1,dx-2),Math.max(1,dy-2))}}))}else vazio(r,rw,rh,"Disponível no modelo LIF");
    linha("potencial",f?.tracos?.map(t=>t[selecionado[0]===1?selecionado[1]:0]??0));
    const bins=Array(12).fill(0);const max=Math.max(1e-9,...pesos.map(Math.abs));for(const p of pesos)bins[Math.min(11,Math.max(0,Math.floor((p/max+1)*6)))]++;barras("dist",pesos.length?bins:[]);barras("taxas",f?.ativacoes.flat());
  }
  function desenhar(){
    const m=modelo(),wrap=$("rede"),metricas=$("metricas"),modo=$("modo").value;
    $("rede").closest("#laboratorio").dataset.modo=modo;wrap.replaceChildren();metricas.replaceChildren();
    if(!m){$("status").textContent=exemplos().length?"Clique em Treinar ou Propagar para criar a rede.":"Ensine uma operação para começar.";$("inspecao").textContent="Nenhuma rede experimental ativa.";graficos(null,null);return}
    let f;try{f=ultimo||frente(m,...entrada())}catch(e){$("status").textContent=e.message;return}
    const total=m.camadas.reduce((s,c)=>s+c.w.length,0),conexoes=m.camadas.reduce((s,c)=>s+c.w.flat().length,0);
    for(const [k,v] of [["Unidades",total],["Conexões",conexoes],["Épocas",m.epoca],["Erro treino",m.perdas.length?fmt(m.perdas.at(-1)):"—"],["Saída",fmt(f.valor)],["Impulsos",f.raster?f.raster.flat().reduce((s,v)=>s+v,0):"—"]]){const d=document.createElement("div"),s=document.createElement("strong"),l=document.createElement("small");s.textContent=v;l.textContent=k;d.append(s,l);metricas.append(d)}
    $("status").textContent=m.tipo==="snn"?"LIF · pesos de entrada fixos; leitura treinável":"MLP · retropropagação em todas as camadas";
    $("legenda").textContent=modo==="organico"?"Morfologia ilustrativa · dados reais":modo==="fluxo"?"Fluxo das contribuições reais":"Arquitetura computacional";
    const S=svg("svg",{viewBox:"0 0 760 440",width:(Number($("zoom").value)*100)+"%",role:"img","aria-label":"Rede experimental com "+total+" unidades"},wrap);
    const pos=f.ativacoes.map((col,l)=>col.map((v,j)=>({x:60+l*640/(f.ativacoes.length-1),y:50+(j+1)*340/(col.length+1),v})));
    m.camadas.forEach((c,l)=>c.w.forEach((linha,j)=>linha.forEach((w,i)=>{
      const a=pos[l][i],b=pos[l+1][j],cor=w<0?"#d9a55f":"#65d9c4",forca=Math.abs(w*a.v);
      const d=modo==="organico"?"M "+a.x+" "+a.y+" Q "+((a.x+b.x)/2)+" "+(a.y+(j%3-1)*50)+" "+b.x+" "+b.y:"M "+a.x+" "+a.y+" L "+b.x+" "+b.y;
      const edge=svg("path",{d,fill:"none",stroke:cor,"stroke-opacity":Math.min(.85,.13+Math.abs(w)*.42),"stroke-width":Math.min(4,.5+Math.abs(w)*1.3)},S);
      const title=svg("title",{},edge);title.textContent="Peso "+fmt(w)+" · contribuição "+fmt(w*a.v);
      if((modo==="fluxo"||animar)&&forca>1e-5){const p=svg("circle",{r:Math.min(4,1.5+forca),fill:cor,opacity:.9},S);if(animar&&!matchMedia("(prefers-reduced-motion: reduce)").matches)svg("animateMotion",{path:d,dur:(.6+l*.3)+"s",repeatCount:"1",fill:"freeze"},p);else{p.setAttribute("cx",(a.x+b.x)/2);p.setAttribute("cy",(a.y+b.y)/2)}}
    })));
    pos.forEach((col,l)=>{texto(S,col[0].x,24,l===0?"ENTRADA":l===pos.length-1?"SAÍDA":"CAMADA "+l);col.forEach((p,j)=>{
      const n=svg("g",{role:"button",tabindex:0,"aria-label":"Camada "+l+", unidade "+j},S);
      if(modo==="organico"&&l>0){for(let k=0;k<6;k++){const ang=k*Math.PI/3+j;const x=p.x+Math.cos(ang)*17,y=p.y+Math.sin(ang)*17;svg("path",{d:"M "+p.x+" "+p.y+" L "+x+" "+y+" l "+Math.cos(ang+.5)*8+" "+Math.sin(ang+.5)*8,stroke:"#83bbaa","stroke-width":.7,fill:"none"},n)}}
      svg("circle",{cx:p.x,cy:p.y,r:8,fill:Math.abs(p.v)>.01?"#72d9bd":"#263b3c",stroke:selecionado[0]===l&&selecionado[1]===j?"#fff":"#6b9e94","stroke-width":1.5},n);
      if(col.length<=8)texto(n,p.x,p.y+20,fmt(p.v));
      const t=svg("title",{},n);t.textContent="Ativação "+fmt(p.v);
      const select=()=>{selecionado=[l,j];inspecionar(m,f);graficos(m,f)};n.addEventListener("click",select);n.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select()}});
    })});
    inspecionar(m,f);graficos(m,f);
  }
  function inspecionar(m,f){let [l,j]=selecionado;if(!f.ativacoes[l]?.length||j>=f.ativacoes[l].length){l=1;j=0;selecionado=[l,j]}const camada=m.camadas[l-1];$("inspecao").textContent="Camada "+l+" · unidade "+j+" · ativação "+fmt(f.ativacoes[l][j])+(camada?" · viés "+fmt(camada.b[j])+" · pesos ["+camada.w[j].map(fmt).join(", ")+"]":" · entrada codificada")}
  return {atualizar,interromper};
}
