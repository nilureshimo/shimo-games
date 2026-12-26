// Música de fundo: ambiente calmo gerado na hora pelo navegador (Web Audio).
// Sem arquivo de áudio: acordes longos e suaves + algumas notas soltas, com eco.
// O navegador só deixa tocar som depois de um toque na tela; então começa no primeiro toque.
// Para sozinha quando o site fica em segundo plano.

const CHAVE = 'sg.musica';
export const VOLUMES = { desligada: 0, baixa: 0.08, media: 0.16 };

// Lá menor tranquilo: Am9 → Fmaj7 → Cmaj7 → G6 (frequências em Hz)
const ACORDES = [
  [110.0, 164.81, 220.0, 246.94, 261.63],
  [87.31, 130.81, 174.61, 220.0, 261.63],
  [130.81, 196.0, 246.94, 261.63, 329.63],
  [98.0, 146.83, 196.0, 246.94, 329.63],
];
const ESCALA = [440, 493.88, 523.25, 587.33, 659.25, 783.99, 880]; // notas soltas (agudas, raras)
const DURACAO = 9; // segundos por acorde

let ctx = null;
let mestre = null;
let entrada = null;
let timer = null;
let passo = 0;

export const nivel = () => localStorage.getItem(CHAVE) || 'baixa';

function montar() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  mestre = ctx.createGain();
  mestre.gain.value = 0;
  // filtro tira o "brilho" e deixa abafado, de fundo
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.frequency.value = 1400;
  filtro.Q.value = 0.3;
  // eco longo e baixo, pra dar espaço
  const eco = ctx.createDelay(2);
  eco.delayTime.value = 0.62;
  const volta = ctx.createGain();
  volta.gain.value = 0.38;
  const ecoSaida = ctx.createGain();
  ecoSaida.gain.value = 0.32;
  entrada = ctx.createGain();
  entrada.connect(filtro);
  filtro.connect(mestre);
  filtro.connect(eco);
  eco.connect(volta).connect(eco);
  eco.connect(ecoSaida).connect(mestre);
  mestre.connect(ctx.destination);
}

/** Uma nota com entrada e saída bem lentas. */
function nota(freq, inicio, dur, vol, tipo = 'sine') {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.value = freq;
  o.detune.value = (Math.random() - 0.5) * 8; // levemente desafinado: soa mais "vivo"
  const ataque = Math.min(dur * 0.4, 3);
  g.gain.setValueAtTime(0, inicio);
  g.gain.linearRampToValueAtTime(vol, inicio + ataque);
  g.gain.setValueAtTime(vol, inicio + dur - ataque);
  g.gain.linearRampToValueAtTime(0, inicio + dur);
  o.connect(g).connect(entrada);
  o.start(inicio);
  o.stop(inicio + dur + 0.1);
}

function tocarAcorde() {
  const agora = ctx.currentTime + 0.05;
  const acorde = ACORDES[passo % ACORDES.length];
  passo += 1;
  // pad: o acorde inteiro, sobrepondo um pouco com o próximo
  acorde.forEach((f, i) => nota(f, agora + i * 0.12, DURACAO + 2.5, i === 0 ? 0.16 : 0.09, i === 0 ? 'sine' : 'triangle'));
  // de vez em quando, 1 ou 2 notas soltas por cima
  const soltas = Math.random() < 0.65 ? 1 + Math.floor(Math.random() * 2) : 0;
  for (let k = 0; k < soltas; k++) {
    const f = ESCALA[Math.floor(Math.random() * ESCALA.length)];
    nota(f, agora + 1.5 + Math.random() * (DURACAO - 3), 2.6, 0.05);
  }
}

function comecarLoop() {
  if (timer) return;
  tocarAcorde();
  timer = setInterval(tocarAcorde, DURACAO * 1000);
}

function pararLoop() {
  clearInterval(timer);
  timer = null;
}

function aplicarVolume(suave = 2) {
  if (!ctx) return;
  const v = VOLUMES[nivel()] ?? VOLUMES.baixa;
  mestre.gain.cancelScheduledValues(ctx.currentTime);
  mestre.gain.setValueAtTime(mestre.gain.value, ctx.currentTime);
  mestre.gain.linearRampToValueAtTime(v, ctx.currentTime + suave);
  if (v > 0 && !document.hidden) { ctx.resume(); comecarLoop(); }
  if (v === 0) setTimeout(() => { if (!(VOLUMES[nivel()] > 0)) { pararLoop(); ctx.suspend(); } }, suave * 1000 + 100);
}

/** Liga (se estiver ligada nas opções). Chamado no primeiro toque na tela. */
export function iniciar() {
  if (!(VOLUMES[nivel()] > 0)) return;
  if (!ctx) montar();
  aplicarVolume(4);
}

export function definir(n) {
  localStorage.setItem(CHAVE, n);
  if (VOLUMES[n] > 0 && !ctx) montar();
  aplicarVolume(1.2);
}

// primeiro toque/tecla em qualquer lugar: começa
const primeiro = () => {
  iniciar();
  removeEventListener('pointerdown', primeiro);
  removeEventListener('keydown', primeiro);
};
addEventListener('pointerdown', primeiro);
addEventListener('keydown', primeiro);

// segundo plano: pausa; voltou: continua
document.addEventListener('visibilitychange', () => {
  if (!ctx || !(VOLUMES[nivel()] > 0)) return;
  if (document.hidden) { pararLoop(); ctx.suspend(); } else { ctx.resume(); comecarLoop(); }
});

/** Está tocando agora? (pra telas mostrarem o estado) */
export const tocando = () => Boolean(ctx && ctx.state === 'running' && timer);
