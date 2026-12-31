import { planejar } from '../assets/ia/motor.js?v=1';
import { melhorar, temGpu, Cancelado } from '../assets/ia/fila.js?v=2';
import { Aviso, baseDoLink, baixarFoto, enviar, falhaDoEnvio, voltarProApp, tamanho } from '../assets/volta.js?v=1';

const $ = (id) => document.getElementById(id);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const antes = $('antes'), depois = $('depois'), palco = $('palco'), quadro = $('quadro'), divisor = $('divisor');
const MAX = 16e6; // pixels: mais que isso falta memória em celular

let nome = 'foto', alfa = false, vez = 0, volta = null, gpu = false;
let feito = null;     // nível que está na tela
let controle = null;  // trabalho andando
let resultado = null; // { arquivo, url }
let corte = 0.5;      // onde está a linha do antes e depois, de 0 a 1 no palco
let vista = { k: 1, x: 0, y: 0 }; // zoom da foto dentro do palco

/* ---------- Abrir ---------- */

async function abrir(f) {
  if (!f || controle) return;
  const minha = ++vez, url = URL.createObjectURL(f);
  $('erro').textContent = $('falha').textContent = '';
  $('abrir').textContent = 'Abrindo…';
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (minha !== vez) return;
    const { naturalWidth: w, naturalHeight: h } = img;
    if (Math.min(w, h) < 16) throw new Aviso('Essa foto é pequena demais.');
    const k = Math.min(1, Math.sqrt(MAX / (w * h)));
    antes.width = Math.round(w * k); antes.height = Math.round(h * k);
    const ctx = antes.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, antes.width, antes.height);
    alfa = /png|webp|gif|avif|svg/.test(f.type) && transparente();
    nome = (f.name || 'foto').replace(/\.[^.]+$/, '') || 'foto';
    limparResultado();
    feito = null; depois.hidden = true; depois.width = depois.height = 1;
    document.body.classList.remove('vazio');
    $('inicio').hidden = true; $('mesa').hidden = false;
    encaixar(); mostrar();
  } catch (err) {
    if (minha !== vez) return;
    const texto = err instanceof Aviso ? err.message : 'Este navegador não consegue abrir esse arquivo. Tente uma foto JPG ou PNG.';
    $(document.body.classList.contains('vazio') ? 'erro' : 'falha').textContent = texto;
  } finally {
    URL.revokeObjectURL(url);
    if (minha === vez) $('abrir').textContent = 'Escolher foto';
  }
}

/** Tem transparência? Se tiver, dá uma cor parecida pro que é invisível, senão a borda sai escura. */
function transparente() {
  const c = document.createElement('canvas'), n = 64;
  c.width = c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(antes, 0, 0, n, n);
  const { data } = x.getImageData(0, 0, n, n);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

/** Cópia da foto sem transparência nenhuma: o fundo ganha a cor borrada do que está perto. */
function semTransparencia() {
  const { width: w, height: h } = antes, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }), mini = document.createElement('canvas');
  x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
  for (const n of [4, 16, 64]) {
    mini.width = Math.max(1, Math.min(n, w)); mini.height = Math.max(1, Math.round(mini.width * h / w));
    mini.getContext('2d').drawImage(antes, 0, 0, mini.width, mini.height);
    for (let i = 0; i < 4; i++) x.drawImage(mini, 0, 0, w, h);
  }
  x.drawImage(antes, 0, 0);
  return c;
}

/** Depois de pronta, a foto recebe de volta o recorte da original. */
function recortar() {
  const x = depois.getContext('2d');
  x.globalCompositeOperation = 'destination-in';
  x.imageSmoothingQuality = 'high';
  x.drawImage(antes, 0, 0, depois.width, depois.height);
  x.globalCompositeOperation = 'source-over';
}

/* ---------- Melhorar ---------- */

const nivel = () => document.querySelector('[name=nivel]:checked').value;
const falta = (s) => (s === null ? '' : s < 60 ? ` · falta uns ${Math.max(5, Math.ceil(s / 5) * 5)} s` : ` · falta uns ${Math.ceil(s / 60)} min`);

async function comecar() {
  if (controle) return;
  const n = nivel(), eu = new AbortController();
  controle = eu;
  limparResultado(); feito = null;
  $('falha').textContent = '';
  let acesa = null;
  mostrar();
  try {
    acesa = await navigator.wakeLock?.request('screen').catch(() => null);
    const ctx = depois.getContext('2d');
    await melhorar(alfa ? semTransparencia() : antes, n, {
      sinal: eu.signal, gpu,
      aoPlanejar: (p) => { depois.width = p.L; depois.height = p.A; depois.hidden = false; ajustar(); },
      aoColar: (pedaco, x, y) => ctx.putImageData(pedaco, x, y),
      aviso: ({ fase, parte, falta: s }) => {
        $('a-texto').textContent = fase === 'modelo' ? 'Preparando…' : `Melhorando… ${Math.floor(parte * 100)}%${falta(s)}`;
        if (parte) $('a-barra').value = parte; else $('a-barra').removeAttribute('value');
      },
    });
    if (alfa) recortar();
    feito = n; corte = 0.5;
  } catch (err) {
    depois.hidden = true;
    if (!(err instanceof Cancelado)) {
      console.error(err);
      $('falha').textContent = navigator.onLine === false ? 'Sem internet. Conecte e tente de novo.' : 'Não deu pra melhorar. Feche outros apps e tente de novo, ou use a qualidade Rápida.';
    }
  } finally { controle = null; acesa?.release().catch(() => {}); mostrar(); }
}

function mostrar() {
  const andando = !!controle, pronto = feito !== null && !andando;
  $('niveis').hidden = andando; $('andamento').hidden = !andando;
  $('melhorar').hidden = andando;
  $('melhorar').textContent = pronto && feito === nivel() ? 'Salvar' : 'Melhorar';
  $('trocar').hidden = andando;
  divisor.hidden = !pronto;
  for (const e of document.querySelectorAll('.etiqueta')) e.hidden = !pronto;
  for (const l of $('niveis').children) {
    const p = planejar(antes.width, antes.height, l.querySelector('input').value, { gpu });
    l.querySelector('small').textContent = `${p.L} × ${p.A}`;
  }
  $('niveis').lastElementChild.querySelector('span').textContent = gpu ? 'Refaz os detalhes finos' : 'O melhor, mas demora';
  ajustar();
}

/* ---------- Comparar e dar zoom ---------- */

let base = { w: 1, h: 1 };
function encaixar() {
  const L = palco.clientWidth, A = palco.clientHeight;
  if (!L || !A) return;
  const k = Math.min(L / antes.width, A / antes.height);
  base = { w: antes.width * k, h: antes.height * k };
  vista = { k: 1, x: (L - base.w) / 2, y: (A - base.h) / 2 };
  ajustar();
}

function ajustar() {
  const L = palco.clientWidth, A = palco.clientHeight, w = base.w * vista.k, h = base.h * vista.k;
  // a foto nunca foge da tela
  vista.x = w <= L ? (L - w) / 2 : limitar(vista.x, L - w, 0);
  vista.y = h <= A ? (A - h) / 2 : limitar(vista.y, A - h, 0);
  Object.assign(quadro.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${vista.x}px, ${vista.y}px)` });
  if (feito !== null && !controle) {
    // a linha fica sempre em cima da parte da foto que aparece
    const a = Math.max(0, vista.x), b = Math.min(L, vista.x + w), x = limitar(corte * L, a, b);
    divisor.style.left = `${x}px`;
    divisor.setAttribute('aria-valuenow', Math.round((x - a) / Math.max(1, b - a) * 100));
    depois.style.clipPath = `inset(0 0 0 ${x - vista.x}px)`;
  } else depois.style.clipPath = '';
}

function zoom(k, cx, cy) {
  k = limitar(k, 1, Math.max(4, 2 * Math.max(depois.width, antes.width) / base.w));
  const r = k / vista.k;
  vista = { k, x: cx - (cx - vista.x) * r, y: cy - (cy - vista.y) * r };
  ajustar();
}

const dedos = new Map();
let toque = null; // último toque rápido, pro toque duplo
const lugar = (ev) => { const r = palco.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
palco.addEventListener('pointerdown', (ev) => {
  if (dedos.size === 2) return;
  const p = lugar(ev);
  // sem zoom, qualquer lugar arrasta a linha; com zoom, só ela
  dedos.set(ev.pointerId, { ...p, x0: p.x, y0: p.y, linha: feito !== null && !controle && (divisor.contains(ev.target) || vista.k === 1) });
  palco.setPointerCapture(ev.pointerId);
});
palco.addEventListener('pointermove', (ev) => {
  const d = dedos.get(ev.pointerId);
  if (!d) return;
  const p = lugar(ev), [a, b] = [...dedos.values()];
  if (b) {
    const longe = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    Object.assign(d, p);
    vista.x += (a.x + b.x) / 2 - mx; vista.y += (a.y + b.y) / 2 - my;
    zoom(vista.k * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, longe), (a.x + b.x) / 2, (a.y + b.y) / 2);
    return;
  }
  if (d.linha) corte = limitar(p.x / palco.clientWidth, 0, 1);
  else { vista.x += p.x - d.x; vista.y += p.y - d.y; }
  Object.assign(d, p);
  ajustar();
});
for (const n of ['pointerup', 'pointercancel']) palco.addEventListener(n, (ev) => {
  const d = dedos.get(ev.pointerId);
  dedos.delete(ev.pointerId);
  if (!d || n === 'pointercancel' || dedos.size || Math.hypot(d.x - d.x0, d.y - d.y0) > 8) { toque = null; return; }
  if (toque && ev.timeStamp - toque.t < 350 && Math.hypot(toque.x - d.x, toque.y - d.y) < 40) {
    toque = null;
    zoom(vista.k > 1 ? 1 : 3, d.x, d.y);
  } else toque = { t: ev.timeStamp, x: d.x, y: d.y };
});
palco.addEventListener('wheel', (ev) => { ev.preventDefault(); const p = lugar(ev); zoom(vista.k * Math.exp(-ev.deltaY * 0.002), p.x, p.y); }, { passive: false });
divisor.addEventListener('keydown', (ev) => {
  const d = { ArrowLeft: -0.03, ArrowRight: 0.03 }[ev.key];
  if (d) { ev.preventDefault(); corte = limitar(corte + d, 0, 1); ajustar(); }
});
new ResizeObserver(encaixar).observe(palco);

/* ---------- Salvar ---------- */

function limparResultado() { if (resultado) URL.revokeObjectURL(resultado.url); resultado = null; }

function janela(titulo, texto, { barra = false, enviado = false } = {}) {
  $('j-titulo').textContent = titulo; $('j-texto').textContent = texto;
  $('j-barra').hidden = !barra; $('j-barra').value = 0;
  document.querySelector('.j-principais').hidden = barra || enviado;
  $('j-mandar').hidden = !volta;
  $('j-voltar').hidden = !(enviado && matchMedia('(pointer: coarse)').matches);
  $('j-compartilhar').hidden = barra || enviado || !navigator.canShare?.({ files: [resultado.arquivo] });
  $('j-fechar').hidden = barra;
  if (!$('janela').open) $('janela').showModal();
}
const pronto = (aviso = '') => janela('Pronto', aviso || `${depois.width} × ${depois.height}, ${tamanho(resultado.arquivo.size)}.`);

async function salvar() {
  if (!resultado) {
    const tipo = alfa ? 'image/png' : 'image/jpeg', arq = `${nome}-hd.${alfa ? 'png' : 'jpg'}`;
    $('melhorar').textContent = 'Só um instante…';
    const blob = await new Promise((ok) => { depois.toBlob(ok, tipo, 0.95); });
    $('melhorar').textContent = 'Salvar';
    if (!blob) { $('falha').textContent = 'Faltou memória pra salvar. Tente a qualidade Rápida.'; return; }
    resultado = { arquivo: new File([blob], arq, { type: tipo }), url: URL.createObjectURL(blob) };
    $('j-baixar').href = resultado.url; $('j-baixar').download = arq;
  }
  pronto();
}

async function mandar() {
  janela('Mandando…', 'Deixe esta tela aberta até terminar.', { barra: true });
  const status = await enviar(`${volta}/midia`, resultado.arquivo, (p) => { $('j-barra').value = p; });
  if (status !== 200) { pronto(falhaDoEnvio(status)); return; }
  janela('Enviado', 'Já vai aparecer na conversa.', { enviado: true });
  voltarProApp();
}

const clique = (id, f) => $(id).addEventListener('click', f);
clique('abrir', () => $('arquivo').click());
clique('trocar', () => $('arquivo').click());
$('arquivo').addEventListener('change', (ev) => { abrir(ev.target.files[0]); ev.target.value = ''; });
$('niveis').addEventListener('change', mostrar);
clique('melhorar', () => (feito !== null && feito === nivel() ? salvar() : comecar()));
clique('cancelar', () => controle?.abort());
clique('j-mandar', mandar);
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
addEventListener('paste', (ev) => { const f = [...ev.clipboardData.files][0]; if (f && !$('janela').open) abrir(f); });
addEventListener('beforeunload', (ev) => { if (controle) ev.preventDefault(); });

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
temGpu().then((tem) => { gpu = tem; if (!$('mesa').hidden) mostrar(); });
abrirDoLink();
