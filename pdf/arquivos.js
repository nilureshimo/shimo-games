// Abre fotos e PDFs e devolve a imagem de cada página pra prévia.
import { A4 } from './folha.js?v=1';

/** Erro com texto pra mostrar na tela. */
export class Aviso extends Error {}

function lona(w, h, branco = false) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  if (branco) { const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  return c;
}

/* ---------- Fotos ---------- */

async function carregar(arquivo) {
  const img = new Image(), url = URL.createObjectURL(arquivo);
  img.src = url;
  try { await img.decode(); } catch { throw new Aviso('Este navegador não abre esse tipo de foto.'); } finally { URL.revokeObjectURL(url); }
  if (!img.naturalWidth) throw new Aviso('Essa foto não diz o próprio tamanho.');
  return img;
}

/** Foto em canvas, com o lado maior limitado. O navegador já aplica a rotação da câmera. */
export async function fotoEmLona(arquivo, max, branco) {
  const img = await carregar(arquivo), { naturalWidth: w, naturalHeight: h } = img;
  const k = Math.min(1, max / Math.max(w, h));
  const c = lona(w * k, h * k, branco);
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, c.width, c.height);
  return { c, w, h };
}

/** Página do tamanho exato da foto: mesma largura pra todas e a altura na proporção certa. */
export async function paginaDeFoto(arquivo) {
  const { c, w, h } = await fotoEmLona(arquivo, 420, true);
  return { tipo: 'foto', arquivo, w: A4[0], h: A4[0] * h / w, mini: c };
}

/** Imagem pra colocar em cima de uma página. */
export async function imagemSolta(arquivo) {
  const { c, w, h } = await fotoEmLona(arquivo, 1200);
  return { arquivo, w, h, visao: c };
}

/* ---------- PDF ---------- */

const LIBS = new URL('../assets/libs/pdfjs/', import.meta.url).href;
let leitor = null;
function pdfjs() {
  leitor ||= import('../assets/libs/pdfjs/pdf.min.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = `${LIBS}pdf.worker.min.mjs`;
    return m;
  }).catch((err) => { leitor = null; throw err; });
  return leitor;
}

export async function paginasDePdf(arquivo) {
  const lib = await pdfjs();
  let doc;
  try {
    doc = await lib.getDocument({
      data: new Uint8Array(await arquivo.arrayBuffer()), wasmUrl: `${LIBS}wasm/`, standardFontDataUrl: `${LIBS}fontes/`,
    }).promise;
  } catch (err) {
    if (err?.name === 'PasswordException') throw new Aviso('Esse PDF tem senha. Tire a senha e tente de novo.');
    console.warn(err);
    throw new Aviso('Esse PDF está com defeito ou não é um PDF.');
  }
  const fonte = { arquivo, doc }, bases = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n), v = pg.getViewport({ scale: 1 });
    bases.push({ tipo: 'pdf', fonte, n, w: v.width, h: v.height });
  }
  return bases;
}

/** Desenha a página do PDF num canvas com a largura pedida. */
export async function pdfEmLona(base, larguraPx) {
  const pg = await base.fonte.doc.getPage(base.n);
  const v = pg.getViewport({ scale: larguraPx / base.w });
  const c = lona(v.width, v.height, true);
  await pg.render({ canvas: c, viewport: v }).promise;
  return c;
}

/* ---------- Prévia ---------- */

/** Miniatura, guardada na própria página. */
export async function mini(base) {
  if (base.tipo === 'branca') return null;
  if (!base.mini) {
    base.minha ||= pdfEmLona(base, 240);
    try { base.mini = await base.minha; } catch (err) { base.minha = null; throw err; }
  }
  return base.mini;
}

const guardadas = []; // as últimas páginas abertas em tamanho grande
export async function grande(base) {
  if (base.tipo === 'branca') return null;
  let g = guardadas.find((x) => x.base === base);
  if (!g) {
    g = { base, imagem: base.tipo === 'foto' ? fotoEmLona(base.arquivo, 2000, true).then((r) => r.c) : pdfEmLona(base, 1400) };
    guardadas.push(g);
    if (guardadas.length > 3) guardadas.shift();
    g.imagem.catch(() => guardadas.splice(guardadas.indexOf(g), 1));
  }
  return g.imagem;
}
