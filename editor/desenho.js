// Desenha o resultado (imagem cortada + textos). A prévia e o arquivo salvo usam
// exatamente esta função, então o que aparece na tela é o que sai.

/** Tamanho do quadro já girado. */
export const girado = (e) => (e.giro % 2 ? [e.altura, e.largura] : [e.largura, e.altura]);

/** Tamanho final em pixels, com o lado maior até `max`. `par` força números pares (vídeo exige). */
export function tamanhoSaida(e, max, par) {
  const [w, h] = girado(e);
  let W = w * e.corte.w, H = h * e.corte.h;
  const k = Math.min(1, max / Math.max(W, H));
  W *= k; H *= k;
  return par ? [Math.max(16, Math.round(W / 2) * 2), Math.max(16, Math.round(H / 2) * 2)]
    : [Math.max(1, Math.round(W)), Math.max(1, Math.round(H))];
}

/** Desenha o quadro inteiro, girado, dentro do retângulo dado. */
export function pintarQuadro(ctx, img, giro, x, y, w, h) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(giro * Math.PI / 2);
  const [a, b] = giro % 2 ? [h, w] : [w, h];
  ctx.drawImage(img, -a / 2, -b / 2, a, b);
  ctx.restore();
}

const FONTES = { onest: '800 {}px Onest, sans-serif', anton: '400 {}px Anton, Impact, sans-serif' };

function quebrar(ctx, texto, max) {
  const linhas = [];
  for (const par of texto.split('\n')) {
    let linha = '';
    for (const p of par.split(' ')) {
      const junto = linha ? `${linha} ${p}` : p;
      if (ctx.measureText(junto).width <= max) { linha = junto; continue; }
      if (linha) linhas.push(linha);
      linha = '';
      for (const c of p) { // palavra maior que a linha: quebra no meio
        if (linha && ctx.measureText(linha + c).width > max) { linhas.push(linha); linha = ''; }
        linha += c;
      }
    }
    linhas.push(linha);
  }
  return linhas;
}

/** Medidas de um texto numa saída W x H: linhas, letra e caixa. */
export function medir(ctx, t, W, H) {
  const letra = t.tam * Math.sqrt(W * H);
  ctx.font = FONTES[t.fonte].replace('{}', letra.toFixed(2));
  const linhas = quebrar(ctx, t.texto, W * 0.92);
  const passo = letra * 1.2;
  const w = Math.max(...linhas.map((l) => ctx.measureText(l).width), letra);
  const folga = letra * 0.28;
  return { letra, linhas, passo, x: t.x * W, y: t.y * H, w: w + folga * 2, h: linhas.length * passo + folga };
}

const clara = (cor) => {
  const n = parseInt(cor.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150;
};

function pintarTexto(ctx, t, W, H) {
  if (!t.texto.trim()) return;
  const m = medir(ctx, t, W, H);
  const oposta = clara(t.cor) ? '#10143a' : '#ffffff';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  let cor = t.cor;
  if (t.estilo === 'fundo') {
    ctx.fillStyle = t.cor;
    ctx.beginPath();
    ctx.roundRect(m.x - m.w / 2, m.y - m.h / 2, m.w, m.h, m.letra * 0.22);
    ctx.fill();
    cor = oposta;
  }
  m.linhas.forEach((l, i) => {
    const y = m.y + (i - (m.linhas.length - 1) / 2) * m.passo + m.letra * 0.04;
    if (t.estilo === 'contorno') {
      ctx.strokeStyle = oposta;
      ctx.lineWidth = m.letra * 0.16;
      ctx.strokeText(l, m.x, y);
    }
    ctx.fillStyle = cor;
    ctx.fillText(l, m.x, y);
  });
  ctx.restore();
}

/** Resultado final em W x H, a partir do canto (0, 0). Sem `img`, só os textos. */
export function pintar(ctx, img, e, W, H) {
  const c = e.corte;
  const w = W / c.w, h = H / c.h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  if (img) pintarQuadro(ctx, img, e.giro, -c.x * w, -c.y * h, w, h);
  for (const t of e.textos) pintarTexto(ctx, t, W, H);
  ctx.restore();
}
