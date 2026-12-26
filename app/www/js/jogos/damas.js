// Damas no app: toque na peça (as que podem jogar ficam marcadas) e depois no destino.
// Com captura obrigatória, só aparecem as peças que podem capturar.
// A peça percorre o caminho todo (saltos múltiplos) e as capturadas somem uma a uma.
import { mudouJogada, deslizar, fantasma, jaDesenhado, ligarArraste, foiArrastado } from './index.js';
import { tocar } from '../sons.js';

const COROA = '<path d="M7.6 14.6l-1-6 3.2 2.6L12 7l2.2 4.2 3.2-2.6-1 6z"/>';
export const disco = (lugar, dama = false) => `<svg viewBox="0 0 24 24" class="dm">
  <circle cx="12" cy="12.6" r="9.6" class="d${lugar}" opacity=".35"/>
  <circle cx="12" cy="11.6" r="9.6" class="d${lugar}"/>
  ${dama ? `<g class="coroa${lugar}">${COROA}</g>` : `<circle cx="12" cy="11.6" r="6.2" class="anel${lugar}"/><circle cx="12" cy="11.6" r="3.4" class="anel${lugar}"/>`}</svg>`;
const selecao = new WeakMap();
const anterior = new WeakMap();

export default {
  pecas: [disco(0), disco(1)],
  mini: `<svg viewBox="0 0 64 64" fill="none">
    <rect x="6" y="6" width="52" height="52" rx="10" stroke="#fff" stroke-opacity=".28"/>
    <path d="M6 19h52M6 32h52M6 45h52M19 6v52M32 6v52M45 6v52" stroke="#fff" stroke-opacity=".1"/>
    <circle cx="25.5" cy="38.5" r="11" fill="#fff"/><circle cx="25.5" cy="38.5" r="6.5" stroke="#000" stroke-opacity=".3"/>
    <circle cx="39" cy="25" r="11" fill="#000" stroke="#fff" stroke-width="1.6"/><path d="M33.8 27.5l-.9-5.2 2.8 2.2L39 20.6l3.3 3.9 2.8-2.2-.9 5.2z" fill="#fff"/></svg>`,
  desenhar(el, sala, minhaVez, jogar) {
    const g = sala.g;
    if (!g) { el.innerHTML = '<div class="damas"></div>'; return; }
    if (jaDesenhado(el, `${sala.id}:${(g.ultima || []).join('-')}:${g.placar}:${minhaVez}:${selecao.get(el)}:${sala.voce.lugar}`)) return;
    const virar = sala.voce.lugar === 1;
    const anima = mudouJogada(el, `${sala.id}:${(g.ultima || []).join('-')}:${g.placar.join('-')}`);
    if (anima) selecao.delete(el);
    const sel = selecao.get(el);
    const caminhos = minhaVez ? g.legais : [];
    const podeMover = new Set(caminhos.map((c) => c[0]));
    const destinos = new Map(); // destino → caminho
    if (sel !== undefined) for (const c of caminhos) if (c[0] === sel && !destinos.has(c.at(-1))) destinos.set(c.at(-1), c);
    const ultima = new Set(g.ultima?.length ? [g.ultima[0], g.ultima.at(-1)] : []);
    const ordem = [...Array(64).keys()];
    if (virar) ordem.reverse();

    let html = `<div class="damas ${minhaVez ? 'minha' : ''}">`;
    for (const i of ordem) {
      const escura = (Math.floor(i / 8) + (i % 8)) % 2 === 1;
      const p = g.tab[i];
      const cls = [escura ? 'esc' : 'cla', sel === i ? 'sel' : '', ultima.has(i) ? 'ult' : '', podeMover.has(i) && sel === undefined ? 'pode' : ''].join(' ');
      html += `<button data-i="${i}" class="${cls}">${p ? `<span class="peca-el">${disco(p.c, p.d)}</span>` : ''}${destinos.has(i) ? '<span class="alvo"></span>' : ''}</button>`;
    }
    el.innerHTML = `${html}</div>`;
    el.classList.toggle('minha-vez', minhaVez);

    const grade = el.querySelector('.damas');
    const antes = anterior.get(el);
    if (anima && antes && g.ultima?.length > 1) {
      const passo = 230;
      if (!foiArrastado(el, g.ultima[0], g.ultima.at(-1))) deslizar(grade, g.ultima, { duracao: passo });
      // cada peça capturada some quando a peça passa por cima dela
      (g.tiradas || []).forEach((t, k) => { if (antes[t]) fantasma(grade, t, disco(antes[t].c, antes[t].d), passo * (k + 0.6)); });
      tocar('peca', { jogada: true });
      (g.tiradas || []).forEach((t, k) => setTimeout(() => tocar('captura', { jogada: true }), passo * (k + 0.6)));
      if (navigator.vibrate && g.tiradas?.length && !minhaVez) navigator.vibrate(12);
    }
    anterior.set(el, g.tab.map((p) => (p ? { ...p } : null)));

    const redesenhar = () => { el.dataset.desenho = ''; this.desenhar(el, sala, minhaVez, jogar); };
    const destinosDe = (s) => {
      const m = new Map();
      for (const c of caminhos) if (c[0] === s && !m.has(c.at(-1))) m.set(c.at(-1), c);
      return m;
    };
    ligarArraste(el, {
      podePegar: (i) => minhaVez && podeMover.has(i),
      selecionar: (i) => { if (selecao.get(el) !== i) { selecao.set(el, i); redesenhar(); } },
      ehDestino: (i) => { const s = selecao.get(el); return minhaVez && s !== undefined && destinosDe(s).has(i); },
      mover: (de, para) => { selecao.delete(el); jogar({ caminho: destinosDe(de).get(para) }); },
      toque: (i) => {
        if (!minhaVez) return;
        const s = selecao.get(el);
        if (s !== undefined && destinosDe(s).has(i)) { selecao.delete(el); return jogar({ caminho: destinosDe(s).get(i) }); }
        if (podeMover.has(i)) selecao.set(el, i); else selecao.delete(el);
        redesenhar();
      },
    });
  },
};
