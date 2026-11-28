/** @author RNCWEB — Renan Pereira Fabres | @version 0.6.0 */
import {resumoModular} from "./modular.js";
const $=id=>document.getElementById("mod-"+id);
const NS="http://www.w3.org/2000/svg";
function el(t,v,p){const e=document.createElement(t);if(v!==null)e.textContent=v;if(p)p.append(e);return e}
function svg(t,a,p){const e=document.createElementNS(NS,t);for(const [k,v] of Object.entries(a))e.setAttribute(k,String(v));if(p)p.append(e);return e}
const fmt=n=>Number(n.toPrecision(5)).toLocaleString("pt-BR",{maximumFractionDigits:8});
function item(p,t,v){const e=el("div",null,p);e.className="mod-item";el("strong",t,e);el("small",v,e);return e}
export function renderModular(c,acoes){
  const d=c.modular||{},r=resumoModular(c),metricas=$("metricas");metricas.replaceChildren();
  for(const [n,v] of [["Redes salvas",r.redes.length],["Unidades armazenadas",r.unidades],["Sinapses internas",r.conexoes],["Pontes ativas",r.pontes.filter(p=>p.ativa).length],["Conexões entre redes",r.conexoesEntreRedes]]){const b=el("div",null,metricas);el("strong",String(v),b);el("small",n,b)}
  const sel=$("alvo"),old=sel.value,ops=Object.keys(c.operacoes);
  if([...sel.options].map(e=>e.value).join("|")!==ops.join("|")){sel.replaceChildren();for(const k of ops){const o=el("option",k,sel);o.value=k}if(ops.includes(old))sel.value=old}
  const g=$("grafo"),info=$("info");g.replaceChildren();info.replaceChildren();
  const ativos=r.pontes.filter(p=>p.ativa),origens=new Set(ativos.flatMap(p=>p.fontes.map(f=>f.chave)));
  const redes=[...r.redes].sort((a,b)=>Number(origens.has(b.chave))-Number(origens.has(a.chave))).slice(0,24);
  const alvos=ativos.slice(0,12),vis=redes.length,W=Math.max(250,Math.floor(g.clientWidth));
  const maxCols=Math.max(1,Math.min(4,Math.floor((W-20)/146))),cols=Math.min(maxCols,Math.max(1,Math.ceil(Math.sqrt(vis||1)))),linhas=Math.ceil(vis/cols);
  if(!vis){
    el("p","As redes de operações ensinadas aparecem aqui.",g);
    el("a","Ensinar uma operação",g).href="#ensino";
  }
  else{
    const H=Math.max(132,linhas*78+Math.ceil(alvos.length/maxCols)*80+16),S=svg("svg",{viewBox:"0 0 "+W+" "+H,role:"group","aria-label":"Redes e pontes aprendidas"},g);
    const pos=new Map(redes.map((n,i)=>[n.chave,{x:(i%cols+.5)*W/cols,y:42+Math.floor(i/cols)*78}]));
    const dst=new Map(alvos.map((p,i)=>[p.alvo,{x:(i%maxCols+.5)*W/maxCols,y:linhas*78+42+Math.floor(i/maxCols)*80}]));
    for(const p of alvos)for(const f of p.fontes){const a=pos.get(f.chave),b=dst.get(p.alvo);if(!a||!b)continue;svg("path",{d:"M"+a.x+" "+(a.y+14)+" Q"+a.x+" "+((a.y+b.y)/2)+" "+b.x+" "+(b.y-14),stroke:f.peso<0?"#c99b72":"#8ad4b9","stroke-width":Math.min(4,1+Math.abs(f.peso)),fill:"none",opacity:.7},S)}
    function node(p,n,sub,cb,color){const a=svg("g",{role:"button",tabindex:0,"aria-label":n,style:"cursor:pointer"},S);svg("rect",{x:p.x-68,y:p.y-23,width:136,height:46,rx:8,fill:"#182d2c",stroke:color},a);svg("circle",{cx:p.x-55,cy:p.y-5,r:3.5,fill:color},a);const t=svg("text",{x:p.x+4,y:p.y-2,"text-anchor":"middle","font-size":12,fill:"#e1e9e4"},a);t.textContent=n.length>17?n.slice(0,16)+"…":n;svg("text",{x:p.x,y:p.y+13,"text-anchor":"middle","font-size":10,fill:"#a8c2b8"},a).textContent=sub;svg("title",{},a).textContent=n;a.addEventListener("click",cb);a.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();cb()}})}
    for(const n of redes)node(pos.get(n.chave),n.chave,n.unidades+" unidades · "+n.conexoes+" sinapses",()=>{info.replaceChildren();item(info,n.chave,"Época "+n.epoca+" · "+n.unidades+" unidades · "+n.conexoes+" sinapses ativas");const b=el("button","Abrir laboratório",info);b.onclick=()=>acoes.abrirRede(n.chave)},"#8ad4b9");
    for(const p of alvos)node(dst.get(p.alvo),"Ponte: "+p.alvo,p.fontes.length+" sinais · erro "+fmt(p.maximo*100)+"%",()=>{info.replaceChildren();item(info,p.alvo,"Viés "+fmt(p.vies)+" · escala "+fmt(p.escala));for(const f of p.fontes)item(info,f.chave,"Peso: "+fmt(f.peso))},"#c8ad72");
    if(r.redes.length>vis||ativos.length>alvos.length)el("p","Mapa parcial (24 redes e 12 pontes); as contagens incluem todas as redes.",g);
  }
  const ps=$("pontes");ps.replaceChildren();if(!r.pontes.length)el("p","Nenhuma ponte aprendida.",ps);
  for(const p of r.pontes){const b=item(ps,p.alvo,(p.ativa?"Ativa":"Desatualizada — reajuste necessário")+" · erro registrado "+fmt(p.maximo*100)+"%");for(const f of p.fontes)el("small",f.chave+" × "+fmt(f.peso),b)}
  const ctx=$("contexto");ctx.replaceChildren();if(d.contexto)item(ctx,"Último resultado: "+fmt(d.contexto.valor),d.contexto.texto);else el("p","Nenhum resultado numérico armazenado.",ctx);
  const fluxo=$("fluxo");fluxo.replaceChildren();if(!d.fluxo?.length)el("p","Converse com Ayni para registrar uma interação.",fluxo);
  for(const e of d.fluxo||[])item(fluxo,e.origem+" → "+e.destino,e.dado);
  const ev=$("eventos");ev.replaceChildren();if(!d.eventos?.length)el("p","Nenhuma avaliação de ponte.",ev);
  for(const e of d.eventos||[])item(ev,e.tipo+" · "+e.alvo,e.detalhe);
}
