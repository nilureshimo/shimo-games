import { girado, tamanhoSaida, pintar, pintarQuadro, medir } from './desenho.js?v=2';
import { salvarFoto, salvarVideo, miniaturas, temSom, Quadros, Aviso, Cancelado } from './salvar.js?v=2';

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
let quadros = null;     // lê a imagem parada direto do arquivo
let parado = null, rodando = false; // quadro parado; o <video> já está mostrando imagem?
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

async function abrir(f) {
  if (!f) return;
  const minha = ++vez;
  const novaUrl = URL.createObjectURL(f);
  $('erro').textContent = '';
  $('abrir').textContent = 'Abrindo…';
  try {
    let fonte, w, h, dur = 0, leitor = null, primeiro = null;
    if (eVideo(f)) {
      // No Android o <video> só decodifica depois que toca (e às vezes só dentro da página).
      // Por isso a imagem parada vem direto do arquivo; o <video> fica pra tocar.
      fonte = document.createElement('video');
      fonte.className = 'fonte'; fonte.playsInline = true; fonte.muted = true; fonte.preload = 'auto'; fonte.src = novaUrl;
      $('mesa').after(fonte);
      const pronto = fonte.readyState ? null : esperar(fonte, 'loadedmetadata');
      try {
        leitor = await Quadros.abrir(f);
        primeiro = leitor && await leitor.em(0);
      } catch (err) { console.warn(err); leitor = null; }
      try { await pronto; } catch (err) { fonte.remove(); throw err; }
      w = leitor?.largura || fonte.videoWidth; h = leitor?.altura || fonte.videoHeight; dur = fonte.duration;
      if (!w) { fonte.remove(); throw new Aviso('Esse arquivo só tem som, ou o navegador não conhece esse tipo de vídeo.'); }
      if (!Number.isFinite(dur)) { // gravações do navegador não dizem a duração
        dur = leitor ? await leitor.duracao() : 0;
        if (!dur) {
          fonte.currentTime = 1e7;
          await esperar(fonte, 'seeked');
          dur = Number.isFinite(fonte.duration) ? fonte.duration : fonte.currentTime;
          fonte.currentTime = 0;
        }
      }
    } else {
      fonte = new Image();
      fonte.src = novaUrl;
      await fonte.decode();
      w = fonte.naturalWidth; h = fonte.naturalHeight;
    }
    if (minha !== vez) { URL.revokeObjectURL(novaUrl); leitor?.fechar(); if (dur) fonte.remove(); return; }
    fechar();
    quadros = leitor; parado = primeiro;
    arquivo = f; url = novaUrl; img = fonte; video = dur ? fonte : null;
    e = { largura: w, altura: h, giro: 0, prop: null, corte: { x: 0, y: 0, w: 1, h: 1 }, textos: [], sel: -1,
      ini: 0, fim: dur, dur, som: true, volOriginal: 1, musica: null, volMusica: 0.8, iniMusica: 0 };
    mexeu = false;
    document.body.classList.remove('vazio');
    document.body.classList.toggle('foto', !video);
    $('inicio').hidden = true; $('mesa').hidden = false;
    if (video) prepararVideo(minha);
    trocarAba('cortar');
    mostrarTudo();
  } catch (err) {
    URL.revokeObjectURL(novaUrl);
    if (minha !== vez) return;
    const texto = err instanceof Aviso ? err.message : 'Este navegador não consegue abrir esse arquivo. Tente outro.';
    if (e) janela('Não deu pra abrir', texto, { fechar: 'Fechar' });
    else $('erro').textContent = texto;
  } finally { if (minha === vez) $('abrir').textContent = 'Escolher vídeo ou foto'; }
}

function fechar() {
  parar();
  tirarMusica();
  if (video) { video.removeAttribute('src'); video.load(); video.remove(); }
  quadros?.fechar(); quadros = parado = null;
  if (url) URL.revokeObjectURL(url);
  url = video = null;
  $('quadros').replaceChildren();
}

function prepararVideo(minha) {
  video.addEventListener('seeked', redesenhar);
  video.addEventListener('loadeddata', redesenhar);
  const v = video, n = 10;
  const caixas = Array.from({ length: n }, () => document.createElement('canvas'));
  $('quadros').replaceChildren(...caixas);
  miniaturas(arquivo, e.dur, n, (i, c) => {
    if (minha !== vez || v !== video) return false;
    if (!c) return;
    caixas[i].width = c.width; caixas[i].height = c.height;
    caixas[i].getContext('2d').drawImage(c, 0, 0);
  }).catch(() => {});
  $('som-original').hidden = false; $('sem-som').hidden = true;
  temSom(arquivo).then((tem) => {
    if (v !== video) return;
    $('som-original').hidden = !tem; $('sem-som').hidden = tem;
  }).catch(() => {});
}

/* ---------- Prévia ---------- */

/** O que desenhar agora: tocando, o <video>; parado, o quadro lido do arquivo. */
function imagem() {
  if (!video) return img;
  if (tocando && rodando) return video;
  return parado || (video.readyState >= 2 ? video : null);
}

let querendo = null, lendo = false;
/** Lê o quadro do tempo `t`. Se pedirem vários, faz só o último. */
async function lerQuadro(t) {
  querendo = t;
  if (lendo || !quadros) return;
  lendo = true;
  const q = quadros;
  try {
    while (querendo !== null && q === quadros) {
      const alvo = querendo;
      querendo = null;
      const c = await q.em(alvo);
      if (c && q === quadros) { parado = c; redesenhar(); }
    }
  } catch (err) { console.warn(err); } finally {
    lendo = false;
    if (querendo !== null && quadros && q !== quadros) lerQuadro(querendo);
  }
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
  const quadro = imagem();
  if (r.w <= 0 || r.h <= 0 || !quadro) return;
  if (aba === 'cortar') {
    pintarQuadro(ctx, quadro, e.giro, r.x, r.y, r.w, r.h);
    desenharCorte(r);
  } else {
    ctx.save();
    ctx.translate(r.x, r.y);
    pintar(ctx, quadro, e, r.w, r.h);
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
  tocando = true; rodando = false;
  document.body.classList.add('tocando'); $('tocar').setAttribute('aria-label', 'Pausar');
  volumes();
  if (som) { som.currentTime = pontoMusica(); som.play().catch(() => {}); }
  const v = video;
  try { await v.play(); } catch { if (v === video) parar(); return; }
  if (v !== video || !tocando) return;
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => { rodando = true; }); else rodando = true;
  passo();
}

function parar() {
  tocando = false;
  document.body.classList.remove('tocando'); $('tocar').setAttribute('aria-label', 'Tocar');
  if (video && !video.paused) { video.pause(); lerQuadro(video.currentTime); }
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
  redesenhar();
  requestAnimationFrame(passo);
}

function irPara(t) {
  video.currentTime = limitar(t, 0, Math.max(0, e.dur - 0.01));
  if (som && tocando) som.currentTime = pontoMusica();
  mostrarAgulha(video.currentTime);
  lerQuadro(video.currentTime);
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
  $('j-titulo').textContent = titulo; $('j-texto').textContent = texto;
  $('j-barra').hidden = !barra; $('j-barra').value = 0;
  $('j-baixar').hidden = !pronto;
  $('j-compartilhar').hidden = !(pronto && navigator.canShare?.({ files: [resultado.arquivo] }));
  $('j-mandar').hidden = !(pronto && volta); $('j-voltar').hidden = !voltar;
  $('janela').classList.toggle('do-link', !!volta);
  $('j-fechar').textContent = rotulo;
  if (!$('janela').open) $('janela').showModal();
}

function limparResultado() { if (resultado) URL.revokeObjectURL(resultado.url); resultado = null; }

const tamanho = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1).replace('.', ',')} MB`);

clique('salvar', async () => {
  if (controle) return;
  parar(); limparResultado();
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
    const nome = `${arquivo.name.replace(/\.[^.]+$/, '') || 'arquivo'}-editado.${r.ext}`;
    resultado = { arquivo: new File([r.blob], nome, { type: r.blob.type }), url: URL.createObjectURL(r.blob) };
    $('j-baixar').href = resultado.url; $('j-baixar').download = nome;
    resultado.texto = `${r.W} × ${r.H}, ${tamanho(r.blob.size)}. ${r.aviso || ''}`.trim();
    mostrarPronto();
  } catch (err) {
    if (err instanceof Cancelado || sinal.aborted) $('janela').close();
    else {
      console.error(err);
      janela('Não deu pra salvar', err instanceof Aviso ? err.message : 'Algo falhou no caminho. Tente um trecho menor ou feche outros apps e tente de novo.', { fechar: 'Fechar' });
    }
  } finally { controle = null; acesa?.release().catch(() => {}); }
});
function mostrarPronto(texto = resultado.texto) { janela('Pronto', texto, { pronto: true, fechar: 'Continuar editando' }); }

/** Devolve o arquivo pra quem mandou o link. Resolve com o status HTTP (0 se a internet falhar). */
function enviar(destino, f, sinal, progresso) {
  return new Promise((ok, ruim) => {
    const x = new XMLHttpRequest(); // o fetch não diz quanto já subiu
    x.open('POST', destino);
    x.setRequestHeader('content-type', f.type);
    x.upload.onprogress = (ev) => { if (ev.lengthComputable) progresso(ev.loaded / ev.total); };
    x.onload = () => ok(x.status);
    x.onerror = () => ok(0);
    x.onabort = () => ruim(new Cancelado());
    sinal.addEventListener('abort', () => x.abort());
    x.send(f);
  });
}

async function mandar(como) {
  if (controle) return;
  controle = new AbortController();
  janela('Mandando…', 'Deixe esta tela aberta até terminar.', { barra: true, fechar: 'Cancelar' });
  try {
    const status = await enviar(`${volta}/${como}`, resultado.arquivo, controle.signal, (p) => { $('j-barra').value = p; });
    if (status === 200) {
      mexeu = false;
      const celular = matchMedia('(pointer: coarse)').matches;
      janela('Enviado', celular ? 'Já vai aparecer na conversa.' : 'Já vai aparecer na conversa. Pode fechar esta aba.', { voltar: celular, fechar: 'Continuar editando' });
      if (celular) voltarProApp(); else window.close(); // o navegador só fecha abas que vieram de um link
    } else {
      mostrarPronto(status === 404 ? 'O link venceu e não deu pra mandar. Baixe ou compartilhe o arquivo.'
        : status === 413 ? 'O arquivo passou de 64 MB e não dá pra mandar por aqui. Corte um trecho menor.'
          : status === 429 ? 'Já tem um envio andando, ou esse link chegou no limite. Espere um pouco ou baixe o arquivo.'
            : 'Não consegui mandar. Confira a internet e tente de novo.');
    }
  } catch { mostrarPronto(); } finally { controle = null; }
}

/** Abre o WhatsApp e, quando ele aparecer, fecha esta aba. */
function voltarProApp() {
  const escondeu = () => { if (document.hidden) { clearTimeout(plano); document.removeEventListener('visibilitychange', escondeu); window.close(); } };
  document.addEventListener('visibilitychange', escondeu);
  const plano = setTimeout(() => { if (!document.hidden) location.href = 'whatsapp://send'; }, 1500); // nem toda versão conhece o primeiro
  location.href = 'whatsapp://app';
}
clique('j-midia', () => mandar('midia'));
clique('j-fig', () => mandar('fig'));
clique('j-voltar', voltarProApp);
clique('j-baixar', () => { mexeu = false; });
clique('j-compartilhar', async () => {
  try { await navigator.share({ files: [resultado.arquivo] }); mexeu = false; } catch (err) {
    if (err.name !== 'AbortError') $('j-texto').textContent = 'Não deu pra compartilhar direto. Use o Baixar.';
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
async function abrirDoLink() {
  const m = location.hash.match(/^#a=([a-z0-9-]{3,80})\.([\w-]{20,64})$/);
  if (!m) return;
  const minha = ++vez;
  $('erro').textContent = '';
  const botao = $('abrir');
  botao.disabled = true; botao.textContent = 'Carregando…';
  let f = null, expirou = false;
  // o endereço é novo e pode levar alguns segundos pra existir em toda a internet
  for (let i = 0; i < 8 && !f && !expirou && minha === vez; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 1500 + i * 500));
    try {
      const res = await fetch(`https://${m[1]}.trycloudflare.com/${m[2]}`, { cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit' });
      if (res.status === 404) { expirou = true; break; }
      if (!res.ok) continue;
      const tipo = (res.headers.get('content-type') || '').split(';')[0], total = Number(res.headers.get('content-length')) || 0;
      if (!/^(image|video)\//.test(tipo)) { expirou = true; break; }
      const partes = [];
      let veio = 0;
      const leitor = res.body.getReader();
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        partes.push(value); veio += value.length;
        if (total) botao.textContent = `Carregando… ${Math.min(99, Math.floor(veio / total * 100))}%`;
      }
      if (total && veio < total) continue;
      f = new File(partes, `${tipo.startsWith('video') ? 'video' : 'foto'}.${tipo.split('/')[1].replace('jpeg', 'jpg')}`, { type: tipo });
    } catch { /* tenta de novo */ }
  }
  if (minha !== vez) return;
  botao.disabled = false; botao.textContent = 'Escolher vídeo ou foto';
  if (f) { volta = `https://${m[1]}.trycloudflare.com/${m[2]}`; await abrir(f); }
  else $('erro').textContent = expirou ? 'Esse link já venceu. Peça outro ou escolha um arquivo.' : 'Não consegui carregar o arquivo desse link. Confira a internet e recarregue a página.';
}
addEventListener('hashchange', abrirDoLink);
abrirDoLink();
