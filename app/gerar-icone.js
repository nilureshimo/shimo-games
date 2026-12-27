"use strict";

// Gera www/img/icone-512.png desenhando o SG do Shimo Games.
//
// O ícone é só as letras brancas sobre fundo preto, desenhadas como
// vetor próprio (sem fonte): traço grosso, cantos cortados e leve
// inclinação — o mesmo desenho de www/img/icone.svg e de
// assets/icone.svg na raiz do repo. Se mudar um, mude os outros.
//
// Roda no postinstall (npm install) porque o build do APK gera os
// ícones do Android a partir desse PNG, e o PNG não é commitado:
// ele nasce aqui, igual em qualquer máquina/CI, sem dependências.

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const TAMANHO = 512;
const SUPER = 4; // supersampling pra borda suave
const ESPESSURA = 54; // mesma do SVG

// Centro do traço de cada letra, no quadro 512x512 do SVG.
const LETRAS = [
  // S
  [[222, 172], [128, 172], [104, 228], [196, 284], [220, 340], [112, 340]],
  // G
  [[408, 196], [372, 160], [312, 160], [272, 200], [272, 312],
   [312, 352], [376, 352], [412, 316], [412, 268], [344, 268]],
];

// Leve inclinação, igual ao transform do SVG: x' = x - 0.07*y + 17.92
function inclinar([x, y]) {
  return [x - 0.07 * y + 17.92, y];
}

const segmentos = [];
const juncoes = [];
for (const letra of LETRAS) {
  const pontos = letra.map(inclinar);
  for (let i = 0; i < pontos.length - 1; i++) {
    segmentos.push([pontos[i], pontos[i + 1]]);
  }
  // Junções internas redondas (stroke-linejoin: round);
  // pontas retas (stroke-linecap: butt), sem círculo nas extremidades.
  for (let i = 1; i < pontos.length - 1; i++) juncoes.push(pontos[i]);
}

const RAIO = ESPESSURA / 2;
const RAIO2 = RAIO * RAIO;

function dentroDaLetra(x, y) {
  for (const [[ax, ay], [bx, by]] of segmentos) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
    if (t < 0 || t > 1) continue; // ponta reta: nada além do segmento
    const px = ax + t * dx - x;
    const py = ay + t * dy - y;
    if (px * px + py * py <= RAIO2) return true;
  }
  for (const [jx, jy] of juncoes) {
    const px = jx - x;
    const py = jy - y;
    if (px * px + py * py <= RAIO2) return true;
  }
  return false;
}

// Rasteriza em tons de cinza (branco 255 sobre preto 0).
const linhas = [];
for (let y = 0; y < TAMANHO; y++) {
  const linha = Buffer.alloc(1 + TAMANHO); // 1 byte de filtro + pixels
  for (let x = 0; x < TAMANHO; x++) {
    let acertos = 0;
    for (let sy = 0; sy < SUPER; sy++) {
      for (let sx = 0; sx < SUPER; sx++) {
        const px = x + (sx + 0.5) / SUPER;
        const py = y + (sy + 0.5) / SUPER;
        if (dentroDaLetra(px, py)) acertos++;
      }
    }
    linha[1 + x] = Math.round((acertos / (SUPER * SUPER)) * 255);
  }
  linhas.push(linha);
}

// --- PNG mínimo (cinza 8 bits), só com zlib da biblioteca padrão ---

const tabelaCrc = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  tabelaCrc.push(c >>> 0);
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = tabelaCrc[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pedaco(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(TAMANHO, 0);
ihdr.writeUInt32BE(TAMANHO, 4);
ihdr[8] = 8; // bits por pixel
ihdr[9] = 0; // tipo de cor: cinza
// compressão, filtro e entrelaçamento ficam 0.

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  pedaco("IHDR", ihdr),
  pedaco("IDAT", zlib.deflateSync(Buffer.concat(linhas), { level: 9 })),
  pedaco("IEND", Buffer.alloc(0)),
]);

const destino = path.join(__dirname, "www", "img", "icone-512.png");
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, png);
console.log("Ícone gerado:", destino, `(${png.length} bytes)`);
