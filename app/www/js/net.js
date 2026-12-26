// Conexão com o servidor: API (login) e tempo real (WebSocket), com reconexão.
// Guarda o estado do app num "store" simples: quem muda avisa as telas.

const ouvintes = new Set();
export const estado = {
  eu: null, // usuário logado (ou null = visitante)
  jogos: [], // catálogo
  lobby: { online: [], salas: [], amigos: [], pedidos: [] },
  sala: null, // sala aberta agora
  ranking: {}, // { [jogo|'geral']: lista }
  conectado: false,
  pronto: false, // já recebeu o "eu" do servidor
};

export function assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function mudou(o) { for (const fn of ouvintes) fn(o); }

const eventos = new Map(); // tipo → [fn] (convite, aviso, erro, expulso...)
export function ao(tipo, fn) {
  if (!eventos.has(tipo)) eventos.set(tipo, []);
  eventos.get(tipo).push(fn);
}

// ───────── onde está o servidor ─────────
// Aberto pelo próprio servidor (túnel ou rede local): mesmo endereço.
// Aberto pelo site fixo (GitHub Pages): o endereço atual do servidor fica num gist,
// que o celular atualiza sempre que o túnel muda.
const GIST = '635e19c738c7db167a175d980ec910e5';
// No aplicativo (Capacitor) a página mora no aparelho, então o servidor
// também é descoberto pelo gist, igual no site fixo.
export const noApp = Boolean(window.Capacitor?.isNativePlatform?.());
export const siteFixo = noApp || location.hostname.endsWith('.github.io');
const CHAVE_SERVIDOR = 'sg.servidor';
let servidor = siteFixo ? localStorage.getItem(CHAVE_SERVIDOR) : location.origin;

/** Busca o endereço atual no gist. Devolve a url ou null (servidor desligado). */
async function lerGist() {
  const rotas = [
    async () => {
      const r = await fetch(`https://api.github.com/gists/${GIST}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      return JSON.parse((await r.json()).files['servidor.json'].content);
    },
    async () => { // se a API do GitHub negar (limite por IP), vai pelo arquivo cru
      const r = await fetch(`https://gist.githubusercontent.com/nilureshimo/${GIST}/raw/servidor.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      return r.json();
    },
  ];
  for (const rota of rotas) {
    try {
      const url = (await rota()).url || null;
      // só aceita endereço de túnel (https) ou da rede local: nada de mandar o login pra outro lugar
      return url && /^(https:\/\/[a-z0-9-]+\.trycloudflare\.com|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(url) ? url : null;
    } catch { /* tenta a próxima */ }
  }
  throw new Error('sem-gist');
}

/** Atualiza o endereço do servidor (só no site fixo). true se achou um. */
export async function descobrirServidor() {
  if (!siteFixo) return true;
  try {
    servidor = await lerGist();
    if (servidor) localStorage.setItem(CHAVE_SERVIDOR, servidor);
    else localStorage.removeItem(CHAVE_SERVIDOR);
    estado.servidorDesligado = !servidor;
  } catch { /* sem internet: fica com o último conhecido */ }
  mudou('conexao');
  return Boolean(servidor);
}

// ───────── sessão ─────────

const CHAVE = 'sg.sessao';
export const sessao = () => localStorage.getItem(CHAVE);
export function salvarSessao(s) { if (s) localStorage.setItem(CHAVE, s); else localStorage.removeItem(CHAVE); }

export async function api(caminho, corpo) {
  if (!servidor && !(await descobrirServidor())) throw new Error('O servidor está desligado agora. Tente mais tarde.');
  const pedir = () => fetch(`${servidor}${caminho}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(corpo || {}),
  });
  let r;
  try { r = await pedir(); } catch {
    // endereço velho? busca o novo e tenta mais uma vez
    if (!siteFixo || !(await descobrirServidor())) throw new Error('Sem conexão com o servidor.');
    r = await pedir().catch(() => { throw new Error('Sem conexão com o servidor.'); });
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || 'Não deu certo. Tente de novo.');
  return dados;
}

// ───────── tempo real ─────────

let ws = null;
let tentativas = 0;
let fila = [];
let salaQuerida = null; // a sala que a tela quer ver (pra voltar nela ao reconectar)

export async function conectar() {
  // no site fixo: a cada 2 falhas seguidas, pergunta de novo onde o servidor está (o túnel pode ter mudado)
  if (siteFixo && (!servidor || tentativas % 2 === 1)) await descobrirServidor();
  if (!servidor) { // desligado: tenta de novo daqui a pouco
    tentativas++;
    setTimeout(conectar, 15_000);
    return;
  }
  const url = `${servidor.replace(/^http/, 'ws')}/ws`;
  ws = new WebSocket(url);
  ws.onopen = () => {
    tentativas = 0;
    estado.servidorDesligado = false;
    estado.conectado = true;
    ws.send(JSON.stringify({ t: 'ola', sessao: sessao() }));
    if (salaQuerida) ws.send(JSON.stringify({ t: 'sala.entrar', id: salaQuerida }));
    for (const m of fila) ws.send(m);
    fila = [];
    mudou('conexao');
  };
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    receber(m);
  };
  ws.onclose = () => {
    estado.conectado = false;
    mudou('conexao');
    const espera = Math.min(8000, 400 * 2 ** tentativas++);
    setTimeout(conectar, espera);
  };
  ws.onerror = () => {};
}

export function enviar(t, dados = {}) {
  const m = JSON.stringify({ t, ...dados });
  if (ws?.readyState === 1) ws.send(m);
  else fila.push(m);
}

/** A tela de sala chama isso: entra (e volta sozinha se a conexão cair). */
export function abrirSala(id) {
  salaQuerida = id;
  if (estado.sala?.id !== id) { estado.sala = null; mudou('sala'); }
  enviar('sala.entrar', { id });
}
export function fecharSala() {
  if (!salaQuerida) return;
  salaQuerida = null;
  estado.sala = null;
  enviar('sala.sair');
}

function receber(m) {
  switch (m.t) {
    case 'eu':
      estado.eu = m.usuario;
      estado.jogos = m.jogos || estado.jogos;
      estado.pronto = true;
      if (!m.usuario && sessao()) salvarSessao(null); // sessão vencida
      mudou('eu');
      break;
    case 'lobby':
      estado.lobby = m;
      mudou('lobby');
      break;
    case 'sala':
      // só aceita a sala que a tela pediu (ignora restos de uma sala anterior)
      if (m.sala && salaQuerida && m.sala.id !== salaQuerida) return;
      estado.sala = m.sala;
      if (!m.sala) salaQuerida = null;
      mudou('sala');
      break;
    case 'ranking':
      estado.ranking[m.jogo || 'geral'] = m.lista;
      mudou('ranking');
      break;
    default:
      for (const fn of eventos.get(m.t) || []) fn(m);
  }
}
