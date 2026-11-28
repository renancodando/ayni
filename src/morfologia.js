/** @author RNCWEB — Renan Pereira Fabres */
const TAU = 2 * Math.PI;

// Cortes sucessivos do córtex, da região frontal à occipital.
const cortes = [
  [-1.22, -0.06, 0.06, 0.04],
  [-1.13, -0.36, 0.27, 0.27],
  [-0.96, -0.59, 0.34, 0.48],
  [-0.73, -0.73, 0.38, 0.62],
  [-0.43, -0.8, 0.5, 0.74],
  [-0.15, -0.86, 0.6, 0.78],
  [0.11, -0.86, 0.56, 0.77],
  [0.39, -0.81, 0.49, 0.71],
  [0.64, -0.72, 0.42, 0.62],
  [0.87, -0.57, 0.4, 0.49],
  [1.04, -0.38, 0.31, 0.34],
  [1.15, -0.19, 0.21, 0.18],
  [1.2, -0.03, 0.0, 0.012],
];

function spline(a, b, c, d, t) {
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

export function fracao(n) {
  return n - Math.floor(n);
}

export function ruido(n) {
  return fracao(Math.sin(n * 53.751 + 17.41) * 43758.5453123);
}

function cortex(u, v, escala = 1) {
  const lim = cortes.length - 1;
  const i = Math.min(lim - 1, Math.max(0, Math.floor(u * lim)));
  const t = u * lim - i;
  const a = cortes[Math.max(0, i - 1)],
    b = cortes[i],
    c = cortes[i + 1],
    d = cortes[Math.min(lim, i + 2)];
  const [x, teto, piso, largura] = b.map((_, j) =>
    spline(a[j], b[j], c[j], d[j], t),
  );
  const dobra = Math.cos(
    51 * u +
      3.6 * v +
      2.1 * Math.sin(12 * u - 2.4 * v) +
      0.78 * Math.sin(v * 6 + 17 * u),
  );
  const sulco = Math.sin(37 * u - 7 * v + 2.3 * Math.cos(9 * u + 3.4 * v));
  const lateral = 0.28 + 0.43 * Math.sin(3.2 * u) - 0.24 * u;
  const fissura = Math.abs(Math.sin(v) - lateral);
  const vale =
    0.08 * Math.exp(-((fissura / 0.127) ** 2)) * Math.sin(Math.PI * u) ** 1.4;
  const relevo =
    1 +
    (0.067 * dobra + 0.033 * sulco + 0.013 * Math.cos(96 * u + 12 * v)) *
      (0.75 + 0.25 * Math.abs(Math.cos(v))) -
    vale;
  const raio = (piso - teto) / 2;
  const nucleo = (piso + teto) / 2;
  const separacao =
    (1 - Math.abs(Math.cos(v))) ** 22 * 0.037 * Math.sin(Math.PI * u);
  return [
    x + 0.024 * Math.sin(v * 5 + u * 14) * Math.sin(Math.PI * u),
    nucleo + (raio * relevo - separacao) * Math.sin(v) * escala,
    largura * relevo * Math.cos(v) * escala + 0.027 * Math.sin(7 * u + 4 * v),
  ];
}

function cerebelo(u, a) {
  const phi = Math.PI * u;
  const r =
    Math.sin(phi) *
    (1 +
      0.085 * Math.sin(u * 70 + Math.sin(a * 3.8)) +
      0.052 * Math.cos(a * 9 + u * 12));
  return [
    0.56 + 0.43 * r * Math.cos(a) - 0.06 * Math.cos(phi),
    0.47 - 0.254 * Math.cos(phi) + 0.03 * r * Math.cos(a * 3.2),
    0.035 + 0.37 * r * Math.sin(a),
  ];
}

function tronco(u, a) {
  const r = 0.163 - 0.101 * u + 0.022 * Math.sin(8 * u);
  return [
    0.35 - 0.3 * u + 0.06 * Math.sin(5 * u) + r * Math.cos(a),
    0.43 + u * 0.49,
    -0.03 - 0.14 * u + r * Math.sin(a),
  ];
}

const faixa = (quantidade, ponto) =>
  Array.from({ length: quantidade + 1 }, (_, i) => ponto(i / quantidade));

let volume;
export function fibrasAnatomicas() {
  if (volume) return volume;
  const fibras = [];
  const curva = (cor, opacidade, pontos) =>
    fibras.push({ cor, opacidade, pontos });
  for (let i = 0; i < 69; i++) {
    const u = (i + 0.5) / 69;
    const cor = i < 24 ? 0 : i < 48 ? 1 : 2;
    const inicio = ruido(i * 4.1) * TAU;
    const arco = TAU * (0.17 + ruido(i * 2.5) * 0.54);
    curva(
      cor,
      0.17 + ruido(i * 3.2) * 0.22,
      faixa(49, (t) => {
        const v = inicio + t * arco;
        const desvio =
          (0.022 * Math.sin(v * 4 + u * 13) +
            0.011 * Math.sin(v * 9 + u * 26)) *
          Math.sin(Math.PI * u);
        return cortex(u + desvio, v);
      }),
    );
  }
  // Sulcos em trechos curtos impedem que a superfície pareça uma grade regular.
  for (let i = 0; i < 155; i++) {
    const u0 = 0.04 + 0.89 * ruido(i * 36.12),
      v0 = TAU * ruido(i * 18.29);
    const extensão = 0.055 + 0.19 * ruido(i * 5.31),
      angulo = TAU * ruido(i * 5.12);
    const cor = u0 > 0.72 ? 2 : i % 7 < 2 ? 1 : 0;
    const u = (t) =>
      u0 + t * extensão * Math.cos(angulo) * Math.sin(Math.PI * u0);
    const v = (t) =>
      v0 + t * extensão * 7 * Math.sin(angulo) + 0.13 * Math.sin(TAU * t + i);
    curva(
      cor,
      0.21 + 0.29 * ruido(i * 9.2),
      faixa(18, (t) => cortex(u(t), v(t), 1.01)),
    );
    if (i % 2 === 0) {
      const t0 = 0.38 + 0.21 * ruido(i),
        a = u(t0),
        b = v(t0);
      curva(
        cor,
        0.16,
        faixa(9, (t) =>
          cortex(
            a + (u(1) - a) * t * 0.61,
            b + (v(1) - b) * t * 0.45 + 0.3 * t * Math.sin(i),
            1.014,
          ),
        ),
      );
    }
  }
  for (let i = 0; i < 25; i++) {
    const u = (i + 1) / 27;
    curva(
      i % 4 === 0 ? 3 : 2,
      0.22,
      faixa(44, (t) =>
        cerebelo(u + 0.03 * Math.sin(t * TAU + u * 10), TAU * t),
      ),
    );
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20;
    curva(
      i % 3 === 0 ? 2 : 1,
      0.2,
      faixa(30, (u) => tronco(u, a + 0.25 * Math.sin(u * 3 + a))),
    );
  }
  volume = fibras;
  return volume;
}

function malha(ponto, n, m, cor) {
  const vertices = [],
    normais = [],
    parametros = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const u = i / n,
        v = (TAU * j) / m;
      vertices.push(ponto(u, v));
      const antes = ponto(Math.max(0, u - 0.0005), v),
        depois = ponto(Math.min(1, u + 0.0005), v);
      const baixo = ponto(u, v - 0.001),
        alto = ponto(u, v + 0.001);
      const du = depois.map((x, k) => x - antes[k]),
        dv = alto.map((x, k) => x - baixo[k]);
      normais.push(normalizarVetorial(produtoVetorial(du, dv)));
      parametros.push([u, v]);
    }
  const faces = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * (m + 1) + j,
        q = k + m + 1;
      const a = vertices[k],
        b = vertices[k + 1],
        d = vertices[q];
      const ab = b.map((v, x) => v - a[x]),
        ad = d.map((v, x) => v - a[x]);
      faces.push({
        ids: [k, k + 1, q + 1, q],
        normal: normalizarVetorial(produtoVetorial(ad, ab)),
        cor: cor(i / n, j / m),
      });
    }
  return { vertices, normais, parametros, faces };
}

function produtoVetorial(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalizarVetorial(v) {
  const modulo = Math.hypot(...v) || 1;
  return v.map((x) => x / modulo);
}

const malhas = new Map();
export function superficieAnatomica(detalhe) {
  const [linhas, colunas] =
    detalhe === "economico" ? [42, 32] : detalhe ? [110, 82] : [64, 48];
  if (!malhas.has(detalhe))
    malhas.set(detalhe, [
      malha(cortex, linhas, colunas, (u, v) =>
        u > 0.73 ? 2 : v > 0.48 && v < 0.59 ? 3 : u > 0.43 ? 0 : 1,
      ),
      malha(cerebelo, 24, 23, (u, v) => (v % 0.19 > 0.1 ? 2 : 1)),
      malha(tronco, 16, 18, () => 1),
    ]);
  return malhas.get(detalhe);
}

const centros = [
  [-0.79, -0.16, 0.49],
  [-0.44, -0.4, 0.65],
  [0.08, -0.28, 0.71],
  [0.59, -0.31, 0.55],
];
const cores = [1, 2, 0, 3];

export function posicionarUnidades(mapa) {
  const linguagem = mapa.tipo === "linguagem";
  const nCamadas = mapa.camadas.length;
  return mapa.camadas.flatMap((camada, l) =>
    camada.map((unidade, i) => {
      if (linguagem && l === 1)
        return { ...unidade, xyz: centros[i], cor: cores[i], nucleo: true };
      const u = linguagem
        ? 0.085 + (0.827 * (i + 0.5)) / camada.length
        : 0.14 +
          (0.72 * (l + 0.5)) / nCamadas +
          0.15 * (ruido(i + l * 97) - 0.5);
      const v = linguagem
        ? (fracao(i * 0.61803398875) - 0.48) * 5.48
        : (fracao(i * 0.61803398875 + 0.18 * l) - 0.5) * 3.72;
      const xyz = cortex(u, v, 0.78 + 0.23 * ruido(i * 3.81 + l * 202));
      const cor = linguagem
        ? u < 0.4
          ? 0
          : u < 0.69
            ? 1
            : 2
        : l === nCamadas - 1
          ? 2
          : l % 2;
      return {
        ...unidade,
        xyz,
        cor,
        nucleo: !linguagem && (l === nCamadas - 1 || (l > 0 && i === 0)),
      };
    }),
  );
}
