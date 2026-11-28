/** @author RNCWEB — Renan Pereira Fabres */
import { superficieAnatomica } from "./morfologia.js";

const vertice = `
  attribute vec3 posicao;
  attribute vec3 normal;
  attribute vec2 parametro;
  attribute float regio;
  uniform vec4 angulo;
  uniform vec2 lente;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vRegiao;

  vec3 girar(vec3 p) {
    vec3 r = vec3(p.x * angulo.x + p.z * angulo.y, p.y, p.z * angulo.x - p.x * angulo.y);
    return vec3(r.x, r.y * angulo.z - r.z * angulo.w, r.z * angulo.z + r.y * angulo.w);
  }

  void main() {
    vec3 p = girar(posicao);
    float w = 5. - p.z;
    gl_Position = vec4(p.x * lente.x, -p.y * lente.y + .044 * w, 1.034 * w - 2.034, w);
    vPos = p;
    vNormal = girar(normal);
    vUv = parametro;
    vRegiao = regio;
  }
`;

const fragmento = `
  precision mediump float;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vRegiao;

  float poeira(vec3 p) {
    vec3 f = fract(p * vec3(.1231,.1173,.1437));
    f += dot(f, f.yzx + 17.7);
    return fract((f.x + f.y) * f.z);
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 olho = normalize(vec3(0.,0.,5.) - vPos);
    float frente = dot(n, olho);
    if (frente < -.07) discard;
    vec3 luz = normalize(vec3(-.56,-.65,.70));
    vec3 contraluz = normalize(vec3(.85,.10,.24));
    float chave = max(0., dot(n, luz));
    float cobre = max(0., dot(n, contraluz));
    float borda = pow(1. - clamp(frente, 0., 1.), 2.6);
    float u = vUv.x, a = vUv.y;
    float sulco = cos(51. * u + 3.6 * a + 2.1 * sin(12. * u - 2.4 * a) + .78 * sin(a * 6. + 17. * u));
    float finos = cos(96. * u + 12. * a) * .5 + cos(172. * u - a * 21.) * .5;
    float granulo = poeira(floor(vec3(u * 490., a * 93., vPos.z * 19.)));
    float occ = .76 + .16 * sulco + .045 * finos + .05 * granulo;
    float occPrega = .73 + .23 * sin(u * 72. + sin(a * 4.));
    occ = mix(occ, occPrega, step(.5, vRegiao));
    vec3 base = mix(vec3(.020,.150,.181), vec3(.034,.230,.171), smoothstep(.26,.66,u));
    float quente = smoothstep(.60,1.,u);
    base = mix(base, vec3(.20,.111,.045), quente * .77);
    base = mix(base, vec3(.085,.137,.143), step(.5, vRegiao) * .54);
    float lamina = pow(max(0., dot(n, normalize(luz + olho))), 21.);
    float luzPolida = pow(max(0., dot(n, normalize(contraluz + olho))), 39.);
    vec3 luzDifusa = base * occ * (.58 + .66 * chave + .21 * cobre);
    vec3 reflexo = vec3(.095,.46,.38) * (.19 * lamina + .14 * borda);
    reflexo += vec3(.62,.34,.10) * (.12 * luzPolida + .12 * borda * cobre * quente);
    vec3 cor = luzDifusa + reflexo;
    float alpha = (.46 + .30 * chave + .08 * borda) * smoothstep(-.075,.1,frente);
    gl_FragColor = vec4(cor * alpha, alpha);
  }
`;

function compilar(gl, tipo, codigo) {
  const shader = gl.createShader(tipo);
  gl.shaderSource(shader, codigo);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function criarMotor() {
  const canvas = document.createElement("canvas");
  canvas.className = "volume-neural";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    stencil: false,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  const detalhes = gl.getExtension("WEBGL_debug_renderer_info");
  const dispositivo = detalhes
    ? gl.getParameter(detalhes.UNMASKED_RENDERER_WEBGL)
    : "";
  if (/swiftshader|llvmpipe|softpipe|software raster/i.test(dispositivo)) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  const vs = compilar(gl, gl.VERTEX_SHADER, vertice),
    fs = compilar(gl, gl.FRAGMENT_SHADER, fragmento);
  if (!vs || !fs) return null;
  const programa = gl.createProgram();
  gl.attachShader(programa, vs);
  gl.attachShader(programa, fs);
  gl.linkProgram(programa);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return null;
  gl.useProgram(programa);
  gl.enable(gl.DEPTH_TEST);
  const angulo = gl.getUniformLocation(programa, "angulo"),
    lente = gl.getUniformLocation(programa, "lente");
  const locais = [
    ["posicao", 3, 0],
    ["normal", 3, 3],
    ["parametro", 2, 6],
    ["regio", 1, 8],
  ].map(([nome, n, inicio]) => [
    gl.getAttribLocation(programa, nome),
    n,
    inicio * 4,
  ]);
  const lotes = new Map();

  function buffers(detalhe) {
    const vertices = [],
      faces = [];
    let base = 0;
    for (const [regiao, malha] of superficieAnatomica(detalhe).entries()) {
      malha.vertices.forEach((p, i) =>
        vertices.push(
          ...p,
          ...malha.normais[i],
          ...malha.parametros[i],
          regiao,
        ),
      );
      for (const {
        ids: [a, b, c, d],
      } of malha.faces)
        faces.push(base + a, base + d, base + b, base + b, base + d, base + c);
      base += malha.vertices.length;
    }
    const v = gl.createBuffer(),
      f = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, v);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, f);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array(faces),
      gl.STATIC_DRAW,
    );
    return { v, f, tamanho: faces.length };
  }

  let detalheAnterior;
  canvas.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      canvas.remove();
      motor = undefined;
    },
    { once: true },
  );
  return function renderizar(
    largura,
    altura,
    dpr,
    escala,
    giro,
    inclinacao,
    detalhe,
  ) {
    if (gl.isContextLost()) return null;
    const w = Math.round(largura * dpr),
      h = Math.round(altura * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    if (!lotes.has(detalhe)) lotes.set(detalhe, buffers(detalhe));
    const { v, f, tamanho } = lotes.get(detalhe);
    if (detalhe !== detalheAnterior) {
      gl.bindBuffer(gl.ARRAY_BUFFER, v);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, f);
      for (const [local, n, inicio] of locais) {
        gl.enableVertexAttribArray(local);
        gl.vertexAttribPointer(local, n, gl.FLOAT, false, 36, inicio);
      }
      detalheAnterior = detalhe;
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(
      angulo,
      Math.cos(giro),
      Math.sin(giro),
      Math.cos(inclinacao),
      Math.sin(inclinacao),
    );
    gl.uniform2f(lente, (10 * escala) / largura, (10 * escala) / altura);
    gl.drawElements(gl.TRIANGLES, tamanho, gl.UNSIGNED_SHORT, 0);
    return canvas;
  };
}

let motor;
export function renderizarVolume(...args) {
  if (motor === undefined) motor = criarMotor();
  return motor?.(...args) ?? null;
}
