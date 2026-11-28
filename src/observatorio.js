/** @author RNCWEB — Renan Pereira Fabres */
import { instantaneoLinguagem, resumoLinguagem } from "./linguagem.js";
import {
  criarDemonstracao,
  DEMO_LAB,
  prepararModeloDemonstracao,
} from "./laboratorio.js";
import { frente, contagem } from "./rede.js";
import { mapaLinguagem, mapaExperimento, intencoes } from "./mapa-neural.js";
import { criarVisorNeural } from "./visual-neural.js";
import {
  graficoAtivacoes,
  graficoImpulsos,
  graficoLinha,
  graficoPesos,
  histogramaPesos,
  numero,
  precisao,
  redeEmCamadas,
} from "./graficos.js";

const $ = (id) => document.getElementById(id);
function elemento(tag, texto, classe) {
  const el = document.createElement(tag);
  if (texto !== undefined) el.textContent = texto;
  if (classe) el.className = classe;
  return el;
}

export function montarPrevia() {
  const exemplos = criarDemonstracao().operacoes[DEMO_LAB].exemplos;
  const modelos = new Map();
  let tipo = "mlp";

  function render(animar = false) {
    if (!modelos.has(tipo))
      modelos.set(tipo, prepararModeloDemonstracao(tipo, exemplos));
    const m = modelos.get(tipo),
      f = frente(m, 1, 1);
    const { unidades, conexoes } = contagem(m);
    redeEmCamadas($("previa-grafo"), mapaExperimento(m, f), animar);
    graficoLinha($("previa-erro"), m.perdas, {
      rotulo: "Erro quadrático médio normalizado no treino da demonstração",
    });
    graficoPesos($("previa-pesos"), m.camadas[0]);
    if (f.raster) graficoImpulsos($("previa-sinais"), f.raster);
    else graficoAtivacoes($("previa-sinais"), f.ativacoes.flat());
    $("previa-sinal-titulo").textContent = f.raster
      ? "Impulsos por passo"
      : "Ativações por unidade";
    $("previa-erro-valor").textContent = precisao(m.perdas.at(-1));
    $("previa-saida").textContent = animar
      ? "Saída · " + precisao(f.valor)
      : "Entrada · 1 e 1";
    $("previa-saida").setAttribute("aria-live", animar ? "polite" : "off");
    const resumo = [
      ["Unidades", numero(unidades)],
      ["Conexões ativas", numero(conexoes)],
      ["Épocas de treino", numero(m.epoca)],
      ["Modo", tipo === "mlp" ? "MLP" : "LIF"],
    ];
    $("previa-topologia").replaceChildren(
      ...resumo.map(([chave, valor]) => {
        const dado = elemento("div");
        dado.append(elemento("dt", chave), elemento("dd", valor));
        return dado;
      }),
    );
  }

  const opcoes = [...document.querySelectorAll("[data-previa-tipo]")];
  for (const b of opcoes)
    b.onclick = () => {
      tipo = b.dataset.previaTipo;
      for (const outro of opcoes)
        outro.setAttribute("aria-pressed", String(outro === b));
      render();
    };
  $("previa-propagar").onclick = () => render(true);
  render();
  return () => tipo;
}

function montarPontuacoes(ultima) {
  const root = $("classe-pontuacoes");
  if (!ultima) {
    root.replaceChildren(
      elemento(
        "p",
        "Envie uma saudação como «Oi Ayni!» para ver as pontuações.",
        "grafico-vazio",
      ),
    );
    return;
  }
  const lista = elemento("div", undefined, "ling-scores");
  for (const { intencao, score } of ultima.scores) {
    const linha = elemento("div", undefined, "ling-score");
    const barra = elemento("progress");
    barra.max = 1;
    barra.value = score;
    barra.setAttribute("aria-label", intencoes[intencao]);
    linha.append(
      elemento("span", intencoes[intencao]),
      barra,
      elemento(
        "span",
        (score * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
          "%",
      ),
    );
    lista.append(linha);
  }
  root.replaceChildren(lista);
}

function montarContexto(c, resumo, dados, pulso) {
  const memoria = $("contexto-atual"),
    fluxo = $("fluxo-conversa"),
    palavras = $("vocabulario-atual");
  const { definicoes, vocabulario } = dados;
  memoria.replaceChildren();
  if (resumo.topico) {
    memoria.append(elemento("h3", resumo.topico));
    const ligados = (c.cognicao?.relacoes || []).filter(
      (r) => r.s === resumo.topico || r.o === resumo.topico,
    );
    const itens = [
      ...definicoes,
      ...ligados.map((r) => r.s + (r.tipo === "isa" ? " é " : " não é ") + r.o),
    ];
    if (itens.length) {
      const lista = elemento("ul");
      for (const item of itens.slice(0, 4))
        lista.append(elemento("li", "· " + item));
      memoria.append(lista);
    } else
      memoria.append(
        elemento(
          "p",
          "Nenhuma definição ou relação exibida para este assunto.",
        ),
      );
  } else
    memoria.append(
      elemento(
        "p",
        "O assunto atual aparece quando você pergunta sobre um conceito.",
      ),
    );

  fluxo.replaceChildren();
  const etapas = c.modular?.fluxo || [];
  if (!etapas.length)
    fluxo.append(
      elemento("p", "A próxima conversa registra o caminho da resposta."),
    );
  else {
    const lista = elemento("ol");
    for (const [i, { origem, destino, dado }] of etapas.slice(0, 6).entries()) {
      const item = elemento(
        "li",
        undefined,
        pulso ? "fluxo-etapa recebeu-sinal" : "fluxo-etapa",
      );
      item.style.setProperty("--entrada", i * 75 + "ms");
      const abrir = elemento("summary"),
        detalhes = elemento("details");
      abrir.append(
        document.createTextNode(origem),
        elemento("span", "→"),
        document.createTextNode(destino),
      );
      detalhes.append(abrir, elemento("p", dado));
      item.append(detalhes);
      lista.append(item);
    }
    fluxo.append(lista);
  }

  const estavaAberto = palavras.querySelector("details")?.open;
  palavras.replaceChildren(
    elemento(
      "p",
      vocabulario.length
        ? numero(vocabulario.length) +
            (vocabulario.length === 1
              ? " palavra observada"
              : " palavras observadas")
        : "As palavras observadas na conversa aparecem aqui.",
    ),
  );
  if (vocabulario.length) {
    const tags = elemento("ul", undefined, "vocabulario");
    for (const [palavra, oc] of vocabulario.slice(0, 7)) {
      const tag = elemento("li", palavra);
      tag.title = numero(oc) + (oc === 1 ? " ocorrência" : " ocorrências");
      tags.append(tag);
    }
    palavras.append(tags);
    if (vocabulario.length > 7) {
      const detalhes = elemento("details");
      detalhes.open = Boolean(estavaAberto);
      const lista = elemento("ul", undefined, "vocabulario-lista");
      for (const [palavra, oc] of vocabulario)
        lista.append(elemento("li", palavra + " · " + numero(oc)));
      detalhes.append(elemento("summary", "Ver vocabulário completo"), lista);
      palavras.append(detalhes);
    }
  }
}

function alternarIcone(botao, nome) {
  botao.querySelector("use").setAttribute("href", "#i-" + nome);
}

export function montarObservatorio() {
  const hero = criarVisorNeural($("hero-cena"));
  const seletor = $("mapa-unidade");
  const visor = criarVisorNeural($("mapa-cena"), {
    selecionar(unidade) {
      seletor.value = String(unidade.id);
      selecionar();
    },
  });
  let mapa,
    ultimaVista,
    pausado = false,
    perdasAnteriores,
    cerebro;

  function selecionar() {
    const id = seletor.value === "" ? -1 : Number(seletor.value);
    visor?.selecionar(id);
    if (id < 0) {
      $("mapa-detalhe").textContent =
        "Selecione uma unidade para ver seu papel no modelo.";
      return;
    }
    const u = mapa.camadas.flat()[id];
    if (u.camada === 0) {
      $("mapa-detalhe").textContent =
        u.nome +
        " · canal de entrada · valor " +
        precisao(u.valor) +
        " · " +
        mapa.camadas[1].length +
        " pesos de saída.";
    } else {
      const significativos = mapa.ligacoes.filter(
        (e) => e.destino === id && e.sinal > 1e-6,
      ).length;
      $("mapa-detalhe").textContent =
        u.nome +
        " · saída softmax de " +
        (u.valor === undefined ? "—" : precisao(u.valor * 100) + "%") +
        " · viés " +
        precisao(u.vies) +
        " · " +
        significativos +
        " contribuições na mensagem.";
    }
  }

  function montarEntradas(entradas) {
    const area = $("classe-entradas");
    area.replaceChildren();
    $("classe-entradas-total").textContent = "";
    if (!entradas) {
      area.append(
        elemento(
          "p",
          "Os atributos ativos aparecem quando o classificador é usado.",
          "grafico-vazio",
        ),
      );
      return;
    }
    const valores = entradas
      .flatMap((valor, i) => (valor ? [{ i, valor }] : []))
      .sort((a, b) => b.valor - a.valor);
    $("classe-entradas-total").textContent = numero(valores.length);
    const lista = elemento("div", undefined, "entradas-ativas");
    for (const { i, valor } of valores.slice(0, 6)) {
      const botao = elemento("button", "A" + (i + 1));
      botao.type = "button";
      botao.title = "Atributo " + (i + 1) + " · " + precisao(valor);
      botao.setAttribute("aria-label", "Inspecionar " + botao.title);
      botao.onclick = () => {
        seletor.value = String(i);
        selecionar();
        seletor.focus();
      };
      lista.append(botao);
    }
    area.append(lista);
    if (valores.length > 6)
      area.append(
        elemento(
          "p",
          "Seis maiores ativações desta mensagem.",
          "grafico-vazio",
        ),
      );
  }

  seletor.onchange = selecionar;
  $("hero-estimular").onclick = () => {
    const dados = instantaneoLinguagem(cerebro, "Oi Ayni!");
    const score = dados.pontuacoes[dados.classes.indexOf("saudacao")];
    $("hero-redes-status").textContent =
      "Saudação · " + precisao(score * 100) + "%";
    $("hero-redes-detalhe").textContent = "Pontuação de «Oi Ayni!»";
    hero?.dados(mapaLinguagem(dados), { pulso: true });
  };
  $("hero-ajustar").onclick = () => hero?.ajustar();
  $("mapa-ajustar").onclick = () => visor?.ajustar();
  $("mapa-pausa").onclick = (e) => {
    pausado = !pausado;
    visor?.pausar(pausado);
    const b = e.currentTarget,
      rotulo = pausado ? "Retomar rotação" : "Pausar rotação";
    b.setAttribute("aria-pressed", String(pausado));
    b.setAttribute("aria-label", rotulo);
    b.title = rotulo;
    alternarIcone(b, pausado ? "reproduzir" : "pausa");
  };

  function prepararSeletor() {
    if (seletor.options.length) return;
    const inicial = elemento("option", "Todas as unidades");
    inicial.value = "";
    seletor.append(inicial);
    let offset = 0;
    mapa.camadas.forEach((camada, l) => {
      const grupo = elemento("optgroup");
      grupo.label = l === 0 ? "Atributos de entrada" : "Intenções de saída";
      for (const u of camada) {
        const opcao = elemento("option", u.nome);
        opcao.value = String(offset++);
        grupo.append(opcao);
      }
      seletor.append(grupo);
    });
  }

  return {
    atualizar(c, vista, { pulso = false } = {}) {
      if (vista !== "conversa" && vista !== "inicio") return;
      cerebro = c;
      const resumo = resumoLinguagem(c),
        dados = instantaneoLinguagem(c);
      if (vista === "inicio") {
        const atributos = dados.pesos[0].length,
          intencoes = dados.classes.length;
        $("hero-unidades").textContent = numero(atributos + intencoes);
        $("total-atributos").textContent = numero(atributos);
        $("total-pesos").textContent = numero(atributos * intencoes);
        $("total-fatos").textContent = numero(
          c.fatos.length + (c.cognicao?.relacoes.length || 0),
        );
        $("total-redes").textContent = numero(
          Object.keys(c.redes || {}).length,
        );
        $("hero-redes-status").textContent = "Classificador local";
        $("hero-redes-detalhe").textContent = "Linguagem · córtex procedural";
        const emRepouso = mapaLinguagem({
          ...dados,
          entradas: null,
          pontuacoes: null,
        });
        hero?.dados(emRepouso);
      } else {
        mapa = mapaLinguagem(dados);
        visor?.dados(mapa, {
          pulso: pulso && Boolean(dados.entradas),
          manterPulsos: vista === ultimaVista && Boolean(dados.entradas),
        });
        $("mapa-situacao").textContent = dados.entradas
          ? "Sinais da última classificação"
          : "Arquitetura do modelo";
        prepararSeletor();
        selecionar();
        if (perdasAnteriores !== dados.perdas.join(",")) {
          graficoLinha($("classe-erro"), dados.perdas, {
            rotulo: "Entropia cruzada média durante o treino do classificador",
          });
          histogramaPesos($("classe-pesos"), dados.pesos.flat());
          $("classe-erro-valor").textContent = precisao(dados.perdas.at(-1));
          perdasAnteriores = dados.perdas.join(",");
        }
        montarPontuacoes(resumo.ultima);
        montarEntradas(dados.entradas);
        montarContexto(c, resumo, dados, pulso);
      }
      ultimaVista = vista;
    },
  };
}
