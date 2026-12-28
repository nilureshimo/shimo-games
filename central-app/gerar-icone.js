"use strict";
// Ícone do Shimo Central desenhado em código, sem fonte e sem binário no
// repo. Hexágono branco com corte diagonal completo, menor, fundo preto
// sólido: sem brilho, sem grade, sem partículas (padrão da família).
// Roda no postinstall e gera www/img/icone-{512,192}.png + icone-mask-512.png.
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib");
// Hexágono centrado em 256,256 (raio 150), menor com respiro em volta.
const HEX = [[256, 106], [386, 181], [386, 331], [256, 406], [126, 331], [126, 181]];
const CORTE = [[60, 356], [452, 180], [452, 214], [60, 390]];
const CENTRO = [256, 256];
const ampliar = (pts, s) => pts.map(([x, y]) => [CENTRO[0] + (x - CENTRO[0]) * s, CENTRO[1] + (y - CENTRO[1]) * s]);
function contem(p, x, y) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
function desenhar(tamanho, escala) {
  const hex = ampliar(HEX, escala), corte = ampliar(CORTE, escala);
  const passo = 512 / tamanho, linhas = [];
  const branco = (x, y) => contem(hex, x, y) && !contem(corte, x, y);
  for (let py = 0; py < tamanho; py++) {
    const linha = Buffer.alloc(1 + tamanho);
    for (let px = 0; px < tamanho; px++) {
      let acertos = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++)
        if (branco((px + (sx + 0.5) / 4) * passo, (py + (sy + 0.5) / 4) * passo)) acertos++;
      linha[1 + px] = Math.round((acertos / 16) * 255);
    }
    linhas.push(linha);
  }
  return linhas;
}
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b) { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function bloco(tipo, dados) {
  const cab = Buffer.alloc(4); cab.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const rod = Buffer.alloc(4); rod.writeUInt32BE(crc32(corpo));
  return Buffer.concat([cab, corpo, rod]);
}
function png(tamanho, linhas) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0); ihdr.writeUInt32BE(tamanho, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr), bloco("IDAT", zlib.deflateSync(Buffer.concat(linhas), { level: 9 })),
    bloco("IEND", Buffer.alloc(0))]);
}
const destino = path.join(__dirname, "www", "img");
fs.mkdirSync(destino, { recursive: true });
for (const [nome, tamanho, escala] of [["icone-512.png", 512, 0.9], ["icone-192.png", 192, 0.9], ["icone-mask-512.png", 512, 0.7]]) {
  const dados = png(tamanho, desenhar(tamanho, escala));
  fs.writeFileSync(path.join(destino, nome), dados);
  console.log("Ícone gerado:", nome, `(${dados.length} bytes)`);
}
