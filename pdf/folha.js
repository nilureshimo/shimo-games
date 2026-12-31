// Medidas e desenho de uma página. A prévia e o PDF final usam as mesmas contas,
// em pontos (1/72 de polegada), com o zero no canto de cima à esquerda.

export const A4 = [595.28, 841.89];
export const MARGEM = 56;
export const LINHA = 1.25; // altura da linha em relação à letra
const BASE = 0.95;         // onde a letra se apoia dentro da linha

/** Largura e altura da página do jeito que aparece, já girada. */
export const medidas = (p) => (p.giro % 2 ? [p.base.h, p.base.w] : [p.base.w, p.base.h]);

/* ---------- Texto ---------- */

// Arimo e Tinos têm as mesmas larguras de Helvetica e Times, as fontes que todo leitor de PDF tem.
export const letra = (t, tam) => `${t.italico ? 'italic' : 'normal'} ${t.negrito ? 700 : 400} ${tam}px ${t.fonte === 'serifa' ? 'Tinos, "Times New Roman", serif' : 'Arimo, Arial, sans-serif'}`;

/** Só com estas letras dá pra usar as fontes do PDF. O resto (emoji, outros alfabetos) vira imagem. */
export const comum = (s) => /^[\x20-\x7e\xa0-\xff–—‘’“”•…€™]*$/.test(s);

const lapis = document.createElement('canvas').getContext('2d');
let larguras = new Map();
/** Depois que as fontes carregam, o que foi medido antes não vale mais. */
export const esquecerLarguras = () => { larguras = new Map(); };

function medidor(t) {
  const f = letra(t, 100);
  if (!larguras.has(f)) larguras.set(f, new Map());
  const m = larguras.get(f), k = t.tam / 100;
  const largura = (s) => { lapis.font = f; return lapis.measureText(s).width; };
  return (s) => {
    if (!comum(s)) return largura(s) * k;
    let soma = 0;
    for (const c of s) {
      if (!m.has(c)) m.set(c, largura(c));
      soma += m.get(c);
    }
    return soma * k;
  };
}

const pedacos = (s) => (globalThis.Intl?.Segmenter ? Array.from(new Intl.Segmenter('pt').segment(s), (x) => x.segment) : Array.from(s));

/** Quebra o texto em linhas. Cada linha sabe onde começa no texto original. */
export function linhas(t) {
  const medir = medidor(t), prontas = [];
  let ini = 0;
  const fechar = (s, de) => {
    const x = medir(s.trimEnd());
    prontas.push({ texto: s.trimEnd(), ini: de, w: x, x: t.alinhar === 'centro' ? (t.w - x) / 2 : t.alinhar === 'direita' ? t.w - x : 0 });
  };
  for (const paragrafo of t.texto.replace(/\t/g, ' ').split('\n')) {
    let linha = '', de = ini, pos = ini;
    for (const palavra of paragrafo.match(/\s+|\S+/g) || []) {
      if (!palavra.trim() || medir(linha + palavra) <= t.w) linha += palavra;
      else {
        if (linha.trim()) { fechar(linha, de); linha = ''; de = pos; }
        if (medir(linha + palavra) <= t.w) linha += palavra;
        else for (const c of pedacos(palavra)) { // palavra maior que a linha
          if (linha && medir(linha + c) > t.w) { fechar(linha, de); de += linha.length; linha = ''; }
          linha += c;
        }
      }
      pos += palavra.length;
    }
    fechar(linha, de);
    ini += paragrafo.length + 1;
  }
  return prontas;
}

/** Caixa que o item ocupa na página. */
export function caixa(i) {
  return i.tipo === 'texto' ? { x: i.x, y: i.y, w: i.w, h: linhas(i).length * i.tam * LINHA } : { x: i.x, y: i.y, w: i.w, h: i.h };
}

export const apoio = (t, n) => t.y + t.tam * (LINHA * n + BASE);

/** Cor do fundo do texto: claro atrás de letra escura, escuro atrás de letra clara. */
export function fundoDe(cor) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  return r * 0.3 + g * 0.59 + b * 0.11 > 150 ? '#000000' : '#ffffff';
}
export const FOLGA = 4; // sobra do fundo em volta do texto

export function desenharTexto(ctx, t) {
  if (t.fundo && t.texto.trim()) {
    const c = caixa(t);
    ctx.fillStyle = fundoDe(t.cor);
    ctx.fillRect(c.x - FOLGA, c.y - FOLGA / 2, c.w + FOLGA * 2, c.h + FOLGA);
  }
  ctx.fillStyle = t.cor;
  ctx.font = letra(t, t.tam);
  ctx.fontKerning = 'none';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  linhas(t).forEach((l, n) => ctx.fillText(l.texto, t.x + l.x, apoio(t, n)));
}

/* ---------- Caneta ---------- */

const n2 = (v) => Math.round(v * 100) / 100;
/** Risco como caminho SVG, suavizado passando pelo meio de cada par de pontos. */
export function caminho(pontos) {
  const [a, ...resto] = pontos;
  if (!resto.length) return `M${n2(a[0])} ${n2(a[1])}L${n2(a[0] + 0.1)} ${n2(a[1])}`;
  let d = `M${n2(a[0])} ${n2(a[1])}`;
  for (let i = 1; i < pontos.length - 1; i++) {
    const [x, y] = pontos[i], [x2, y2] = pontos[i + 1];
    d += `Q${n2(x)} ${n2(y)} ${n2((x + x2) / 2)} ${n2((y + y2) / 2)}`;
  }
  const f = pontos.at(-1);
  return `${d}L${n2(f[0])} ${n2(f[1])}`;
}

/* ---------- Página ---------- */

/** Gira a folha `g` quartos de volta no sentido do relógio; w e h são as medidas antes de girar. */
export function girarCtx(ctx, g, w, h) {
  if (g === 1) ctx.transform(0, 1, -1, 0, h, 0);
  else if (g === 2) ctx.transform(-1, 0, 0, -1, w, h);
  else if (g === 3) ctx.transform(0, -1, 1, 0, 0, w);
}

/** Pinta a página inteira. O ctx já deve estar em pontos, com o zero no canto da página. */
export function pintar(ctx, p, fundo) {
  const [W, H] = medidas(p);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  if (fundo) {
    ctx.save();
    girarCtx(ctx, p.giro, p.base.w, p.base.h);
    ctx.drawImage(fundo, 0, 0, p.base.w, p.base.h);
    ctx.restore();
  }
  for (const i of p.itens) {
    ctx.save();
    if (i.tipo === 'texto') desenharTexto(ctx, i);
    else if (i.tipo === 'imagem') {
      const [w, h] = i.giro % 2 ? [i.h, i.w] : [i.w, i.h];
      ctx.translate(i.x, i.y);
      girarCtx(ctx, i.giro, w, h);
      ctx.drawImage(i.foto.visao, 0, 0, w, h);
    } else {
      if (i.marca) { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.5; }
      ctx.strokeStyle = i.cor; ctx.lineWidth = i.esp;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(new Path2D(caminho(i.pontos)));
    }
    ctx.restore();
  }
  ctx.restore();
}
