// Melhorar foto: a conta, sem nada de tela. O mesmo arquivo roda no navegador e no Node.
//
// A foto é reduzida até o tamanho que o modelo aguenta (`w` × `h`), dividida em ladrilhos com uma
// folga em volta (pra emenda não aparecer), e cada ladrilho volta 4 vezes maior.

// `padrao` é o que roda fora do navegador.
export const NIVEIS = {
  rapida: { modelo: 'foto-leve', px: 0.3e6, vezes: 2, max: 4e6 },
  padrao: { modelo: 'foto-leve', px: 0.6e6, vezes: 3, max: 6e6 },
  alta: { modelo: 'foto-leve', px: 1.5e6, vezes: 4, max: 10e6 },
  maxima: { modelo: 'foto-forte', px: 1.2e6, vezes: 4, max: 16e6 },
};
/**
 * Sem placa de vídeo, o modelo grande só dá conta de foto pequena. Encolher uma foto grande até
 * caber nele jogaria detalhe fora: nela, a máxima é o modelo leve sem encolher quase nada.
 */
const semGpu = (area) => (area <= 0.25e6 ? { ...NIVEIS.maxima, px: 0.16e6 } : { ...NIVEIS.maxima, modelo: 'foto-leve', px: 2.5e6 });
const LADO = { 'foto-leve': 192, 'foto-forte': 128 };
const FOLGA = { 'foto-leve': 8, 'foto-forte': 12 };

/** Tamanhos e ladrilhos pra uma foto de W × H. */
export function planejar(W, H, nivel, { gpu = false } = {}) {
  const n = nivel === 'maxima' && !gpu ? semGpu(W * H) : NIVEIS[nivel];
  const r = Math.min(1, Math.sqrt(n.px / (W * H)));
  const w = Math.max(1, Math.round(W * r)), h = Math.max(1, Math.round(H * r));
  // nunca sai menor que a original, nem mais que 4 vezes o que o modelo viu
  const k = Math.max(1, Math.min(n.vezes, 4 * r, Math.sqrt(n.max / (W * H))));
  const L = Math.round(W * k), A = Math.round(H * k);
  const T = LADO[n.modelo], folga = FOLGA[n.modelo], passo = T - 2 * folga;
  const ladrilhos = [];
  for (let y = 0; y < h; y += passo) for (let x = 0; x < w; x += passo) {
    const X = Math.round(x * L / w), Y = Math.round(y * A / h);
    ladrilhos.push({ x: x - folga, y: y - folga, X, Y,
      larg: Math.round(Math.min(w, x + passo) * L / w) - X, alt: Math.round(Math.min(h, y + passo) * A / h) - Y });
  }
  return { modelo: n.modelo, W, H, w, h, L, A, T, ladrilhos };
}

/** Pedaço da foto original que um ladrilho precisa, já dentro dos limites dela. */
export function pedaco(p, l) {
  const sx = p.W / p.w, sy = p.H / p.h, mx = 3 * sx + 2, my = 3 * sy + 2;
  const x = Math.max(0, Math.floor(l.x * sx - mx)), y = Math.max(0, Math.floor(l.y * sy - my));
  return { x, y, w: Math.min(p.W, Math.ceil((l.x + p.T) * sx + mx)) - x, h: Math.min(p.H, Math.ceil((l.y + p.T) * sy + my)) - y };
}

/** Pesos da curva cúbica pra uma linha: cada ponto de saída junta alguns de entrada. */
function pesos(n, de, passo, max) {
  const larg = Math.max(1, passo), q = Math.ceil(4 * larg) + 1;
  const i0 = new Int32Array(n * q), v = new Float32Array(n * q);
  for (let i = 0; i < n; i++) {
    const c = de + (i + 0.5) * passo - 0.5, a = Math.ceil(c - 2 * larg);
    let soma = 0;
    for (let j = 0; j < q; j++) {
      const t = Math.abs(a + j - c) / larg;
      const k = t < 1 ? 1.5 * t ** 3 - 2.5 * t * t + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t * t - 4 * t + 2 : 0;
      i0[i * q + j] = Math.min(max - 1, Math.max(0, a + j)); v[i * q + j] = k; soma += k;
    }
    for (let j = 0; j < q; j++) v[i * q + j] /= soma;
  }
  return { q, i0, v };
}

/**
 * Muda o tamanho de um canal. `src(i)` fica em dados[i * salto + canal].
 * (x0, y0): onde a saída começa, em pixels da entrada; (px, py): quantos pixels de entrada por pixel de saída.
 */
function reamostrar(dados, sw, sh, salto, canal, w, h, x0, y0, px, py) {
  const a = pesos(w, x0, px, sw), b = pesos(h, y0, py, sh);
  let y1 = sh, y2 = 0;
  for (const i of b.i0) { if (i < y1) y1 = i; if (i > y2) y2 = i; }
  const meio = new Float32Array(w * (y2 - y1 + 1)), sai = new Float32Array(w * h);
  for (let y = y1; y <= y2; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = x * a.q, f = j + a.q; j < f; j++) s += a.v[j] * dados[(y * sw + a.i0[j]) * salto + canal];
    meio[(y - y1) * w + x] = s;
  }
  for (let y = 0; y < h; y++) for (let j = y * b.q, f = j + b.q; j < f; j++) {
    const v = b.v[j], o = (b.i0[j] - y1) * w;
    if (v) for (let x = 0; x < w; x++) sai[y * w + x] += v * meio[o + x];
  }
  return sai;
}

/** Entrada do modelo: 3 canais de T × T, de 0 a 1. `d`: pixels RGBA do pedaço `r`. */
export function entrada(p, l, r, d) {
  const { T } = p, sx = p.W / p.w, sy = p.H / p.h, sai = new Float32Array(3 * T * T);
  for (let c = 0; c < 3; c++) {
    const m = reamostrar(d, r.w, r.h, 4, c, T, T, l.x * sx - r.x, l.y * sy - r.y, sx, sy);
    for (let i = 0; i < m.length; i++) sai[c * T * T + i] = Math.min(1, Math.max(0, m[i] / 255));
  }
  return sai;
}

/** O resultado parece mesmo a entrada? Algumas placas de vídeo de celular erram a conta sem avisar. */
export function confere(ent, sai, T) {
  let dif = 0, n = 0;
  for (let c = 0; c < 3; c++) for (let y = 8; y < T - 8; y += 3) for (let x = 8; x < T - 8; x += 3) {
    let m = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) m += sai[c * 16 * T * T + (y * 4 + j) * 4 * T + x * 4 + i];
    dif += Math.abs(m / 16 - ent[c * T * T + y * T + x]); n++;
  }
  return dif / n < 0.08; // NaN também reprova
}

const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Média numa janela de (2r+1)², feita em duas passadas. */
function borrar(m, w, h, r) {
  const passa = (o, n, linhas, salto, pulo) => {
    const d = new Float32Array(o.length);
    for (let l = 0; l < linhas; l++) {
      let s = 0, q = 0;
      for (let i = 0; i < Math.min(r, n); i++) { s += o[l * pulo + i * salto]; q++; }
      for (let i = 0; i < n; i++) {
        if (i + r < n) { s += o[l * pulo + (i + r) * salto]; q++; }
        if (i - r - 1 >= 0) { s -= o[l * pulo + (i - r - 1) * salto]; q--; }
        d[l * pulo + i * salto] = s / q;
      }
    }
    return d;
  };
  return passa(passa(m, w, h, 1, w), h, w, w, 1);
}

/**
 * Junta tudo num ladrilho RGBA pronto pra colar em (l.X, l.Y).
 * Se a foto teve que ser reduzida, onde a original é nítida de verdade fica a original:
 * melhorar nunca pode apagar detalhe que já existia.
 */
export function saida(p, l, r, d, ent, res) {
  const { T } = p, q = 4 * T, R = 6;
  const kx = p.w / p.L, ky = p.h / p.A; // pixels do modelo por pixel de saída
  const X = Math.max(0, l.X - R), Y = Math.max(0, l.Y - R); // com uma beirada, pro borrão não marcar a emenda
  const w = Math.min(p.L, l.X + l.larg + R) - X, h = Math.min(p.A, l.Y + l.alt + R) - Y;
  const ox = X * p.W / p.L - r.x, oy = Y * p.H / p.A - r.y, sx = p.W / p.L, sy = p.H / p.A;
  const novo = [], orig = [];
  for (let c = 0; c < 3; c++) novo.push(reamostrar(res.subarray(c * q * q, (c + 1) * q * q), q, q, 1, 0, w, h, (X * kx - l.x) * 4, (Y * ky - l.y) * 4, kx * 4, ky * 4));
  let fica = null;
  if (p.W / p.w > 1.05) {
    const dif = new Float32Array(w * h);
    for (let c = 0; c < 3; c++) {
      orig.push(reamostrar(d, r.w, r.h, 4, c, w, h, ox, oy, sx, sy));
      const baixa = reamostrar(ent.subarray(c * T * T, (c + 1) * T * T), T, T, 1, 0, w, h, X * kx - l.x, Y * ky - l.y, kx, ky);
      for (let i = 0; i < dif.length; i++) dif[i] += Math.abs(orig[c][i] / 255 - baixa[i]) / 3;
    }
    fica = borrar(dif, w, h, R);
  }
  let alfa = null;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { alfa = reamostrar(d, r.w, r.h, 4, 3, w, h, ox, oy, sx, sy); break; }

  const px = new Uint8ClampedArray(l.larg * l.alt * 4);
  for (let y = 0; y < l.alt; y++) for (let x = 0; x < l.larg; x++) {
    const i = (y + l.Y - Y) * w + x + l.X - X, o = (y * l.larg + x) * 4;
    const m = fica ? 0.85 * suave(0.012, 0.032, fica[i]) : 0;
    for (let c = 0; c < 3; c++) px[o + c] = (novo[c][i] * 255) * (1 - m) + (m ? orig[c][i] * m : 0);
    px[o + 3] = alfa ? alfa[i] : 255;
  }
  return px;
}
