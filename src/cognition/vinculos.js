import {normalizarTrecho} from "../language/ayni-lm/ponteiro.js";

const token=/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu;
const vazias=new Set("a as ao aos de da do das dos e meu minha meus minhas me que o os um uma eu nos vc voce essa esse isto isso".split(" "));
const consulta=/^(?:(?:vc|voce|c) )?(?:qual|quais|onde|aonde|quem|como|que |(?:o|do|de) que|lembra|recorda|diga|me diz|me fala|fala|repete|pode |pra onde|para onde|por qual|em que|com quem|e (?:o|a))\b/u;
const condicao=/\b(?:talvez|hipotese|se (?:eu |ele |ela )?(?:tivesse|fosse|houvesse)|gostaria|sonho|queria|cogito|cogitei|pretendo|tenho vontade|tenho intencao)\b/u;
const negativo=/\b(?:nao|nunca|nem|rejeito|rejeitei|recuso|recusei|recusaria|dispenso|dispensei|descartei|risquei|desisti|cancelada|cancelado)\b/u;
const separador=/[.!?,;\n]+|\b(?:mas|porém|contudo|entretanto|só que)\b/giu;
const marcasTempo={atual:/\b(?:hoje|hj|agora|atual|atualmente|realmente|por enquanto|neste momento|nesta data|desta data)\b/u,
  passado:/\b(?:ontem|antigamente|tinha|passado|infancia|anterior)\b/u,
  futuro:/\b(?:amanha|posteriormente)\b/u,
  manha:/\b(?:manha|matinal|amanhecer|cedo)\b/u,
  tarde:/\b(?:tarde|vespertino|almoco)\b/u,
  inicio:/\b(?:primeiro|primeira|comeco|inicio|abriu|comecei|primeiramente)\b/u,
  fim:/\b(?:final|fim|ultimo|ultima|termino|encerramento|por ultimo)\b/u};

function analisar(texto){
  const tf=[...texto.matchAll(token)].map(m=>({literal:m[0],original:m.index,chave:normalizarTrecho(m[0])}));
  let pos=0;
  for(const t of tf){t.inicio=pos;pos+=t.chave.length+1}
  return {texto,tf,chave:tf.map(t=>t.chave).join(" ")};
}

function localizar(f,intervalo){
  if(!intervalo)return "";
  const [a,b]=intervalo,selecionados=f.tf.filter(t=>t.inicio>=a&&t.inicio<b);
  while(selecionados.length&&vazias.has(selecionados[0].chave))selecionados.shift();
  if(!selecionados.length||selecionados.length>4)return "";
  const fim=selecionados.at(-1);
  return f.texto.slice(selecionados[0].original,fim.original+fim.literal.length);
}

function complemento(f,intervalo,nominal){
  if(!intervalo||!nominal)return localizar(f,intervalo);
  const [ini,fim]=intervalo;
  const adjunto=f.tf.find(t=>t.inicio>ini&&t.inicio<fim&&
    (/^(?:em|na|no|nas|nos|ao|aos|pel[ao]s?)$/u.test(t.chave)||/^[àÀ]$/u.test(t.literal)));
  return localizar(f,adjunto?[ini,adjunto.inicio-1]:intervalo);
}

const nome=[
  /^(?:chamei de) (?<valor>.+?) (?:o|a|meu|minha) (?<chave>.+)$/du,
  /^(?:o |a )?(?:nome|apelido) (?:d[aeo] )?(?<chave>.+?) (?:e|sera) (?<valor>.+)$/du,
  /^(?:batizei|denominei|nomeei|chamei) (?<chave>.+?) (?:de|como) (?<valor>.+)$/du,
  /^(?<chave>.+?) (?:se chama|ficou conhecido como|atende por|atende pelo nome|e chamado de|e chamada de|ganhou o nome(?: de)?|foi registrado como|responde por) (?<valor>.+)$/du,
  /^(?<chave>.+?) (?:e batizado de|foi batizado de|e batizada de|foi batizada de|atende pelo apelido de) (?<valor>.+)$/du,
  /^(?<valor>.+?) e (?:como chamo|o nome d[aoe]) (?<chave>.+)$/du,
  /^escolhi (?:para|pro|pra) (?<chave>.+?) (?:o nome|o apelido) (?<valor>.+)$/du,
];
const destino=[
  /\b(?:vou|vamos|viajo|viajarei|viajei|seguirei|chegarei) (?:viajar )?(?:para|pra|a|ate|em) (?<valor>.+)$/du,
  /\b(?:vou|vamos|irei) (?:passar|ficar) (?:[^ ]+ ){0,5}(?:em|na|no) (?<valor>.+)$/du,
  /\b(?:passei|passarei|ficarei|estarei) (?:[^ ]+ ){0,5}(?:em|na|no) (?<valor>.+)$/du,
  /\b(?:destino|rota|passagem|local|roteiro) (?:\w+ ){0,4}(?:para|pra|em|e|por) (?<valor>.+)$/du,
  /^(?:para|pra|em) (?<valor>.+?) (?:comprei|viajei|irei|embarquei|e que seguirei)\b/du,
  /\b(?:escolhi|decidi por|substitui por|ficou por) (?<valor>.+?)(?: como destino)?$/du,
];
const preferencia=[
  /\b(?:gosto(?: mesmo e)? de|adoro|prefiro|escolho|aceito|quis(?: mesmo)?|quero beber|quero tomar|pedi|fico com) (?<valor>.+)$/du,
  /\b(?:pode ser|prefiro que seja|escolha e|bebida (?:favorita |preferida )?e|gosto de beber e) (?<valor>.+)$/du,
  /^(?<valor>.+?) (?:eu )?(?:aceito|tomaria|preferia|escolheria)$/du,
  /\b(?:bebida (?:que (?:eu )?(?:prefiro|aceitaria|escolheria)|da qual (?:eu )?(?:mais )?gosto) (?:e|seria)) (?<valor>.+)$/du,
];
const posse=[
  /\b(?:que (?:eu )?(?:tenho|possuo|me pertence)|o (?:unico|ultimo) que ficou) (?:hoje |agora )?e (?<valor>.+)$/du,
  /\b(?:tenho|tinha|possui[ao]|possuo|comprei|adquiri|mantenho|conservo|guardo|esta em minha posse) (?<valor>.+?)(?: em casa| comigo| de verdade| agora| hoje)?$/du,
  /\b(?:me pertence|ficou comigo|o meu (?:de verdade )?e|que ja tenho e) (?<valor>.+)$/du,
  /^(?<valor>.+?) (?:e meu|e minha|ja esta comigo|me pertence)$/du,
];
const atividade=[
  /\b(?:reservad[oa]|marcad[oa]|programad[oa]|previst[oa]) (?:para|pra) (?<valor>.+)$/du,
  /\b(?:teve|tem|foi|houve|houve uma|fiz|tive|ocorreu|aconteceu|fui a|fui ao|para|combinamos|faremos|fizemos|e) (?<valor>.+)$/du,
  /\b(?:comecei (?:o dia )?por|terminamos|encerramos com|terminou com) (?<valor>.+)$/du,
  /^(?<valor>.+?) (?:ficou|foi marcado|foi marcada|abriu|encerrou|estava|e que)\b/du,
];
const entrega=[
  /^(?<chave>.+?) (?:guardou|levou|trouxe|recolheu|pegou|apareceu com|ficou com|recebeu) (?<valor>.+?)(?: pra reuniao| embora)?$/du,
  /^(?<valor>.+?) (?:esta com|ficou com|foi levado por|foi recolhido por|quem levou foi) (?<chave>.+)$/du,
  /^(?:a posse de|o proprietario de|a proprietaria de|de) (?<valor>.+?) e de (?<chave>.+)$/du,
  /^(?<chave>.+?) ficou (?:responsavel por|encarregado de levar) (?<valor>.+)$/du,
  /^(?:entreguei|levei|dei) (?<valor>.+?) (?:para|pra|pro|a) (?<chave>.+)$/du,
  /^(?:coube a) (?<chave>.+?) (?:recolher|levar|guardar) (?<valor>.+)$/du,
  /^(?:pro|pra) (?<chave>.+?) deixei (?<valor>.+)$/du,
];

function quadroConsulta(q,anterior){
  if(!consulta.test(q))return null;
  if(/\b(?:nome|apelido|batizei|chamo|chama|batizou|batizado|denominacao|chamar)\b/u.test(q))return {tipo:"nome"};
  if(/^e (?:o|a) \w/u.test(q)&&anterior&&quadroConsulta(anterior)?.tipo==="nome")return {tipo:"nome"};
  if(/\b(?:onde|cidade|local|lugar|destino)\b/u.test(q)&&/\b(?:viagem|viajar|viajou|viajei|ir|vou|passar|vai|destino|ferias|ficar)\b/u.test(q))return {tipo:"destino"};
  if(/\b(?:bebida|bebidas|beber|tomo|prefiro|preferida|escolhi|bebo)\b/u.test(q)&&/\b(?:gosto|preferida|prefiro|escolhi|quero|quis|pedi|escolhida|aceita|fico|aceito|favorita)\b/u.test(q))return {tipo:"preferencia"};
  if((/^(?:com )?quem (?:tem|ficou com|recebeu|levou|recolheu)\b/u.test(q)||
      /\b(?:quem|o que|que coisa|objeto|item|qual)\b/u.test(q)&&/\b(?:levou|trouxe|ficou|entregue|guardou|recolheu|retirada|cargo)\b/u.test(q))&&
      !/\b(?:agenda|dia|atividade|evento)\b/u.test(q))return {tipo:"entrega",pessoa:/\bquem\b/u.test(q)};
  if(/\b(?:tinha|tenho|e meu|e minha|sendo meu|sendo minha|me pertence|possuo|compra|comprei|possui|adquiri)\b/u.test(q)&&!/\b(?:explicar|explicou|acho|possivel|nome)\b/u.test(q))return {tipo:"posse",tempo:marcasTempo.passado.test(q)?"passado":"atual"};
  const tempo=Object.keys(marcasTempo).find(k=>marcasTempo[k].test(q));
  if(tempo&&/\b(?:atividade|coisa|evento|houve|aconteceu|acontece|rolou|combinamos|programacao|tem|tinha|agenda|o que|fazer)\b/u.test(q))return {tipo:"atividade",tempo};
  return null;
}

const regras={nome,destino,preferencia,posse,atividade,entrega};
const excluidas=new Set("qual quais nome apelido chamar chama chamo batizei batizou escolhido dei dado lembra recorda pode dizer fala repete quem ficou guardou levou recolheu trouxe retirada qual coisa que cargo objeto item".split(" "));

function chaves(q){return new Set(q.tf.map(t=>t.chave).filter(t=>t.length>1&&!vazias.has(t)&&!excluidas.has(t)))}

export function vincularRelatos(pergunta,relatos,anterior=""){
  if(typeof pergunta!=="string"||!Array.isArray(relatos))return null;
  const q=analisar(pergunta),d=quadroConsulta(q.chave,normalizarTrecho(anterior));
  if(!d)return null;
  const vistos=chaves(q);
  const candidatos=[];
  for(const [turno,fala] of relatos.entries()){
    if(typeof fala!=="string")continue;
    for(const texto of fala.split(separador)){
      const f=analisar(texto),s=f.chave;
      if(!s||consulta.test(s)||condicao.test(s)||fala.trim().endsWith("?"))continue;
      if(d.tipo==="atividade"&&!marcasTempo[d.tempo].test(s))continue;
      if(d.tipo==="destino"&&/\b(?:cogitei|pensava|pensei|era|queria|planejava|ia fazer|ia viajar|tinha)\b/u.test(s))continue;
      if(d.tipo==="posse"&&marcasTempo.passado.test(s)!==(d.tempo==="passado"))continue;
      const reconhecida=regras[d.tipo].map(re=>s.match(re)).find(Boolean);
      if(!reconhecida)continue;
      const nominal=["posse","atividade","preferencia"].includes(d.tipo)||d.tipo==="entrega"&&!d.pessoa;
      const valor=complemento(f,reconhecida.indices.groups[d.pessoa?"chave":"valor"],nominal);
      if(!valor)continue;
      if(["posse","atividade"].includes(d.tipo)&&/\b(?:reservad[oa]|marcad[oa]|programad[oa]|previst[oa]|agenda|depois|e|hoje|amanha|ontem|manha|tarde)\b/u.test(normalizarTrecho(valor)))continue;
      const sujeito=localizar(f,reconhecida.indices.groups[d.pessoa?"valor":"chave"]);
      const palavrasSujeito=analisar(sujeito).tf.map(t=>t.chave);
      const ancora=palavrasSujeito.filter(x=>vistos.has(x)).length;
      if((d.tipo==="nome"||d.tipo==="entrega")&&(!palavrasSujeito.length||!ancora))continue;
      candidatos.push({tipo:d.tipo,valor,sujeito,turno,trecho:texto.trim(),ancora,negado:negativo.test(s)});
    }
  }
  // A evidência explícita mais recente prevalece se o vínculo solicitado for o mesmo.
  candidatos.sort((a,b)=>b.ancora-a.ancora||b.turno-a.turno);
  const ativas=candidatos.filter(c=>!c.negado&&!candidatos.some(r=>r.negado&&r.turno>=c.turno&&
    normalizarTrecho(r.valor)===normalizarTrecho(c.valor)));
  const [primeiro,segundo]=ativas;
  if(primeiro&&segundo&&primeiro.turno===segundo.turno&&primeiro.ancora===segundo.ancora&&
      normalizarTrecho(primeiro.valor)!==normalizarTrecho(segundo.valor))return null;
  return primeiro||null;
}
