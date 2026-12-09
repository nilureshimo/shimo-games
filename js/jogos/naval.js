// Batalha Naval no app.
//   arrumar: arraste os navios (toque e segure), toque num navio pra escolher e em
//            "Girar" pra virar, ou "Aleatório". Depois "Pronto".
//   batalha: o mar grande é o do adversário (toque pra atirar); o menor é a sua frota.
import { mudouJogada, jaDesenhado } from './index.js';
import { tocar } from '../sons.js';
import { esc, I, aviso } from '../ui.js';

const N = 10;
const FROTA = [
  { id: 'porta', nome: 'Porta-aviões', tam: 5 },
  { id: 'encou', nome: 'Encouraçado', tam: 4 },
  { id: 'cruza', nome: 'Cruzador', tam: 3 },
  { id: 'subma', nome: 'Submarino', tam: 3 },
  { id: 'destr', nome: 'Destróier', tam: 2 },
];
const NOME = Object.fromEntries(FROTA.map((n) => [n.id, n.nome]));
const NADA = 0; const AGUA = 1; const ACERTO = 2; const AFUNDOU = 3;

const X = '<svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const navioSvg = (cheio) => `<svg viewBox="0 0 30 30" fill="none"><path d="M4 17h22l-3.5 6.5h-15z" ${cheio ? 'fill="#fff"' : 'stroke="#fff" stroke-width="1.6"'} stroke-linejoin="round"/>
  <path d="M10 17v-5h8l2 5M14 12V7" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

// ───────── geometria ─────────

const deitado = (n) => n.casas.length < 2 || n.casas[1] - n.casas[0] === 1;
const lc = (i) => [Math.floor(i / N), i % N];
function casasDe(ancora, tam, horiz) {
  const [l, c] = lc(ancora);
  if (horiz ? c + tam > N : l + tam > N) return null;
  return Array.from({ length: tam }, (_, k) => (horiz ? ancora + k : ancora + k * N));
}
/** Coloca dentro do mar (empurra pra caber). */
function encaixar(ancora, tam, horiz) {
  let [l, c] = lc(ancora);
  if (horiz) c = Math.min(c, N - tam); else l = Math.min(l, N - tam);
  return casasDe(l * N + c, tam, horiz);
}
function aleatoria() {
  for (;;) {
    const usadas = new Set();
    const frota = [];
    for (const t of FROTA) {
      for (let k = 0; k < 300; k++) {
        const horiz = Math.random() < 0.5;
        const casas = casasDe(Math.floor(Math.random() * N * N), t.tam, horiz);
        if (!casas || casas.some((i) => usadas.has(i))) continue;
        casas.forEach((i) => usadas.add(i));
        frota.push({ id: t.id, tam: t.tam, casas });
        break;
      }
    }
    if (frota.length === FROTA.length) return frota;
  }
}
const sobrepostos = (frota) => {
  const conta = new Map();
  for (const n of frota) for (const i of n.casas) conta.set(i, (conta.get(i) || 0) + 1);
  return new Set(frota.filter((n) => n.casas.some((i) => conta.get(i) > 1)).map((n) => n.id));
};
const area = (n) => {
  const [l, c] = lc(n.casas[0]);
  const h = deitado(n);
  return `grid-row:${l + 1}/span ${h ? 1 : n.casas.length};grid-column:${c + 1}/span ${h ? n.casas.length : 1}`;
};
const pos = (i) => { const [l, c] = lc(i); return `grid-row:${l + 1};grid-column:${c + 1}`; };


// ───────── desenho dos navios (vistos de cima) ─────────
// Desenhados deitados, com 20 unidades por casa; em pé, o mesmo desenho girado.
// casco = contorno branco com leve preenchimento; detalhes (torres, ponte, pista) por cima.

/** Casco visto de cima: popa reta arredondada (esquerda), proa pontuda (direita). w = meia largura. */
const casco = (L, w, proa = 12) => `<path class="casco" d="M2 ${10 - w + 1.6}Q2 ${10 - w} 3.6 ${10 - w}H${L - proa}Q${L - 3} ${10 - w * 0.7} ${L - 0.6} 10Q${L - 3} ${10 + w * 0.7} ${L - proa} ${10 + w}H3.6Q2 ${10 + w} 2 ${10 + w - 1.6}Z"/>`;

/** Torre de canhão: base redonda + 2 canos. lado 1 = aponta pra proa, -1 = pra popa. */
const torre = (x, r = 3.2, cano = 6, lado = 1) => {
  const a = x + lado * (r - 0.6);
  const b = a + lado * cano;
  return `<path class="cano" d="M${a} 8.9L${b} 8.9M${a} 11.1L${b} 11.1"/><circle class="det" cx="${x}" cy="10" r="${r}"/><circle class="vazio" cx="${x}" cy="10" r="${r * 0.32}"/>`;
};

/** Ponte de comando em camadas, com chaminé. */
const ponte = (x, larg, alt) => `<rect class="det" x="${x}" y="${10 - alt / 2}" width="${larg}" height="${alt}" rx="1.4"/>
  <rect class="vazio" x="${x + larg * 0.55}" y="${10 - alt * 0.22}" width="${larg * 0.22}" height="${alt * 0.44}" rx=".6"/>
  <circle class="vazio" cx="${x + larg * 0.25}" cy="10" r="${alt * 0.17}"/>`;

/** Aviãozinho visto de cima (porta-aviões). */
const aviao = (x, y) => `<path class="det" d="M${x} ${y}l4.2 0l1.2 -0.5l0.6 0.5l-0.6 0.5l-1.2 -0.5M${x + 2.2} ${y}l-0.8 -2.6h0.9l1.6 2.6l-1.6 2.6h-0.9z"/>`;

const TIPOS = {
  porta(L) {
    return `${casco(L, 7.6, 16)}
      <path class="pista" d="M5 10H${L - 18}"/>
      <path class="linha-pista" d="M4 5.6H${L * 0.56}M4 14.4H${L - 20}"/>
      ${aviao(8, 6.6)}${aviao(20, 13.4)}${aviao(33, 6.6)}
      <rect class="det" x="${L * 0.6}" y="2.6" width="13" height="5.4" rx="1.2"/>
      <circle class="vazio" cx="${L * 0.6 + 4}" cy="5.3" r="1.1"/>
      <rect class="vazio" x="${L * 0.6 + 7.5}" y="4.3" width="3" height="2" rx=".5"/>`;
  },
  encou(L) {
    return `${casco(L, 6.8, 14)}
      ${torre(10, 3.3, 6, -1)}${torre(19, 3.1, 6, -1)}
      ${ponte(L * 0.42, 15, 7.6)}
      ${torre(L - 21, 3.3, 7, 1)}`;
  },
  cruza(L) {
    return `${casco(L, 6, 12)}
      ${torre(9, 2.9, 5, -1)}
      ${ponte(L * 0.36, 13, 6.6)}
      ${torre(L - 17, 2.9, 5.5, 1)}`;
  },
  subma(L) {
    const w = 5;
    return `<path class="casco" d="M5 10C5 ${10 - w} 9 ${10 - w} 13 ${10 - w}H${L - 12}C${L - 4} ${10 - w} ${L - 0.8} ${10 - w * 0.6} ${L - 0.8} 10C${L - 0.8} ${10 + w * 0.6} ${L - 4} ${10 + w} ${L - 12} ${10 + w}H13C9 ${10 + w} 5 ${10 + w} 5 10Z"/>
      <path class="det" d="M0.8 6.2L5.4 8.6V11.4L0.8 13.8Z"/>
      <rect class="det" x="${L * 0.52}" y="6.6" width="11" height="6.8" rx="3.4"/>
      <path class="cano" d="M${L * 0.52 + 2} 4.6V15.4"/>
      <path class="linha-pista" d="M10 10H${L * 0.52 - 3}M${L * 0.52 + 14} 10H${L - 9}"/>`;
  },
  destr(L) {
    return `${casco(L, 5.4, 11)}
      ${ponte(6, 11, 6)}
      ${torre(L - 15, 2.7, 4.5, 1)}`;
  },
};

/** SVG do navio pra pôr dentro do .navio (ocupa a área toda). */
function desenhoNavio(n) {
  const L = n.casas.length * 20;
  const corpo = (TIPOS[n.id] || TIPOS.cruza)(L);
  return deitado(n)
    ? `<svg viewBox="0 0 ${L} 20" preserveAspectRatio="xMidYMid meet" class="navio-svg">${corpo}</svg>`
    : `<svg viewBox="0 0 20 ${L}" preserveAspectRatio="xMidYMid meet" class="navio-svg"><g transform="translate(20 0) rotate(90)">${corpo}</g></svg>`;
}

// ───────── desenho dos mares ─────────

/** Mar onde se atira (o do outro): tiros e navios dele que já afundaram. */
function marAlvo(tiros, afundados, { ativo, novo }) {
  let h = `<div class="mar ${ativo ? 'alvo-ativo' : ''}" data-mar="alvo"><div class="agua-anim"></div>`;
  for (let i = 0; i < N * N; i++) {
    const t = tiros[i];
    const cls = t === NADA ? 'livre' : t === AGUA ? 'agua' : t === ACERTO ? 'fogo' : 'fogo afundou';
    const dentro = t === AGUA ? '<i></i>' : t >= ACERTO ? X : '';
    h += `<button class="casa ${cls} ${novo === i ? 'novo' : ''}" data-i="${i}" style="${pos(i)}" aria-label="${'ABCDEFGHIJ'[Math.floor(i / N)]}${(i % N) + 1}">${dentro}</button>`;
  }
  // navios que dá pra ver: os afundados (e, no fim da partida, os que sobraram)
  for (const n of afundados) {
    const foi = n.casas.every((i) => tiros[i] >= ACERTO);
    h += `<div class="navio ${foi ? 'afundado' : 'revelado'} ${(novo !== null && n.casas.includes(novo)) || !foi ? 'entra' : ''}" style="${area(n)}">${desenhoNavio(n)}</div>`;
  }
  return `${h}</div>`;
}

/** Mar da própria frota: navios e os tiros que o outro deu. */
function marFrota(frota, tirosNele, { novo, arrumar = false, sel = null, ruins = new Set() } = {}) {
  let h = `<div class="mar ${arrumar ? 'arrumar' : ''}" data-mar="frota"><div class="agua-anim"></div>`;
  for (let i = 0; i < N * N; i++) h += `<div class="casa" data-i="${i}" style="${pos(i)}"></div>`;
  for (const n of frota || []) {
    const foi = tirosNele && n.casas.every((i) => tirosNele[i] >= ACERTO);
    h += `<div class="navio ${foi ? 'afundado' : ''} ${sel === n.id ? 'sel' : ''} ${ruins.has(n.id) ? 'ruim' : ''}" data-id="${n.id}" style="${area(n)}">${desenhoNavio(n)}</div>`;
  }
  if (tirosNele) {
    const temNavio = new Set((frota || []).flatMap((n) => n.casas));
    for (let i = 0; i < N * N; i++) {
      const t = tirosNele[i];
      if (t === NADA) continue;
      const cls = `fogo-sobre ${temNavio.has(i) ? '' : 'fora'} ${novo === i ? 'novo' : ''}`;
      h += `<div class="${cls}" style="${pos(i)}">${t === AGUA ? '<i></i>' : X}</div>`;
    }
  }
  return `${h}</div>`;
}

function listaFrota(afundados, rotulo) {
  return `<div><div class="rotulo-mar">${esc(rotulo)}</div><div class="frota-lista">${FROTA.map((n) => `
    <div class="${afundados.includes(n.id) ? 'foi' : ''}"><span>${n.nome}</span><span class="blocos">${'<i></i>'.repeat(n.tam)}</span></div>`).join('')}</div></div>`;
}

// ───────── arrumação (estado local, por tabuleiro) ─────────

const arrumacao = new WeakMap(); // el → { frota, sel }
const arrastando = new WeakSet();

function telaArrumar(el, sala, jogar, redesenhar) {
  let st = arrumacao.get(el);
  if (!st) { st = { frota: aleatoria(), sel: null }; arrumacao.set(el, st); }
  const ruins = sobrepostos(st.frota);
  el.innerHTML = `<div class="naval">
    <div class="rotulo-mar">Sua frota <span>${ruins.size ? 'tem navio em cima de outro' : 'arraste os navios'}</span></div>
    ${marFrota(st.frota, null, { arrumar: true, sel: st.sel, ruins })}
    <div class="arrumar-acoes">
      <button class="btn" data-a="aleatorio">${I.dado} Aleatório</button>
      <button class="btn" data-a="girar" ${st.sel ? '' : 'disabled'}>${I.girar} Girar</button>
    </div>
    <button class="btn solido cheio" data-a="pronto" ${ruins.size ? 'disabled' : ''}>${I.check} Pronto</button>
    <p class="dica-naval">Toque num navio pra escolher · toque de novo pra girar</p>
  </div>`;
  const mar = el.querySelector('.mar');

  el.querySelector('[data-a=aleatorio]').onclick = () => { st.frota = aleatoria(); st.sel = null; redesenhar(); };
  el.querySelector('[data-a=girar]').onclick = () => { girar(st, st.sel); redesenhar(); };
  el.querySelector('[data-a=pronto]').onclick = () => jogar({ navios: st.frota.map(({ id, casas }) => ({ id, casas })) });

  // arrastar e tocar (dedo ou mouse)
  const casaNo = (x, y) => {
    const r = mar.getBoundingClientRect();
    const c = Math.floor(((x - r.left) / r.width) * N);
    const l = Math.floor(((y - r.top) / r.height) * N);
    if (c < 0 || c >= N || l < 0 || l >= N) return null;
    return l * N + c;
  };
  let pega = null; // { navio, k, x0, y0, moveu, el }
  mar.addEventListener('pointerdown', (e) => {
    const alvo = e.target.closest('.navio');
    const i = casaNo(e.clientX, e.clientY);
    if (!alvo) {
      // toque na água com um navio escolhido: leva ele pra lá
      if (st.sel && i !== null) {
        const n = st.frota.find((x) => x.id === st.sel);
        n.casas = encaixar(i, n.tam, deitado(n));
        redesenhar();
      }
      return;
    }
    const navio = st.frota.find((x) => x.id === alvo.dataset.id);
    pega = { navio, k: Math.max(0, navio.casas.indexOf(i)), x0: e.clientX, y0: e.clientY, moveu: false, el: alvo };
    alvo.setPointerCapture(e.pointerId);
    arrastando.add(el);
  });
  mar.addEventListener('pointermove', (e) => {
    if (!pega) return;
    if (!pega.moveu && Math.hypot(e.clientX - pega.x0, e.clientY - pega.y0) < 8) return;
    pega.moveu = true;
    pega.el.classList.add('arrastando', 'sel');
    const i = casaNo(e.clientX, e.clientY);
    if (i === null) return;
    const h = deitado(pega.navio);
    const [l, c] = lc(i);
    const ancora = h ? l * N + Math.max(0, c - pega.k) : Math.max(0, l - pega.k) * N + c;
    const casas = encaixar(ancora, pega.navio.tam, h);
    if (casas) { pega.navio.casas = casas; pega.el.setAttribute('style', area(pega.navio)); }
  });
  const soltar = () => {
    if (!pega) return;
    const { navio, moveu } = pega;
    pega = null;
    arrastando.delete(el);
    if (!moveu) {
      if (st.sel === navio.id) girar(st, navio.id); else st.sel = navio.id;
    } else st.sel = navio.id;
    if (navigator.vibrate) navigator.vibrate(6);
    tocar('peca');
    redesenhar();
  };
  mar.addEventListener('pointerup', soltar);
  mar.addEventListener('pointercancel', soltar);
}

function girar(st, id) {
  const n = st.frota.find((x) => x.id === id);
  if (!n) return;
  n.casas = encaixar(n.casas[0], n.tam, !deitado(n));
}

// ───────── jogo ─────────

export default {
  pecas: [navioSvg(true), navioSvg(false)],
  mini: `<svg viewBox="0 0 64 64" fill="none">
    <rect x="6" y="6" width="52" height="52" rx="10" stroke="#fff" stroke-opacity=".28"/>
    <path d="M6 19h52M6 32h52M6 45h52M19 6v52M32 6v52M45 6v52" stroke="#fff" stroke-opacity=".1"/>
    <rect x="11" y="23" width="30" height="8" rx="4" stroke="#fff" stroke-width="1.8" fill="#fff" fill-opacity=".12"/>
    <rect x="24" y="36" width="8" height="18" rx="4" stroke="#fff" stroke-width="1.8" transform="rotate(-90 28 45)" fill="#fff" fill-opacity=".12"/>
    <path d="M44 38l8 8M52 38l-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="48" cy="20" r="2" fill="#fff" fill-opacity=".55"/></svg>`,

  /** Texto do meio da sala enquanto arrumam a frota. */
  situacao(s, nome) {
    const g = s.g;
    if (!g || s.estado !== 'jogando') return null;
    const eu = s.voce.lugar;
    if (g.fase === 'posicionar') {
      if (eu === null) return ['Escondendo os navios...', ''];
      if (!g.prontos[eu]) return ['Arrume sua frota', 'sua'];
      return [s.jogadores[1 - eu]?.bot ? 'Shimo está escondendo a frota...' : `Esperando ${nome(1 - eu)} arrumar a frota`, ''];
    }
    return null;
  },
  /** O que aconteceu no último tiro (aparece antes de "Sua vez"). */
  prefixo(s, nome) {
    const u = s.g?.ultima;
    if (!u || s.estado !== 'jogando') return '';
    const quem = nome(u.l);
    if (u.res === 'agua') return `${quem === 'você' ? 'Água' : `${quem}: água`} · `;
    if (u.res === 'acerto') return `${quem === 'você' ? 'Acertou!' : `${quem} acertou`} · `;
    return `${quem === 'você' ? 'Afundou!' : `${quem} afundou`} · `;
  },

  desenhar(el, sala, minhaVez, jogar) {
    const g = sala.g;
    if (!g) { el.innerHTML = '<div class="mar"></div>'; return; }
    if (arrastando.has(el)) return; // não atrapalha quem está arrastando
    const eu = sala.voce.lugar;
    const st = arrumacao.get(el);
    if (jaDesenhado(el, JSON.stringify([sala.id, sala.estado, g.fase, g.prontos, g.disparos, minhaVez, eu, st?.sel, st?.frota.map((n) => n.casas[0] * 2 + Number(deitado(n)))]))) return;
    const redesenhar = () => this.desenhar(el, sala, minhaVez, jogar);
    el.classList.toggle('minha-vez', minhaVez);

    if (g.fase === 'posicionar') {
      el.dataset.chave = '';
      if (eu !== null && !g.prontos[eu]) return telaArrumar(el, sala, jogar, redesenhar);
      const minha = eu !== null ? g.navios[eu] : null;
      el.innerHTML = `<div class="naval">
        <div class="rotulo-mar">${eu !== null ? 'Sua frota' : 'Mar'} <span>${eu !== null ? 'pronta' : ''}</span></div>
        ${marFrota(minha || [], null)}
        <p class="dica-naval">${eu !== null ? 'Sua frota está escondida. Quando o outro terminar, a batalha começa.' : 'Os navios aparecem quando afundam.'}</p></div>`;
      return;
    }

    const novoTiro = mudouJogada(el, `${sala.id}:${g.disparos.join('-')}`) && g.ultima ? g.ultima : null;
    const nome = (l) => (sala.jogadores[l]?.id === undefined ? '—' : esc(sala.jogadores[l].nome));

    if (eu === null) {
      // quem assiste vê os dois mares, sem os navios escondidos
      el.innerHTML = `<div class="naval"><div class="mares">${[0, 1].map((l) => `<div>
        <div class="rotulo-mar">Mar de ${nome(l)} <span>${g.afundados[l].length}/5 afundados</span></div>
        ${marAlvo(g.tiros[1 - l], g.navios[l] || [], { ativo: false, novo: novoTiro && novoTiro.l === 1 - l ? novoTiro.i : null })}</div>`).join('')}</div></div>`;
      return;
    }

    const outro = 1 - eu;
    const meuTiro = novoTiro && novoTiro.l === eu ? novoTiro.i : null;
    const tiroDele = novoTiro && novoTiro.l === outro ? novoTiro.i : null;
    el.innerHTML = `<div class="naval"><div class="mares">
      <div><div class="rotulo-mar">Mar de ${nome(outro)} <span>${g.afundados[outro].length}/5 afundados</span></div>
        ${marAlvo(g.tiros[eu], g.navios[outro] || [], { ativo: minhaVez, novo: meuTiro })}</div>
      <div class="menor">
        <div><div class="rotulo-mar">Sua frota</div>${marFrota(g.navios[eu], g.tiros[outro], { novo: tiroDele })}</div>
        <div>${listaFrota(g.afundados[outro], 'Frota inimiga')}
          <div class="naval-stats"><div><b>${g.disparos[eu]}</b>tiros</div><div><b>${g.disparos[eu] ? Math.round((g.acertos[eu] / g.disparos[eu]) * 100) : 0}%</b>acerto</div></div></div>
      </div></div></div>`;

    // efeitos do último tiro
    if (novoTiro) {
      tocar(novoTiro.res, { jogada: true });
      if (novoTiro.l === outro && novoTiro.res !== 'agua') {
        el.querySelector('[data-mar=frota]')?.classList.add('treme');
        if (navigator.vibrate) navigator.vibrate(novoTiro.res === 'afundou' ? [30, 40, 60] : 25);
      }
      if (novoTiro.res === 'afundou') {
        const quem = novoTiro.l === eu ? 'Você afundou' : `${sala.jogadores[outro]?.nome || 'O outro'} afundou seu`;
        aviso(`${quem} ${novoTiro.l === eu ? 'o ' : ''}${NOME[novoTiro.navio]}!`);
      }
    }

    if (minhaVez) {
      el.querySelectorAll('[data-mar=alvo] .casa.livre').forEach((b) => {
        b.onclick = () => {
          b.classList.add('mira');
          el.querySelector('[data-mar=alvo]').classList.remove('alvo-ativo'); // um tiro só
          jogar({ i: Number(b.dataset.i) });
        };
      });
    }
  },
};
