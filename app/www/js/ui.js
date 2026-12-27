// Peças de interface reaproveitadas pelas telas: ícones, avisos, folhas e utilidades.

/** Escapa texto pra pôr dentro de HTML (nomes e mensagens vêm de outras pessoas). */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const inicial = (nome) => esc([...String(nome || '?').trim()][0]?.toUpperCase() || '?');

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;

export const I = {
  inicio: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>'),
  amigos: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.8c1.8.7 3 2.4 3.5 5.2"/>'),
  ranking: svg('<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>'),
  perfil: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.2 4.2-6.5 8-6.5s7 2.3 8 6.5"/>'),
  voltar: svg('<path d="M15 5l-7 7 7 7"/>'),
  seta: svg('<path d="M9 5l7 7-7 7"/>'),
  mais: svg('<path d="M12 5v14M5 12h14"/>'),
  fechar: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  enviar: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  olho: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  compartilhar: svg('<path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>'),
  sair: svg('<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>'),
  coroa: svg('<path d="M3 8l4 3 5-6 5 6 4-3-2 11H5z"/>'),
  convidar: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5 1.6 0 3 .5 4.2 1.4"/><path d="M19 14v6M16 17h6"/>'),
  trocar: svg('<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>'),
  editar: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  som: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  mudo: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>'),
  cadeado: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  lixo: svg('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
  jogar: svg('<path d="M7 4v16l13-8z"/>'),
  baixar: svg('<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  copiar: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>'),
  vazio: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 12h8"/>'),
  robo: svg('<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>'),
  sinal: svg('<path d="M12 20v-4M7 20v-8M17 20V8M2 20v-2M22 20V4"/>'),
  girar: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  dado: svg('<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r=".9" fill="currentColor"/><circle cx="15" cy="15" r=".9" fill="currentColor"/><circle cx="15" cy="9" r=".9" fill="currentColor"/><circle cx="9" cy="15" r=".9" fill="currentColor"/>'),
  cima: svg('<path d="M6 15l6-6 6 6"/>'),
  baixo: svg('<path d="M6 9l6 6 6-6"/>'),
  esq: svg('<path d="M15 6l-6 6 6 6"/>'),
  dir: svg('<path d="M9 6l6 6-6 6"/>'),
  pausa: svg('<path d="M9 5v14M15 5v14"/>'),
};

/** Marca do Shimo Games: controle branco com corte diagonal completo,
 *  sem letra e sem fundo. Mesmo desenho do ícone (img/icone.svg). */
export const LOGO = `<svg viewBox="44 104 424 330" class="logo" aria-hidden="true"><defs><mask id="logo-corte"><rect x="44" y="104" width="424" height="330" fill="#fff"/><polygon points="18.4,349.3 493.6,160.1 493.6,193.1 18.4,382.3" fill="#000"/><polygon points="135,188.7 174.6,188.7 174.6,219.5 205.4,219.5 205.4,259.1 174.6,259.1 174.6,289.9 135,289.9 135,259.1 104.2,259.1 104.2,219.5 135,219.5" fill="#000"/><circle cx="372.6" cy="195.3" r="18.7" fill="#000"/><circle cx="416.6" cy="239.3" r="18.7" fill="#000"/><circle cx="372.6" cy="283.3" r="18.7" fill="#000"/><circle cx="328.6" cy="239.3" r="18.7" fill="#000"/></mask></defs><polygon mask="url(#logo-corte)" fill="#fff" points="80,166.7 170.2,109.5 229.6,151.3 282.4,151.3 341.8,109.5 432,166.7 467.2,364.7 405.6,428.5 311,311.9 201,311.9 106.4,428.5 44.8,364.7"/></svg>`;

// ───────── avisos (toast) ─────────

let caixaAvisos;
export function aviso(texto, { tipo = '', acao, rotulo, tempo = 3200 } = {}) {
  if (!caixaAvisos) {
    caixaAvisos = document.createElement('div');
    caixaAvisos.className = 'avisos';
    document.body.append(caixaAvisos);
  }
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.innerHTML = `<div class="meio">${typeof texto === 'string' ? esc(texto) : texto.html}</div>${acao ? `<button class="btn pequeno primario">${esc(rotulo || 'Abrir')}</button>` : ''}`;
  const tirar = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 170); };
  if (acao) el.querySelector('button').onclick = () => { tirar(); acao(); };
  caixaAvisos.append(el);
  setTimeout(tirar, acao ? Math.max(tempo, 8000) : tempo);
  if (navigator.vibrate && tipo === 'erro') navigator.vibrate(30);
}

// ───────── folha de baixo (sheet) ─────────

let folhaAberta = null;
/** Abre uma folha. Devolve { el, fechar }. O botão voltar do celular também fecha. */
export function folha({ titulo = '', html = '', classe = '', aoFechar } = {}) {
  fecharFolha(true);
  const fundo = document.createElement('div');
  fundo.className = 'fundo-folha';
  const el = document.createElement('div');
  el.className = `folha ${classe}`;
  el.innerHTML = `<div class="alca"></div>${titulo ? `<div class="cabeca"><h3>${esc(titulo)}</h3><button class="icone-btn" data-fechar>${I.fechar}</button></div>` : ''}${html}`;
  document.body.append(fundo, el);
  const f = {
    el,
    /** Fecha e devolve uma Promise que resolve quando o histórico já voltou (seguro pra navegar depois). */
    fechar(semHistorico = false) {
      if (folhaAberta !== f) return Promise.resolve();
      folhaAberta = null;
      el.classList.add('saindo');
      fundo.classList.add('saindo');
      setTimeout(() => { el.remove(); fundo.remove(); }, 180);
      aoFechar?.();
      if (semHistorico || !history.state?.folha) return Promise.resolve();
      return new Promise((resolve) => {
        const pronto = () => { removeEventListener('popstate', pronto); clearTimeout(t); resolve(); };
        const t = setTimeout(pronto, 350);
        addEventListener('popstate', pronto);
        history.back();
      });
    },
  };
  fundo.onclick = () => f.fechar();
  el.querySelector('[data-fechar]')?.addEventListener('click', () => f.fechar());
  // arrastar a alça pra baixo fecha
  let y0 = null;
  el.addEventListener('touchstart', (e) => { if (e.target.closest('.alca, .cabeca')) y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    const dy = Math.max(0, e.touches[0].clientY - y0);
    el.style.transform = `translate(-50%, ${dy}px)`;
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (y0 === null) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = null;
    el.style.transform = '';
    if (dy > 90) f.fechar();
  });
  folhaAberta = f;
  history.pushState({ folha: true }, '');
  return f;
}
export function fecharFolha(semHistorico = false) { return folhaAberta?.fechar(semHistorico) || Promise.resolve(); }
export const temFolha = () => Boolean(folhaAberta);

/** Folha com uma lista de opções. opcoes: [{ icone, texto, perigo, acao }] */
export function opcoes(titulo, lista) {
  const f = folha({
    titulo,
    html: `<div class="opcoes">${lista.map((o, i) => `<button class="opcao ${o.perigo ? 'perigo' : ''}" data-i="${i}">${o.icone || ''}<span>${esc(o.texto)}</span></button>`).join('')}</div>`,
  });
  f.el.querySelectorAll('.opcao').forEach((b) => {
    b.onclick = async () => { await f.fechar(); lista[b.dataset.i].acao(); };
  });
  return f;
}

/** Pede um texto numa folha. Devolve uma Promise com o texto (ou null). */
export function perguntar({ titulo, rotulo, valor = '', prefixo = '', tipo = 'text', modo = 'text', confirmar = 'Salvar', max = 40 }) {
  return new Promise((resolve) => {
    let feito = false;
    const f = folha({
      titulo,
      aoFechar: () => { if (!feito) resolve(null); },
      html: `<form class="corpo"><label class="rotulo">${esc(rotulo || '')}</label>
        <div class="campo">${prefixo ? `<span>${esc(prefixo)}</span>` : ''}<input type="${tipo}" inputmode="${modo}" maxlength="${max}" value="${esc(valor)}" autocomplete="off"></div>
        <div class="erro-campo"></div>
        <button class="btn primario cheio" type="submit">${esc(confirmar)}</button></form>`,
    });
    const input = f.el.querySelector('input');
    setTimeout(() => input.focus(), 250);
    f.el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      feito = true;
      await f.fechar();
      resolve(v);
    };
  });
}

// ───────── utilidades ─────────

export function tempoAtras(ms) {
  if (!ms) return '';
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

export const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Copia um texto (com aviso). */
export async function copiar(texto, msg = 'Link copiado.') {
  try { await navigator.clipboard.writeText(texto); aviso(msg); } catch {
    const t = document.createElement('textarea');
    t.value = texto;
    document.body.append(t);
    t.select();
    document.execCommand('copy');
    t.remove();
    aviso(msg);
  }
}
