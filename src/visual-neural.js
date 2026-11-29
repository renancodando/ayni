/** @author RNCWEB — Renan Pereira Fabres */
import {
  fibrasAnatomicas,
  posicionarUnidades,
  superficieAnatomica,
  ruido,
  fracao,
} from "./morfologia.js";
import { renderizarVolume } from "./volume-neural.js";

const TAU = 2 * Math.PI;
const cores = [
  { fibra: "61,241,164", nucleo: "187,255,215" },
  { fibra: "68,198,220", nucleo: "184,248,255" },
  { fibra: "247,180,88", nucleo: "255,232,176" },
  { fibra: "165,139,255", nucleo: "226,211,255" },
];
const limitar = (x, a, b) => Math.max(a, Math.min(b, x));
const brilho = (i, a) => "rgba(" + cores[i].fibra + "," + a + ")";
const pigmentos = [
  [20, 80, 66],
  [15, 57, 72],
  [72, 49, 24],
  [38, 30, 71],
];
const tons = pigmentos.map((cor) =>
  Array.from(
    { length: 8 },
    (_, i) =>
      "rgba(" +
      cor.map((v) => Math.round(v * (0.48 + i * 0.13))).join(",") +
      "," +
      (0.14 + i * 0.049) +
      ")",
  ),
);

function luzes() {
  return cores.map((cor) => {
    const disco = document.createElement("canvas");
    disco.width = disco.height = 72;
    const g = disco.getContext("2d"),
      coroa = g.createRadialGradient(36, 36, 0, 36, 36, 36);
    coroa.addColorStop(0, "rgba(" + cor.nucleo + ",1)");
    coroa.addColorStop(0.09, "rgba(" + cor.nucleo + ",.94)");
    coroa.addColorStop(0.21, "rgba(" + cor.fibra + ",.34)");
    coroa.addColorStop(0.49, "rgba(" + cor.fibra + ",.10)");
    coroa.addColorStop(1, "rgba(" + cor.fibra + ",0)");
    g.fillStyle = coroa;
    g.fillRect(0, 0, 72, 72);
    return disco;
  });
}

function curva(a, b, c, d, t) {
  const q = 1 - t;
  return q * q * (q * a + 3 * t * b) + t * t * (3 * q * c + t * d);
}

function distanciaSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay;
  const t = limitar(
    ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1),
    0,
    1,
  );
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

export function ligarPausaRotacao(botao, visor) {
  if (!visor) {
    botao.hidden = true;
    return;
  }
  const icone = botao.querySelector("use");
  botao.addEventListener("click", () => {
    const pausada = botao.getAttribute("aria-pressed") !== "true";
    visor.pausar(pausada);
    botao.setAttribute("aria-pressed", String(pausada));
    botao.title = pausada ? "Retomar rotação" : "Pausar rotação";
    icone.setAttribute("href", pausada ? "#i-reproduzir" : "#i-pausa");
  });
}

export function criarVisorNeural(
  canvas,
  { selecionar, selecionarSinapse } = {},
) {
  if (!canvas?.getBoundingClientRect) return null;
  const g = canvas.getContext("2d", { alpha: true });
  if (!g) return null;
  const reduzido = matchMedia("(prefers-reduced-motion: reduce)");
  const fibras = fibrasAnatomicas().map((f) => ({
    ...f,
    proj: f.pontos.map(() => ({})),
  }));
  const sprites = luzes();
  const padrao = { giro: -0.2, inclinacao: -0.07 };
  const preferencia = {
    linhas: true,
    sinais: true,
    brilho: true,
    velocidade: 1,
  };
  const camera = {
    ...padrao,
    ...preferencia,
    alvoGiro: padrao.giro,
    alvoInclina: padrao.inclinacao,
    zoom: 1,
  };
  const ponteiro = { x: 0, y: 0 };
  let unidades = [],
    ligacoes = [],
    emOrdem = [],
    pesoMaximo = 1,
    sinalMaximo = 1;
  let largura = 0,
    altura = 0,
    dpr = 1,
    escala = 1,
    ultima = 0,
    frame = 0,
    inicioPulso = -Infinity;
  let visivel = false,
    rotacao = true,
    continuo = false,
    escolhida = -1,
    sobCursor = -1,
    arrasto;
  let relogio = 0,
    pronto = false,
    malhas,
    detalhe;
  let qualidade = 1,
    amostras = 0,
    custo = 0,
    intervalo = 0;

  function dimensoes() {
    const r = canvas.getBoundingClientRect();
    const w = r.width,
      h = r.height;
    if (!w || !h) return false;
    const densidade = Math.min(
      devicePixelRatio || 1,
      qualidade === 0 ? 1 : w <= 480 ? 1.5 : 1.8,
    );
    if (
      Math.abs(w - largura) > 0.1 ||
      Math.abs(h - altura) > 0.1 ||
      densidade !== dpr
    ) {
      largura = w;
      altura = h;
      dpr = densidade;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    escala = Math.min(largura / 2.69, altura / 2.06) * camera.zoom;
    const alta = w >= 540 && qualidade > 0;
    if (detalhe !== alta) {
      detalhe = alta;
      malhas = null;
    }
    return true;
  }

  function projetor(giro, inclina) {
    const ca = Math.cos(giro),
      sa = Math.sin(giro),
      cb = Math.cos(inclina),
      sb = Math.sin(inclina);
    const cx = largura * 0.5,
      cy = altura * 0.478;
    return ([x, y, z], p) => {
      const vx = x * ca + z * sa,
        vz = z * ca - x * sa;
      const vy = y * cb - vz * sb;
      p.z = vz * cb + y * sb;
      const perspectiva = 5 / (5 - p.z);
      p.x = cx + vx * perspectiva * escala;
      p.y = cy + vy * perspectiva * escala;
    };
  }

  function desenharVolume(projetar, giro, inclina) {
    const volume = renderizarVolume(
      largura,
      altura,
      Math.min(dpr, qualidade === 0 ? 0.82 : 1.15),
      escala,
      giro,
      inclina,
      detalhe,
    );
    if (volume) {
      if (volume.parentElement !== canvas.parentElement) canvas.before(volume);
      return;
    }
    malhas ??= superficieAnatomica(qualidade === 0 ? "economico" : false).map(
      (m) => ({
        ...m,
        proj: m.vertices.map(() => ({})),
      }),
    );
    const ca = Math.cos(giro),
      sa = Math.sin(giro),
      cb = Math.cos(inclina),
      sb = Math.sin(inclina);
    // Face frontal, com luz de recorte acima e oclusão nas dobras.
    for (let m = malhas.length - 1; m >= 0; m--) {
      const { vertices, proj, faces } = malhas[m];
      vertices.forEach((p, i) => projetar(p, proj[i]));
      const caminhos = Array.from({ length: 32 }, () => new Path2D());
      for (const face of faces) {
        const [nx, ny, nz] = face.normal;
        const x = nx * ca + nz * sa,
          z = nz * ca - nx * sa;
        const y = ny * cb - z * sb,
          frente = z * cb + ny * sb;
        if (frente < 0.028) continue;
        const luz = limitar(-0.4 * x - 0.64 * y + 0.66 * frente, 0, 1);
        const sombra = frente * 0.29 + luz * 0.71;
        const nível = Math.min(7, Math.floor(sombra * 8));
        const path = caminhos[face.cor * 8 + nível];
        const a = proj[face.ids[0]],
          b = proj[face.ids[1]],
          c = proj[face.ids[2]],
          d = proj[face.ids[3]];
        path.moveTo(a.x, a.y);
        path.lineTo(b.x, b.y);
        path.lineTo(c.x, c.y);
        path.lineTo(d.x, d.y);
        path.closePath();
      }
      for (let i = 0; i < caminhos.length; i++) {
        g.globalAlpha = 0.76;
        g.fillStyle = tons[i >> 3][i % 8];
        g.fill(caminhos[i]);
      }
    }
    g.globalAlpha = 1;
  }

  function desenharFibras(projetar, frontal) {
    const corte = 0.11;
    const caminhos = Array.from({ length: 24 }, () => new Path2D());
    for (let f = 0; f < fibras.length; f++) {
      if (qualidade === 0 && f > 68 && f % 2 === 0) continue;
      const fibra = fibras[f];
      if (!frontal)
        fibra.pontos.forEach((xyz, i) => projetar(xyz, fibra.proj[i]));
      const { proj, cor, opacidade } = fibra;
      const grupo = cor * 6 + (opacidade >= 0.3 ? 3 : 0);
      let anterior = -1,
        ultimo = -2;
      for (let i = 1; i < proj.length; i++) {
        const a = proj[i - 1],
          b = proj[i],
          z = (a.z + b.z) * 0.5;
        if (frontal ? z <= corte : z > corte) continue;
        const nivel =
          z < (frontal ? 0.33 : -0.39)
            ? 0
            : z < (frontal ? 0.6 : -0.09)
              ? 1
              : 2;
        const caminho = caminhos[grupo + nivel];
        if (ultimo !== i - 1 || anterior !== nivel) caminho.moveTo(a.x, a.y);
        caminho.lineTo(b.x, b.y);
        anterior = nivel;
        ultimo = i;
      }
    }
    caminhos.forEach((caminho, i) => {
      const nivel = i % 3,
        luz = i % 6 >= 3 ? 0.38 : 0.22;
      g.lineWidth = frontal ? 0.5 + nivel * 0.235 : 0.38;
      g.strokeStyle = brilho(
        Math.floor(i / 6),
        luz * (frontal ? 0.72 + nivel * 0.25 : 0.17 + nivel * 0.1),
      );
      g.stroke(caminho);
    });
  }

  function desenharLigacoes(tempo) {
    const sinalAtivo =
      camera.sinais &&
      (continuo || tempo - inicioPulso < 1630 / camera.velocidade);
    const pulso = reduzido.matches
      ? 1
      : limitar(((tempo - inicioPulso) * camera.velocidade) / 1550, 0, 1);
    const hora = (relogio * camera.velocidade) / 2200;
    for (const elo of ligacoes) {
      const a = elo.a.p,
        b = elo.b.p;
      const peso = Math.sqrt(Math.abs(elo.peso) / pesoMaximo);
      const cor = elo.peso < 0 ? 3 : elo.b.cor === 3 ? 1 : elo.b.cor;
      const destaque =
        escolhida >= 0 &&
        (elo.origem === escolhida || elo.destino === escolhida);
      const daSelecao = escolhida < 0 || destaque;
      const opacidade =
        (daSelecao ? 0.93 : 0.31) * (0.36 + Math.max(a.z, b.z) * 0.31);
      const pesoMinimo = qualidade === 0 && !elo.sinal ? 0.21 : 0.008;
      if (camera.linhas && (peso > pesoMinimo || destaque)) {
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.bezierCurveTo(elo.p1.x, elo.p1.y, elo.p2.x, elo.p2.y, b.x, b.y);
        g.lineWidth = destaque ? 0.94 + 1.12 * peso : 0.42 + 1.18 * peso;
        g.strokeStyle = brilho(
          cor,
          limitar(
            (0.038 + 0.75 * peso ** 1.3) * opacidade + (destaque ? 0.24 : 0),
            0,
            0.93,
          ),
        );
        g.stroke();
        if (camera.brilho && daSelecao && peso > 0.77) {
          g.lineWidth = 3.3 + peso * 1.5;
          g.strokeStyle = brilho(cor, 0.04 + peso * 0.045);
          g.stroke();
        }
      }

      if (
        !sinalAtivo ||
        elo.sinal <= 1e-6 ||
        elo.passos?.length === 0 ||
        !daSelecao
      )
        continue;
      const forca = Math.sqrt(elo.sinal / sinalMaximo);
      const passo =
        elo.passos?.[Math.floor(elo.fase * (elo.passos?.length || 0))];
      const espera =
        passo === undefined
          ? elo.fase * 0.23 + 0.07 * elo.a.camada
          : passo / 50;
      const t = reduzido.matches
        ? 0.64
        : continuo
          ? fracao(hora - espera)
          : (pulso - espera) * 2.15;
      if (t < 0 || t > 1 || (continuo && t > 0.88)) continue;
      const x = curva(a.x, elo.p1.x, elo.p2.x, b.x, t),
        y = curva(a.y, elo.p1.y, elo.p2.y, b.y, t);
      const r = 6 + 12 * forca;
      g.globalAlpha = 0.42 + 0.5 * forca;
      if (camera.brilho) g.drawImage(sprites[cor], x - r, y - r, r * 2, r * 2);
      g.fillStyle = "rgba(" + cores[cor].nucleo + ",.95)";
      g.beginPath();
      g.arc(x, y, 1 + 1.35 * forca, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function desenharUnidades() {
    const escalaNo = limitar(escala / 215, 0.67, 1.58);
    for (const u of emOrdem) {
      const { x, y, z } = u.p;
      const selecionada = u.id === escolhida || u.id === sobCursor;
      const ativa = typeof u.valor === "number" && Math.abs(u.valor) > 1e-6;
      const luz = limitar(0.48 + (z + 0.3) * 0.54, 0.22, 1);
      const raio =
        (u.nucleo ? 3.8 : 1.05 + u.raio * 1.39) * escalaNo * (0.92 + z * 0.29);
      const rh = raio * (u.nucleo ? 10.2 : selecionada ? 8 : 6.4);
      g.globalAlpha = selecionada
        ? 1
        : luz * (u.nucleo ? 0.94 : ativa ? 0.91 : 0.62 + u.raio * 0.33);
      if (camera.brilho && (qualidade > 0 || u.nucleo || selecionada || ativa))
        g.drawImage(sprites[u.cor], x - rh, y - rh, rh * 2, rh * 2);
      g.fillStyle = "rgb(" + cores[u.cor].nucleo + ")";
      g.beginPath();
      g.arc(x, y, selecionada ? raio + 1 : raio, 0, TAU);
      g.fill();
      if (selecionada || u.nucleo) {
        g.lineWidth = 0.8;
        g.strokeStyle = brilho(u.cor, selecionada ? 0.85 : 0.31);
        g.beginPath();
        g.arc(x, y, raio * (selecionada ? 3.5 : 2.25) + 2, 0, TAU);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  function desenhar(tempo) {
    if (!dimensoes() || !unidades.length) return;
    const repouso = !reduzido.matches && !arrasto;
    const giro =
      camera.giro +
      (repouso
        ? 0.132 * Math.sin(relogio / 4700) + (rotacao ? ponteiro.x * 0.075 : 0)
        : 0);
    const inclina =
      camera.inclinacao +
      (repouso
        ? 0.061 * Math.sin(relogio / 5900) - (rotacao ? ponteiro.y * 0.055 : 0)
        : 0);
    const projetar = projetor(giro, inclina);
    for (const u of unidades) projetar(u.xyz, u.p);
    for (const elo of ligacoes) {
      projetar(elo.curva1, elo.p1);
      projetar(elo.curva2, elo.p2);
    }
    emOrdem.sort((a, b) => a.p.z - b.p.z);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, largura, altura);
    g.lineCap = "round";
    desenharFibras(projetar, false);
    desenharVolume(projetar, giro, inclina);
    desenharLigacoes(tempo);
    desenharFibras(projetar, true);
    desenharUnidades();
    pronto = true;
  }

  function quadros(tempo) {
    frame = 0;
    if (!visivel || document.hidden) return;
    const delta = tempo - ultima;
    if (
      delta < (qualidade === 0 ? 39 : largura < 500 ? 31 : 22) &&
      !reduzido.matches
    ) {
      solicitar();
      return;
    }
    if (rotacao) relogio += Math.min(45, delta);
    ultima = tempo;
    const coef = reduzido.matches || arrasto ? 1 : 0.17;
    camera.giro += (camera.alvoGiro - camera.giro) * coef;
    camera.inclinacao += (camera.alvoInclina - camera.inclinacao) * coef;
    const inicio = performance.now();
    desenhar(tempo);
    if (qualidade > 0 && delta < 200) {
      custo += Math.min(50, performance.now() - inicio);
      intervalo += delta;
      if (++amostras === 9) {
        if (custo / amostras > 17 || intervalo / amostras > 51) {
          qualidade = 0;
          malhas = null;
        }
        custo = intervalo = amostras = 0;
      }
    }
    const movendo =
      Math.abs(camera.alvoGiro - camera.giro) +
        Math.abs(camera.alvoInclina - camera.inclinacao) >
      0.001;
    if (
      !reduzido.matches &&
      (rotacao ||
        movendo ||
        (camera.sinais &&
          (continuo || tempo - inicioPulso < 1650 / camera.velocidade)))
    )
      solicitar();
  }

  function solicitar() {
    if (!frame && visivel && !document.hidden)
      frame = requestAnimationFrame(quadros);
  }

  function focar(x, y) {
    let melhor = -1,
      distancia = 100;
    for (const u of emOrdem) {
      const d = Math.hypot(u.p.x - x, u.p.y - y);
      if (d < (u.nucleo ? 21 : 13) && d < distancia + (u.nucleo ? 2 : 0)) {
        melhor = u.id;
        distancia = d;
      }
    }
    return melhor;
  }

  function sinapseProxima(x, y) {
    let escolha,
      distancia = 8;
    for (const elo of ligacoes) {
      if (Math.abs(elo.peso) < 1e-6) continue;
      const { p: a } = elo.a,
        { p: b } = elo.b;
      let ax = a.x,
        ay = a.y;
      for (let i = 1; i <= 8; i++) {
        const t = i / 8,
          bx = curva(a.x, elo.p1.x, elo.p2.x, b.x, t),
          by = curva(a.y, elo.p1.y, elo.p2.y, b.y, t);
        const d = distanciaSegmento(x, y, ax, ay, bx, by);
        if (d < distancia) {
          distancia = d;
          escolha = elo;
        }
        ax = bx;
        ay = by;
      }
    }
    return escolha;
  }

  function coordenadas(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    arrasto = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      giro: camera.alvoGiro,
      inclina: camera.alvoInclina,
      moveu: false,
    };
    if (e.pointerType === "mouse") canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = coordenadas(e);
    ponteiro.x = limitar((x / largura) * 2 - 1, -1, 1);
    ponteiro.y = limitar((y / altura) * 2 - 1, -1, 1);
    if (arrasto?.id === e.pointerId) {
      const dx = e.clientX - arrasto.x,
        dy = e.clientY - arrasto.y;
      if (!arrasto.moveu && Math.hypot(dx, dy) > 6) {
        arrasto.moveu = true;
        canvas.setPointerCapture(e.pointerId);
      }
      if (arrasto.moveu) {
        canvas.classList.add("girando");
        camera.alvoGiro = arrasto.giro + dx * 0.009;
        camera.alvoInclina = limitar(arrasto.inclina + dy * 0.007, -0.85, 0.85);
      }
    }
    if (selecionar && !arrasto?.moveu && pronto) {
      sobCursor = focar(x, y);
      canvas.classList.toggle("sobre-unidade", sobCursor >= 0);
    }
    solicitar();
  });

  function soltar(e, inspecionar) {
    if (arrasto?.id !== e.pointerId) return;
    const clicar = inspecionar && !arrasto.moveu && pronto;
    arrasto = null;
    canvas.classList.remove("girando");
    if (clicar) {
      const [x, y] = coordenadas(e),
        indice = focar(x, y);
      if (indice >= 0) selecionar?.(unidades[indice]);
      else if (selecionarSinapse && camera.linhas) {
        const elo = sinapseProxima(x, y);
        if (elo) selecionarSinapse(elo.a, elo.b);
      }
    }
    solicitar();
  }

  canvas.addEventListener("pointerup", (e) => soltar(e, true));
  canvas.addEventListener("pointercancel", (e) => soltar(e, false));
  canvas.addEventListener("lostpointercapture", (e) => soltar(e, false));
  canvas.addEventListener("pointerleave", () => {
    ponteiro.x = ponteiro.y = 0;
    sobCursor = -1;
    canvas.classList.remove("sobre-unidade");
    solicitar();
  });
  const direcoes = {
    ArrowLeft: [-0.28, 0],
    ArrowRight: [0.28, 0],
    ArrowUp: [0, -0.18],
    ArrowDown: [0, 0.18],
  };
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "Home") {
      e.preventDefault();
      ajustar();
    } else if (Object.hasOwn(direcoes, e.key)) {
      e.preventDefault();
      girar(...direcoes[e.key]);
    }
  });

  function girar(dx, dy) {
    camera.alvoGiro += dx;
    camera.alvoInclina = limitar(camera.alvoInclina + dy, -0.85, 0.85);
    solicitar();
  }

  function ajustar() {
    relogio = 0;
    camera.alvoGiro = padrao.giro;
    camera.alvoInclina = padrao.inclinacao;
    solicitar();
  }

  function visibilidade(ativa) {
    visivel = ativa;
    if (ativa) solicitar();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  new ResizeObserver(solicitar).observe(canvas);
  new IntersectionObserver(([e]) => visibilidade(e.isIntersecting)).observe(
    canvas,
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else solicitar();
  });
  reduzido.addEventListener("change", solicitar);

  return {
    dados(mapa, { pulso = false, manterPulsos = false } = {}) {
      const posicoes = posicionarUnidades(mapa);
      unidades = posicoes.map((u, id) => ({
        ...u,
        id,
        p: {},
        raio: ruido(id * 13),
      }));
      emOrdem = unidades.slice();
      pesoMaximo = 1e-6;
      sinalMaximo = 1e-6;
      ligacoes = mapa.ligacoes.map((elo, i) => {
        pesoMaximo = Math.max(pesoMaximo, Math.abs(elo.peso));
        sinalMaximo = Math.max(sinalMaximo, elo.sinal);
        const a = unidades[elo.origem],
          b = unidades[elo.destino];
        const [x, y, z] = a.xyz,
          [bx, by, bz] = b.xyz;
        const dx = bx - x,
          dy = by - y,
          dz = bz - z;
        const arco = ruido(i * 1.974) * 2 - 1,
          inflexao = 0.18 + 0.5 * Math.abs(arco);
        const p1 = [
          x + dx * 0.23 - dy * arco * 0.51,
          y + dy * 0.08 + dx * arco * 0.43,
          z + dz * 0.25 + arco * 0.26,
        ];
        const p2 = [
          bx - dx * inflexao - dy * arco * 0.3,
          by - dy * 0.3 + dx * arco * 0.43,
          bz - dz * 0.22 + arco * 0.19,
        ];
        return {
          ...elo,
          a,
          b,
          curva1: p1,
          curva2: p2,
          p1: {},
          p2: {},
          fase: ruido(i * 2.41),
        };
      });
      if (pulso) inicioPulso = performance.now();
      else if (!manterPulsos) inicioPulso = -Infinity;
      const r = canvas.getBoundingClientRect();
      const naTela =
        r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
      if (naTela && !pronto && !document.hidden) desenhar(performance.now());
      visibilidade(naTela);
    },
    selecionar(indice) {
      escolhida = indice;
      solicitar();
    },
    ajustar,
    girar,
    pausar(pausado) {
      rotacao = !pausado;
      solicitar();
    },
    opcoes(opcoes) {
      Object.assign(camera, opcoes);
      if (opcoes.continuo !== undefined) continuo = opcoes.continuo;
      solicitar();
    },
  };
}
