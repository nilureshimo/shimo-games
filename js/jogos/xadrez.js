// Xadrez no app: peças desenhadas aqui (não dependem de emoji/fonte do celular),
// tabuleiro virado pro lado de quem joga de pretas, lances possíveis marcados,
// peças deslizam e as capturadas somem.
import { mudouJogada, deslizar, fantasma, jaDesenhado, ligarArraste, foiArrastado } from './index.js';
import { tocar } from '../sons.js';
import { opcoes } from '../ui.js';

const FORMAS = {
  p: '<circle cx="22.5" cy="13.5" r="5.2"/><path d="M16 31.5c0-6.5 2.8-9.6 6.5-11.4 3.7 1.8 6.5 4.9 6.5 11.4z"/><path d="M12 36.5c0-2.6 1.6-4.4 4-4.4h13c2.4 0 4 1.8 4 4.4z"/>',
  r: '<path d="M12.5 8.5h4.6v3.6h3.1V8.5h4.6v3.6h3.1V8.5h4.6v7.2l-3.4 2.6v11.2l3.4 2.2v4.8h-20v-4.8l3.4-2.2V18.3l-3.4-2.6z"/>',
  n: '<path d="M13.5 36.5v-4.3c0-5.2 4.2-7.6 7.3-11.8-3.6 1.7-6.7 2.7-9.3 1.6-2.2-1-1.6-4.2.6-6.8l7.6-6.6.4-3.6 2.7 3.1c6.2 1.2 10.2 6.8 10.2 15v13.4z"/><circle cx="19.8" cy="13.2" r="1.35" class="olho"/>',
  b: '<circle cx="22.5" cy="7.6" r="2.9"/><path d="M22.5 11.2c-5.6 4-7.7 8.7-7.7 12.8 0 3.3 2.1 5.5 3.4 6.7h8.6c1.3-1.2 3.4-3.4 3.4-6.7 0-4.1-2.1-8.8-7.7-12.8z"/><path d="M19.9 23.1l5.3-5.3" class="risco"/><path d="M12 36.5c0-2.6 1.6-4.4 4-4.4h13c2.4 0 4 1.8 4 4.4z"/>',
  q: '<path d="M10.2 14.3l4.1 14.4h16.4l4.1-14.4-6.7 7.1-5.6-12.2-5.6 12.2z"/><circle cx="10.2" cy="12.6" r="2.4"/><circle cx="34.8" cy="12.6" r="2.4"/><circle cx="22.5" cy="7.4" r="2.4"/><path d="M13 29.8h19l1.2 3H11.8z"/><path d="M11.5 36.5c0-1.7 1-2.9 2.7-2.9h16.6c1.7 0 2.7 1.2 2.7 2.9z"/>',
  k: '<path d="M21 3.5h3v4h4v3h-4v4h-3v-4h-4v-3h4z"/><path d="M13.6 30.5c-2.7-6.8.9-13.5 8.9-15.6 8 2.1 11.6 8.8 8.9 15.6z"/><path d="M12 36.5c0-2.6 1.6-4.4 4-4.4h13c2.4 0 4 1.8 4 4.4z"/>',
};

/** SVG de uma peça: 'wq' = dama branca. */
export function peca(cod) {
  const branca = cod[0] === 'w';
  return `<svg viewBox="0 0 45 45" class="xp ${branca ? 'xb' : 'xn'}">${FORMAS[cod[1]]}</svg>`;
}

const VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const selecao = new WeakMap(); // tabuleiro → casa selecionada
const anterior = new WeakMap(); // tabuleiro → posição desenhada antes (pra animar)

/** Descobre quem andou de onde pra onde comparando duas posições (pega roque e en passant). */
function movimentos(antes, depois, ultima) {
  const lista = [];
  if (!antes || !ultima) return { lista, capturas: [] };
  lista.push([ultima.de, ultima.para]);
  // roque: a torre também andou
  const saiu = antes.map((p, i) => (p && depois[i] !== p ? i : -1)).filter((i) => i >= 0 && i !== ultima.de);
  const chegou = depois.map((p, i) => (p && antes[i] !== p ? i : -1)).filter((i) => i >= 0 && i !== ultima.para);
  for (const s of saiu) {
    const c = chegou.find((x) => depois[x] === antes[s]);
    if (c !== undefined) lista.push([s, c]);
  }
  // capturadas: o que tinha no destino, ou o peão do en passant
  const capturas = [];
  if (antes[ultima.para] && antes[ultima.para][0] !== antes[ultima.de]?.[0]) capturas.push([ultima.para, antes[ultima.para]]);
  for (const s of saiu) if (!lista.some(([a]) => a === s) && antes[s][0] !== antes[ultima.de]?.[0]) capturas.push([s, antes[s]]);
  return { lista, capturas };
}

export default {
  pecas: [peca('wk'), peca('bk')],
  /** No xadrez, a peça do placar depende de quem ficou com as brancas. */
  pecaDoLugar: (sala, lugar) => peca(`${sala.g?.corDe?.[lugar] || (lugar === 0 ? 'w' : 'b')}k`),
  mini: `<svg viewBox="0 0 64 64" fill="none">
    <rect x="6" y="6" width="52" height="52" rx="10" stroke="#fff" stroke-opacity=".28"/>
    <path d="M6 32h52M32 6v52" stroke="#fff" stroke-opacity=".14"/>
    <g transform="translate(10.5 9) scale(.96)" fill="#fff" stroke="#000" stroke-width="1.3" stroke-linejoin="round">${FORMAS.n.replace('class="olho"', 'fill="#000" stroke="none"')}</g></svg>`,
  desenhar(el, sala, minhaVez, jogar) {
    const g = sala.g;
    if (!g) { el.innerHTML = '<div class="xadrez"></div>'; return; }
    if (jaDesenhado(el, `${sala.id}:${g.lances}:${minhaVez}:${selecao.get(el)}:${sala.voce.lugar}`)) return;
    const minhaCor = sala.voce.lugar !== null ? g.corDe[sala.voce.lugar] : 'w';
    const virar = minhaCor === 'b';
    const anima = mudouJogada(el, `${sala.id}:${g.lances}`);
    if (anima) selecao.delete(el);
    const sel = selecao.get(el);
    const destinos = new Set(sel !== undefined ? g.legais[sel] || [] : []);
    const ordem = [...Array(64).keys()];
    if (virar) ordem.reverse();

    // material capturado (mostra quem está na frente)
    const pontos = (lista) => lista.reduce((t, p) => t + (VALOR[p] || 0), 0);
    const perdeuW = g.capturadas.w; const perdeuB = g.capturadas.b;
    const saldo = pontos(perdeuB) - pontos(perdeuW); // >0: brancas na frente
    const faixa = (cor) => {
      const comidas = cor === 'w' ? perdeuB : perdeuW; // peças que essa cor comeu
      const s = cor === 'w' ? saldo : -saldo;
      return `<div class="capturas">${comidas.slice().sort((a, b) => VALOR[b] - VALOR[a]).map((p) => peca(`${cor === 'w' ? 'b' : 'w'}${p}`)).join('')}${s > 0 ? `<span>+${s}</span>` : ''}</div>`;
    };

    let html = faixa(virar ? 'w' : 'b');
    html += `<div class="xadrez ${minhaVez ? 'minha' : ''}">`;
    for (const i of ordem) {
      const l = Math.floor(i / 8); const c = i % 8;
      const escura = (l + c) % 2 === 1;
      const cls = [
        escura ? 'esc' : 'cla',
        sel === i ? 'sel' : '',
        g.ultima && (g.ultima.de === i || g.ultima.para === i) ? 'ult' : '',
        g.xeque === i ? 'xeque' : '',
      ].join(' ');
      const marca = destinos.has(i) ? (g.tab[i] ? '<span class="alvo cap"></span>' : '<span class="alvo"></span>') : '';
      // coordenadas na borda (a-h / 1-8), do jeito de quem olha
      const coordL = (virar ? c === 7 : c === 0) ? `<i class="cl">${8 - l}</i>` : '';
      const coordC = (virar ? l === 0 : l === 7) ? `<i class="cc">${'abcdefgh'[c]}</i>` : '';
      html += `<button data-i="${i}" class="${cls}" aria-label="${'abcdefgh'[c]}${8 - l}">${coordL}${coordC}${g.tab[i] ? `<span class="peca-el">${peca(g.tab[i])}</span>` : ''}${marca}</button>`;
    }
    html += `</div>${faixa(virar ? 'b' : 'w')}`;
    el.innerHTML = html;
    el.classList.toggle('minha-vez', minhaVez);

    // anima o lance que acabou de chegar
    const grade = el.querySelector('.xadrez');
    if (anima) {
      const { lista, capturas } = movimentos(anterior.get(el), g.tab, g.ultima);
      for (const [i, cod] of capturas) fantasma(grade, i, peca(cod), 120);
      const arrastou = g.ultima && foiArrastado(el, g.ultima.de, g.ultima.para);
      for (const [de, para] of lista) if (!(arrastou && de === g.ultima.de)) deslizar(grade, [de, para], { duracao: 280 });
      if (navigator.vibrate && capturas.length && !minhaVez) navigator.vibrate(12);
      if (lista.length) {
        tocar(capturas.length ? 'captura' : 'peca', { jogada: true });
        if (g.xeque !== null && g.xeque !== undefined && g.xeque >= 0) setTimeout(() => tocar('xeque', { jogada: true }), 160);
      }
    }
    anterior.set(el, g.tab.slice());

    const redesenhar = () => { el.dataset.desenho = ''; this.desenhar(el, sala, minhaVez, jogar); };
    const fazer = (de, para) => {
      const p = g.tab[de];
      const promove = p[1] === 'p' && (Math.floor(para / 8) === 0 || Math.floor(para / 8) === 7);
      selecao.delete(el);
      if (!promove) return jogar({ de, para });
      redesenhar(); // a peça volta pro lugar enquanto escolhe
      const cor = p[0];
      return opcoes('Promover para', [['q', 'Dama'], ['r', 'Torre'], ['b', 'Bispo'], ['n', 'Cavalo']].map(([k, nome]) => ({
        icone: `<span style="width:30px;height:30px;display:block">${peca(cor + k)}</span>`,
        texto: nome,
        acao: () => jogar({ de, para, promo: k }),
      })));
    };
    ligarArraste(el, {
      podePegar: (i) => minhaVez && Boolean(g.legais[i]?.length),
      selecionar: (i) => { if (selecao.get(el) !== i) { selecao.set(el, i); redesenhar(); } },
      ehDestino: (i) => { const s = selecao.get(el); return minhaVez && s !== undefined && (g.legais[s] || []).includes(i); },
      mover: (de, para) => fazer(de, para),
      toque: (i) => {
        if (!minhaVez) return;
        const s = selecao.get(el);
        if (s !== undefined && (g.legais[s] || []).includes(i)) return fazer(s, i);
        if (g.legais[i]) selecao.set(el, i); else selecao.delete(el);
        redesenhar();
      },
    });
  },
};
