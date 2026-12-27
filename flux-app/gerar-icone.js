"use strict";

/*
 * Ícone do Shimo Flux desenhado em código, sem fonte e sem binário no repo.
 *
 * A seta é a mesma geometria vetorizada em assets/flux.svg (raiz do repo):
 * seta grossa de download + base, com o corte diagonal atravessando tudo.
 * Por baixo vai o fundo da marca: preto, brilho vindo de baixo, grade fina
 * esmaecendo pra cima e partículas quase invisíveis em posições fixas.
 *
 * Roda no postinstall e gera www/img/icone-{512,192}.png e
 * icone-mask-512.png (versão com margem pra zona segura dos launchers).
 * O workflow de build usa o icone-512.png como fonte dos mipmaps.
 */

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

// --- geometria no quadro 512x512 (igual ao assets/flux.svg) ---
const SETA = [
  [206, 118], [306, 74], [306, 238], [384, 238],
  [256, 378], [128, 238], [206, 238],
];
const BASE = [[148, 410], [384, 410], [362, 462], [126, 462]];
const CORTE = [[60, 300], [452, 144], [452, 174], [60, 330]];
const CENTRO = [256, 268]; // centro visual do conjunto seta+base

function ampliar(pontos, escala) {
  return pontos.map(([x, y]) => [
    CENTRO[0] + (x - CENTRO[0]) * escala,
    CENTRO[1] + (y - CENTRO[1]) * escala,
  ]);
}

// Teste ponto-dentro-do-polígono (ray casting).
function contem(poligono, x, y) {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i];
    const [xj, yj] = poligono[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      dentro = !dentro;
    }
  }
  return dentro;
}

// Partículas com semente fixa: o ícone sai idêntico em qualquer máquina.
const PARTICULAS = (() => {
  let s = 987654321;
  const sorteio = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  return Array.from({ length: 52 }, () => ({
    x: sorteio() * 512,
    y: 512 - sorteio() * 400,
    r: 0.8 + sorteio() * 1.6,
    forca: 0.03 + sorteio() * 0.09,
  }));
})();

// Luminância do fundo (0..1) num ponto do quadro 512.
function fundoEm(x, y) {
  let v = 0;
  // Brilho: duas elipses centradas um pouco abaixo da borda inferior.
  for (const [rx, ry, intensidade] of [[470, 240, 0.34], [290, 158, 0.22]]) {
    const d = Math.hypot((x - 256) / rx, (y - 556) / ry);
    if (d < 0.68) v += intensidade * Math.pow(1 - d / 0.68, 1.4);
  }
  // Grade fina de 56px, sumindo conforme sobe.
  const visibilidade = Math.max(0, Math.min(1, (y / 512 - 0.08) / 0.62));
  if (Math.floor(x) % 56 === 0 || Math.floor(y) % 56 === 0) {
    v += 0.055 * visibilidade;
  }
  for (const p of PARTICULAS) {
    if ((x - p.x) ** 2 + (y - p.y) ** 2 < p.r * p.r) v += p.forca;
  }
  return Math.min(1, v);
}

// Rasteriza em tons de cinza com supersampling 4x4 nas bordas da seta.
function desenhar(tamanho, escala) {
  const seta = ampliar(SETA, escala);
  const base = ampliar(BASE, escala);
  const corte = ampliar(CORTE, escala);
  const passo = 512 / tamanho;
  const linhas = [];

  const ehBranco = (x, y) =>
    (contem(seta, x, y) || contem(base, x, y)) && !contem(corte, x, y);

  for (let py = 0; py < tamanho; py++) {
    const linha = Buffer.alloc(1 + tamanho); // byte de filtro + pixels
    for (let px = 0; px < tamanho; px++) {
      let acertos = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const x = (px + (sx + 0.5) / 4) * passo;
          const y = (py + (sy + 0.5) / 4) * passo;
          if (ehBranco(x, y)) acertos++;
        }
      }
      const fundo = fundoEm((px + 0.5) * passo, (py + 0.5) * passo);
      const cobertura = acertos / 16;
      linha[1 + px] = Math.round((fundo + (1 - fundo) * cobertura) * 255);
    }
    linhas.push(linha);
  }
  return linhas;
}

// --- PNG cinza 8 bits, só com a biblioteca padrão ---
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloco(tipo, dados) {
  const cabecalho = Buffer.alloc(4);
  cabecalho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const rodape = Buffer.alloc(4);
  rodape.writeUInt32BE(crc32(corpo));
  return Buffer.concat([cabecalho, corpo, rodape]);
}

function montarPng(tamanho, linhas) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // bits por pixel
  ihdr[9] = 0; // cor: cinza
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", zlib.deflateSync(Buffer.concat(linhas), { level: 9 })),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

const destino = path.join(__dirname, "www", "img");
fs.mkdirSync(destino, { recursive: true });
for (const [nome, tamanho, escala] of [
  ["icone-512.png", 512, 1.08],
  ["icone-192.png", 192, 1.08],
  ["icone-mask-512.png", 512, 0.8],
]) {
  const png = montarPng(tamanho, desenhar(tamanho, escala));
  fs.writeFileSync(path.join(destino, nome), png);
  console.log(`Ícone do Flux gerado: ${nome} (${png.length} bytes)`);
}
