// Desenho de cada jogo no app. A regra fica no servidor; aqui é só mostrar e mandar a jogada.
//   pecas[lugar]   → SVG da peça de cada jogador (aparece no placar)
//   mini           → arte do jogo pro catálogo e listas
//   desenhar(el, sala, minhaVez, jogar) → monta o tabuleiro dentro de el
import xadrez from './xadrez.js';
import damas from './damas.js';
import naval from './naval.js';

export const JOGOS = { xadrez, damas, naval };
export const mini = (id) => JOGOS[id]?.mini || '';

/** Anima só o que mudou: guarda uma "chave" da última jogada desenhada. */
export function mudouJogada(el, chave) {
  if (el.dataset.chave === chave) return false;
  el.dataset.chave = chave;
  return true;
}

/**
 * Evita redesenhar o tabuleiro quando nada dele mudou (mensagem de chat, alguém entrou pra assistir...).
 * Redesenhar à toa cortaria as animações no meio.
 */
export function jaDesenhado(el, chave) {
  if (el.dataset.desenho === chave && el.firstElementChild) return true;
  el.dataset.desenho = chave;
  return false;
}

/**
 * Faz a peça que está em `para` sair deslizando de `caminho[0]`, passando pelas casas do caminho.
 * grade: o elemento com os botões [data-i]; a peça é o .peca-el dentro do botão de destino.
 */
export function deslizar(grade, caminho, { duracao = 260 } = {}) {
  if (!caminho || caminho.length < 2) return;
  const para = caminho.at(-1);
  const destino = grade.querySelector(`[data-i="${para}"]`);
  const peca = destino?.querySelector('.peca-el');
  if (!peca) return;
  const fim = destino.getBoundingClientRect();
  const quadros = caminho.map((i) => {
    const r = grade.querySelector(`[data-i="${i}"]`)?.getBoundingClientRect() || fim;
    return { transform: `translate(${r.left - fim.left}px, ${r.top - fim.top}px)` };
  });
  quadros[quadros.length - 1] = { transform: 'translate(0, 0)' };
  peca.style.zIndex = 5;
  const a = peca.animate(quadros, { duration: duracao * (caminho.length - 1), easing: 'cubic-bezier(.2,.8,.2,1)' });
  a.onfinish = () => { peca.style.zIndex = ''; };
}

/** Uma peça "fantasma" que some no lugar de uma capturada. */
export function fantasma(grade, i, svg, atraso = 0) {
  const casa = grade.querySelector(`[data-i="${i}"]`);
  if (!casa) return;
  const g = document.createElement('span');
  g.className = 'peca-el sumindo';
  g.style.animationDelay = `${atraso}ms`;
  g.innerHTML = svg;
  casa.append(g);
  setTimeout(() => g.remove(), 450 + atraso);
}

// ───────── arrastar peças (xadrez e damas) ─────────
// Toque e solte = escolhe/joga como antes. Segurou e arrastou = a peça vai junto com o dedo
// e cai na casa onde soltar (se for um lance válido); senão volta pro lugar.
// cfg (atualizada a cada desenho): podePegar(i), selecionar(i), ehDestino(i), mover(de, para), toque(i)

const configs = new WeakMap();
const arrastados = new WeakMap(); // el → "de-para" do último lance feito arrastando

/** O lance que chegou agora foi feito arrastando? (aí não precisa animar o deslize) */
export function foiArrastado(el, de, para) {
  const k = arrastados.get(el);
  arrastados.delete(el);
  return k === `${de}-${para}`;
}

export function ligarArraste(el, cfg) {
  const novo = !configs.has(el);
  configs.set(el, cfg);
  if (!novo) return;
  let d = null;

  const casaEm = (x, y) => document.elementFromPoint(x, y)?.closest?.('button[data-i]');

  function mover(e) {
    if (!d) return;
    if (!d.ativo) {
      if (!d.pode || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      const peca = el.querySelector(`button[data-i="${d.i}"] .peca-el`);
      if (!peca) { d.pode = false; return; }
      const r = peca.getBoundingClientRect();
      d.ativo = true;
      d.peca = peca;
      d.meio = [r.width / 2, r.height / 2];
      d.fantasma = peca.cloneNode(true);
      d.fantasma.className = 'peca-el peca-arrastada';
      Object.assign(d.fantasma.style, { width: `${r.width}px`, height: `${r.height}px` });
      document.body.append(d.fantasma);
      peca.classList.add('origem');
    }
    d.fantasma.style.transform = `translate(${e.clientX - d.meio[0]}px, ${e.clientY - d.meio[1]}px) scale(1.18)`;
    const casa = casaEm(e.clientX, e.clientY);
    const alvo = casa && el.contains(casa) && configs.get(el).ehDestino(Number(casa.dataset.i)) ? casa : null;
    if (alvo !== d.mira) { d.mira?.classList.remove('mira'); alvo?.classList.add('mira'); d.mira = alvo; }
  }

  function soltar(e) {
    removeEventListener('pointermove', mover);
    removeEventListener('pointerup', soltar);
    removeEventListener('pointercancel', soltar);
    if (!d) return;
    const atual = d;
    d = null;
    const c = configs.get(el);
    if (!atual.ativo) {
      // foi só um toque
      if (e.type === 'pointerup') { const casa = casaEm(e.clientX, e.clientY); if (casa && el.contains(casa)) c.toque(Number(casa.dataset.i)); }
      return;
    }
    atual.mira?.classList.remove('mira');
    const casa = e.type === 'pointerup' ? casaEm(e.clientX, e.clientY) : null;
    const para = casa && el.contains(casa) ? Number(casa.dataset.i) : null;
    if (para !== null && para !== atual.i && c.ehDestino(para)) {
      // já deixa a peça na casa nova (o servidor confirma em seguida)
      casa.querySelector('.peca-el')?.remove();
      atual.peca.classList.remove('origem');
      casa.prepend(atual.peca);
      atual.fantasma.remove();
      arrastados.set(el, `${atual.i}-${para}`);
      c.mover(atual.i, para);
      return;
    }
    // lance inválido: a peça volta voando pro lugar
    const r = atual.peca.getBoundingClientRect();
    const volta = atual.fantasma.animate(
      [{ transform: atual.fantasma.style.transform }, { transform: `translate(${r.left}px, ${r.top}px) scale(1)` }],
      { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
    volta.onfinish = () => { atual.fantasma.remove(); atual.peca.classList.remove('origem'); };
  }

  el.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b || !el.contains(b) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const c = configs.get(el);
    const i = Number(b.dataset.i);
    d = { i, x: e.clientX, y: e.clientY, ativo: false, pode: c.podePegar(i) };
    if (d.pode) { e.preventDefault(); c.selecionar(i); } // já mostra pra onde pode ir
    addEventListener('pointermove', mover);
    addEventListener('pointerup', soltar);
    addEventListener('pointercancel', soltar);
  });
}
