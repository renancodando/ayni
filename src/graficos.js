/** @author RNCWEB — Renan Pereira Fabres */
const NS = "http://www.w3.org/2000/svg";
const numeros = new Intl.NumberFormat("pt-BR");
const reduzido =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : null;

export function numero(n) {
  return Number.isFinite(n) ? numeros.format(n) : "—";
}

export function precisao(n) {
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) > 0 && Math.abs(n) < 0.0001)
    return n.toExponential(2).replace(".", ",");
  return n.toLocaleString("pt-BR", { maximumSignificantDigits: 4 });
}

function svg(p, tipo, attrs, t) {
  const el = document.createElementNS(NS, tipo);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (t !== undefined) el.textContent = t;
  p.append(el);
  return el;
}

function iniciar(raiz, w, h, nome) {
  raiz.replaceChildren();
  return svg(raiz, "svg", {
    viewBox: "0 0 " + w + " " + h,
    role: "img",
    "aria-label": nome,
  });
}

const corEixo = "#39575b";
const corTexto = "#a0babd";
const fonte = "ui-monospace, monospace";

export function graficoLinha(
  raiz,
  valores,
  { rotulo, epocaInicial = 1, cor = "#6dedb2" },
) {
  const W = 280,
    H = 111,
    X = 38,
    D = W - 12,
    T = 10,
    B = H - 21;
  const min = Math.min(0, ...valores),
    max = Math.max(1e-9, ...valores);
  const xx = (i) => X + ((D - X) * i) / Math.max(1, valores.length - 1);
  const yy = (n) => B - ((B - T) * (n - min)) / (max - min);
  const g = iniciar(
    raiz,
    W,
    H,
    rotulo +
      ". Valor inicial " +
      precisao(valores[0]) +
      " e final " +
      precisao(valores.at(-1)) +
      ".",
  );
  const grad = svg(svg(g, "defs", {}), "linearGradient", {
    id: raiz.id + "-gradiente",
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 1,
  });
  svg(grad, "stop", { offset: 0, "stop-color": cor, "stop-opacity": 0.29 });
  svg(grad, "stop", { offset: 1, "stop-color": cor, "stop-opacity": 0.015 });
  for (let i = 0; i <= 3; i++) {
    const y = T + ((B - T) * i) / 3;
    svg(g, "path", {
      d: "M" + X + " " + y + "H" + D,
      stroke: corEixo,
      "stroke-dasharray": i !== 3 ? "3 4" : "",
      "stroke-opacity": 0.82,
    });
  }
  const d = valores
    .map((v, i) => (i ? "L" : "M") + xx(i).toFixed(1) + " " + yy(v).toFixed(1))
    .join("");
  const xFinal = xx(valores.length - 1),
    yFinal = yy(valores.at(-1));
  svg(g, "path", {
    d: d + "V" + B + "H" + X + "Z",
    fill: "url(#" + raiz.id + "-gradiente)",
  });
  svg(g, "path", {
    d,
    fill: "none",
    stroke: cor,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
  svg(g, "circle", { cx: xFinal, cy: yFinal, r: 3.1, fill: cor });
  for (const [x, y, texto, alinhar] of [
    [X - 4, T + 4, precisao(max), "end"],
    [X - 4, B + 3, precisao(min), "end"],
    [X, H - 4, epocaInicial, "start"],
    [D, H - 4, epocaInicial + valores.length - 1 + " épocas", "end"],
  ]) {
    svg(
      g,
      "text",
      {
        x,
        y,
        fill: corTexto,
        "text-anchor": alinhar,
        "font-size": 10,
        "font-family": fonte,
      },
      texto,
    );
  }
}

export function graficoAtivacoes(raiz, valores) {
  const W = 280,
    H = 111,
    X = 14,
    Y = 55,
    dx = (W - X * 2) / valores.length;
  const max = Math.max(1e-9, ...valores.map(Math.abs));
  const g = iniciar(
    raiz,
    W,
    H,
    "Ativações por unidade. " + valores.map(precisao).join(", "),
  );
  for (const y of [15, 35, Y, 75, 95])
    svg(g, "path", {
      d: "M" + X + " " + y + "H" + (W - X),
      stroke: corEixo,
      "stroke-dasharray": y === Y ? "" : "3 4",
    });
  valores.forEach((v, i) => {
    const h = (43 * Math.abs(v)) / max,
      cor = v < 0 ? "#d6b779" : i % 3 === 0 ? "#66e5d9" : "#a78efa";
    const barra = svg(g, "rect", {
      x: X + dx * i + 2,
      y: v >= 0 ? Y - h : Y,
      width: Math.max(1, dx - 4),
      height: Math.max(0.8, h),
      rx: 1.5,
      fill: cor,
    });
    svg(barra, "title", {}, "Unidade " + (i + 1) + " · " + precisao(v));
  });
  svg(
    g,
    "text",
    { x: 14, y: 106, fill: corTexto, "font-size": 10, "font-family": fonte },
    "Unidade 1",
  );
  svg(
    g,
    "text",
    {
      x: W - X,
      y: 106,
      fill: corTexto,
      "text-anchor": "end",
      "font-size": 10,
      "font-family": fonte,
    },
    valores.length,
  );
}

export function graficoImpulsos(raiz, raster) {
  const W = 280,
    H = 111,
    X = 16,
    L = 75,
    dx = (W - X * 2) / raster.length;
  const canais = raster[0].length,
    dy = L / canais;
  const totais = raster[0].map((_, j) => raster.reduce((s, p) => s + p[j], 0));
  const g = iniciar(
    raiz,
    W,
    H,
    "Impulsos em " +
      raster.length +
      " passos. Totais por canal. " +
      totais.join(", "),
  );
  for (let t = 0; t < raster.length; t++) {
    svg(g, "path", {
      d: "M" + (X + t * dx) + " 10v" + L,
      stroke: corEixo,
      "stroke-opacity": 0.6,
    });
    raster[t].forEach((disparo, j) => {
      if (disparo)
        svg(
          svg(g, "rect", {
            x: X + t * dx + 1,
            y: 10 + j * dy,
            width: dx - 2,
            height: Math.max(1.5, dy - 1.15),
            rx: 0.6,
            fill: j < 4 ? "#edca80" : "#77dfdc",
          }),
          "title",
          {},
          "Passo " + (t + 1) + " · canal " + (j + 1),
        );
    });
  }
  svg(
    g,
    "text",
    { x: X, y: 105, fill: corTexto, "font-size": 10, "font-family": fonte },
    "Passo 1",
  );
  svg(
    g,
    "text",
    {
      x: W - X,
      y: 105,
      fill: corTexto,
      "text-anchor": "end",
      "font-size": 10,
      "font-family": fonte,
    },
    raster.length,
  );
}

export function graficoPesos(raiz, camada) {
  const W = 280,
    H = 111,
    X = 16,
    T = 7,
    dx = (W - X * 2) / camada.w[0].length,
    dy = 81 / camada.w.length;
  const max = Math.max(1e-9, ...camada.w.flat().map(Math.abs));
  const g = iniciar(
    raiz,
    W,
    H,
    "Matriz de pesos da primeira camada. São " +
      camada.w[0].length +
      " entradas e " +
      camada.w.length +
      " destinos. Pesos negativos em dourado e positivos em azul.",
  );
  camada.w.forEach((linha, j) =>
    linha.forEach((w, i) => {
      if (camada.ativa?.[j]?.[i] === false) return;
      const bloco = svg(g, "rect", {
        x: X + i * dx,
        y: T + j * dy,
        width: dx - 2,
        height: dy - 1.25,
        rx: 1.5,
        fill: w < 0 ? "#e4bd78" : "#55d4d2",
        opacity: 0.12 + 0.88 * Math.sqrt(Math.abs(w) / max),
      });
      svg(
        bloco,
        "title",
        {},
        "Entrada " +
          (i + 1) +
          " → unidade " +
          (j + 1) +
          " · peso " +
          precisao(w),
      );
    }),
  );
  svg(
    g,
    "text",
    { x: X, y: 105, fill: corTexto, "font-size": 10, "font-family": fonte },
    "− negativo",
  );
  svg(
    g,
    "text",
    {
      x: W - X,
      y: 105,
      fill: corTexto,
      "text-anchor": "end",
      "font-size": 10,
      "font-family": fonte,
    },
    "+ positivo",
  );
}

export function histogramaPesos(raiz, pesos) {
  const W = 280,
    H = 111,
    X = 16,
    T = 8,
    B = 88;
  const limite = Math.max(1e-9, ...pesos.map(Math.abs));
  const contagens = Array(16).fill(0);
  const larguraClasse = (2 * limite) / contagens.length;
  for (const peso of pesos)
    contagens[
      Math.min(
        contagens.length - 1,
        Math.floor((peso + limite) / larguraClasse),
      )
    ]++;
  const g = iniciar(
    raiz,
    W,
    H,
    "Distribuição de " +
      pesos.length +
      " pesos. Contagens por faixa, de " +
      precisao(-limite) +
      " a " +
      precisao(limite) +
      ". " +
      contagens.join(", "),
  );
  const max = Math.max(1, ...contagens),
    intervalo = (W - 2 * X) / contagens.length;
  for (const y of [T, 35, 62, B])
    svg(g, "path", {
      d: "M" + X + " " + y + "H" + (W - X),
      stroke: corEixo,
      "stroke-dasharray": y === B ? "" : "3 4",
    });
  for (const [i, n] of contagens.entries()) {
    const alt = (n / max) * (B - T),
      x = X + i * intervalo;
    const barra = svg(g, "rect", {
      x: x + 1,
      y: B - alt,
      width: intervalo - 2,
      height: alt,
      rx: 1.4,
      fill: i < 8 ? "#a88efa" : "#68dcb0",
    });
    svg(
      barra,
      "title",
      {},
      precisao(-limite + i * larguraClasse) +
        " até " +
        precisao(-limite + (i + 1) * larguraClasse) +
        " · " +
        n +
        " pesos",
    );
  }
  for (const [x, v, alinhar] of [
    [X, -limite, "start"],
    [W / 2, 0, "middle"],
    [W - X, limite, "end"],
  ]) {
    svg(
      g,
      "text",
      {
        x,
        y: 105,
        fill: corTexto,
        "text-anchor": alinhar,
        "font-size": 10,
        "font-family": fonte,
      },
      precisao(v),
    );
  }
}

export function redeEmCamadas(raiz, mapa, pulso = false) {
  const W = 620,
    H = 288,
    margemX = 56,
    topo = 53,
    altura = 208;
  const pontos = mapa.camadas.flatMap((camada, l) =>
    camada.map((unidade, i) => ({
      x: margemX + ((W - margemX * 2) * l) / (mapa.camadas.length - 1),
      y: topo + (altura * (i + 0.5)) / camada.length,
      ...unidade,
    })),
  );
  const g = iniciar(
    raiz,
    W,
    H,
    "Rede de demonstração " +
      (mapa.tipo === "snn" ? "LIF" : "MLP") +
      ". Camadas com " +
      mapa.camadas.map((c) => c.length).join(", ") +
      " unidades.",
  );
  const defs = svg(g, "defs", {});
  const filtro = svg(defs, "filter", {
    id: raiz.id + "-brilho",
    x: "-140%",
    y: "-140%",
    width: "380%",
    height: "380%",
  });
  svg(filtro, "feGaussianBlur", { stdDeviation: 3 });
  const sinais = [];
  const pesoMax = Math.max(1e-6, ...mapa.ligacoes.map((e) => Math.abs(e.peso)));
  for (const e of mapa.ligacoes) {
    const a = pontos[e.origem],
      b = pontos[e.destino],
      peso = Math.sqrt(Math.abs(e.peso) / pesoMax);
    const cor = e.peso < 0 ? "#e2bb74" : a.camada % 2 ? "#70f3c0" : "#5ee1e2";
    const d =
      "M" +
      a.x +
      " " +
      a.y +
      "C" +
      (a.x + b.x) / 2 +
      " " +
      a.y +
      " " +
      (a.x + b.x) / 2 +
      " " +
      b.y +
      " " +
      b.x +
      " " +
      b.y;
    const linha = svg(g, "path", {
      d,
      fill: "none",
      stroke: cor,
      opacity: 0.08 + 0.45 * peso,
      "stroke-width": 0.55 + 0.6 * peso,
    });
    svg(
      linha,
      "title",
      {},
      a.nome + " → " + b.nome + " · peso " + precisao(e.peso),
    );
    if (pulso && e.sinal > 1e-6)
      sinais.push({ d, cor, etapa: a.camada, x: b.x, y: b.y });
  }
  for (const { d, cor, etapa, x, y } of sinais.slice(0, 80)) {
    const objeto = svg(g, "circle", {
      r: 3.2,
      fill: cor,
      opacity: reduzido?.matches ? 0.8 : 0,
      cx: reduzido?.matches ? x + 5 : 0,
      cy: reduzido?.matches ? y : 0,
    });
    if (!reduzido?.matches) {
      svg(objeto, "animateMotion", {
        path: d,
        begin: etapa * 0.25 + "s",
        dur: ".53s",
      });
      svg(objeto, "animate", {
        attributeName: "opacity",
        values: "0;1;1;0",
        dur: ".53s",
        begin: etapa * 0.25 + "s",
      });
    }
  }
  pontos.forEach((p, i) => {
    const saida = p.camada === mapa.camadas.length - 1;
    const cor = saida ? "#ffe49b" : p.camada === 0 ? "#81ebf4" : "#85f4bc";
    svg(g, "circle", {
      cx: p.x,
      cy: p.y,
      r: saida ? 10 : 7.5,
      fill: cor,
      opacity: 0.5,
      filter: "url(#" + raiz.id + "-brilho)",
    });
    svg(
      svg(g, "circle", {
        cx: p.x,
        cy: p.y,
        r: saida ? 6.2 : 4.8,
        fill: cor,
        "fill-opacity": Math.abs(p.valor) > 0.01 ? 0.93 : 0.41,
        stroke: cor,
        "stroke-opacity": 0.89,
      }),
      "title",
      {},
      p.nome + " · ativação " + precisao(p.valor),
    );
    if (p.indice === 0) {
      const titulo = saida
        ? "Saída"
        : p.camada === 0
          ? "Entrada"
          : "Camada " + p.camada;
      svg(g, "rect", {
        x: p.x - 34,
        y: 12,
        width: 68,
        height: 23,
        rx: 9,
        fill: "#15332f",
        stroke: "#3c675d",
      });
      svg(
        g,
        "text",
        {
          x: p.x,
          y: 27,
          fill: "#daf2ec",
          "text-anchor": "middle",
          "font-size": 11,
          "font-family": fonte,
        },
        titulo,
      );
    }
    if (i === 0)
      svg(g, "path", {
        d: "M15 155h24",
        stroke: "#70d4c5",
        "stroke-opacity": 0.25,
        "stroke-dasharray": "3 3",
      });
  });
}
