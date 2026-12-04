import {dimensoesArtefato} from "./formato.js";
import {orcamentoResposta,validarPreferenciasNeurais} from "./preferencias.js";

const $=id=>document.getElementById("ayni-lm-"+id);
const num=n=>n.toLocaleString("pt-BR",{maximumFractionDigits:2});

export function montarPainelNeural({motor,obter,salvar,baixar,ocupado}){
  let controle=null,tabelaCarregada=false;
  const pref=()=>validarPreferenciasNeurais(obter().ayniLM);
  const status=t=>{$("estado").textContent=t};
  const titulo=t=>document.createTextNode(t);

  function atualizar(){
    const p=pref(),modelo=motor.modelo,bloqueio=motor.ocupado||ocupado();
    $("perfil").value=p.perfil;
    $("geracao").value=p.geracao;
    $("tokens").value=p.tokens;
    $("temperatura").value=p.temperatura;
    $("top-k").value=p.topK;
    $("top-p").value=p.topP;
    $("carregar").disabled=!!bloqueio;
    $("remover").disabled=!!bloqueio;
    $("executar").disabled=!!bloqueio;
    $("cancelar").hidden=!controle;
    $("carregado").textContent=modelo?
      modelo.label+" · "+num(modelo.parameters)+" parâmetros · "+num(modelo.weights.bytes/1000)+" kB · INT8"+
        (modelo.semantic?" · encoder de "+num(modelo.semantic.parameters)+" parâmetros":""):
      "Nenhum AYNI-LM carregado nesta aba.";
    $("medidas").replaceChildren();
    if(modelo){
      const info=modelo.training,m=modelo.evaluation;
      const itens=[
        ["Contexto / vocabulário",num(modelo.config.context)+" / "+num(modelo.config.vocab)],
        ["Treinados / congelados",num(info.adjustedParameters)+" alterados no ajuste / "+num(info.frozen)+" congelados"],
        ["Tokens de pré-treino",num(info.pretrainTokens)],
        ["Tokens-alvo no ajuste / replay",num(info.dialogTokens)+" / "+num(info.replayTokens)],
        ["Perda · diálogo reservado",num(m.dialog.perda)+" nats · "+num(m.dialog.posicoes)+" posições"],
        ["Perplexidade · diálogo reservado",num(m.dialog.perplexidade)],
      ];
      for(const [nome,valor] of itens){
        const dt=document.createElement("dt"),dd=document.createElement("dd");
        dt.append(titulo(nome));dd.append(titulo(valor));$("medidas").append(dt,dd);
      }
    }
  }

  async function tabela(){
    if(tabelaCarregada)return;
    try{
      const r=await fetch(new URL("../../../models/arquiteturas.json",import.meta.url));
      if(!r.ok)throw Error();
      const c=await r.json(),frag=document.createDocumentFragment();
      for(const [nome,config] of Object.entries(c)){
        const d=dimensoesArtefato(config,"int8"),tr=document.createElement("tr");
        const tituloPerfil=nome[0].toUpperCase()+nome.slice(1);
        const estado=["leve","micro"].includes(nome)?"Pesos avaliados · experimental":
          nome==="bancada"?"Verificação de arquitetura":"Configuração · sem pesos treinados";
        for(const linha of [tituloPerfil,num(d.parametros),num(config.context),estado]){
          const td=document.createElement("td");
          td.append(titulo(linha));tr.append(td);
        }
        frag.append(tr);
      }
      $("arquiteturas").replaceChildren(frag);
      tabelaCarregada=true;
    }catch{
      $("arquiteturas").replaceChildren();
    }
  }

  $("config").onsubmit=e=>{
    e.preventDefault();
    try{
      obter().ayniLM=validarPreferenciasNeurais({
        versao:1,perfil:$("perfil").value,geracao:$("geracao").value,
        tokens:$("tokens").valueAsNumber,temperatura:$("temperatura").valueAsNumber,
        topK:$("top-k").valueAsNumber,topP:$("top-p").valueAsNumber,
      });
      salvar();
      status("Preferências salvas neste navegador.");
      atualizar();
    }catch(err){status(err.message)}
  };

  function progresso(n,total){
    const p=$("progresso");
    p.hidden=false;
    p.max=total;
    p.value=n;
  }

  async function executar(acao){
    if(controle||motor.ocupado||ocupado())return;
    controle=new AbortController();
    status("Processando no dispositivo…");
    try{
      const operacao=acao({sinal:controle.signal,progresso});
      atualizar();
      await operacao;
    }catch(e){status(controle.signal.aborted?"Operação interrompida.":e.message)}
    finally{controle=null;$("progresso").hidden=true;atualizar()}
  }

  $("carregar").onclick=()=>executar(async opcoes=>{
    const {modelo}=await motor.carregar(pref().perfil,opcoes);
    status(modelo.label+" carregado. SHA-256 verificado.");
  });

  $("remover").onclick=()=>executar(async()=>{
    const p=pref();
    if(!confirm("Excluir os arquivos em cache do modelo "+p.perfil+" e desativar sua geração automática?"))return;
    await motor.remover(p.perfil);
    obter().ayniLM={...p,geracao:"desligada"};
    salvar();
    status("Arquivos removidos do cache do AYNI-LM.");
  });
  $("cancelar").onclick=()=>controle?.abort();

  $("amostra").onsubmit=e=>{
    e.preventDefault();
    executar(async opcoes=>{
      const entrada=$("mensagem").value.trim(),p=pref();
      if(!entrada)return;
      $("saida").textContent="";
      $("atencao").replaceChildren();
      const {saida}=await motor.gerar(p.perfil,{entrada},{
        ...opcoes,...orcamentoResposta(p,obter().linguagem?.estilo),inspecionar:true,
        trecho:t=>{$("saida").textContent=t},
      });
      $("saida").textContent=saida.texto||"A geração terminou sem texto.";
      for(const {camada,cabecas} of saida.atencao||[]){
        for(const [i,pesos] of cabecas.entries()){
          const max=Math.max(...pesos),li=document.createElement("li");
          li.textContent="Camada "+camada+" · cabeça "+(i+1)+" · posição "+(1+pesos.indexOf(max))+
            " de "+pesos.length+" · peso "+num(max);
          $("atencao").append(li);
        }
      }
      status(saida.uso.tokens+" tokens · "+num(saida.uso.porSegundo)+" tokens/s · "+
        num(saida.uso.prefillMs)+" ms de contexto · "+(saida.fim==="eos"?"fim de texto":"limite de saída"));
    });
  };

  $("exportar-pares").onclick=()=>{
    const d=obter().conversaNeural;
    if(!d?.treino?.length&&!d?.validacao?.length){
      status("Ainda não há pares de diálogo confirmados na GRU.");
      return;
    }
    if(!confirm("Incluir os pares de diálogo confirmados em um arquivo local para treino? Confira o conteúdo antes de compartilhá-lo."))return;
    const registro={formato:"rncweb.ayni.pares-autorizados",versao:1,
      treino:d.treino||[],validacao:d.validacao||[]};
    baixar(JSON.stringify(registro,null,2),"ayni-pares-gru.json","application/json");
    status("Arquivo local criado.");
  };

  return {atualizar,tabela,get ocupado(){return !!controle},interromper:()=>controle?.abort()};
}
