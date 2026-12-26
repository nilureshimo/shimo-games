// Efeitos sonoros discretos, gerados na hora (Web Audio, sem arquivo).
// Tudo curto, grave e baixo: clique seco, toque de madeira nas peças, baque na captura,
// respingo e explosão abafados no naval. Liga/desliga no Perfil.

const CHAVE = 'sg.sons';
let ctx = null;
let saida = null;
let ruido = null;
let desdeTela = performance.now();

export const ligados = () => localStorage.getItem(CHAVE) !== 'off';
export function definir(on) { localStorage.setItem(CHAVE, on ? 'on' : 'off'); }

// ao abrir uma tela, o 1º desenho não é "jogada nova": não toca nada
addEventListener('hashchange', () => { desdeTela = performance.now(); });

function preparar() {
  if (ctx) return ctx.state === 'running';
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  saida = ctx.createGain();
  saida.gain.value = 0.55;
  const comp = ctx.createDynamicsCompressor(); // nada estoura, mesmo vários sons juntos
  comp.threshold.value = -18;
  saida.connect(comp).connect(ctx.destination);
  ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx.state === 'running';
}

// o navegador só libera som depois de um toque
const liberar = () => { preparar(); ctx.resume(); };
addEventListener('pointerdown', liberar, { once: true, capture: true });
addEventListener('keydown', liberar, { once: true, capture: true });

/** Tom com queda de altura e volume (base de quase tudo). */
function tom(t, { de, para = de, dur, vol, tipo = 'sine' }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(para, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(saida);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Rajada de ruído filtrado (clique, respingo, estrondo). */
function sopro(t, { dur, vol, filtro = 'lowpass', de = 1000, para = de, q = 0.7 }) {
  const s = ctx.createBufferSource();
  s.buffer = ruido;
  const f = ctx.createBiquadFilter();
  f.type = filtro;
  f.Q.value = q;
  f.frequency.setValueAtTime(de, t);
  f.frequency.exponentialRampToValueAtTime(para, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(saida);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

const SONS = {
  // interface
  clique: (t) => sopro(t, { dur: 0.03, vol: 0.12, filtro: 'bandpass', de: 3200, q: 1.2 }),
  // tabuleiros
  peca: (t) => { tom(t, { de: 540, para: 360, dur: 0.07, vol: 0.22, tipo: 'triangle' }); sopro(t, { dur: 0.025, vol: 0.1, filtro: 'bandpass', de: 1800, q: 2 }); },
  captura: (t) => { SONS.peca(t); tom(t + 0.07, { de: 260, para: 150, dur: 0.12, vol: 0.2, tipo: 'triangle' }); sopro(t + 0.07, { dur: 0.06, vol: 0.08, de: 900 }); },
  xeque: (t) => { tom(t, { de: 880, dur: 0.12, vol: 0.05 }); tom(t + 0.09, { de: 880, dur: 0.16, vol: 0.04 }); },
  // batalha naval
  agua: (t) => sopro(t, { dur: 0.45, vol: 0.16, de: 1800, para: 250 }),
  acerto: (t) => { tom(t, { de: 110, para: 42, dur: 0.32, vol: 0.4 }); sopro(t, { dur: 0.28, vol: 0.2, de: 1400, para: 200 }); },
  afundou: (t) => {
    tom(t, { de: 85, para: 28, dur: 1.1, vol: 0.45 });
    sopro(t, { dur: 1.3, vol: 0.24, de: 900, para: 60 });
    sopro(t + 0.18, { dur: 0.5, vol: 0.08, de: 2400, para: 300 });
  },
  // cobrinha
  comer: (t) => tom(t, { de: 620, para: 840, dur: 0.06, vol: 0.08 }),
  bonus: (t) => { tom(t, { de: 660, dur: 0.07, vol: 0.07 }); tom(t + 0.07, { de: 990, dur: 0.1, vol: 0.07 }); },
  bater: (t) => { tom(t, { de: 200, para: 55, dur: 0.45, vol: 0.3, tipo: 'triangle' }); sopro(t, { dur: 0.2, vol: 0.12, de: 700, para: 120 }); },
  // fim de partida
  vitoria: (t) => { tom(t, { de: 440, dur: 0.5, vol: 0.09 }); tom(t + 0.14, { de: 659.25, dur: 0.8, vol: 0.08 }); },
  derrota: (t) => { tom(t, { de: 329.63, dur: 0.5, vol: 0.08 }); tom(t + 0.16, { de: 261.63, dur: 0.8, vol: 0.07 }); },
};

/** Toca um som. `jogada: true` = só se não for o 1º desenho da tela (evita som ao entrar na sala). */
export function tocar(nome, { jogada = false } = {}) {
  if (!ligados() || !SONS[nome] || document.hidden) return;
  if (jogada && performance.now() - desdeTela < 700) return;
  if (!preparar()) return;
  SONS[nome](ctx.currentTime + 0.005);
}

// clique em qualquer botão da interface (as casas dos tabuleiros têm som próprio)
addEventListener('click', (e) => {
  const b = e.target.closest?.('button, a[href], .linha, .opcao');
  if (!b || b.closest('.xadrez, .damas, .mar, .cobra-area')) return;
  tocar('clique');
}, true);
