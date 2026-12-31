import { entrada, mascara, LADO, MODELO } from '../assets/ia/recorte.js?v=1';
import { rodarUmaVez } from '../assets/ia/fila.js?v=2';
import { Aviso, baseDoLink, baixarFoto, enviar, falhaDoEnvio, voltarProApp, tamanho } from '../assets/volta.js?v=1';

const $ = (id) => document.getElementById(id);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const tela = $('tela'), ctx = tela.getContext('2d'), palco = $('palco');
const MAX = 12e6;        // pixels da foto
const LADO_MASCARA = 1400;
const CORES = [['Branco', '#ffffff'], ['Preto', '#000000'], ['Azul', '#1825f0'], ['Amarelo', '#ffc42e'], ['Vermelho', '#f0344a'], ['Rosa', '#ff7ac0'], ['Verde', '#1fae5b']];
const DESFAZER = 8;

const novaTela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

let foto = null;      // canvas com a foto
let molde = null;     // canvas: opaco onde a foto fica
let fundo = null;     // null (transparente), cor ou canvas
let nome = 'foto', vez = 0, volta = null, aba = 'fundo', apagando = true, pedido = 0;
let antes = [];       // moldes anteriores
let resultado = null; // { arquivo, url }
let base = { k: 1 }, vista = { k: 1, x: 0, y: 0 };

/* ---------- Abrir e recortar ---------- */

async function lerFoto(f, max) {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Aviso('Este navegador não consegue abrir esse arquivo. Tente uma foto JPG ou PNG.'); });
    const { naturalWidth: w, naturalHeight: h } = img, k = Math.min(1, Math.sqrt(max / (w * h)));
    const c = novaTela(w * k, h * k), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

async function abrir(f) {
  if (!f) return;
  const minha = ++vez;
  $('erro').textContent = $('falha').textContent = '';
  $('abrir').textContent = 'Abrindo…';
  try {
    const c = await lerFoto(f, MAX);
    if (minha !== vez) return;
    foto = c; nome = (f.name || 'foto').replace(/\.[^.]+$/, '') || 'foto';
    molde = null; antes = []; fundo = null; limparResultado();
    document.body.classList.remove('vazio');
    $('inicio').hidden = true; $('mesa').hidden = false;
    trocarAba('fundo'); mostrarFundos(); encaixar();
    await recortar();
  } catch (err) {
    if (minha !== vez) return;
    $(document.body.classList.contains('vazio') ? 'erro' : 'falha').textContent = err instanceof Aviso ? err.message : 'Não deu pra abrir essa foto.';
  } finally { if (minha === vez) $('abrir').textContent = 'Escolher foto'; }
}

const pixels = (w, h) => {
  const x = novaTela(w, h).getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  // desce aos poucos: reduzir muito de uma vez serrilha em alguns navegadores
  let de = foto;
  while (de.width > w * 2 && de.height > h * 2) {
    const c = novaTela(de.width / 2, de.height / 2);
    c.getContext('2d').drawImage(de, 0, 0, c.width, c.height);
    de = c;
  }
  x.drawImage(de, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
};

async function recortar() {
  const minha = vez, espera = (t, p) => { $('e-texto').textContent = t; if (p) $('e-barra').value = p; else $('e-barra').removeAttribute('value'); };
  document.body.classList.add('trabalhando');
  $('espera').hidden = false; $('falha').textContent = '';
  espera('Preparando…');
  const k = Math.min(1, LADO_MASCARA / Math.max(foto.width, foto.height));
  const c = novaTela(foto.width * k, foto.height * k), { width: w, height: h } = c;
  try {
    const res = await rodarUmaVez(MODELO, entrada(pixels(LADO, LADO)), [1, 3, LADO, LADO], { sinal: new AbortController().signal, aoBaixar: (p) => espera(p < 1 ? 'Preparando…' : 'Tirando o fundo…', p < 1 ? p : 0) });
    if (minha !== vez) return;
    const m = mascara(res, pixels(w, h), w, h);
    if (!m) throw new Aviso('Não achei nada em destaque nessa foto. Use Ajustar pra apagar o fundo com o dedo.');
    const img = new ImageData(w, h);
    for (let i = 0; i < m.length; i++) img.data[i * 4 + 3] = m[i];
    c.getContext('2d').putImageData(img, 0, 0);
  } catch (err) {
    if (minha !== vez) return;
    if (!(err instanceof Aviso)) console.error(err);
    c.getContext('2d').fillRect(0, 0, w, h);
    $('falha').textContent = err instanceof Aviso ? err.message : navigator.onLine === false ? 'Sem internet. Conecte e toque em Ajustar, Recortar de novo.' : 'Não deu pra recortar sozinho. Toque em Ajustar, Recortar de novo.';
  } finally {
    if (minha === vez) { document.body.classList.remove('trabalhando'); $('espera').hidden = true; }
  }
  guardar();
  molde = c;
  redesenhar();
}

/* ---------- Desenhar ---------- */

/** Desenha tudo num contexto, com a foto ocupando w × h. */
function compor(x, w, h, comFundo) {
  x.imageSmoothingQuality = 'high';
  x.drawImage(foto, 0, 0, w, h);
  if (molde) {
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(molde, 0, 0, w, h);
  }
  x.globalCompositeOperation = 'destination-over';
  if (comFundo && typeof fundo === 'string') { x.fillStyle = fundo; x.fillRect(0, 0, w, h); } else if (comFundo && fundo) {
    const k = Math.max(w / fundo.width, h / fundo.height); // preenche tudo, cortando a sobra
    x.drawImage(fundo, (w - fundo.width * k) / 2, (h - fundo.height * k) / 2, fundo.width * k, fundo.height * k);
  }
  x.globalCompositeOperation = 'source-over';
}

let ensaio = novaTela(1, 1), sujo = true;
function redesenhar(mudou = true) { sujo ||= mudou; pedido ||= requestAnimationFrame(desenhar); }

function desenhar() {
  pedido = 0;
  if (!foto || !palco.clientWidth) return;
  const d = Math.min(devicePixelRatio || 1, 2), L = palco.clientWidth, A = palco.clientHeight;
  if (tela.width !== Math.round(L * d) || tela.height !== Math.round(A * d)) { tela.width = Math.round(L * d); tela.height = Math.round(A * d); }
  if (sujo) { // a montagem é feita num tamanho médio; mover e dar zoom só copiam ela
    const k = Math.min(1, 1600 / Math.max(foto.width, foto.height)), w = Math.round(foto.width * k), h = Math.round(foto.height * k);
    if (ensaio.width !== w || ensaio.height !== h) ensaio = novaTela(w, h);
    const x = ensaio.getContext('2d');
    x.clearRect(0, 0, w, h);
    compor(x, w, h, true);
    sujo = false;
  }
  const w = foto.width * base.k * vista.k, h = foto.height * base.k * vista.k;
  vista.x = w <= L ? (L - w) / 2 : limitar(vista.x, L - w, 0);
  vista.y = h <= A ? (A - h) / 2 : limitar(vista.y, A - h, 0);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, L, A);
  ctx.save();
  ctx.beginPath(); ctx.rect(vista.x, vista.y, w, h); ctx.clip();
  if (!fundo) { // quadriculado: aqui é transparente
    const q = 12, x0 = Math.max(0, vista.x), y0 = Math.max(0, vista.y), x1 = Math.min(L, vista.x + w), y1 = Math.min(A, vista.y + h);
    ctx.fillStyle = '#fff'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = '#d5daf5';
    for (let y = Math.floor(y0 / q); y * q < y1; y++) for (let x = Math.floor(x0 / q); x * q < x1; x++) if ((x + y) % 2) ctx.fillRect(x * q, y * q, q, q);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(ensaio, vista.x, vista.y, w, h);
  ctx.restore();
}

function encaixar() {
  if (!foto || !palco.clientWidth) return;
  base.k = Math.min(palco.clientWidth / foto.width, palco.clientHeight / foto.height);
  vista = { k: 1, x: 0, y: 0 };
  redesenhar(false);
}
new ResizeObserver(encaixar).observe(palco);

/* ---------- Pincel e zoom ---------- */

function guardar() {
  if (!molde) return;
  const c = novaTela(molde.width, molde.height);
  c.getContext('2d').drawImage(molde, 0, 0);
  antes.push(c);
  if (antes.length > DESFAZER) antes.shift();
  $('desfazer').disabled = false;
  limparResultado();
}

function riscar(de, ate) {
  const x = molde.getContext('2d'), k = molde.width / (foto.width * base.k * vista.k);
  const p = (d) => [(d.x - vista.x) * k, (d.y - vista.y) * k];
  x.globalCompositeOperation = apagando ? 'destination-out' : 'source-over';
  x.lineCap = x.lineJoin = 'round'; x.lineWidth = $('tam').value * k; x.strokeStyle = '#000';
  x.beginPath(); x.moveTo(...p(de)); x.lineTo(...p(ate)); x.stroke();
  x.globalCompositeOperation = 'source-over';
  redesenhar();
}

function zoom(k, cx, cy) {
  k = limitar(k, 1, 8);
  const r = k / vista.k;
  vista = { k, x: cx - (cx - vista.x) * r, y: cy - (cy - vista.y) * r };
  redesenhar(false);
}

function mostrarPincel(p) {
  const e = $('pincel');
  e.hidden = !p || aba !== 'ajustar';
  if (p) Object.assign(e.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${$('tam').value}px`, height: `${$('tam').value}px` });
}

const dedos = new Map();
let risco = null; // 'espera' (pode virar zoom), 'pinta'
const lugar = (ev) => { const r = palco.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
tela.addEventListener('pointerdown', (ev) => {
  if (dedos.size === 2 || document.body.classList.contains('trabalhando')) return;
  tela.setPointerCapture(ev.pointerId);
  const p = lugar(ev);
  dedos.set(ev.pointerId, p);
  if (dedos.size === 2 && risco === 'pinta') { molde = antes.pop(); $('desfazer').disabled = !antes.length; redesenhar(); } // era zoom, não risco
  risco = dedos.size === 1 && aba === 'ajustar' && molde ? 'espera' : null;
  mostrarPincel(risco && p);
});
tela.addEventListener('pointermove', (ev) => {
  const d = dedos.get(ev.pointerId), p = lugar(ev);
  if (!d) { if (ev.pointerType === 'mouse') mostrarPincel(p); return; }
  if (dedos.size === 2) {
    const [a, b] = [...dedos.values()], longe = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    Object.assign(d, p);
    vista.x += (a.x + b.x) / 2 - mx; vista.y += (a.y + b.y) / 2 - my;
    zoom(vista.k * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, longe), (a.x + b.x) / 2, (a.y + b.y) / 2);
    return;
  }
  if (risco) {
    if (risco === 'espera') { if (Math.hypot(p.x - d.x, p.y - d.y) < 3) return; guardar(); risco = 'pinta'; }
    riscar(d, p); mostrarPincel(p);
  } else if (aba !== 'ajustar') { vista.x += p.x - d.x; vista.y += p.y - d.y; redesenhar(false); }
  Object.assign(d, p);
});
for (const n of ['pointerup', 'pointercancel']) tela.addEventListener(n, (ev) => {
  const d = dedos.get(ev.pointerId);
  dedos.delete(ev.pointerId);
  if (d && risco === 'espera' && n === 'pointerup') { guardar(); riscar(d, { x: d.x + 0.01, y: d.y }); }
  risco = null;
  if (ev.pointerType !== 'mouse') mostrarPincel(null);
});
tela.addEventListener('pointerleave', () => { if (!dedos.size) mostrarPincel(null); });
palco.addEventListener('wheel', (ev) => { ev.preventDefault(); const p = lugar(ev); zoom(vista.k * Math.exp(-ev.deltaY * 0.002), p.x, p.y); }, { passive: false });

/* ---------- Painéis ---------- */

function trocarAba(nova) {
  aba = nova;
  for (const b of document.querySelectorAll('[data-aba]')) b.setAttribute('aria-pressed', b.dataset.aba === nova);
  for (const n of ['fundo', 'ajustar']) $(`p-${n}`).hidden = n !== nova;
  mostrarPincel(null);
}

function bolinha(rotulo, classe, valor, aoTocar) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = `cor ${classe}`; b.dataset.valor = valor; b.setAttribute('aria-label', rotulo);
  if (valor.startsWith('#')) b.style.background = valor;
  b.addEventListener('click', aoTocar);
  return b;
}
const porFundo = (f) => { fundo = f; limparResultado(); mostrarFundos(); redesenhar(); };
$('fundos').append(bolinha('Transparente', 'transparente', '', () => porFundo(null)),
  bolinha('Outra foto', 'com-foto', 'foto', () => $('arquivo-fundo').click()),
  ...CORES.map(([n, c]) => bolinha(n, '', c, () => porFundo(c))));
$('fundos').children[1].innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
function mostrarFundos() {
  const agora = fundo === null ? '' : typeof fundo === 'string' ? fundo : 'foto';
  for (const b of $('fundos').children) b.setAttribute('aria-pressed', b.dataset.valor === agora);
}

const clique = (id, f) => $(id).addEventListener('click', f);
clique('abrir', () => $('arquivo').click());
clique('trocar', () => $('arquivo').click());
$('arquivo').addEventListener('change', (ev) => { abrir(ev.target.files[0]); ev.target.value = ''; });
$('arquivo-fundo').addEventListener('change', async (ev) => {
  const [f] = ev.target.files;
  ev.target.value = '';
  if (!f) return;
  $('falha').textContent = '';
  try { porFundo(await lerFoto(f, 4e6)); } catch (err) { $('falha').textContent = err.message; }
});
for (const b of document.querySelectorAll('[data-aba]')) b.addEventListener('click', () => trocarAba(b.dataset.aba));
const modo = (a) => { apagando = a; $('m-apagar').setAttribute('aria-pressed', a); $('m-devolver').setAttribute('aria-pressed', !a); };
clique('m-apagar', () => modo(true));
clique('m-devolver', () => modo(false));
clique('desfazer', () => { molde = antes.pop() || molde; $('desfazer').disabled = !antes.length; limparResultado(); redesenhar(); });
clique('refazer', recortar);

/* ---------- Salvar ---------- */

function limparResultado() { if (resultado) URL.revokeObjectURL(resultado.url); resultado = null; }

function janela(titulo, texto, { barra = false, enviado = false } = {}) {
  $('j-titulo').textContent = titulo; $('j-texto').textContent = texto;
  $('j-barra').hidden = !barra; $('j-barra').value = 0;
  document.querySelector('.j-principais').hidden = barra || enviado;
  $('j-fig').hidden = !volta; $('j-midia').hidden = !volta || !fundo || barra || enviado;
  $('j-voltar').hidden = !(enviado && matchMedia('(pointer: coarse)').matches);
  $('j-compartilhar').hidden = barra || enviado || !navigator.canShare?.({ files: [resultado.arquivo] });
  $('j-fechar').hidden = barra;
  if (!$('janela').open) $('janela').showModal();
}
const pronto = (aviso) => janela('Pronto', aviso || `${foto.width} × ${foto.height}, ${tamanho(resultado.arquivo.size)}.`);

clique('salvar', async () => {
  if (!foto) return;
  if (!resultado) {
    $('salvar').disabled = true;
    const c = novaTela(foto.width, foto.height), tipo = fundo ? 'image/jpeg' : 'image/png';
    compor(c.getContext('2d'), c.width, c.height, true);
    const blob = await new Promise((ok) => { c.toBlob(ok, tipo, 0.95); });
    $('salvar').disabled = false;
    if (!blob) { $('falha').textContent = 'Faltou memória pra salvar. Feche outros apps e tente de novo.'; return; }
    const arq = `${nome}-sem-fundo.${fundo ? 'jpg' : 'png'}`;
    resultado = { arquivo: new File([blob], arq, { type: tipo }), url: URL.createObjectURL(blob) };
    $('j-baixar').href = resultado.url; $('j-baixar').download = arq;
  }
  pronto();
});

/** Figurinha é quadrada: corta o vazio em volta e centraliza o que ficou. */
async function soOQueFicou() {
  const { width: w, height: h } = molde, d = molde.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
  if (x1 < x0) return resultado.arquivo;
  const k = 992 / Math.max(x1 - x0 + 1, y1 - y0 + 1), c = novaTela(1024, 1024), x = c.getContext('2d');
  x.translate(512 - (x0 + x1 + 1) / 2 * k, 512 - (y0 + y1 + 1) / 2 * k);
  compor(x, w * k, h * k, false);
  const blob = await new Promise((ok) => { c.toBlob(ok, 'image/png'); });
  return blob ? new File([blob], 'figurinha.png', { type: 'image/png' }) : resultado.arquivo;
}

async function mandar(como) {
  janela('Mandando…', 'Deixe esta tela aberta até terminar.', { barra: true });
  const status = await enviar(`${volta}/${como}`, como === 'fig' && !fundo ? await soOQueFicou() : resultado.arquivo, (p) => { $('j-barra').value = p; });
  if (status !== 200) { pronto(falhaDoEnvio(status)); return; }
  janela('Enviado', 'Já vai aparecer na conversa.', { enviado: true });
  voltarProApp();
}
clique('j-fig', () => mandar('fig'));
clique('j-midia', () => mandar('midia'));
clique('j-voltar', voltarProApp);
clique('j-fechar', () => $('janela').close());
clique('j-compartilhar', async () => {
  try { await navigator.share({ files: [resultado.arquivo] }); } catch (err) {
    if (err.name !== 'AbortError') $('j-texto').textContent = 'Não deu pra compartilhar direto. Salve no dispositivo.';
  }
});
$('janela').addEventListener('cancel', (ev) => { if (!$('j-barra').hidden) ev.preventDefault(); });
addEventListener('dragover', (ev) => { ev.preventDefault(); document.body.classList.add('solta'); });
addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) document.body.classList.remove('solta'); });
addEventListener('drop', (ev) => { ev.preventDefault(); document.body.classList.remove('solta'); if (!$('janela').open) abrir(ev.dataTransfer.files[0]); });

async function abrirDoLink() {
  const daqui = baseDoLink();
  if (!daqui) return;
  const minha = ++vez, b = $('abrir');
  b.disabled = true; b.textContent = 'Carregando…';
  try {
    const f = await baixarFoto(daqui, () => minha === vez, (p) => { b.textContent = `Carregando… ${p}%`; });
    b.disabled = false;
    if (minha !== vez) return;
    volta = daqui;
    await abrir(f);
  } catch (err) {
    b.disabled = false; b.textContent = 'Escolher foto';
    $('erro').textContent = err.message;
  }
}
addEventListener('hashchange', abrirDoLink);
abrirDoLink();
