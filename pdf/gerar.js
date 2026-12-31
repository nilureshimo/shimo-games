// Monta o PDF final. O texto sai como texto de verdade e as páginas de um PDF aberto são copiadas inteiras.
import { medidas, linhas, comum, apoio, caixa, fundoDe, caminho, desenharTexto, FOLGA } from './folha.js?v=1';
import { fotoEmLona, pdfEmLona } from './arquivos.js?v=1';

export class Cancelado extends Error {}

const cor = (lib, s) => lib.rgb(...[1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255));
const emBytes = async (c, tipo) => {
  const b = await new Promise((ok) => { c.toBlob(ok, tipo, 0.92); });
  if (!b) throw new Error('sem memória pra gravar a imagem');
  return new Uint8Array(await b.arrayBuffer());
};

/** Girar `g` quartos no sentido do relógio, no sistema do PDF (zero embaixo à esquerda). */
const GIRO = (g, w, h) => [[1, 0, 0, 1, 0, 0], [0, -1, 1, 0, 0, w], [-1, 0, 0, -1, w, h], [0, 1, -1, 0, h, 0]][g];
/** O caminho contrário: do jeito que a página aparece pro jeito que ela está guardada. */
const VOLTA = (g, w, h) => [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, w, 0], [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, h]][g];

/** Lê do cabeçalho do JPEG a rotação da câmera e quantas cores ele tem. */
export function lerJpeg(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), r = { giro: 1, cores: 0 };
  try {
    if (v.getUint16(0) !== 0xffd8) return r;
    for (let p = 2; p < b.length - 9;) {
      if (b[p] !== 0xff) return r;
      const m = b[p + 1];
      if (m === 0xff) { p++; continue; }
      if (m === 0xda) return r;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { r.cores = b[p + 9]; return r; }
      if (m === 0xe1 && v.getUint32(p + 4) === 0x45786966) { // Exif
        const t = p + 10, le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le);
        for (let i = 0, n = v.getUint16(d, le); i < n; i++) {
          if (v.getUint16(d + 2 + i * 12, le) === 0x0112) r.giro = v.getUint16(d + 10 + i * 12, le);
        }
      }
      p += 2 + v.getUint16(p + 2);
    }
  } catch { r.cores = 0; } // cabeçalho estranho: a foto é regravada
  return r;
}

export async function gerarPdf(paginas, { sinal, progresso }) {
  const lib = await import('../assets/libs/pdf-lib.js');
  const doc = await lib.PDFDocument.create();
  const fotos = new Map(), fontes = new Map(), origens = new Map();

  /** Põe a foto no PDF. JPEG comum entra como está, sem perder qualidade. */
  async function foto(arquivo, transparente) {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      const j = lerJpeg(bytes);
      if (j.giro === 1 && (j.cores === 1 || j.cores === 3)) return doc.embedJpg(bytes);
      transparente = false;
    }
    const { c } = await fotoEmLona(arquivo, transparente ? 2000 : 4096, !transparente);
    return transparente ? doc.embedPng(await emBytes(c, 'image/png')) : doc.embedJpg(await emBytes(c, 'image/jpeg'));
  }
  function pegarFoto(arquivo, transparente) {
    const mapa = fotos.get(arquivo) || fotos.set(arquivo, {}).get(arquivo);
    return (mapa[transparente] ||= foto(arquivo, transparente));
  }
  async function fonte(t) {
    const nome = (t.fonte === 'serifa' ? 'TimesRoman' : 'Helvetica')
      + (t.negrito && t.italico ? (t.fonte === 'serifa' ? 'BoldItalic' : 'BoldOblique') : t.negrito ? 'Bold' : t.italico ? (t.fonte === 'serifa' ? 'Italic' : 'Oblique') : '');
    if (!fontes.has(nome)) fontes.set(nome, await doc.embedFont(lib.StandardFonts[nome]));
    return fontes.get(nome);
  }

  /** Copia as páginas de cada PDF aberto de uma vez, pra não repetir fontes e imagens. */
  async function copias(f) {
    const usadas = [...new Set(paginas.filter((p) => p.base.fonte === f).map((p) => p.base.n))];
    try {
      const src = await lib.PDFDocument.load(new Uint8Array(await f.arquivo.arrayBuffer()), { password: '', updateMetadata: false });
      const novas = await doc.copyPages(src, usadas.map((n) => n - 1));
      return { src, prontas: new Map(usadas.map((n, i) => [n, novas[i]])) };
    } catch (err) {
      console.warn(err); // PDF fora do padrão: as páginas entram como imagem
      return null;
    }
  }

  async function porItens(pg, p, W, H) {
    for (const i of p.itens) {
      if (i.tipo === 'texto') {
        if (!i.texto.trim()) continue;
        const ls = linhas(i), c = caixa(i);
        if (ls.every((l) => comum(l.texto))) {
          if (i.fundo) pg.drawRectangle({ x: c.x - FOLGA, y: H - c.y - c.h - FOLGA / 2, width: c.w + FOLGA * 2, height: c.h + FOLGA, color: cor(lib, fundoDe(i.cor)) });
          const font = await fonte(i);
          ls.forEach((l, n) => { if (l.texto) pg.drawText(l.texto, { x: i.x + l.x, y: H - apoio(i, n), size: i.tam, font, color: cor(lib, i.cor) }); });
        } else {
          const k = Math.min(4, 4000 / Math.max(c.w, c.h)), s = FOLGA * 2, lona = document.createElement('canvas');
          lona.width = Math.ceil((c.w + s * 2) * k); lona.height = Math.ceil((c.h + s * 2) * k);
          const x = lona.getContext('2d');
          x.setTransform(k, 0, 0, k, (s - c.x) * k, (s - c.y) * k);
          desenharTexto(x, i);
          const w = lona.width / k, h = lona.height / k;
          pg.drawImage(await doc.embedPng(await emBytes(lona, 'image/png')), { x: c.x - s, y: H - (c.y - s) - h, width: w, height: h });
        }
      } else if (i.tipo === 'imagem') {
        const [w, h] = i.giro % 2 ? [i.h, i.w] : [i.w, i.h];
        const im = await pegarFoto(i.foto.arquivo, true), m = GIRO(i.giro, w, h);
        pg.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(...m.slice(0, 4), m[4] + i.x, m[5] + H - i.y - i.h));
        pg.drawImage(im, { x: 0, y: 0, width: w, height: h });
        pg.pushOperators(lib.popGraphicsState());
      } else {
        pg.drawSvgPath(caminho(i.pontos), {
          x: 0, y: H, borderColor: cor(lib, i.cor), borderWidth: i.esp, borderLineCap: lib.LineCapStyle.Round,
          ...(i.marca && { borderOpacity: 0.5, blendMode: lib.BlendMode.Multiply }),
        });
      }
    }
  }

  for (const [n, p] of paginas.entries()) {
    if (sinal.aborted) throw new Cancelado();
    const [W, H] = medidas(p), b = p.base;
    let pg = null;
    if (b.tipo === 'pdf') {
      if (!origens.has(b.fonte)) origens.set(b.fonte, await copias(b.fonte));
      const o = origens.get(b.fonte);
      if (o) {
        let nova = o.prontas.get(b.n);
        if (nova) o.prontas.delete(b.n); else [nova] = await doc.copyPages(o.src, [b.n - 1]); // página repetida
        pg = doc.addPage(nova);
        const giro = (((pg.getRotation().angle / 90) % 4) + 4 + p.giro) % 4;
        pg.setRotation(lib.degrees(giro * 90));
        if (p.itens.length) {
          const cx = pg.getCropBox(), md = pg.getMediaBox();
          const x0 = Math.max(cx.x, md.x), y0 = Math.max(cx.y, md.y);
          const w = Math.min(cx.x + cx.width, md.x + md.width) - x0, h = Math.min(cx.y + cx.height, md.y + md.height) - y0;
          const k = (giro % 2 ? h : w) / W, m = VOLTA(giro, w, h);
          pg.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(...m.slice(0, 4).map((v) => v * k), m[4] + x0, m[5] + y0));
          await porItens(pg, p, W, H);
          pg.pushOperators(lib.popGraphicsState());
        }
      }
    }
    if (!pg) {
      pg = doc.addPage([W, H]);
      const im = b.tipo === 'foto' ? await pegarFoto(b.arquivo, false)
        : b.tipo === 'pdf' ? await doc.embedJpg(await emBytes(await pdfEmLona(b, Math.min(3000, b.w * 2.5)), 'image/jpeg')) : null;
      if (im) {
        pg.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(...GIRO(p.giro, b.w, b.h)));
        pg.drawImage(im, { x: 0, y: 0, width: b.w, height: b.h });
        pg.pushOperators(lib.popGraphicsState());
      }
      await porItens(pg, p, W, H);
    }
    progresso((n + 1) / paginas.length);
    await new Promise((ok) => { setTimeout(ok); }); // deixa a barra andar
  }
  const bytes = await doc.save();
  if (sinal.aborted) throw new Cancelado();
  return new Blob([bytes], { type: 'application/pdf' });
}
