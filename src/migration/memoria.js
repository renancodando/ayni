import {restaurarPlanoMundo} from "../world/neural/investigacao.js";
import {restaurarMundosNeurais} from "../world/neural/registro.js";
import {validarPreferenciasNeurais} from "../language/ayni-lm/preferencias.js";
import {restaurarAjusteLocal} from "../language/ayni-lm/ajuste-local.js";
import {restaurarCheckpointRede} from "../neural-checkpoint.js";
import {restaurarConsolidacao} from "../core/consolidacao/revisar.js";
import {restaurarHabilidades} from "../skills/registro.js";
import {restaurarGrid} from "../experiments/grid-registro.js";
import {cerebroNovo,restaurarExemplos,ensinarFato,ensinarValidacao,ensinarTesteFinal} from "../cerebro.js";
import {restaurarRedes} from "../laboratorio.js";
import {restaurarCognicao} from "../cognicao.js";
import {restaurarModular} from "../modular.js";
import {restaurarLinguagem} from "../linguagem.js";
import {restaurarNucleo} from "../nucleo.js";
import {restaurarDialogo} from "../dialogo-neural.js";
import {restaurarMemoriaAvancada} from "../memoria-avancada.js";

export function migrarMemoria(d){
  if(d?.versao!==1||!d.operacoes||typeof d.operacoes!=="object"||Array.isArray(d.operacoes)||!Array.isArray(d.fatos)||d.fatos.length>1000||Object.keys(d.operacoes).length>1000)throw Error("Arquivo incompatível.");
  const novo=cerebroNovo();
  for(const [nome,op] of Object.entries(d.operacoes)){
    if(!op||!Array.isArray(op.exemplos)||!op.exemplos.length||op.exemplos.length>200)throw Error("Operação inválida.");
    restaurarExemplos(novo,nome,op.exemplos);
    if(op.validacao!==undefined){if(!Array.isArray(op.validacao)||op.validacao.length>50)throw Error("Validação inválida.");for(const e of op.validacao)ensinarValidacao(novo,nome,e.a,e.b,e.r)}
    if(op.testeFinal!==undefined){if(!Array.isArray(op.testeFinal)||op.testeFinal.length>50)throw Error("Teste final inválido.");for(const e of op.testeFinal)ensinarTesteFinal(novo,nome,e.a,e.b,e.r)}
  }
  for(const f of d.fatos)ensinarFato(novo,f.pergunta,f.resposta);
  if(Number.isSafeInteger(d.testes?.total)&&Number.isSafeInteger(d.testes?.acertos)&&d.testes.total>=d.testes.acertos&&d.testes.acertos>=0)novo.testes={total:d.testes.total,acertos:d.testes.acertos};
  if(Array.isArray(d.historico))novo.historico=d.historico.filter(h=>typeof h?.tipo==="string"&&typeof h.texto==="string"&&typeof h.data==="string"&&Number.isFinite(Date.parse(h.data))).slice(0,200).map(h=>({tipo:h.tipo.slice(0,80),texto:h.texto.slice(0,2000),data:h.data}));
  restaurarRedes({...d,redes:structuredClone(d.redes)},novo);
  if(d.redes&&Object.keys(d.redes).length!==Object.keys(novo.redes).length)throw Error("Há redes inválidas no arquivo. A memória original foi mantida.");
  restaurarCognicao(d,novo);
  restaurarModular(d,novo);
  restaurarLinguagem(d,novo);
  restaurarMemoriaAvancada(d,novo);
  restaurarNucleo(d,novo);
  restaurarDialogo(d,novo);
  if(d.conversaNeural?.modelo && !novo.conversaNeural.modelo)throw Error("Modelo de diálogo inválido.");
  novo.gridWorld=restaurarGrid(d.gridWorld);
  novo.habilidades=restaurarHabilidades(d.habilidades);
  novo.checkpointRede=restaurarCheckpointRede(d.checkpointRede,novo);
  novo.consolidacao=restaurarConsolidacao(d.consolidacao);
  novo.ayniLM=validarPreferenciasNeurais(d.ayniLM);
  novo.ajusteNeural=restaurarAjusteLocal(d.ajusteNeural);
  novo.mundosNeurais=restaurarMundosNeurais(d.mundosNeurais);
  novo.investigacaoMundo=restaurarPlanoMundo(d.investigacaoMundo);
  return novo;
}
