import { girado, tamanhoSaida, pintar, pintarQuadro, medir } from './desenho.js?v=3';
import { salvarFoto, salvarVideo, miniaturas, temSom, duracaoDoArquivo, Aviso, Cancelado } from './salvar.js?v=3';

const $ = (id) => document.getElementById(id);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const MIN_TRECHO = 0.2; // segundos
const PROPS = [['Livre', null], ['Original', 0], ['1:1', 1], ['9:16', 9 / 16], ['16:9', 16 / 9], ['4:5', 4 / 5], ['3:4', 3 / 4]];
const CORES = [['Branco', '#ffffff'], ['Preto', '#000000'], ['Amarelo', '#ffc42e'], ['Vermelho', '#f0344a'], ['Rosa', '#ff7ac0'], ['Azul', '#1825f0'], ['Verde', '#1fae5b']];
const ESTILOS = [['Contorno', 'estilo', 'contorno'], ['Fundo', 'estilo', 'fundo'], ['Limpo', 'estilo', 'limpo'], ['Letra normal', 'fonte', 'onest'], ['Letra alta', 'fonte', 'anton']];

const tela = $('tela'), ctx = tela.getContext('2d');
let e = null;          // tudo que foi editado
let img = null;        // <video> ou foto
let arquivo = null, url = null, video = null, som = null;
let remoto = null;      // { base, som }: vídeo que veio por link e fica lá; a montagem também é feita lá
let destino = null;     // tempo pedido enquanto o vídeo ainda procurava outro
let aba = 'cortar', tocando = false, mexeu = false, vez = 0, pedido = 0;

/* ---------- Abrir ---------- */

const eVideo = (f) => f.type.startsWith('video/') || (!f.type && /\.(mp4|mov|webm|mkv|m4v|3gp)$/i.test(f.name));

function esperar(alvo, bom, prazo = 15000) {
  return new Promise((ok, ruim) => {
    alvo.addEventListener(bom, ok, { once: true });
    alvo.addEventListener('error', ruim, { once: true });
    setTimeout(() => ruim(new Error('demorou')), prazo);
  });
}

function novoVideo(src) {
  const v = document.createElement('video');
  v.playsInline = true; v.muted = true; v.preload = 'auto'; v.src = src;
  $('moldura').append(v);
  return v;
}

/** Duração de verdade: gravações do navegador não dizem. */
async function duracaoDe(v, f) {
  if (Number.isFinite(v.duration)) return v.duration;
  const d = f && await duracaoDoArquivo(f).catch(() => 0);
  if (d) return d;
  v.currentTime = 1e7;
  await esperar(v, 'seeked');
  const fim = Number.isFinite(v.duration) ? v.duration : v.currentTime;
  v.currentTime = 0;
  return fim;
}

async function abrir(f) {
  if (!f) return;
  const minha = ++vez;
  const novaUrl = URL.createObjectURL(f);
  $('erro').textContent = '';
  $('abrir').textContent = 'Abrindo…';
  let fonte = null;
  try {
    let w, h, dur = 0;
    if (eVideo(f)) {
      fonte = novoVideo(novaUrl);
      await esperar(fonte, 'loadedmetadata');
      w = fonte.videoWidth; h = fonte.videoHeight;
      if (!w) throw new Aviso('Esse arquivo só tem som, ou o navegador não conhece esse tipo de vídeo.');
      dur = await duracaoDe(fonte, f);
    } else {
      fonte = new Image();
      fonte.src = novaUrl;
      await fonte.decode();
      w = fonte.naturalWidth; h = fonte.naturalHeight;
    }
    if (minha !== vez) { URL.revokeObjectURL(novaUrl); fonte.remove(); return; }
    montarMesa(fonte, w, h, dur, { arquivo: f, url: novaUrl });
  } catch (err) {
    fonte?.remove();
    URL.revokeObjectURL(novaUrl);
    if (minha !== vez) return;
    const texto = err instanceof Aviso ? err.message : 'Este navegador não consegue abrir esse arquivo. Tente outro.';
    if (e) janela('Não deu pra abrir', texto, { fechar: 'Fechar' });
    else $('erro').textContent = texto;
  } finally { if (minha === vez) $('abrir').textContent = 'Escolher vídeo ou foto'; }
}

/** Troca o que está aberto. `de`: { arquivo, url } do aparelho, ou { remoto } de um link. */
function montarMesa(fonte, w, h, dur, de) {
  fechar();
  arquivo = de.arquivo || null; url = de.url || null; remoto = de.remoto || null;
  img = fonte; video = dur ? fonte : null;
  e = { largura: w, altura: h, giro: 0, prop: null, corte: { x: 0, y: 0, w: 1, h: 1 }, textos: [], sel: -1,
    ini: 0, fim: dur, dur, som: true, volOriginal: 1, musica: null, volMusica: 0.8, iniMusica: 0 };
  mexeu = false;
  document.body.classList.remove('vazio');
  document.body.classList.toggle('foto', !video);
  $('inicio').hidden = true; $('mesa').hidden = false; $('moldura').hidden = !video;
  if (video) prepararVideo();
  trocarAba('cortar');
  mostrarTudo();
}

function fechar() {
  parar();
  tirarMusica();
  if (video) { video.removeAttribute('src'); video.load(); video.remove(); }
  if (url) URL.revokeObjectURL(url);
  url = video = remoto = null;
  $('quadros').replaceChildren();
}

function prepararVideo() {
  const v = video;
  destino = null;
  v.addEventListener('seeked', () => {
    if (v === video && destino !== null) { const t = destino; destino = null; v.currentTime = t; }
  });
  // No Android a imagem só aparece depois que o vídeo toca: toca mudo e para na hora.
  v.play().then(() => { if (v === video && !tocando) { v.pause(); v.currentTime = e.ini; } }).catch(() => {});

  $('som-original').hidden = false; $('sem-som').hidden = true;
  const som = (tem) => { if (v === video) { $('som-original').hidden = !tem; $('sem-som').hidden = tem; } };
  if (remoto) {
    som(remoto.som);
    const tira = new Image();
    tira.src = `${remoto.base}/tira`; tira.alt = ''; tira.draggable = false;
    tira.onerror = () => tira.remove();
    $('quadros').replaceChildren(tira);
    return;
  }
  temSom(arquivo).then(som).catch(() => {});
  const n = 10;
  const caixas = Array.from({ length: n }, () => document.createElement('canvas'));
  $('quadros').replaceChildren(...caixas);
  miniaturas(arquivo, e.dur, n, (i, c) => {
    if (v !== video) return false;
    if (!c) return;
    caixas[i].width = c.width; caixas[i].height = c.height;
    caixas[i].getContext('2d').drawImage(c, 0, 0);
  }).catch(() => {});
}

/* ---------- Prévia ---------- */

// A foto é desenhada no canvas. O vídeo fica por baixo dele, como elemento normal da página:
// o Firefox do Android não deixa copiar a imagem de um vídeo pro canvas (sai vazia).

/** Põe o <video> no lugar certo: moldura = o que aparece; dentro dela, o quadro inteiro girado. */
function encaixarVideo(r, inteiro) {
  const c = inteiro ? { x: 0, y: 0, w: 1, h: 1 } : e.corte;
  const w = r.w / c.w, h = r.h / c.h, [a, b] = e.giro % 2 ? [h, w] : [w, h];
  const px = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`]));
  Object.assign($('moldura').style, px({ left: r.x, top: r.y, width: r.w, height: r.h }));
  Object.assign(video.style, px({ left: -c.x * w + (w - a) / 2, top: -c.y * h + (h - b) / 2, width: a, height: b }), { transform: `rotate(${e.giro * 90}deg)` });
}

/** Onde a imagem aparece dentro do canvas, em pixels de tela. */
function area() {
  const L = tela.clientWidth, A = tela.clientHeight, folga = aba === 'cortar' ? 22 : 12;
  const [w, h] = aba === 'cortar' ? girado(e) : tamanhoSaida(e, 1e5, false);
  const k = Math.min((L - folga * 2) / w, (A - folga * 2) / h);
  return { x: (L - w * k) / 2, y: (A - h * k) / 2, w: w * k, h: h * k };
}

function redesenhar() { pedido ||= requestAnimationFrame(desenhar); }

function desenhar() {
  pedido = 0;
  if (!e || !tela.clientWidth) return;
  const d = Math.min(devicePixelRatio || 1, 2);
  const L = Math.round(tela.clientWidth * d), A = Math.round(tela.clientHeight * d);
  if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, tela.clientWidth, tela.clientHeight);
  const r = area();
  if (r.w <= 0 || r.h <= 0) return;
  if (video) encaixarVideo(r, aba === 'cortar');
  const foto = video ? null : img;
  if (aba === 'cortar') {
    if (foto) pintarQuadro(ctx, foto, e.giro, r.x, r.y, r.w, r.h);
    desenharCorte(r);
  } else {
    ctx.save();
    ctx.translate(r.x, r.y);
    pintar(ctx, foto, e, r.w, r.h);
    const t = aba === 'texto' && e.textos[e.sel];
    if (t && t.texto.trim()) {
      const m = medir(ctx, t, r.w, r.h);
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff';
      ctx.strokeRect(m.x - m.w / 2 - 4, m.y - m.h / 2 - 4, m.w + 8, m.h + 8);
    }
    ctx.restore();
  }
}

function desenharCorte(r) {
  const c = e.corte, x = r.x + c.x * r.w, y = r.y + c.y * r.h, w = c.w * r.w, h = c.h * r.h;
  ctx.fillStyle = 'rgb(16 20 58 / .68)';
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.rect(x, y, w, h); ctx.fill('evenodd');
  ctx.strokeStyle = 'rgb(255 255 255 / .45)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const i of [1, 2]) {
    ctx.moveTo(x + w * i / 3, y); ctx.lineTo(x + w * i / 3, y + h);
    ctx.moveTo(x, y + h * i / 3); ctx.lineTo(x + w, y + h * i / 3);
  }
  ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 5; ctx.lineCap = ctx.lineJoin = 'round';
  const a = Math.min(22, w / 3, h / 3);
  ctx.beginPath();
  for (const [px, py, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.moveTo(px + a * sx, py); ctx.lineTo(px, py); ctx.lineTo(px, py + a * sy);
  }
  if (e.prop === null) {
    const b = Math.min(12, w / 6, h / 6);
    for (const py of [y, y + h]) { ctx.moveTo(x + w / 2 - b, py); ctx.lineTo(x + w / 2 + b, py); }
    for (const px of [x, x + w]) { ctx.moveTo(px, y + h / 2 - b); ctx.lineTo(px, y + h / 2 + b); }
  }
  ctx.stroke();
}

/* ---------- Corte ---------- */

/** Proporção do corte em relação ao quadro (largura/altura normalizadas), ou null no livre. */
function razao() {
  if (e.prop === null) return null;
  const [w, h] = girado(e);
  return (e.prop || w / h) / (w / h);
}

/** Maior corte da proporção escolhida, no mesmo centro quando cabe. */
function encaixar() {
  const k = razao();
  if (k === null) return;
  const c = e.corte, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  const w = Math.min(1, k), h = w / k;
  e.corte = { x: limitar(cx - w / 2, 0, 1 - w), y: limitar(cy - h / 2, 0, 1 - h), w, h };
}

function moverCorte(c0, dx, dy) {
  e.corte = { ...c0, x: limitar(c0.x + dx, 0, 1 - c0.w), y: limitar(c0.y + dy, 0, 1 - c0.h) };
}

/** Puxa um lado ou canto (hx, hy: -1, 0 ou 1) até o ponto dado. */
function puxarCorte(c0, hx, hy, px, py) {
  const min = 0.06, k = razao();
  const ax = hx > 0 ? c0.x : c0.x + c0.w, ay = hy > 0 ? c0.y : c0.y + c0.h; // o canto que fica parado
  px = limitar(px, 0, 1); py = limitar(py, 0, 1);
  let w = hx ? Math.max(min, (px - ax) * hx) : c0.w, h = hy ? Math.max(min, (py - ay) * hy) : c0.h;
  const maxW = hx > 0 ? 1 - ax : ax, maxH = hy > 0 ? 1 - ay : ay;
  if (k !== null) {
    w = Math.min(Math.max(w, h * k), maxW, maxH * k);
    h = w / k;
  } else {
    if (hx) w = Math.min(w, maxW);
    if (hy) h = Math.min(h, maxH);
  }
  e.corte = { x: hx ? (hx > 0 ? ax : ax - w) : c0.x, y: hy ? (hy > 0 ? ay : ay - h) : c0.y, w, h };
}

/* ---------- Dedo e mouse na prévia ---------- */

let arrasto = null;

function pegar(x, y) {
  const r = area();
  if (aba === 'cortar') {
    const c = e.corte, cx = r.x + c.x * r.w, cy = r.y + c.y * r.h, w = c.w * r.w, h = c.h * r.h;
    const alcance = 30, livre = e.prop === null;
    let melhor = null, perto = alcance;
    for (const hx of [-1, 0, 1]) for (const hy of [-1, 0, 1]) {
      if ((!hx && !hy) || (!livre && (!hx || !hy))) continue;
      // Nos lados vale a linha inteira, não só o meio.
      const px = hx ? cx + (hx > 0 ? w : 0) : limitar(x, cx + w * 0.25, cx + w * 0.75);
      const py = hy ? cy + (hy > 0 ? h : 0) : limitar(y, cy + h * 0.25, cy + h * 0.75);
      const dist = Math.hypot(x - px, y - py) + (hx && hy ? 0 : 4);
      if (dist < perto) { perto = dist; melhor = { tipo: 'puxar', hx, hy, ox: px - x, oy: py - y }; }
    }
    const dentro = x > cx && x < cx + w && y > cy && y < cy + h;
    // Num corte pequeno o miolo continua servindo pra mover.
    if (melhor && dentro && perto > Math.min(w, h) / 4) melhor = null;
    if (!melhor && dentro) melhor = { tipo: 'mover' };
    return melhor && { ...melhor, r, c0: { ...c } };
  }
  if (aba === 'texto') {
    for (let i = e.textos.length - 1; i >= 0; i--) {
      const t = e.textos[i];
      if (!t.texto.trim()) continue;
      const m = medir(ctx, t, r.w, r.h);
      if (Math.abs(x - r.x - m.x) < Math.max(m.w / 2, 22) + 6 && Math.abs(y - r.y - m.y) < Math.max(m.h / 2, 22) + 6) {
        return { tipo: 'texto', i, r, x0: t.x, y0: t.y };
      }
    }
  }
  return null;
}

tela.addEventListener('pointerdown', (ev) => {
  if (!e || arrasto) return;
  const a = pegar(ev.offsetX, ev.offsetY);
  if (!a) { if (aba !== 'cortar' && video) alternar(); return; }
  if (a.tipo === 'texto' && a.i !== e.sel) { e.sel = a.i; mostrarTexto(); }
  arrasto = { ...a, id: ev.pointerId, px: ev.offsetX, py: ev.offsetY };
  tela.setPointerCapture(ev.pointerId);
});
tela.addEventListener('pointermove', (ev) => {
  const a = arrasto;
  if (!a || ev.pointerId !== a.id) return;
  const { r } = a, dx = (ev.offsetX - a.px) / r.w, dy = (ev.offsetY - a.py) / r.h;
  if (a.tipo === 'mover') moverCorte(a.c0, dx, dy);
  else if (a.tipo === 'puxar') puxarCorte(a.c0, a.hx, a.hy, (ev.offsetX + a.ox - r.x) / r.w, (ev.offsetY + a.oy - r.y) / r.h);
  else moverTexto(e.textos[a.i], a.x0 + dx, a.y0 + dy);
  mexeu = true;
  redesenhar();
});
for (const n of ['pointerup', 'pointercancel']) tela.addEventListener(n, (ev) => { if (arrasto?.id === ev.pointerId) arrasto = null; });

function moverTexto(t, x, y) {
  const ima = (v) => (Math.abs(v - 0.5) < 0.015 ? 0.5 : limitar(v, 0, 1)); // gruda no centro
  t.x = ima(x); t.y = ima(y);
}

tela.addEventListener('keydown', (ev) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (!d || !e) return;
  ev.preventDefault();
  if (aba === 'cortar') moverCorte(e.corte, d[0] * 0.01, d[1] * 0.01);
  else if (aba === 'texto' && e.textos[e.sel]) { const t = e.textos[e.sel]; t.x = limitar(t.x + d[0] * 0.02, 0, 1); t.y = limitar(t.y + d[1] * 0.02, 0, 1); }
  mexeu = true;
  redesenhar();
});

/* ---------- Tempo ---------- */

const relogio = (s) => { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

function alternar() { if (tocando) parar(); else tocar(); }

function volumes() {
  if (video) { video.muted = !e.som; video.volume = e.volOriginal; }
  if (som) som.volume = e.volMusica;
}

/** Ponto da música que combina com o ponto do vídeo. */
function pontoMusica() {
  const d = som.duration;
  if (!Number.isFinite(d)) return e.iniMusica;
  return e.iniMusica + Math.max(0, video.currentTime - e.ini) % Math.max(0.1, d - e.iniMusica);
}

async function tocar() {
  if (!video) return;
  if (video.currentTime < e.ini || video.currentTime >= e.fim - 0.05) video.currentTime = e.ini;
  tocando = true; destino = null;
  document.body.classList.add('tocando'); $('tocar').setAttribute('aria-label', 'Pausar');
  volumes();
  if (som) { som.currentTime = pontoMusica(); som.play().catch(() => {}); }
  const v = video;
  try { await v.play(); } catch { if (v === video) parar(); return; }
  if (v !== video || !tocando) return;
  passo();
}

function parar() {
  tocando = false;
  document.body.classList.remove('tocando'); $('tocar').setAttribute('aria-label', 'Tocar');
  if (video && !video.paused) video.pause();
  som?.pause();
}

function passo() {
  if (!tocando || !video) return;
  if (video.currentTime >= e.fim || video.ended) {
    video.currentTime = e.ini;
    if (video.paused) video.play().catch(parar);
    if (som) som.currentTime = e.iniMusica;
  } else if (som && !video.seeking && !som.seeking) {
    const certo = pontoMusica();
    if (som.ended || Math.abs(som.currentTime - certo) > 0.3) { som.currentTime = certo; som.play().catch(() => {}); }
  }
  mostrarAgulha();
  requestAnimationFrame(passo);
}

function irPara(t) {
  t = limitar(t, 0, Math.max(0, e.dur - 0.01));
  if (video.seeking) destino = t; else video.currentTime = t; // arrastando rápido, vale só o último
  if (som && tocando) som.currentTime = pontoMusica();
  mostrarAgulha(t);
}

function mostrarAgulha(t = video.currentTime) { $('agulha').style.left = `${limitar(t / e.dur, 0, 1) * 100}%`; }

function mostrarTempo() {
  if (!video) return;
  const a = e.ini / e.dur * 100, b = e.fim / e.dur * 100;
  $('fora-a').style.width = $('ponta-a').style.left = $('trecho').style.left = `${a}%`;
  $('fora-b').style.width = $('trecho').style.right = `${100 - b}%`;
  $('ponta-b').style.left = `${b}%`;
  const d = (e.fim - e.ini).toFixed(1).replace('.', ',');
  $('relogio').textContent = `${relogio(e.ini)} até ${relogio(e.fim)} (${d} s)`;
  for (const [id, v] of [['ponta-a', e.ini], ['ponta-b', e.fim]]) {
    const p = $(id);
    p.setAttribute('aria-valuemin', 0); p.setAttribute('aria-valuemax', e.dur.toFixed(1));
    p.setAttribute('aria-valuenow', v.toFixed(1)); p.setAttribute('aria-valuetext', relogio(v));
  }
  mostrarAgulha();
}

function puxarPonta(qual, t) {
  const min = Math.min(MIN_TRECHO, e.dur);
  if (qual === 'a') e.ini = limitar(t, 0, e.fim - min); else e.fim = limitar(t, e.ini + min, e.dur);
  mexeu = true;
  mostrarTempo();
  irPara(qual === 'a' ? e.ini : e.fim - 0.05);
}

for (const q of ['a', 'b']) {
  const p = $(`ponta-${q}`);
  let desvio = null;
  p.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation(); parar();
    p.setPointerCapture(ev.pointerId);
    desvio = ev.clientX - ((q === 'a' ? e.ini : e.fim) / e.dur) * $('fita').clientWidth;
  });
  p.addEventListener('pointermove', (ev) => { if (desvio !== null) puxarPonta(q, (ev.clientX - desvio) / $('fita').clientWidth * e.dur); });
  for (const n of ['pointerup', 'pointercancel']) p.addEventListener(n, () => { desvio = null; });
  p.addEventListener('keydown', (ev) => {
    const d = { ArrowLeft: -0.1, ArrowRight: 0.1 }[ev.key];
    if (d) { ev.preventDefault(); parar(); puxarPonta(q, (q === 'a' ? e.ini : e.fim) + d); }
  });
}
{
  const fita = $('fita');
  let preso = false;
  const ir = (ev) => irPara((ev.clientX - fita.getBoundingClientRect().left) / fita.clientWidth * e.dur);
  fita.addEventListener('pointerdown', (ev) => { preso = true; parar(); fita.setPointerCapture(ev.pointerId); ir(ev); });
  fita.addEventListener('pointermove', (ev) => { if (preso) ir(ev); });
  for (const n of ['pointerup', 'pointercancel']) fita.addEventListener(n, () => { preso = false; });
}

/* ---------- Texto ---------- */

function novoTexto() {
  const n = e.textos.length;
  e.textos.push({ texto: 'Seu texto', x: 0.5, y: [0.82, 0.18, 0.5][n % 3], tam: 0.09, cor: '#ffffff', estilo: 'contorno', fonte: 'onest' });
  e.sel = n; mexeu = true;
  mostrarTexto(); redesenhar();
  $('t-texto').focus(); $('t-texto').select();
}

function mostrarTexto() {
  const t = e.textos[e.sel];
  $('novo-texto').hidden = !!t; $('opcoes-texto').hidden = !t;
  if (!t) return;
  $('t-texto').value = t.texto; $('t-tam').value = t.tam;
  for (const b of $('cores').children) b.setAttribute('aria-pressed', b.dataset.cor === t.cor);
  for (const b of $('estilos').children) b.setAttribute('aria-pressed', t[b.dataset.campo] === b.dataset.valor);
}

/* ---------- Som ---------- */

async function porMusica(f) {
  if (!f) return;
  $('erro-musica').textContent = '';
  const u = URL.createObjectURL(f), a = new Audio(), v = video;
  a.preload = 'auto'; a.src = u;
  try { await esperar(a, 'loadedmetadata'); } catch {
    URL.revokeObjectURL(u);
    $('erro-musica').textContent = 'Este navegador não consegue abrir essa música. Tente um MP3 ou M4A.';
    return;
  }
  if (v !== video) { URL.revokeObjectURL(u); return; }
  parar(); tirarMusica();
  som = a;
  e.musica = { arquivo: f, url: u }; e.iniMusica = 0; e.som = false; mexeu = true; // trocar a música cala a original
  mostrarSom();
  tocar();
}

function tirarMusica() {
  if (!som) return;
  som.pause(); som.removeAttribute('src');
  URL.revokeObjectURL(e.musica.url);
  som = null; e.musica = null;
}

function mostrarSom() {
  $('s-ligado').checked = e.som; $('s-vol').value = e.volOriginal; $('l-vol-original').hidden = !e.som;
  $('escolher-musica').hidden = !!e.musica; $('opcoes-musica').hidden = !e.musica;
  if (e.musica) {
    $('m-nome').textContent = e.musica.arquivo.name;
    $('m-vol').value = e.volMusica;
    $('m-ini').max = Number.isFinite(som.duration) ? Math.max(0, som.duration - 1) : 0;
    $('m-ini').value = e.iniMusica; $('m-ini-v').textContent = relogio(e.iniMusica);
  }
  volumes();
}

/* ---------- Painéis ---------- */

function mostrarProps() { for (const b of $('props').querySelectorAll('[data-p]')) b.setAttribute('aria-pressed', b.dataset.p === String(e.prop)); }
function mostrarTudo() { mostrarProps(); mostrarTexto(); mostrarSom(); mostrarTempo(); redesenhar(); }

function trocarAba(nova) {
  aba = nova;
  for (const b of document.querySelectorAll('[data-aba]')) b.setAttribute('aria-pressed', b.dataset.aba === nova);
  for (const n of ['cortar', 'texto', 'som']) $(`p-${n}`).hidden = n !== nova;
  redesenhar();
}

function botao(classe, texto, aoTocar, dados = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = classe; b.textContent = texto;
  Object.assign(b.dataset, dados);
  b.addEventListener('click', aoTocar);
  return b;
}
const mudarTexto = (campo, valor) => { e.textos[e.sel][campo] = valor; mexeu = true; mostrarTexto(); redesenhar(); };

$('props').append(...PROPS.map(([nome, p]) => botao('chip', nome, () => { e.prop = p; encaixar(); mexeu = true; mostrarProps(); redesenhar(); }, { p: String(p) })));
$('props').prepend($('girar'));
$('cores').append(...CORES.map(([nome, cor]) => {
  const b = botao('cor', '', () => mudarTexto('cor', cor), { cor });
  b.setAttribute('aria-label', nome); b.style.background = cor;
  return b;
}));
$('estilos').append(...ESTILOS.map(([nome, campo, valor]) => botao('chip', nome, () => mudarTexto(campo, valor), { campo, valor })));

const clique = (id, f) => $(id).addEventListener('click', f);
clique('abrir', () => $('arquivo').click());
clique('trocar', () => $('arquivo').click());
$('arquivo').addEventListener('change', (ev) => { abrir(ev.target.files[0]); ev.target.value = ''; });
clique('tocar', alternar);
clique('girar', () => {
  const c = e.corte;
  e.giro = (e.giro + 1) % 4;
  e.corte = { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w };
  encaixar(); mexeu = true; redesenhar();
});
clique('novo-texto', novoTexto);
clique('outro-texto', novoTexto);
clique('apagar-texto', () => { e.textos.splice(e.sel, 1); e.sel = e.textos.length - 1; mostrarTexto(); redesenhar(); });
$('t-texto').addEventListener('input', (ev) => { e.textos[e.sel].texto = ev.target.value; mexeu = true; redesenhar(); });
$('t-tam').addEventListener('input', (ev) => { e.textos[e.sel].tam = Number(ev.target.value); mexeu = true; redesenhar(); });
$('s-ligado').addEventListener('change', (ev) => { e.som = ev.target.checked; mexeu = true; mostrarSom(); });
$('s-vol').addEventListener('input', (ev) => { e.volOriginal = Number(ev.target.value); mexeu = true; volumes(); });
clique('escolher-musica', () => $('arquivo-musica').click());
clique('outra-musica', () => $('arquivo-musica').click());
clique('tirar-musica', () => { tirarMusica(); e.som = true; mostrarSom(); });
$('arquivo-musica').addEventListener('change', (ev) => { porMusica(ev.target.files[0]); ev.target.value = ''; });
$('m-vol').addEventListener('input', (ev) => { e.volMusica = Number(ev.target.value); mexeu = true; volumes(); });
$('m-ini').addEventListener('input', (ev) => {
  e.iniMusica = Number(ev.target.value); mexeu = true;
  $('m-ini-v').textContent = relogio(e.iniMusica);
  som.currentTime = pontoMusica();
});
for (const b of document.querySelectorAll('[data-aba]')) b.addEventListener('click', () => trocarAba(b.dataset.aba));

addEventListener('dragover', (ev) => { ev.preventDefault(); document.body.classList.add('solta'); });
addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) document.body.classList.remove('solta'); });
addEventListener('drop', (ev) => { ev.preventDefault(); document.body.classList.remove('solta'); if (!$('janela').open) abrir(ev.dataTransfer.files[0]); });
addEventListener('beforeunload', (ev) => { if (mexeu) ev.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) parar(); });
new ResizeObserver(redesenhar).observe($('palco'));

/* ---------- Teclado do celular ---------- */

// Alguns navegadores encolhem a página quando o teclado abre, outros põem ele por cima.
// Aqui a tela segue sempre a parte visível, e escrevendo só fica o que importa.
const vista = window.visualViewport;
let altura = 0, largura = 0;
function ajustar() {
  const h = vista ? vista.height * vista.scale : innerHeight;
  const escrevendo = document.activeElement === $('t-texto');
  if (innerWidth !== largura) { largura = innerWidth; altura = h; }
  altura = Math.max(altura, h);
  const teclado = escrevendo && h < altura - 120 && matchMedia('(max-width: 799px)').matches;
  document.body.classList.toggle('digitando', teclado);
  if (!vista || vista.scale > 1.01) return; // com zoom, não mexe
  document.body.style.height = `${h}px`;
  document.body.style.top = `${vista.offsetTop}px`;
  redesenhar();
}
vista?.addEventListener('resize', ajustar);
vista?.addEventListener('scroll', ajustar);
addEventListener('resize', ajustar);
ajustar();
// ao sair do campo o teclado ainda está fechando: a medida cheia vem no próximo resize
$('t-texto').addEventListener('blur', () => document.body.classList.remove('digitando'));
$('pronto').addEventListener('click', () => $('t-texto').blur());
$('pronto').addEventListener('pointerdown', (ev) => ev.preventDefault());
for (const f of ['800 20px Onest', '400 20px Anton']) document.fonts.load(f).then(redesenhar, () => {});

/* ---------- Salvar ---------- */

let resultado = null, controle = null;
let volta = null; // endereço que recebe o arquivo pronto, quando o editor abriu por um link

function janela(titulo, texto, { barra = false, pronto = false, voltar = false, fechar: rotulo }) {
  $('j-titulo').textContent = titulo; $('j-texto').textContent = texto; $('j-texto').hidden = !texto;
  $('j-barra').hidden = !barra; $('j-barra').value = 0;
  $('j-principais').hidden = !pronto;
  $('j-gerar').hidden = !!resultado; $('j-baixar').hidden = !resultado;
  $('j-fig').hidden = !volta; $('j-midia').hidden = !(pronto && volta); $('j-voltar').hidden = !voltar;
  $('j-compartilhar').hidden = !(pronto && resultado && navigator.canShare?.({ files: [resultado.arquivo] }));
  $('j-fechar').textContent = rotulo;
  if (!$('janela').open) $('janela').showModal();
}

function limparResultado() { if (resultado) URL.revokeObjectURL(resultado.url); resultado = null; }

const tamanho = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1).replace('.', ',')} MB`);

clique('salvar', async () => {
  if (controle) return;
  parar(); limparResultado();
  if (remoto) { mostrarPronto(); return; } // quem monta é o outro lado, já no formato escolhido
  controle = new AbortController();
  const { signal: sinal } = controle;
  janela('Salvando…', video ? 'Deixe esta tela aberta até terminar.' : 'Só um instante.', { barra: !!video, fechar: 'Cancelar' });
  let acesa = null;
  try {
    acesa = await navigator.wakeLock?.request('screen').catch(() => null);
    await Promise.all([document.fonts.load('800 20px Onest'), document.fonts.load('400 20px Anton')]);
    const r = video
      ? await salvarVideo(e, arquivo, { sinal, progresso: (p) => { $('j-barra').value = p; } })
      : await salvarFoto(e, img, /png|webp|gif|svg/.test(arquivo.type));
    if (sinal.aborted) throw new Cancelado();
    guardarResultado(r.blob, r.ext, `${r.W} × ${r.H}, ${tamanho(r.blob.size)}. ${r.aviso || ''}`.trim());
    mostrarPronto();
  } catch (err) {
    if (err instanceof Cancelado || sinal.aborted) $('janela').close();
    else {
      console.error(err);
      janela('Não deu pra salvar', err instanceof Aviso ? err.message : 'Algo falhou no caminho. Tente um trecho menor ou feche outros apps e tente de novo.', { fechar: 'Fechar' });
    }
  } finally { controle = null; acesa?.release().catch(() => {}); }
});
/** O que mudou no vídeo, pra ser montado do outro lado. Os textos vão desenhados, iguais aos da tela. */
async function receita() {
  const [W, H] = tamanhoSaida(e, 1920, true);
  const f = new FormData();
  f.set('receita', JSON.stringify({ corte: e.corte, giro: e.giro, W, H, ini: e.ini, fim: e.fim, som: e.som, volOriginal: e.volOriginal, volMusica: e.volMusica, iniMusica: e.iniMusica }));
  if (e.musica && e.volMusica > 0) f.set('musica', e.musica.arquivo, 'musica');
  if (e.textos.some((t) => t.texto.trim())) {
    await Promise.all([document.fonts.load('800 20px Onest'), document.fonts.load('400 20px Anton')]);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    pintar(c.getContext('2d'), null, e, W, H);
    f.set('texto', await new Promise((ok) => { c.toBlob(ok, 'image/png'); }), 'texto');
  }
  return f;
}

function guardarResultado(blob, ext, texto) {
  const nome = `${arquivo?.name.replace(/\.[^.]+$/, '') || 'video'}-editado.${ext}`;
  resultado = { arquivo: new File([blob], nome, { type: blob.type }), url: URL.createObjectURL(blob), texto };
  $('j-baixar').href = resultado.url; $('j-baixar').download = nome;
}

function mostrarPronto(texto = resultado?.texto ?? '') { janela('Pronto', texto, { pronto: true, fechar: 'Continuar editando' }); }

/** Devolve o arquivo pra quem mandou o link. Resolve com { status, blob }; status 0 se a internet falhar. */
function enviar(destino, f, sinal, progresso) {
  return new Promise((ok, ruim) => {
    const x = new XMLHttpRequest(); // o fetch não diz quanto já subiu
    x.open('POST', destino);
    x.responseType = 'blob';
    if (!(f instanceof FormData)) x.setRequestHeader('content-type', f.type);
    x.upload.onprogress = (ev) => { if (ev.lengthComputable) progresso(ev.loaded / ev.total); };
    x.onload = () => ok({ status: x.status, blob: x.response });
    x.onerror = () => ok({ status: 0 });
    x.onabort = () => ruim(new Cancelado());
    sinal.addEventListener('abort', () => x.abort());
    x.send(f);
  });
}

const falha = (status) => (status === 404 ? 'O link venceu. Peça outro pra continuar.'
  : status === 413 ? 'O arquivo passou de 64 MB e não dá pra mandar por aqui. Corte um trecho menor.'
    : status === 429 ? 'Já tem um envio andando, ou esse link chegou no limite. Espere um pouco e tente de novo.'
      : status === 400 ? 'Não deu pra montar o vídeo com essas mudanças. Se colocou uma música, tente outro arquivo.'
        : 'Não consegui mandar. Confira a internet e tente de novo.');

async function mandar(como) {
  if (controle) return;
  controle = new AbortController();
  const { signal: sinal } = controle;
  const baixar = como === 'baixar';
  janela(baixar ? 'Montando o vídeo…' : 'Mandando…', 'Deixe esta tela aberta até terminar.', { barra: true, fechar: 'Cancelar' });
  if (baixar) $('j-barra').removeAttribute('value'); // não dá pra saber quanto falta
  try {
    const corpo = remoto ? await receita() : resultado.arquivo;
    const { status, blob } = await enviar(`${volta}/${como}`, corpo, sinal, (p) => { if (!baixar) $('j-barra').value = p; });
    if (status !== 200) { mostrarPronto(falha(status)); return; }
    if (baixar) {
      guardarResultado(new Blob([blob], { type: 'video/mp4' }), 'mp4', `Vídeo montado, ${tamanho(blob.size)}.`);
      mostrarPronto();
      $('j-baixar').click();
      return;
    }
    mexeu = false;
    const celular = matchMedia('(pointer: coarse)').matches;
    janela('Enviado', celular ? 'Já vai aparecer na conversa.' : 'Já vai aparecer na conversa. Pode fechar esta aba.', { voltar: celular, fechar: 'Continuar editando' });
    if (celular) voltarProApp(); else window.close(); // o navegador só fecha abas que vieram de um link
  } catch (err) {
    if (!(err instanceof Cancelado)) console.error(err);
    mostrarPronto(err instanceof Cancelado ? undefined : falha(0));
  } finally { controle = null; }
}

/** Abre o WhatsApp e, quando ele aparecer, fecha esta aba. */
function voltarProApp() {
  const escondeu = () => { if (document.hidden) { clearTimeout(plano); document.removeEventListener('visibilitychange', escondeu); window.close(); } };
  document.addEventListener('visibilitychange', escondeu);
  const plano = setTimeout(() => { if (!document.hidden) location.href = 'whatsapp://send'; }, 1500); // nem toda versão conhece o primeiro
  location.href = 'whatsapp://app';
}
clique('j-gerar', () => mandar('baixar'));
clique('j-midia', () => mandar('midia'));
clique('j-fig', () => mandar('fig'));
clique('j-voltar', voltarProApp);
clique('j-baixar', () => { mexeu = false; });
clique('j-compartilhar', async () => {
  try { await navigator.share({ files: [resultado.arquivo] }); mexeu = false; } catch (err) {
    if (err.name !== 'AbortError') $('j-texto').textContent = 'Não deu pra compartilhar direto. Salve no dispositivo.';
  }
});
const sair = () => {
  if (controle) { controle.abort(); $('j-texto').textContent = 'Cancelando…'; } else $('janela').close();
};
clique('j-fechar', sair);
$('janela').addEventListener('cancel', (ev) => { ev.preventDefault(); sair(); });

/* ---------- Abrir por link ---------- */

// editor/#a=<túnel>.<código>: o arquivo vem de um endereço temporário. O que fica depois
// do # não é enviado pro servidor do site.
// editor/#v=...: é um vídeo, e o endereço também monta o resultado. Aí não precisa baixar
// tudo: o vídeo abre assim que o começo chega.

/** Tenta até 8 vezes: o endereço é novo e pode demorar uns segundos pra existir em toda a internet. */
async function insistir(minha, tentar) {
  for (let i = 0; i < 8 && minha === vez; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 600 + i * 500));
    try { return await tentar(); } catch (err) { if (err instanceof Aviso) throw err; }
  }
  throw new Aviso('Não consegui carregar o arquivo desse link. Confira a internet e recarregue a página.');
}

async function pedir(endereco) {
  const res = await fetch(endereco, { cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (res.status === 404) throw new Aviso('Esse link já venceu. Peça outro ou escolha um arquivo.');
  if (!res.ok) throw new Error(res.status);
  return res;
}

async function abrirVideoRemoto(base, minha) {
  const info = insistir(minha, async () => (await pedir(`${base}/info`)).json());
  const v = insistir(minha, async () => {
    const x = novoVideo(base);
    try { await esperar(x, 'loadedmetadata'); return x; } catch (err) { x.remove(); throw err; }
  });
  v.catch(() => {}); // se o link venceu, quem avisa é o de cima
  let som;
  try { ({ som } = await info); } catch (err) { v.then((x) => x.remove(), () => {}); throw err; }
  const x = await v;
  const dur = await duracaoDe(x);
  if (minha !== vez) { x.remove(); return; }
  montarMesa(x, x.videoWidth, x.videoHeight, dur, { remoto: { base, som: !!som } });
}

async function baixarArquivo(base, minha, progresso) {
  return insistir(minha, async () => {
    const res = await pedir(base);
    const tipo = (res.headers.get('content-type') || '').split(';')[0], total = Number(res.headers.get('content-length')) || 0;
    if (!/^(image|video)\//.test(tipo)) throw new Aviso('Esse link não tem foto nem vídeo.');
    const partes = [];
    let veio = 0;
    const leitor = res.body.getReader();
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      partes.push(value); veio += value.length;
      if (total) progresso(Math.min(99, Math.floor(veio / total * 100)));
    }
    if (total && veio < total) throw new Error('cortado');
    return new File(partes, `${tipo.startsWith('video') ? 'video' : 'foto'}.${tipo.split('/')[1].replace('jpeg', 'jpg')}`, { type: tipo });
  });
}

async function abrirDoLink() {
  const m = location.hash.match(/^#([av])=([a-z0-9-]{3,80})\.([\w-]{20,64})$/);
  if (!m) return;
  const minha = ++vez, base = `https://${m[2]}.trycloudflare.com/${m[3]}`;
  $('erro').textContent = '';
  const botao = $('abrir');
  const solta = () => { botao.disabled = false; botao.textContent = 'Escolher vídeo ou foto'; };
  botao.disabled = true; botao.textContent = 'Carregando…';
  try {
    if (m[1] === 'v') { await abrirVideoRemoto(base, minha); if (minha === vez) volta = base; } else {
      const f = await baixarArquivo(base, minha, (p) => { botao.textContent = `Carregando… ${p}%`; });
      if (minha !== vez) return;
      solta(); volta = base;
      await abrir(f);
      return;
    }
  } catch (err) {
    console.warn(err);
    if (minha === vez) $('erro').textContent = err instanceof Aviso ? err.message : 'Este navegador não consegue abrir esse vídeo. Tente em outro.';
  }
  if (minha === vez) solta();
}
addEventListener('hashchange', abrirDoLink);
abrirDoLink();
