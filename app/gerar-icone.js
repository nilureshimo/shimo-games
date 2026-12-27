"use strict";

// Gera os PNGs do ícone do Shimo Games desenhando em código:
// controle branco geométrico com corte diagonal completo, sem letra,
// grande no quadro, sobre o fundo da marca (preto, brilho vindo de
// baixo, grade fina e partículas quase invisíveis).
//
// É o mesmo desenho de www/img/icone.svg (e de assets/icone.svg na
// raiz do repo); o símbolo sem fundo é assets/controle.svg. Se mudar
// um, mude os outros.
//
// Roda no postinstall (npm install) porque o build do APK gera os
// ícones do Android a partir de icone-512.png, e os PNGs não são
// commitados: eles nascem aqui, iguais em qualquer máquina/CI,
// sem dependências e sem fonte.

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const SUPER = 4; // supersampling pra borda suave do controle

// Geometria no quadro 512x512, igual ao SVG (assets/controle.svg).
const CORPO = [
  [96, 176], [178, 124], [232, 162], [280, 162], [334, 124], [416, 176],
  [448, 356], [392, 414], [306, 308], [206, 308], [120, 414], [64, 356],
];
const CRUZ = [
  [146, 196], [182, 196], [182, 224], [210, 224], [210, 260], [182, 260],
  [182, 288], [146, 288], [146, 260], [118, 260], [118, 224], [146, 224],
];
const BOTOES = [[362, 202], [402, 242], [362, 282], [322, 242]];
const RAIO_BOTAO = 17;
// Corte diagonal completo: atravessa o controle de ponta a ponta.
const CORTE = [[40, 342], [472, 170], [472, 200], [40, 372]];

// Centro do desenho; a escala amplia o controle no quadro do ícone.
const CENTRO = [256, 269];

function escalar(pontos, escala) {
  return pontos.map(([x, y]) => [
    CENTRO[0] + (x - CENTRO[0]) * escala,
    CENTRO[1] + (y - CENTRO[1]) * escala,
  ]);
}

function dentroDoPoligono(x, y, poligono) {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i];
    const [xj, yj] = poligono[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      dentro = !dentro;
    }
  }
  return dentro;
}

// Partículas quase invisíveis, sempre nos mesmos lugares (semente fixa,
// pra o ícone sair idêntico em qualquer máquina).
function particulas() {
  let semente = 20261227;
  const aleatorio = () => {
    semente = (semente * 1103515245 + 12345) % 2147483648;
    return semente / 2147483648;
  };
  const lista = [];
  for (let i = 0; i < 56; i++) {
    lista.push({
      x: aleatorio() * 512,
      y: 512 - aleatorio() * 512 * 0.78,
      r: 0.8 + aleatorio() * 1.7,
      a: 0.03 + aleatorio() * 0.1,
    });
  }
  return lista;
}
const PARTICULAS = particulas();

// Fundo da marca em tons de cinza (0..1): preto com brilho de baixo,
// grade fina esmaecendo pra cima e partículas.
function fundo(x, y) {
  let v = 0;
  // Brilho: duas elipses centradas abaixo da borda inferior.
  for (const [rx, ry, alfa] of [[461, 236, 0.34], [282, 154, 0.22]]) {
    const dx = (x - 256) / rx;
    const dy = (y - 553) / ry;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.68) v += alfa * Math.pow(1 - d / 0.68, 1.4);
  }
  // Grade fina de 56px, sumindo conforme sobe.
  const fade = Math.max(0, Math.min(1, (y / 512 - 0.08) / 0.62));
  if (Math.floor(x) % 56 === 0 || Math.floor(y) % 56 === 0) v += 0.055 * fade;
  // Partículas.
  for (const p of PARTICULAS) {
    const dx = x - p.x;
    const dy = y - p.y;
    if (dx * dx + dy * dy < p.r * p.r) v += p.a;
  }
  return Math.min(1, v);
}

// Rasteriza o ícone em tons de cinza (branco 255 sobre o fundo).
// escalaControle > 1 deixa o controle grande; a versão "maskable"
// usa escala menor pra caber na zona segura dos launchers.
function rasterizar(tamanho, escalaControle) {
  const corpo = escalar(CORPO, escalaControle);
  const cruz = escalar(CRUZ, escalaControle);
  const corte = escalar(CORTE, escalaControle);
  const botoes = escalar(BOTOES, escalaControle);
  const raioBotao = RAIO_BOTAO * escalaControle;
  const fator = tamanho / 512;

  const branco = (x, y) => {
    if (!dentroDoPoligono(x, y, corpo)) return false;
    if (dentroDoPoligono(x, y, corte)) return false;
    if (dentroDoPoligono(x, y, cruz)) return false;
    for (const [bx, by] of botoes) {
      const dx = x - bx;
      const dy = y - by;
      if (dx * dx + dy * dy < raioBotao * raioBotao) return false;
    }
    return true;
  };

  const linhas = [];
  for (let py = 0; py < tamanho; py++) {
    const linha = Buffer.alloc(1 + tamanho); // 1 byte de filtro + pixels
    for (let px = 0; px < tamanho; px++) {
      let acertos = 0;
      for (let sy = 0; sy < SUPER; sy++) {
        for (let sx = 0; sx < SUPER; sx++) {
          const x = (px + (sx + 0.5) / SUPER) / fator;
          const y = (py + (sy + 0.5) / SUPER) / fator;
          if (branco(x, y)) acertos++;
        }
      }
      const cobertura = acertos / (SUPER * SUPER);
      const base = fundo((px + 0.5) / fator, (py + 0.5) / fator);
      linha[1 + px] = Math.round((base + (1 - base) * cobertura) * 255);
    }
    linhas.push(linha);
  }
  return linhas;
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

function png(tamanho, linhas) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // bits por pixel
  ihdr[9] = 0; // tipo de cor: cinza
  // compressão, filtro e entrelaçamento ficam 0.
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco("IHDR", ihdr),
    pedaco("IDAT", zlib.deflateSync(Buffer.concat(linhas), { level: 9 })),
    pedaco("IEND", Buffer.alloc(0)),
  ]);
}

const destino = path.join(__dirname, "www", "img");
fs.mkdirSync(destino, { recursive: true });
for (const [nome, tamanho, escala] of [
  ["icone-512.png", 512, 1.1],
  ["icone-192.png", 192, 1.1],
  ["icone-mask-512.png", 512, 0.82],
]) {
  const dados = png(tamanho, rasterizar(tamanho, escala));
  fs.writeFileSync(path.join(destino, nome), dados);
  console.log("Ícone gerado:", nome, `(${dados.length} bytes)`);
}
