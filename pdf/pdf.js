import { A4, MARGEM, LINHA, medidas, linhas, caixa, pintar, esquecerLarguras } from './folha.js?v=1';
import { Aviso, paginaDeFoto, imagemSolta, paginasDePdf, mini, grande } from './arquivos.js?v=1';
import { gerarPdf, Cancelado } from './gerar.js?v=1';

const $ = (id) => document.getElementById(id);
const todos = (s) => document.querySelectorAll(s);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const TAMANHOS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60, 72, 96];
const CORES = [['Preto', '#000000'], ['Cinza', '#6b7080'], ['Branco', '#ffffff'], ['Azul', '#1825f0'], ['Vermelho', '#e02a3f'], ['Verde', '#178a48'], ['Amarelo', '#ffc42e'], ['Rosa', '#f25fae']];
const CANETAS = { fina: { esp: 2 }, grossa: { esp: 6 }, marca: { esp: 16, marca: true } };

const tela = $('tela'), ctx = tela.getContext('2d');
let pags = [];                  // { base, giro, itens }: base é a foto, a página do PDF ou a folha em branco
let cur = 0, sel = null;        // página aberta e item escolhido (posição em itens)
let aba = 'paginas', mexeu = false, pedido = 0;
const caneta = { tipo: 'fina', cores: { fina: '#000000', grossa: '#000000', marca: '#ffc42e' } };

const pagina = () => pags[cur];
const item = (tipo) => { const i = pagina()?.itens[sel]; return i && (!tipo || i.tipo === tipo) ? i : null; };

/* ---------- Desfazer ---------- */

let passado = [], futuro = [], chave = null;
const copia = () => ({ cur, sel, pags: pags.map((p) => ({ ...p, itens: p.itens.map((i) => ({ ...i })) })) });
/** Guarda como estava antes de mudar. Mudanças seguidas com o mesmo nome contam como uma só. */
function marcar(nome = null) {
  mexeu = true;
  if (nome && nome === chave) return;
  chave = nome;
  passado.push(copia()); futuro = [];
  if (passado.length > 60) passado.shift();
  mostrarHistorico();
}
function voltar(de, para) {
  const s = de.pop();
  if (!s) return;
  para.push(copia());
  ({ pags, cur, sel } = s);
  chave = null; mexeu = true;
  mostrarTudo();
}
function mostrarHistorico() {
  $('desfazer').disabled = !passado.length; $('refazer').disabled = !futuro.length;
  $('finalizar').disabled = !pags.length;
}

/* ---------- Abrir ---------- */

let sumir = 0;
function recado(texto, fica = false) {
  clearTimeout(sumir);
  const vazio = document.body.classList.contains('vazio');
  $('erro').textContent = vazio ? texto : '';
  $('recado').textContent = texto; $('recado').hidden = !texto || vazio;
  if (texto && !fica) sumir = setTimeout(() => { $('recado').hidden = true; }, 6000);
}

const ePdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
let abrindo = false;

async function receber(lista) {
  const arquivos = [...lista];
  if (!arquivos.length || abrindo) return;
  abrindo = true;
  const novas = [], falhas = [];
  let motivo = '', titulo = '';
  try {
    for (const [n, f] of arquivos.entries()) {
      recado(arquivos.length > 1 ? `Abrindo ${n + 1} de ${arquivos.length}…` : 'Abrindo…', true);
      try {
        if (ePdf(f)) { novas.push(...await paginasDePdf(f)); titulo ||= f.name.replace(/\.pdf$/i, ''); }
        else novas.push(await paginaDeFoto(f));
      } catch (err) {
        console.warn(err);
        falhas.push(f.name); motivo = err instanceof Aviso ? err.message : 'Não deu pra abrir esse arquivo.';
      }
    }
  } finally { abrindo = false; }
  if (novas.length) {
    if (titulo && !pags.length && !nomeMudou) porNome(titulo);
    marcar();
    const primeira = pags.length;
    pags.push(...novas.map((base) => ({ base, giro: 0, itens: [] })));
    cur = primeira; sel = null;
    entrar(); trocarAba('paginas');
    $('grade').children[cur]?.scrollIntoView({ block: 'nearest' });
  }
  recado(!falhas.length ? '' : falhas.length === 1 ? `${falhas[0]}: ${motivo}` : `${falhas.length} arquivos não abriram: ${falhas.join(', ')}`);
}

function entrar() {
  document.body.classList.remove('vazio');
  $('inicio').hidden = true; $('mesa').hidden = false;
}

const branca = () => ({ base: { tipo: 'branca', w: A4[0], h: A4[1] }, giro: 0, itens: [] });

/* ---------- Páginas ---------- */

const vigia = new IntersectionObserver((vistas) => {
  for (const v of vistas) if (v.isIntersecting) { vigia.unobserve(v.target); miniatura(v.target); }
}, { root: $('grade'), rootMargin: '300px' });

async function miniatura(li) {
  const p = li.pagina, c = li.querySelector('canvas');
  let fundo = null;
  try { fundo = await mini(p.base); } catch (err) { console.warn(err); }
  const x = c.getContext('2d');
  x.scale(c.width / medidas(p)[0], c.width / medidas(p)[0]);
  pintar(x, p, fundo);
}

function mostrarGrade() {
  if (aba !== 'paginas') return;
  vigia.disconnect();
  const topo = $('grade').scrollTop;
  $('grade').replaceChildren(...pags.map((p, n) => {
    const li = document.createElement('li'), b = document.createElement('button'), c = document.createElement('canvas');
    const [w, h] = medidas(p), k = 260 / Math.max(w, h);
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    b.type = 'button'; b.className = 'folha';
    b.setAttribute('aria-label', `Página ${n + 1}`);
    b.append(c, String(n + 1));
    li.append(b); li.pagina = p;
    vigia.observe(li);
    return li;
  }));
  $('grade').scrollTop = topo;
  mostrarEscolhida();
}

function mostrarEscolhida() {
  [...$('grade').children].forEach((li, n) => li.firstChild.setAttribute('aria-pressed', n === cur));
  $('da-pagina').hidden = !pags.length;
  $('antes').disabled = cur <= 0; $('depois').disabled = cur >= pags.length - 1;
}

/** Leva a página `de` pra posição `para`. */
function moverPagina(de, para) {
  para = limitar(para, 0, pags.length - 1);
  if (de === para) return;
  marcar();
  pags.splice(para, 0, ...pags.splice(de, 1));
  cur = para;
  mostrarGrade();
  $('grade').children[cur].scrollIntoView({ block: 'nearest' });
}

function girarPagina() {
  const p = pagina(), h = medidas(p)[1];
  marcar();
  p.giro = (p.giro + 1) % 4;
  for (const i of p.itens) { // textos e imagens vão junto com a folha, mas continuam de pé
    if (i.tipo === 'traco') { i.pontos = i.pontos.map(([x, y]) => [h - y, x]); continue; }
    const c = caixa(i), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    i.x = h - cy - c.w / 2; i.y = cx - c.h / 2;
  }
  mostrarGrade();
}

{ // Arrastar pra mudar a ordem: no mouse é direto, no dedo segura um pouco (senão a lista não rola).
  const grade = $('grade');
  let a = null, engolir = false;
  const pegar = () => {
    if (!a || a.fantasma) return;
    clearTimeout(a.espera);
    const c = a.li.querySelector('canvas'), f = document.createElement('canvas');
    f.width = c.width; f.height = c.height; f.className = 'fantasma';
    f.getContext('2d').drawImage(c, 0, 0);
    document.body.append(f);
    a.fantasma = f; a.li.classList.add('levando');
    navigator.vibrate?.(15);
    levar(); rolar();
  };
  const levar = () => {
    a.fantasma.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -60%)`;
    for (const li of grade.children) li.classList.remove('antes', 'depois');
    let alvo = document.elementFromPoint(a.x, a.y)?.closest('#grade li'), depois = false;
    const r0 = grade.getBoundingClientRect();
    if (!alvo && a.y > r0.top && a.y < r0.bottom && a.x > r0.left && a.x < r0.right) { // no vão: a folha mais perto
      let perto = Infinity;
      for (const li of grade.children) {
        const r = li.getBoundingClientRect(), d = Math.hypot(a.x - (r.left + r.right) / 2, (a.y - (r.top + r.bottom) / 2) * 2);
        if (d < perto) { perto = d; alvo = li; }
      }
    }
    a.para = null;
    if (!alvo) return;
    const r = alvo.getBoundingClientRect(), n = [...grade.children].indexOf(alvo);
    depois = a.x > (r.left + r.right) / 2;
    const vaga = n + (depois ? 1 : 0);
    a.para = vaga > a.de ? vaga - 1 : vaga;
    if (a.para !== a.de) alvo.classList.add(depois ? 'depois' : 'antes');
  };
  const rolar = () => {
    if (!a?.fantasma) return;
    const r = grade.getBoundingClientRect();
    const v = a.y < r.top + 50 ? a.y - r.top - 50 : a.y > r.bottom - 50 ? a.y - r.bottom + 50 : 0;
    if (v) { grade.scrollTop += limitar(v / 4, -14, 14); levar(); }
    requestAnimationFrame(rolar);
  };
  const largar = (vale) => {
    if (!a) return;
    clearTimeout(a.espera);
    const { fantasma, li, de, para } = a;
    a = null;
    if (!fantasma) return;
    fantasma.remove(); li.classList.remove('levando');
    for (const l of grade.children) l.classList.remove('antes', 'depois');
    engolir = true; setTimeout(() => { engolir = false; }, 50);
    if (vale && para !== null) moverPagina(de, para);
  };
  grade.addEventListener('pointerdown', (ev) => {
    const li = ev.target.closest('li');
    if (!li || a || ev.button) return;
    a = { li, de: [...grade.children].indexOf(li), id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, para: null };
    if (ev.pointerType !== 'mouse') a.espera = setTimeout(pegar, 280);
  });
  addEventListener('pointermove', (ev) => {
    if (!a || ev.pointerId !== a.id) return;
    a.x = ev.clientX; a.y = ev.clientY;
    const andou = Math.hypot(a.x - a.x0, a.y - a.y0);
    if (a.fantasma) levar();
    else if (ev.pointerType === 'mouse' ? andou > 6 : false) pegar();
    else if (ev.pointerType !== 'mouse' && andou > 10) largar(false);
  });
  addEventListener('pointerup', (ev) => { if (ev.pointerId === a?.id) largar(true); });
  addEventListener('pointercancel', (ev) => { if (ev.pointerId === a?.id) largar(false); });
  grade.addEventListener('touchmove', (ev) => { if (a?.fantasma && ev.cancelable) ev.preventDefault(); }, { passive: false });
  grade.addEventListener('contextmenu', (ev) => ev.preventDefault());
  grade.addEventListener('dragstart', (ev) => ev.preventDefault());
  grade.addEventListener('click', (ev) => {
    const li = ev.target.closest('li');
    if (!li || engolir) return;
    cur = [...grade.children].indexOf(li); sel = null;
    mostrarEscolhida();
  });
  grade.addEventListener('dblclick', (ev) => { if (ev.target.closest('li')) trocarAba('texto'); });
}

/* ---------- Página aberta ---------- */

const lente = { z: 1, x: 0, y: 0 }; // zoom da pessoa: vezes e deslocamento em pixels
let fundo = null, fundoDaBase = null;

async function carregarFundo() {
  const b = pagina()?.base;
  if (!b || b === fundoDaBase) return;
  fundoDaBase = b; fundo = b.mini || null; // a miniatura segura o lugar até a imagem grande chegar
  redesenhar();
  try {
    const g = await grande(b);
    if (fundoDaBase === b) { fundo = g; redesenhar(); }
  } catch (err) { console.warn(err); if (fundoDaBase === b) recado('Não deu pra mostrar esta página.'); }
}

function abrirPagina(n) {
  cur = limitar(n, 0, pags.length - 1); sel = null; chave = null;
  Object.assign(lente, { z: 1, x: 0, y: 0 });
  mostrarTudo();
}

/** Onde a página aparece no canvas: canto e pixels por ponto. */
function area() {
  const L = tela.clientWidth, A = tela.clientHeight, [w, h] = medidas(pagina());
  const t = item('texto');
  if (document.body.classList.contains('digitando') && t) { // escrevendo: chega perto da linha do cursor
    const k = Math.min((L - 24) / t.w, 30 / t.tam, 3), ls = linhas(t), pos = $('t-texto').selectionStart;
    const n = Math.max(0, ls.findLastIndex((l) => l.ini <= pos));
    const y = t.y + (n + 0.5) * t.tam * LINHA, meio = limitar(A / 2, 0, Math.max(A / 2, y * k + 10));
    return { x: 12 - t.x * k, y: Math.min(12, meio - y * k), k };
  }
  const k0 = Math.min((L - 24) / w, (A - 76) / h), k = k0 * lente.z;
  return { x: (L - w * k) / 2 + lente.x, y: (A - 52 - h * k) / 2 + lente.y, k };
}

function redesenhar() { pedido ||= requestAnimationFrame(desenhar); }

function desenhar() {
  pedido = 0;
  if (aba === 'paginas' || !pagina() || !tela.clientWidth) return;
  const d = Math.min(devicePixelRatio || 1, 3);
  const L = Math.round(tela.clientWidth * d), A = Math.round(tela.clientHeight * d);
  if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, L, A);
  const r = area();
  ctx.setTransform(d * r.k, 0, 0, d * r.k, d * r.x, d * r.y);
  pintar(ctx, pagina(), fundoDaBase === pagina().base ? fundo : null);
  const i = item();
  if (!i || i.tipo !== aba) return;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const c = caixa(i), x = r.x + c.x * r.k, y = r.y + c.y * r.k, w = c.w * r.k, h = c.h * r.k;
  if (i.tipo === 'texto' && !i.texto) {
    ctx.fillStyle = '#8a90ad'; ctx.font = `${i.tam * r.k}px Arimo, Arial, sans-serif`; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Escreva aqui', x, y + i.tam * r.k * 0.95);
  }
  ctx.strokeStyle = '#3f55ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
  ctx.setLineDash([]);
  const [px, py] = puxador(i, r);
  ctx.beginPath(); ctx.arc(px, py, 9, 0, 7);
  ctx.fillStyle = '#3f55ff'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke();
}

/** Bolinha que muda o tamanho: no canto da imagem e no lado do texto. */
function puxador(i, r) {
  const c = caixa(i);
  return [r.x + (c.x + c.w) * r.k + 4, r.y + (c.y + (i.tipo === 'texto' ? c.h / 2 : c.h)) * r.k + (i.tipo === 'texto' ? 0 : 4)];
}

/* ---------- Dedo e mouse na página ---------- */

const dedos = new Map();
let gesto = null;

function comecar(x, y) {
  const r = area(), i = item(), p = pagina();
  if (aba === 'caneta') {
    const c = CANETAS[caneta.tipo];
    marcar();
    p.itens.push({ tipo: 'traco', cor: caneta.cores[caneta.tipo], esp: c.esp, marca: !!c.marca, pontos: [[(x - r.x) / r.k, (y - r.y) / r.k]] });
    return { tipo: 'riscar', r, i: p.itens.at(-1) };
  }
  if (i && i.tipo === aba) {
    const [px, py] = puxador(i, r);
    if (Math.hypot(x - px, y - py) < 24) return { tipo: 'puxar', r, i, w: i.w, h: i.h };
  }
  for (let n = p.itens.length - 1; n >= 0; n--) {
    const j = p.itens[n];
    if (j.tipo === 'traco') continue;
    const c = caixa(j), folga = Math.max(6, (36 - Math.min(c.w, c.h) * r.k) / 2);
    if (x > r.x + c.x * r.k - folga && x < r.x + (c.x + c.w) * r.k + folga && y > r.y + c.y * r.k - folga && y < r.y + (c.y + c.h) * r.k + folga) {
      if (n !== sel || j.tipo !== aba) { sel = n; if (j.tipo !== aba) trocarAba(j.tipo); else mostrarItem(); }
      return { tipo: 'mover', r, i: j, ix: j.x, iy: j.y };
    }
  }
  return { tipo: 'vista', lx: lente.x, ly: lente.y };
}

tela.addEventListener('pointerdown', (ev) => {
  if (!pagina() || ev.button) return;
  tela.setPointerCapture(ev.pointerId);
  dedos.set(ev.pointerId, [ev.offsetX, ev.offsetY]);
  if (dedos.size === 2) { // dois dedos: zoom
    if (gesto?.tipo === 'riscar') { pagina().itens.splice(pagina().itens.indexOf(gesto.i), 1); passado.pop(); mostrarHistorico(); }
    const [a, b] = [...dedos.values()];
    gesto = { tipo: 'pinca', d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...lente };
  } else if (dedos.size === 1) gesto = { ...comecar(ev.offsetX, ev.offsetY), px: ev.offsetX, py: ev.offsetY, andou: false };
  redesenhar();
});

/** Aplica o zoom mantendo o ponto (mx, my) da tela no lugar. */
function ampliar(de, z, mx, my, dx = 0, dy = 0) {
  z = limitar(z, 1, 6);
  const cx = tela.clientWidth / 2, cy = (tela.clientHeight - 52) / 2, k = z / de.z;
  lente.z = z;
  lente.x = z === 1 ? 0 : mx + dx - cx - (mx - cx - de.x) * k;
  lente.y = z === 1 ? 0 : my + dy - cy - (my - cy - de.y) * k;
  segurarVista();
}
function segurarVista() { // não deixa a página sumir da tela
  const [w, h] = medidas(pagina()), { k } = area();
  const mx = Math.max(0, (w * k - tela.clientWidth) / 2 + 40), my = Math.max(0, (h * k - tela.clientHeight) / 2 + 60);
  lente.x = lente.z === 1 ? 0 : limitar(lente.x, -mx, mx); lente.y = lente.z === 1 ? 0 : limitar(lente.y, -my, my);
}

tela.addEventListener('pointermove', (ev) => {
  if (!dedos.has(ev.pointerId) || !gesto) return;
  dedos.set(ev.pointerId, [ev.offsetX, ev.offsetY]);
  const g = gesto, dx = ev.offsetX - g.px, dy = ev.offsetY - g.py;
  if (g.tipo === 'pinca') {
    if (dedos.size < 2) return;
    const [a, b] = [...dedos.values()];
    ampliar(g, g.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / g.d, g.m[0], g.m[1], (a[0] + b[0]) / 2 - g.m[0], (a[1] + b[1]) / 2 - g.m[1]);
  } else if (g.tipo === 'riscar') {
    for (const q of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) {
      const n = [(q.offsetX - g.r.x) / g.r.k, (q.offsetY - g.r.y) / g.r.k], u = g.i.pontos.at(-1);
      if (Math.hypot(n[0] - u[0], n[1] - u[1]) * g.r.k > 1.5) g.i.pontos.push(n);
    }
  } else {
    if (!g.andou && Math.hypot(dx, dy) < 5) return;
    if (!g.andou && g.tipo !== 'vista') marcar();
    g.andou = true;
    const [W, H] = medidas(pagina());
    if (g.tipo === 'vista') { lente.x = g.lx + dx; lente.y = g.ly + dy; segurarVista(); } else if (g.tipo === 'mover') {
      const c = caixa(g.i);
      g.i.x = limitar(g.ix + dx / g.r.k, 20 - c.w, W - 20); g.i.y = limitar(g.iy + dy / g.r.k, 10 - c.h, H - 10);
      const meio = (W - c.w) / 2;
      if (Math.abs(g.i.x - meio) * g.r.k < 6) g.i.x = meio; // gruda no centro
    } else if (g.i.tipo === 'texto') g.i.w = limitar(g.w + dx / g.r.k, g.i.tam * 2, W * 1.5);
    else {
      const k = Math.max(16 / Math.min(g.w, g.h), 1 + (dx / g.w + dy / g.h) / 2 / g.r.k);
      g.i.w = g.w * k; g.i.h = g.h * k;
    }
  }
  redesenhar();
});
for (const n of ['pointerup', 'pointercancel']) {
  tela.addEventListener(n, (ev) => {
    if (!dedos.delete(ev.pointerId)) return;
    if (gesto?.tipo === 'vista' && !gesto.andou && sel !== null) { sel = null; mostrarItem(); }
    if (gesto?.tipo !== 'pinca' || !dedos.size) gesto = null;
    redesenhar();
  });
}
tela.addEventListener('wheel', (ev) => {
  if (!pagina()) return;
  ev.preventDefault();
  if (ev.ctrlKey) ampliar({ ...lente }, lente.z * Math.exp(-ev.deltaY / 200), ev.offsetX, ev.offsetY);
  else { lente.x -= ev.deltaX; lente.y -= ev.deltaY; segurarVista(); }
  redesenhar();
}, { passive: false });
tela.addEventListener('dblclick', (ev) => {
  if (item('texto') && aba === 'texto') $('t-texto').focus();
  else if (aba !== 'caneta') { ampliar({ ...lente }, lente.z > 1 ? 1 : 2.5, ev.offsetX, ev.offsetY); redesenhar(); }
});
tela.addEventListener('keydown', (ev) => {
  const i = item(), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (!i || i.tipo !== aba) return;
  if (d) { ev.preventDefault(); marcar('setas'); i.x += d[0] * 4; i.y += d[1] * 4; redesenhar(); }
  if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); tirarItem(); }
});

/* ---------- Texto ---------- */

let ultimo = {}; // o próximo texto sai com o mesmo jeito do último
function novoTexto() {
  const p = pagina(), [W, H] = medidas(p), textos = p.itens.filter((i) => i.tipo === 'texto').length;
  const corpo = p.base.tipo === 'branca' && !textos; // folha em branco: texto corrido, que passa pra página seguinte
  const w = corpo ? W - MARGEM * 2 : Math.min(300, W - 40);
  marcar();
  p.itens.push({
    tipo: 'texto', texto: '', x: corpo ? MARGEM : (W - w) / 2, y: corpo ? MARGEM : Math.max(10, Math.min(H * 0.4 + (textos % 5) * 34, H - 60)), w, corpo,
    tam: p.base.tipo === 'foto' ? 28 : 14, cor: '#000000', negrito: false, italico: false, alinhar: 'esquerda', fonte: 'normal', fundo: p.base.tipo === 'foto', ...ultimo,
  });
  sel = p.itens.length - 1;
  mostrarItem();
  $('t-texto').focus();
}

/** Texto corrido que não cabe mais na folha continua na próxima, como num editor de texto. */
function passarPagina(cursor) {
  let onde = cur, foi = false;
  for (let i = item('texto'); i?.corpo; onde++) {
    const p = pags[onde], cabem = Math.max(1, Math.floor((medidas(p)[1] - MARGEM - i.y) / (i.tam * LINHA)));
    const ls = linhas(i);
    if (ls.length <= cabem) break;
    const corte = ls[cabem].ini, resto = i.texto.slice(corte);
    let prox = pags[onde + 1], seg = prox?.itens.find((j) => j.segue === i.id && i.id);
    if (!seg) {
      i.id ||= `t${Math.random().toString(36).slice(2)}`;
      prox = branca();
      seg = { ...i, texto: '', x: i.x, y: MARGEM, id: null, segue: i.id };
      prox.itens.push(seg);
      pags.splice(onde + 1, 0, prox);
    }
    i.texto = i.texto.slice(0, corte).replace(/\n$/, '');
    seg.texto = resto + seg.texto;
    if (cursor !== null && cursor >= corte) {
      cursor -= corte; cur = onde + 1; sel = prox.itens.indexOf(seg); foi = true;
    } else cursor = null;
    i = seg;
  }
  if (foi) {
    const t = $('t-texto');
    t.value = item().texto; t.setSelectionRange(cursor, cursor);
    carregarFundo();
  }
  mostrarPaginador();
}

function mudarTexto(campo, valor) {
  const t = item('texto');
  if (!t) return;
  marcar(`${campo}${cur}.${sel}`);
  t[campo] = valor;
  ultimo = { tam: t.tam, cor: t.cor, negrito: t.negrito, italico: t.italico, fonte: t.fonte };
  if (t.corpo) passarPagina(null);
  mostrarItem();
}

function altoDoCampo() {
  const t = $('t-texto');
  t.style.height = 'auto';
  t.style.height = `${limitar(t.scrollHeight + 4, 48, document.body.classList.contains('digitando') ? 100 : 148)}px`;
}

function mostrarItem() {
  const t = item('texto'), im = item('imagem');
  $('novo-texto').hidden = !!t; $('opcoes-texto').hidden = !t;
  $('nova-imagem').hidden = !!im; $('opcoes-imagem').hidden = !im;
  if (t) {
    if ($('t-texto').value !== t.texto) $('t-texto').value = t.texto;
    if (aba === 'texto') altoDoCampo();
    $('t-tam').textContent = t.tam;
    for (const b of todos('[data-liga]')) b.setAttribute('aria-pressed', b.dataset.liga === 'fonte' ? t.fonte === 'serifa' : !!t[b.dataset.liga]);
    for (const b of todos('[data-alinhar]')) b.setAttribute('aria-pressed', t.alinhar === b.dataset.alinhar);
    for (const b of $('cores-texto').children) b.setAttribute('aria-pressed', t.cor === b.dataset.cor);
  }
  redesenhar();
}

function tirarItem() {
  if (!item()) return;
  marcar();
  pagina().itens.splice(sel, 1); sel = null;
  mostrarItem();
}

/* ---------- Imagem ---------- */

async function porImagem(f) {
  const p = pagina();
  if (!f || !p) return;
  let foto;
  try { foto = await imagemSolta(f); } catch (err) { recado(err instanceof Aviso ? err.message : 'Não deu pra abrir essa imagem.'); return; }
  if (p !== pagina()) return;
  const [W, H] = medidas(p), k = Math.min(W * 0.5 / foto.w, H * 0.5 / foto.h);
  marcar();
  p.itens.push({ tipo: 'imagem', foto, giro: 0, x: (W - foto.w * k) / 2, y: (H - foto.h * k) / 2, w: foto.w * k, h: foto.h * k });
  sel = p.itens.length - 1;
  mostrarItem();
}

/* ---------- Caneta ---------- */

function mostrarCaneta() {
  for (const b of todos('[data-caneta]')) b.setAttribute('aria-pressed', b.dataset.caneta === caneta.tipo);
  for (const b of $('cores-caneta').children) b.setAttribute('aria-pressed', b.dataset.cor === caneta.cores[caneta.tipo]);
}

/* ---------- Painéis ---------- */

function mostrarPaginador() {
  $('qual').textContent = `${cur + 1} de ${pags.length}`;
  $('ant').disabled = cur <= 0; $('prox').disabled = cur >= pags.length - 1;
}

function mostrarTudo() {
  cur = limitar(cur, 0, Math.max(0, pags.length - 1));
  if (!pags.length && aba !== 'paginas') { trocarAba('paginas'); return; }
  mostrarHistorico(); mostrarGrade(); mostrarItem(); mostrarPaginador();
  if (aba !== 'paginas') { carregarFundo(); redesenhar(); }
}

function trocarAba(nova) {
  if (nova !== 'paginas' && !pags.length) { recado('Adicione uma página primeiro.'); return; }
  aba = nova; chave = null;
  for (const b of todos('[data-aba]')) b.setAttribute('aria-pressed', b.dataset.aba === nova);
  for (const n of ['paginas', 'texto', 'imagem', 'caneta']) $(`p-${n}`).hidden = n !== nova;
  $('grade').hidden = nova !== 'paginas'; $('vista').hidden = nova === 'paginas';
  if (item() && item().tipo !== nova) sel = null;
  mostrarTudo();
}

const clique = (id, f) => $(id).addEventListener('click', f);
function cores(id, aoTocar) {
  $(id).append(...CORES.map(([nome, cor]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cor'; b.dataset.cor = cor; b.style.background = cor;
    b.setAttribute('aria-label', nome);
    b.addEventListener('click', () => aoTocar(cor));
    return b;
  }));
}
cores('cores-texto', (c) => mudarTexto('cor', c));
cores('cores-caneta', (c) => { caneta.cores[caneta.tipo] = c; mostrarCaneta(); });
mostrarCaneta();

for (const b of todos('[data-abrir]')) b.addEventListener('click', () => $(`arq-${b.dataset.abrir}`).click());
for (const id of ['arq-fotos', 'arq-pdf']) $(id).addEventListener('change', (ev) => { receber(ev.target.files); ev.target.value = ''; });
$('arq-imagem').addEventListener('change', (ev) => { porImagem(ev.target.files[0]); ev.target.value = ''; });
for (const b of todos('[data-aba]')) b.addEventListener('click', () => trocarAba(b.dataset.aba));
clique('escrever', () => { pags = [branca()]; cur = 0; entrar(); trocarAba('texto'); novoTexto(); });
clique('em-branco', () => { marcar(); cur = pags.length ? cur + 1 : 0; pags.splice(cur, 0, branca()); mostrarTudo(); $('grade').children[cur].scrollIntoView({ block: 'nearest' }); });
clique('antes', () => moverPagina(cur, cur - 1));
clique('depois', () => moverPagina(cur, cur + 1));
clique('girar', girarPagina);
clique('copiar', () => { marcar(); const p = pagina(); pags.splice(cur + 1, 0, { ...p, itens: p.itens.map((i) => ({ ...i, id: null, segue: null })) }); cur++; mostrarTudo(); });
clique('apagar', () => { marcar(); pags.splice(cur, 1); sel = null; mostrarTudo(); });
clique('desfazer', () => voltar(passado, futuro));
clique('refazer', () => voltar(futuro, passado));
clique('recado', () => { if (!abrindo) $('recado').hidden = true; });
clique('ant', () => abrirPagina(cur - 1));
clique('prox', () => abrirPagina(cur + 1));
clique('novo-texto', novoTexto);
clique('outro-texto', novoTexto);
$('t-texto').addEventListener('input', (ev) => {
  const t = item('texto');
  if (!t) return;
  marcar(`texto${cur}.${sel}`);
  t.texto = ev.target.value;
  if (t.corpo) passarPagina(ev.target.selectionStart);
  altoDoCampo(); redesenhar();
});
document.addEventListener('selectionchange', () => { if (document.body.classList.contains('digitando')) redesenhar(); });
const passo = (d) => () => {
  const t = item('texto'), n = d > 0 ? TAMANHOS.find((v) => v > t.tam) : TAMANHOS.findLast((v) => v < t.tam);
  if (n) mudarTexto('tam', n);
};
clique('t-menos', passo(-1));
clique('t-mais', passo(1));
for (const b of todos('[data-liga]')) {
  b.addEventListener('click', () => {
    const c = b.dataset.liga, t = item('texto');
    mudarTexto(c, c === 'fonte' ? (t.fonte === 'serifa' ? 'normal' : 'serifa') : !t[c]);
  });
}
for (const b of todos('[data-alinhar]')) b.addEventListener('click', () => mudarTexto('alinhar', b.dataset.alinhar));
for (const b of todos('[data-tirar]')) b.addEventListener('click', tirarItem);
clique('nova-imagem', () => $('arq-imagem').click());
clique('outra-imagem', () => $('arq-imagem').click());
clique('girar-imagem', () => {
  const i = item('imagem'), cx = i.x + i.w / 2, cy = i.y + i.h / 2;
  marcar();
  Object.assign(i, { giro: (i.giro + 1) % 4, w: i.h, h: i.w, x: cx - i.h / 2, y: cy - i.w / 2 });
  redesenhar();
});
for (const b of todos('[data-caneta]')) b.addEventListener('click', () => { caneta.tipo = b.dataset.caneta; mostrarCaneta(); });

addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types.includes('Files')) { ev.preventDefault(); document.body.classList.add('solta'); } });
addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) document.body.classList.remove('solta'); });
addEventListener('drop', (ev) => { ev.preventDefault(); document.body.classList.remove('solta'); if (!$('janela').open) receber(ev.dataTransfer.files); });
addEventListener('beforeunload', (ev) => { if (mexeu) ev.preventDefault(); });
addEventListener('keydown', (ev) => {
  if (!(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test(document.activeElement.tagName) || $('janela').open) return;
  ev.preventDefault();
  if (ev.shiftKey) voltar(futuro, passado); else voltar(passado, futuro);
});
new ResizeObserver(redesenhar).observe($('palco'));

/* ---------- Nome ---------- */

let nomeMudou = false;
/** Nome que qualquer sistema aceita. */
const nomeLimpo = () => $('nome').value.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\.pdf\s*$/i, '').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '') || 'Meu PDF';
function porNome(n) { $('nome').value = $('j-campo').value = n; if (resultado) prepararArquivo(); }
for (const id of ['nome', 'j-campo']) {
  $(id).addEventListener('input', (ev) => { nomeMudou = true; $('nome').value = ev.target.value; if (resultado) prepararArquivo(); });
  $(id).addEventListener('blur', () => porNome(nomeLimpo()));
  $(id).addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
}

/* ---------- Teclado do celular ---------- */

// Alguns navegadores encolhem a página quando o teclado abre, outros põem ele por cima.
// Aqui a tela segue sempre a parte visível, e escrevendo só fica o que importa.
const janelaVisivel = window.visualViewport;
let altura = 0, largura = 0;
function ajustar() {
  const v = janelaVisivel, h = v ? v.height * v.scale : innerHeight;
  if (innerWidth !== largura) { largura = innerWidth; altura = h; }
  altura = Math.max(altura, h);
  const teclado = document.activeElement === $('t-texto') && h < altura - 120 && matchMedia('(max-width: 799px)').matches;
  if (teclado !== document.body.classList.contains('digitando')) {
    document.body.classList.toggle('digitando', teclado);
    altoDoCampo();
  }
  if (!v || v.scale > 1.01) return; // com zoom, não mexe
  document.body.style.height = `${h}px`;
  document.body.style.top = `${v.offsetTop}px`;
  redesenhar();
}
janelaVisivel?.addEventListener('resize', ajustar);
janelaVisivel?.addEventListener('scroll', ajustar);
addEventListener('resize', ajustar);
ajustar();
$('t-texto').addEventListener('blur', () => { document.body.classList.remove('digitando'); altoDoCampo(); redesenhar(); });
clique('fechar-teclado', () => $('t-texto').blur());
// tocar no formato não fecha o teclado
for (const b of todos('#fechar-teclado, .formato button')) b.addEventListener('pointerdown', (ev) => ev.preventDefault());

const LETRAS = ['Arimo', 'Tinos'].flatMap((f) => ['400', '700', 'italic 400', 'italic 700'].map((p) => `${p} 20px ${f}`));
const letras = Promise.allSettled(LETRAS.map((f) => document.fonts.load(f))).then(() => { esquecerLarguras(); redesenhar(); });

/* ---------- Pronto ---------- */

let resultado = null, controle = null;

function prepararArquivo() {
  const nome = `${nomeLimpo()}.pdf`;
  resultado.arquivo = new File([resultado.blob], nome, { type: 'application/pdf' });
  $('j-salvar').href = resultado.url; $('j-salvar').download = nome;
}

function janela(titulo, texto, { barra = false, pronto = false, fechar }) {
  $('j-titulo').textContent = titulo; $('j-texto').textContent = texto;
  $('j-barra').hidden = !barra; $('j-barra').value = 0;
  $('j-nome').hidden = $('j-salvar').hidden = !pronto;
  $('j-compartilhar').hidden = !(pronto && navigator.canShare?.({ files: [resultado.arquivo] }));
  $('j-fechar').textContent = fechar;
  if (!$('janela').open) $('janela').showModal();
}

const tamanho = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1).replace('.', ',')} MB`);

clique('finalizar', async () => {
  if (controle || !pags.length) return;
  if (resultado) { URL.revokeObjectURL(resultado.url); resultado = null; }
  controle = new AbortController();
  const { signal: sinal } = controle;
  janela('Montando o PDF…', '', { barra: true, fechar: 'Cancelar' });
  try {
    await letras;
    const blob = await gerarPdf(pags, { sinal, progresso: (v) => { $('j-barra').value = v; } });
    resultado = { blob, url: URL.createObjectURL(blob) };
    porNome(nomeLimpo());
    janela('Pronto', `${pags.length} ${pags.length === 1 ? 'página' : 'páginas'}, ${tamanho(blob.size)}`, { pronto: true, fechar: 'Continuar' });
    $('j-salvar').focus();
  } catch (err) {
    if (err instanceof Cancelado || sinal.aborted) $('janela').close();
    else {
      console.error(err);
      janela('Não deu pra montar', 'Feche outros apps ou tente com menos páginas.', { fechar: 'Fechar' });
    }
  } finally { controle = null; }
});
clique('j-salvar', () => { mexeu = false; $('j-texto').textContent = 'Salvando. Depois procure em Downloads.'; });
clique('j-compartilhar', () => { navigator.share({ files: [resultado.arquivo] }).then(() => { mexeu = false; }, () => {}); });
clique('j-fechar', () => { if (controle) controle.abort(); else $('janela').close(); });
$('janela').addEventListener('cancel', (ev) => { if (controle) { ev.preventDefault(); controle.abort(); } });

mostrarHistorico();
