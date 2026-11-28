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
  const mapa=$("cog-grafo"), detalhe=$("cog-selecionado");mapa.replaceChildren();const nota=$("cog-grafo-nota");
  detalhe.replaceChildren();detalhe.hidden=true;
  if(!conceitos.length){
    vazio(mapa,"As relações confirmadas aparecem como conexões.");
    el("a","Ensinar uma relação",mapa).href="#ensino";
    nota.textContent="";
  }
  else{
    const ns=conceitos.slice(0,24), vis=rs.filter(r=>ns.includes(r.s)&&ns.includes(r.o)).slice(0,60);
    const w=Math.max(250,Math.floor(mapa.clientWidth)), cols=Math.min(4,Math.floor(w/120),Math.max(2,Math.ceil(Math.sqrt(ns.length))));
    const h=Math.max(145,Math.ceil(ns.length/cols)*82+16), S=svg("svg",{viewBox:"0 0 "+w+" "+h,role:"group","aria-label":"Grafo de relações ensinadas"},mapa);
    const defs=svg("defs",{},S);
    for(const [id,cor] of [["cog-seta","#7ce4ca"],["cog-seta-nao","#ebc78a"]]){
      const marca=svg("marker",{id,viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:5,markerHeight:5,orient:"auto"},defs);
      svg("path",{d:"M0 0 L10 5 L0 10Z",fill:cor},marca);
    }
    const pos=new Map(ns.map((n,i)=>[n,{x:(i%cols+.5)*w/cols,y:38+Math.floor(i/cols)*82}]));
    const arestas=vis.map(r=>{
      const a=pos.get(r.s), b=pos.get(r.o), dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy)||1;
      return svg("path",{d:"M"+(a.x+dx/len*18)+" "+(a.y+dy/len*18)+" Q"+((a.x+b.x)/2-dy*.12)+" "+((a.y+b.y)/2+dx*.12)+" "+(b.x-dx/len*20)+" "+(b.y-dy/len*20),stroke:r.tipo==="isa"?"#7ce4ca":"#ebc78a","stroke-width":1.5,"stroke-dasharray":r.tipo==="nao"?"5 4":"none","marker-end":"url(#cog-seta"+(r.tipo==="nao"?"-nao":"")+")",fill:"none",opacity:.72},S);
    });
    function selecionar(n){
      arestas.forEach((e,i)=>e.setAttribute("opacity",vis[i].s===n||vis[i].o===n?"1":".15"));
      detalhe.hidden=false;detalhe.replaceChildren();
      const linhas=rs.filter(r=>r.s===n||r.o===n), dados=el("div",null,detalhe);
      el("strong",n,dados);
      el("p",linhas.length+(linhas.length===1?" relação ensinada":" relações ensinadas"),dados);
      const b=el("button","Perguntar ao Ayni",detalhe);b.onclick=()=>acoes.consultar(n);
    }
    for(const n of ns){
      const p=pos.get(n),g=svg("g",{role:"button",tabindex:0,"aria-label":"Inspecionar conceito "+n},S);
      svg("circle",{cx:p.x,cy:p.y,r:22,fill:"transparent"},g);
      svg("circle",{cx:p.x,cy:p.y,r:13,fill:"#153e38",stroke:"#90e8cb","stroke-width":1.5},g);
      svg("circle",{cx:p.x,cy:p.y,r:4,fill:"#9bffe0"},g);
      const t=svg("text",{x:p.x,y:p.y+29,"text-anchor":"middle",fill:"#e0edea","font-size":12},g);
      const limite=Math.max(9,Math.floor((w/cols-10)/7));
      t.textContent=n.length>limite?n.slice(0,limite-1)+"…":n;svg("title",{},g).textContent=n;
      g.onclick=()=>selecionar(n);
      g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();selecionar(n)}};
    }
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
