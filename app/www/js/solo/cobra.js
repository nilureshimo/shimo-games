// Cobrinha: coma, cresça e não bata (nem na parede nem em você).
// Controles: deslizar o dedo, direcional na tela, setas/WASD. Espaço ou P pausa.
// Recorde = pontos (comida 10, bônus 50). Fica mais rápida conforme cresce.
import { I } from '../ui.js';
import { tocar } from '../sons.js';

const N = 18;
const DIRS = { cima: [0, -1], baixo: [0, 1], esq: [-1, 0], dir: [1, 0] };
const TECLAS = {
  ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esq', ArrowRight: 'dir',
  w: 'cima', s: 'baixo', a: 'esq', d: 'dir', W: 'cima', S: 'baixo', A: 'esq', D: 'dir',
};

export default {
  id: 'cobra',
  nome: 'Cobrinha',
  descricao: 'Coma, cresça e não bata em nada.',
  mini: `<svg viewBox="0 0 64 64" fill="none">
    <rect x="6" y="6" width="52" height="52" rx="10" stroke="#fff" stroke-opacity=".28"/>
    <path d="M16 44h14V30h12V20" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="42" cy="20" r="1.2" fill="#000"/>
    <circle cx="47.5" cy="42" r="3.6" fill="#fff"/></svg>`,

  montar(el, { recorde, terminar }) {
    el.innerHTML = `
      <div class="solo-topo">
        <div><small>Pontos</small><b id="pts">0</b></div>
        <div><small>Recorde</small><b id="rec">${recorde() || 0}</b></div>
        <button class="icone-btn" id="pausa" aria-label="Pausar">${I.pausa}</button>
      </div>
      <div class="cobra-area" id="area"><canvas></canvas>
        <div class="cobra-capa" id="capa"></div></div>
      <p class="solo-dica" id="dica">Deslize o dedo em qualquer lugar da tela (ou use as setas).</p>`;

    const area = el.querySelector('#area');
    const canvas = area.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const capa = el.querySelector('#capa');
    const ptsEl = el.querySelector('#pts');
    const recEl = el.querySelector('#rec');

    let cobra; let antes; let dir; let fila; let comida; let bonus; let pontos; let estadoJogo; // 'pronto' | 'jogando' | 'pausa' | 'fim'
    let acumulado = 0; let ultimoQuadro = 0; let particulas = []; let crescer = 0; let raf = 0; let lado = 0;

    const passo = () => Math.max(62, 140 - Math.floor(pontos / 10) * 3); // ms por casa
    const livre = (x, y) => !cobra.some((p) => p[0] === x && p[1] === y);
    function sortear() {
      for (;;) {
        const x = Math.floor(Math.random() * N); const y = Math.floor(Math.random() * N);
        if (livre(x, y) && !(comida && comida[0] === x && comida[1] === y)) return [x, y];
      }
    }

    function novo() {
      cobra = [[7, 9], [6, 9], [5, 9], [4, 9]];
      antes = cobra.map((p) => [...p]);
      dir = 'dir'; fila = []; pontos = 0; crescer = 0; bonus = null; particulas = [];
      comida = sortear();
      ptsEl.textContent = '0';
      estadoJogo = 'pronto';
      mostrarCapa('Cobrinha', 'Coma e cresça. Não bata na parede nem em você.', 'Começar');
    }

    function mostrarCapa(titulo, texto, botao) {
      capa.innerHTML = `<h2>${titulo}</h2><p>${texto}</p><button class="btn solido">${botao}</button>`;
      capa.classList.remove('oculta');
      capa.querySelector('button').onclick = (e) => { e.stopPropagation(); if (estadoJogo === 'fim') novo(); comecar(); };
    }
    function comecar() {
      estadoJogo = 'jogando';
      capa.classList.add('oculta');
      acumulado = 0;
      ultimoQuadro = performance.now();
    }
    function pausar() {
      if (estadoJogo !== 'jogando') return;
      estadoJogo = 'pausa';
      mostrarCapa('Pausado', `${pontos} pontos até agora.`, 'Continuar');
    }

    function virar(d) {
      if (estadoJogo === 'pronto' || estadoJogo === 'pausa') comecar();
      if (estadoJogo !== 'jogando') return;
      const ultima = fila.at(-1) || dir;
      const [ax, ay] = DIRS[ultima]; const [bx, by] = DIRS[d];
      if (d === ultima || (ax === -bx && ay === -by)) return; // não volta por cima
      if (fila.length < 3) fila.push(d);
    }

    function morrer() {
      estadoJogo = 'fim';
      area.classList.remove('treme'); void area.offsetWidth; area.classList.add('treme');
      if (navigator.vibrate) navigator.vibrate([40, 30, 80]);
      tocar('bater');
      const rec = Math.max(recorde() || 0, pontos);
      const bateu = pontos > 0 && pontos >= rec && pontos > (recorde() || 0);
      if (pontos > 0) terminar(pontos);
      recEl.textContent = rec;
      setTimeout(() => mostrarCapa(bateu ? 'Novo recorde!' : 'Fim de jogo', `${pontos} pontos · tamanho ${cobra.length}`, 'Jogar de novo'), 420);
    }

    function explodir(x, y, n = 14, forca = 1) {
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2; const v = (0.04 + Math.random() * 0.09) * forca;
        particulas.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1 });
      }
    }

    function tick() {
      if (fila.length) dir = fila.shift();
      const [dx, dy] = DIRS[dir];
      const [hx, hy] = cobra[0];
      const nx = hx + dx; const ny = hy + dy;
      antes = cobra.map((p) => [...p]);
      const cauda = crescer > 0 ? null : cobra.at(-1);
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || cobra.some((p, k) => p[0] === nx && p[1] === ny && p !== cauda)) return morrer();
      cobra.unshift([nx, ny]);
      if (crescer > 0) { crescer--; antes.push([...antes.at(-1)]); } else cobra.pop();
      if (nx === comida[0] && ny === comida[1]) {
        pontos += 10; crescer += 2; explodir(nx, ny); comida = sortear(); tocar('comer');
        if (!bonus && Math.random() < 0.22) bonus = { p: sortear(), ate: performance.now() + 6000 };
        marcar();
      } else if (bonus && nx === bonus.p[0] && ny === bonus.p[1]) {
        pontos += 50; crescer += 1; explodir(nx, ny, 26, 1.5); bonus = null; marcar(); tocar('bonus');
      }
      if (bonus && performance.now() > bonus.ate) bonus = null;
    }
    function marcar() {
      ptsEl.textContent = pontos;
      ptsEl.classList.remove('pulo'); void ptsEl.offsetWidth; ptsEl.classList.add('pulo');
      if (navigator.vibrate) navigator.vibrate(8);
    }

    // ───────── desenho ─────────
    function medir() {
      const r = area.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      lado = r.width;
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.width * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function desenhar(agora, t) {
      const c = lado / N;
      ctx.clearRect(0, 0, lado, lado);
      // pontinhos da grade
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) ctx.fillRect((x + 0.5) * c - 1, (y + 0.5) * c - 1, 2, 2);
      // comida (pulsando)
      const pulso = 1 + Math.sin(agora / 180) * 0.12;
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(255,255,255,.7)'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc((comida[0] + 0.5) * c, (comida[1] + 0.5) * c, c * 0.26 * pulso, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      if (bonus) {
        const resta = (bonus.ate - agora) / 6000;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc((bonus.p[0] + 0.5) * c, (bonus.p[1] + 0.5) * c, c * 0.34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, resta)); ctx.stroke();
        ctx.beginPath(); ctx.arc((bonus.p[0] + 0.5) * c, (bonus.p[1] + 0.5) * c, c * 0.14, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      }
      // cobra: posição entre o passo anterior e o atual (anda liso)
      const pts = cobra.map((p, k) => {
        const a = antes[k] || p;
        return [(a[0] + (p[0] - a[0]) * t + 0.5) * c, (a[1] + (p[1] - a[1]) * t + 0.5) * c];
      });
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let k = pts.length - 1; k > 0; k--) {
        const f = 1 - k / (pts.length + 4);
        ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.65 * f})`;
        ctx.lineWidth = c * (0.52 + 0.2 * f);
        ctx.beginPath(); ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[k - 1][0], pts[k - 1][1]); ctx.stroke();
      }
      const [cx, cy] = pts[0];
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx, cy, c * 0.4, 0, Math.PI * 2); ctx.fill();
      // olhos olhando pra direção
      const [dx, dy] = DIRS[fila[0] || dir];
      ctx.fillStyle = '#000';
      for (const s of [-1, 1]) {
        const ox = cx + dx * c * 0.14 + -dy * s * c * 0.17; const oy = cy + dy * c * 0.14 + dx * s * c * 0.17;
        ctx.beginPath(); ctx.arc(ox, oy, c * 0.07, 0, Math.PI * 2); ctx.fill();
      }
      // partículas
      particulas = particulas.filter((p) => p.vida > 0);
      for (const p of particulas) {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.vida -= 0.03;
        ctx.fillStyle = `rgba(255,255,255,${p.vida})`;
        ctx.fillRect(p.x * c - 1.5, p.y * c - 1.5, 3, 3);
      }
    }

    function quadro(agora) {
      raf = requestAnimationFrame(quadro);
      const dt = Math.min(100, agora - ultimoQuadro);
      ultimoQuadro = agora;
      if (estadoJogo === 'jogando') {
        acumulado += dt;
        while (acumulado >= passo() && estadoJogo === 'jogando') { acumulado -= passo(); tick(); }
      }
      const t = estadoJogo === 'jogando' ? Math.min(1, acumulado / passo()) : 1;
      desenhar(agora, t);
    }

    // ───────── controles ─────────
    // deslizar em qualquer lugar da tela (no campo ou fora dele); botões continuam botões
    let toque = null;
    const tela = el.closest('.tela') || el;
    const toqueAntes = tela.style.touchAction;
    tela.style.touchAction = 'none'; // a página não rola enquanto joga
    const apertou = (e) => {
      if (e.target.closest('button, a, header, nav, .folha')) return;
      toque = { x: e.clientX, y: e.clientY, inicio: e.target.closest('#area') };
    };
    const mexeu = (e) => {
      if (!toque) return;
      const dx = e.clientX - toque.x; const dy = e.clientY - toque.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      if (estadoJogo === 'pronto') comecar();
      virar(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'dir' : 'esq') : (dy > 0 ? 'baixo' : 'cima'));
      toque = { x: e.clientX, y: e.clientY, inicio: toque.inicio, mexeu: true }; // dá pra virar de novo sem soltar
    };
    const soltou = () => {
      if (toque && !toque.mexeu && toque.inicio && estadoJogo === 'pronto') comecar();
      toque = null;
    };
    addEventListener('pointerdown', apertou);
    addEventListener('pointermove', mexeu);
    addEventListener('pointerup', soltou);
    addEventListener('pointercancel', soltou);
    el.querySelector('#pausa').onclick = () => (estadoJogo === 'jogando' ? pausar() : estadoJogo === 'pausa' && comecar());
    const teclas = (e) => {
      if (TECLAS[e.key]) { e.preventDefault(); virar(TECLAS[e.key]); return; }
      if (e.key === ' ' || e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        if (estadoJogo === 'jogando') pausar();
        else if (estadoJogo === 'fim') { novo(); comecar(); } else comecar();
      }
    };
    const escondeu = () => { if (document.hidden) pausar(); };
    addEventListener('keydown', teclas);
    document.addEventListener('visibilitychange', escondeu);
    const obs = new ResizeObserver(medir);
    obs.observe(area);

    novo();
    medir();
    raf = requestAnimationFrame((t) => { ultimoQuadro = t; quadro(t); });
    return {
      sair() {
        cancelAnimationFrame(raf);
        obs.disconnect();
        removeEventListener('keydown', teclas);
        removeEventListener('pointerdown', apertou);
        removeEventListener('pointermove', mexeu);
        removeEventListener('pointerup', soltou);
        removeEventListener('pointercancel', soltou);
        tela.style.touchAction = toqueAntes;
        document.removeEventListener('visibilitychange', escondeu);
      },
    };
  },
};
