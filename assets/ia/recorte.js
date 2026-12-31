// Tirar o fundo: a conta em volta do modelo. O mesmo arquivo roda no navegador e no Node.

export const LADO = 320; // o modelo só vê a foto nesse tamanho
export const MODELO = 'recorte';

/** Pixels RGBA de LADO × LADO → entrada do modelo. */
export function entrada(d) {
  const n = LADO * LADO, sai = new Float32Array(3 * n), media = [0.485, 0.456, 0.406], desvio = [0.229, 0.224, 0.225];
  let max = 1;
  for (let i = 0; i < 4 * n; i++) if (i % 4 < 3 && d[i] > max) max = d[i];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) sai[c * n + i] = (d[i * 4 + c] / max - media[c]) / desvio[c];
  return sai;
}

const limitar = (v) => Math.min(1, Math.max(0, v));

/** Média em volta de cada ponto, numa janela de (2r+1)². */
function media(m, w, h, r) {
  const meio = new Float32Array(m.length), sai = new Float32Array(m.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) s += m[y * w + x + r];
      if (x - r - 1 >= 0) s -= m[y * w + x - r - 1];
      if (x >= 0) meio[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  const s = new Float32Array(w);
  for (let y = -r; y < h; y++) {
    const entra = y + r, sai1 = y - r - 1;
    if (entra < h) for (let x = 0; x < w; x++) s[x] += meio[entra * w + x];
    if (sai1 >= 0) for (let x = 0; x < w; x++) s[x] -= meio[sai1 * w + x];
    if (y >= 0) { const n = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1; for (let x = 0; x < w; x++) sai[y * w + x] = s[x] / n; }
  }
  return sai;
}

/**
 * Saída do modelo → máscara de w × h (0 a 255), com a borda encostada no contorno da foto.
 * `d`: pixels RGBA da foto em w × h. Devolve null se não achou nada em destaque.
 */
export function mascara(res, d, w, h) {
  const n = LADO * LADO;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < n; i++) { if (res[i] < min) min = res[i]; if (res[i] > max) max = res[i]; }
  if (!(max > 0.3)) return null;
  const p = new Float32Array(w * h), luz = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = Math.min(LADO - 1, Math.max(0, (y + 0.5) * LADO / h - 0.5)), y0 = Math.floor(v), y1 = Math.min(LADO - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < w; x++) {
      const u = Math.min(LADO - 1, Math.max(0, (x + 0.5) * LADO / w - 0.5)), x0 = Math.floor(u), x1 = Math.min(LADO - 1, x0 + 1), fx = u - x0;
      const a = res[y0 * LADO + x0] * (1 - fx) + res[y0 * LADO + x1] * fx, b = res[y1 * LADO + x0] * (1 - fx) + res[y1 * LADO + x1] * fx;
      const i = y * w + x;
      p[i] = (a * (1 - fy) + b * fy - min) / (max - min);
      luz[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
    }
  }
  // filtro guiado: a máscara borrada segue os contornos de luz da própria foto
  const r = Math.max(2, Math.round(Math.max(w, h) / 160)), eps = 4e-4, vezes = (a, b) => a.map((v, i) => v * b[i]);
  const mI = media(luz, w, h, r), mp = media(p, w, h, r), mII = media(vezes(luz, luz), w, h, r), mIp = media(vezes(luz, p), w, h, r);
  const a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
  const ma = media(a, w, h, r), mb = media(b, w, h, r), sai = new Uint8ClampedArray(w * h);
  for (let i = 0; i < sai.length; i++) {
    const t = limitar((limitar(ma[i] * luz[i] + mb[i]) - 0.2) / 0.6); // tira o fantasma do que era quase fundo
    sai[i] = t * t * (3 - 2 * t) * 255 * d[i * 4 + 3] / 255;
  }
  return sai;
}
