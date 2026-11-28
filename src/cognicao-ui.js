/** @author RNCWEB — Renan Pereira Fabres | @version 0.6.0 | @copyright 2026 RNCWEB */
import {cognicaoNova,curiosidade} from "./cognicao.js";
const $=id=>document.getElementById(id);
const NS="http://www.w3.org/2000/svg";
function el(tag,t,p,cls){const e=document.createElement(tag);if(t!==null)e.textContent=t;if(cls)e.className=cls;if(p)p.append(e);return e}
function svg(tag,attrs,p){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(p)p.append(e);return e}
function vazio(p,t){el("p",t,p,"cog-vazio")}
function rastro(p,u){p.replaceChildren();if(!u){vazio(p,"Nenhuma consulta processada.");return}el("small",u.nivel,p,"cog-etiqueta");el("h4",u.pergunta,p);el("p",u.texto,p);for(const t of u.detalhes||[])el("div",t,p,"cog-passo")}
function relacoes(p,rs,remover){
  p.replaceChildren();if(!rs.length){vazio(p,"Nenhuma relação ensinada.");return}
  for(const r of rs){const linha=el("div",null,p,"cog-item"),t=el("div",null,linha);el("strong",r.s,t);el("small",(r.tipo==="isa"?" é ":" não é ")+r.o,t);if(remover){const b=el("button","Remover",linha);b.type="button";b.onclick=()=>remover(r)}}
}
export function renderCognicao(c,acoes){
  const d=c.cognicao??=cognicaoNova(),rs=d.relacoes,conceitos=[...new Set(rs.flatMap(r=>[r.s,r.o]))];
  const m=$("cog-metricas");m.replaceChildren();
  const lacunas=curiosidade(c);
  for(const [k,v] of [["Conceitos",conceitos.length],["Relações",rs.length],["Questões em aberto",lacunas.length],["Experiências",d.episodios.length]]){const b=el("div",null,m);el("strong",String(v),b);el("small",k,b)}
  const mapa=$("cog-grafo");mapa.replaceChildren();const nota=$("cog-grafo-nota");
  if(!conceitos.length){vazio(mapa,"Ensine uma relação para começar seu grafo.");nota.textContent="";}
  else{
    const ns=conceitos.slice(0,24),vis=rs.filter(r=>ns.includes(r.s)&&ns.includes(r.o)).slice(0,60);
    const cols=Math.min(4,Math.max(2,Math.ceil(Math.sqrt(ns.length)))),rows=Math.ceil(ns.length/cols);
    const w=640,h=Math.max(210,rows*84+50),S=svg("svg",{viewBox:"0 0 "+w+" "+h,role:"img","aria-label":"Grafo de relações ensinadas"},mapa);
    const defs=svg("defs",{},S),marker=svg("marker",{id:"cog-seta",viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:5,markerHeight:5,orient:"auto-start-reverse"},defs);svg("path",{d:"M0 0 L10 5 L0 10Z",fill:"#6b9f94"},marker);
    const pos=new Map(ns.map((n,i)=>[n,{x:(i%cols+.5)*w/cols,y:45+Math.floor(i/cols)*84}]));
    for(const r of vis){const a=pos.get(r.s),b=pos.get(r.o),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;svg("path",{d:"M"+(a.x+dx/len*14)+" "+(a.y+dy/len*14)+" L"+(b.x-dx/len*16)+" "+(b.y-dy/len*16),stroke:r.tipo==="isa"?"#6b9f94":"#d4a58b","stroke-width":1.5,"stroke-dasharray":r.tipo==="nao"?"5 4":"none","marker-end":"url(#cog-seta)",fill:"none",opacity:.8},S)}
    for(const n of ns){const p=pos.get(n),g=svg("g",{},S);svg("circle",{cx:p.x,cy:p.y,r:14,fill:"#233d36",stroke:"#9dd1bd","stroke-width":1.5},g);svg("circle",{cx:p.x,cy:p.y,r:5,fill:"#a9dbc3"},g);const t=svg("text",{x:p.x,y:p.y+30,"text-anchor":"middle",fill:"#e0e9df","font-size":12},g);t.textContent=n.length>20?n.slice(0,19)+"…":n;svg("title",{},g).textContent=n}
    nota.textContent=ns.length<conceitos.length||vis.length<rs.length?"Visualização parcial; todas as relações estão na lista abaixo.":"";
  }
  relacoes($("cog-relacoes"),rs,acoes.remover);
  const q=$("cog-duvidas");q.replaceChildren();
  if(!lacunas.length)vazio(q,"Nenhuma lacuna detectada nas consultas e exemplos atuais.");
  for(const item of lacunas){const b=el("div",null,q,"cog-item"),d=el("div",null,b);el("small",item.tipo,d);el("strong",item.texto,d);const btn=el("button",item.acao==="revisar"?"Revisar":"Responder",b);btn.onclick=()=>acoes.responder(item)}
  rastro($("cog-rastro"),d.ultima);
}
export function renderMemorias(c){
  const d=c.cognicao??=cognicaoNova();relacoes($("mem-relacoes"),d.relacoes);
  const p=$("mem-episodios");p.replaceChildren();if(!d.episodios.length)vazio(p,"Nenhuma conversa registrada ainda.");
  for(const e of d.episodios.slice(0,30)){const b=el("div",null,p,"registro");el("small",new Date(e.data).toLocaleString("pt-BR")+" · "+e.tipo,b);el("strong",e.pergunta,b);el("p",e.resposta,b)}
  rastro($("mem-operacional"),d.ultima);
}
