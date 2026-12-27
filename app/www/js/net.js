// Conexão com o servidor: API (login) e tempo real (WebSocket), com reconexão.
// Guarda o estado do app num "store" simples: quem muda avisa as telas.
// Quando não conecta, o estado diz o motivo (faseConexao/mensagemConexao):
// sem internet, servidor desligado ou endereço inacessível/desatualizado —
// nada de ficar "reconectando" pra sempre sem explicar.

const ouvintes = new Set();
export const estado = {
  eu: null, // usuário logado (ou null = visitante)
  jogos: [], // catálogo
  lobby: { online: [], salas: [], amigos: [], pedidos: [] },
  sala: null, // sala aberta agora
  ranking: {}, // { [jogo|'geral']: lista }
  conectado: false,
  pronto: false, // já recebeu o "eu" do servidor
  servidorDesligado: false,
  // conectando | conectado | reconectando | sem-internet | servidor-desligado | inacessivel
  faseConexao: 'conectando',
  mensagemConexao: 'Conectando...',
  rotuloConexao: 'Conectando...', // texto curto da pílula no topo
  detalheConexao: '',
  tentativasConexao: 0,
  enderecoEm: null, // quando o endereço atual foi publicado no gist
  ultimoFechamento: null, // { codigo, motivo, em } do último fechamento do WebSocket
  servidorVelho: false, // servidor sem o ping novo (não responde pong): não derrubar por silêncio
};

export function assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function mudou(o) { for (const fn of ouvintes) fn(o); }

const eventos = new Map(); // tipo → [fn] (convite, aviso, erro, expulso...)
export function ao(tipo, fn) {
  if (!eventos.has(tipo)) eventos.set(tipo, []);
  eventos.get(tipo).push(fn);
}

const ROTULO = {
  conectando: 'Conectando...',
  reconectando: 'Reconectando...',
  'sem-internet': 'Sem internet — toque pra tentar',
  'servidor-desligado': 'Servidor desligado — toque pra tentar',
  inacessivel: 'Sem conexão — toque pra tentar',
  instavel: 'Conexão instável — toque pra tentar',
  conectado: '',
};

function definirFase(fase, mensagem, detalhe = '') {
  estado.faseConexao = fase;
  estado.mensagemConexao = mensagem;
  estado.rotuloConexao = ROTULO[fase] ?? mensagem;
  estado.detalheConexao = detalhe;
  estado.servidorDesligado = fase === 'servidor-desligado';
  mudou('conexao');
}

const MSG = {
  semInternet: 'Sem internet. Confira a conexão do celular e tente de novo.',
  desligado: 'Servidor desligado agora.',
  desligadoDetalhe: 'No Shimo Lab: Shimo Games > Ligar servidor, com o acesso aberto.',
  inacessivel: 'Servidor inacessível ou endereço desatualizado.',
  inacessivelDetalhe: 'Confira no Shimo Lab se o servidor está ligado e o acesso aberto. O app continua tentando sozinho.',
};

/** fetch com prazo: sem isso, um túnel morto pode deixar a tela pendurada. */
async function fetchPrazo(url, opcoes = {}, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opcoes, signal: ctl.signal }); }
  finally { clearTimeout(t); }
}

// ───────── onde está o servidor ─────────
// Aberto pelo próprio servidor (túnel ou rede local): mesmo endereço.
// No aplicativo (Capacitor) a página mora no aparelho, então o endereço
// atual do servidor é descoberto pelo gist, que o celular atualiza sempre
// que o túnel muda (e renova de vez em quando, como batimento).
const GIST = '635e19c738c7db167a175d980ec910e5';
export const noApp = Boolean(window.Capacitor?.isNativePlatform?.());
export const siteFixo = noApp || location.hostname.endsWith('.github.io');
const CHAVE_SERVIDOR = 'sg.servidor';
let servidor = siteFixo ? localStorage.getItem(CHAVE_SERVIDOR) : location.origin;

/** Busca o endereço atual no gist. Devolve { url, em } (url null = desligado). */
async function lerGist() {
  const rotas = [
    async () => {
      const r = await fetchPrazo(`https://api.github.com/gists/${GIST}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      return JSON.parse((await r.json()).files['servidor.json'].content);
    },
    async () => { // se a API do GitHub negar (limite por IP), vai pelo arquivo cru
      const r = await fetchPrazo(`https://gist.githubusercontent.com/nilureshimo/${GIST}/raw/servidor.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      return r.json();
    },
  ];
  for (const rota of rotas) {
    try {
      const dados = await rota();
      const url = dados?.url || null;
      // só aceita endereço de túnel (https) ou da rede local: nada de mandar o login pra outro lugar
      const ok = url && /^(https:\/\/[a-z0-9-]+\.trycloudflare\.com|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(url);
      return { url: ok ? url : null, em: Number(dados?.em) || null };
    } catch { /* tenta a próxima */ }
  }
  throw new Error('sem-gist');
}

/** Atualiza o endereço do servidor (só no app/site fixo). true se achou um. */
export async function descobrirServidor() {
  if (!siteFixo) return true;
  if (navigator.onLine === false) {
    definirFase('sem-internet', MSG.semInternet);
    return Boolean(servidor);
  }
  try {
    const { url, em } = await lerGist();
    servidor = url;
    estado.enderecoEm = em;
    if (servidor) localStorage.setItem(CHAVE_SERVIDOR, servidor);
    else localStorage.removeItem(CHAVE_SERVIDOR);
    if (!servidor) definirFase('servidor-desligado', MSG.desligado, MSG.desligadoDetalhe);
    else mudou('conexao');
  } catch {
    // não deu pra falar com o GitHub: sem internet (ou GitHub fora do ar)
    definirFase('sem-internet', MSG.semInternet);
  }
  return Boolean(servidor);
}

// ───────── sessão ─────────

const CHAVE = 'sg.sessao';
export const sessao = () => localStorage.getItem(CHAVE);
export function salvarSessao(s) { if (s) localStorage.setItem(CHAVE, s); else localStorage.removeItem(CHAVE); }

export async function api(caminho, corpo) {
  if (!servidor && !(await descobrirServidor())) {
    throw new Error(estado.mensagemConexao || MSG.desligado);
  }
  const pedir = () => fetchPrazo(`${servidor}${caminho}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(corpo || {}),
  }, 12_000);
  let r;
  try { r = await pedir(); } catch {
    // endereço velho? busca o novo e tenta mais uma vez
    const antes = servidor;
    if (!siteFixo || !(await descobrirServidor()) || servidor === antes) {
      throw new Error(estado.faseConexao === 'sem-internet' ? MSG.semInternet : MSG.inacessivel);
    }
    r = await pedir().catch(() => { throw new Error(MSG.inacessivel); });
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
let timer = null;
let prazoWs = null;
let forcarDescoberta = false; // "Tentar de novo" sempre reconsulta o gist
let abertoEm = 0; // quando a conexão atual abriu
let timerEstavel = null; // só zera as falhas depois de um tempo conectado de verdade
let quedas = []; // instantes das quedas recentes (abre-e-cai em ciclo)
let jaConectou = false; // já abriu pelo menos uma vez nesta sessão
let timerBatimento = null; // ping do aplicativo pra manter túnel/NAT vivos
let ultimoSinal = 0; // última mensagem recebida do servidor
let pongRecebido = false; // servidor novo responde o ping do app com pong

/** Problema estável pra mostrar na pílula: nunca "Reconectando..." eterno. */
function faseProblema() {
  if (jaConectou && quedas.length >= 2) {
    definirFase('instavel', 'A conexão com o servidor está caindo toda hora.',
      'Confira no Shimo Lab se o servidor está ligado e o acesso aberto. O app continua tentando sozinho.');
  } else definirFase('inacessivel', MSG.inacessivel, detalheEndereco());
}

function agendar(ms) {
  clearTimeout(timer);
  timer = setTimeout(conectar, ms);
}

/** Espera entre tentativas: cresce até 30s e para aí (sem martelar). */
const espera = () => Math.min(30_000, 1000 * 2 ** Math.max(0, tentativas - 1));

function detalheEndereco() {
  const em = estado.enderecoEm;
  if (!em) return MSG.inacessivelDetalhe;
  const min = Math.floor((Date.now() - em) / 60_000);
  if (min < 20) return MSG.inacessivelDetalhe;
  const idade = min < 60 ? `${min} min` : min < 60 * 24 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / (60 * 24))} dia(s)`;
  return `O endereço foi publicado há ${idade} e pode ser de um túnel que já morreu. ${MSG.inacessivelDetalhe}`;
}

export async function conectar() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return; // já conectando/conectado
  clearTimeout(timer);
  if (navigator.onLine === false) {
    definirFase('sem-internet', MSG.semInternet);
    agendar(15_000);
    return;
  }
  // a cada falha, pergunta de novo onde o servidor está (o túnel pode ter mudado)
  // só reconsulta o gist quando faz sentido: sem endereço, a pedido, ou
  // depois de várias falhas. Reconsultar a cada queda só atrasava a volta
  // (e gastava o limite da API do GitHub), deixando a pílula mais tempo na tela.
  if (siteFixo && (!servidor || forcarDescoberta || tentativas >= 3)) { forcarDescoberta = false; await descobrirServidor(); }
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  if (!servidor) { // desligado ou sem internet: o motivo já está no estado
    tentativas++;
    estado.tentativasConexao = tentativas;
    agendar(15_000);
    return;
  }
  if (tentativas === 0) definirFase('conectando', 'Conectando...');
  else if (tentativas < 2) definirFase('reconectando', 'Reconectando...');
  // com 2+ falhas a mensagem de "inacessível" fica visível enquanto tenta

  const url = `${servidor.replace(/^http/, 'ws')}/ws`;
  let atual;
  try { atual = new WebSocket(url); } catch {
    tentativas++;
    estado.tentativasConexao = tentativas;
    faseProblema();
    agendar(espera());
    return;
  }
  ws = atual;
  // túnel morto às vezes nem recusa: só fica pendurado. Dá prazo e desiste.
  prazoWs = setTimeout(() => { if (atual.readyState === 0) atual.close(); }, 10_000);
  atual.onopen = () => {
    if (atual !== ws) { try { atual.close(); } catch { /* socket velho */ } return; }
    clearTimeout(prazoWs);
    abertoEm = Date.now();
    jaConectou = true;
    ultimoSinal = Date.now();
    pongRecebido = false;
    estado.servidorVelho = false;
    // NÃO zera as falhas aqui: se a conexão abre e cai em seguida (túnel
    // instável, servidor reiniciando), zerar fazia o app ficar em
    // "Reconectando..." pra sempre, sem nunca dizer que está sem conexão.
    // Só conta como recuperado depois de 60s conectado sem cair — com 10s,
    // um ciclo abre-15s-cai reiniciava o aviso eternamente.
    clearTimeout(timerEstavel);
    timerEstavel = setTimeout(() => {
      if (ws === atual && atual.readyState === 1) { tentativas = 0; quedas = []; estado.tentativasConexao = 0; }
    }, 60_000);
    // Batimento do aplicativo: sem tráfego, túnel/NAT derrubam a conexão
    // ociosa e o app entra em ciclo de reconexão. Ping a cada 20s; se o
    // servidor não der sinal por 50s, a conexão morreu: fecha e reconecta.
    clearInterval(timerBatimento);
    timerBatimento = setInterval(() => {
      if (ws !== atual || atual.readyState !== 1) return;
      if (Date.now() - ultimoSinal > 50_000) {
        // Servidor velho (sem o ping novo) ignora o ping e nunca manda pong:
        // o silêncio é dele, não da conexão. Não derruba — só marca pro
        // diagnóstico pedir pra reiniciar o servidor no lab. Só fecha por
        // silêncio se o pong já funcionou nesta conexão (servidor novo mudo
        // = túnel morto de verdade).
        if (pongRecebido) { try { atual.close(); } catch { /* onclose cuida */ } return; }
        estado.servidorVelho = true;
      }
      try { atual.send(JSON.stringify({ t: 'ping' })); } catch { /* onclose cuida */ }
    }, 20_000);
    estado.conectado = true;
    definirFase('conectado', '');
    atual.send(JSON.stringify({ t: 'ola', sessao: sessao() }));
    if (salaQuerida) atual.send(JSON.stringify({ t: 'sala.entrar', id: salaQuerida }));
    for (const m of fila) atual.send(m);
    fila = [];
  };
  atual.onmessage = (ev) => {
    if (atual !== ws) return;
    ultimoSinal = Date.now();
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'pong') pongRecebido = true;
    receber(m);
  };
  atual.onclose = (ev) => {
    if (atual === ws) estado.ultimoFechamento = { codigo: ev?.code ?? null, motivo: ev?.reason || '', em: Date.now() };
    // fechamento de socket velho (ex.: o anterior ao "Tentar de novo") não
    // pode derrubar o estado da conexão nova, senão fica "Reconectando..."
    // pra sempre mesmo com o socket novo aberto.
    if (atual !== ws) return;
    if (atual.ignorarFechamento) return; // fechado pelo "Tentar de novo"
    clearTimeout(prazoWs);
    clearTimeout(timerEstavel);
    clearInterval(timerBatimento);
    // ficou conectado um bom tempo (60s+) e caiu: é uma queda nova, do zero.
    // Caiu antes disso: é a mesma instabilidade, soma a falha e a queda.
    if (abertoEm && Date.now() - abertoEm >= 60_000) { tentativas = 0; quedas = []; }
    else if (abertoEm) { quedas.push(Date.now()); quedas = quedas.filter((t) => Date.now() - t < 180_000); }
    abertoEm = 0;
    if (ws === atual) ws = null;
    estado.conectado = false;
    tentativas++;
    estado.tentativasConexao = tentativas;
    if (navigator.onLine === false) definirFase('sem-internet', MSG.semInternet);
    else if (tentativas >= 2) faseProblema();
    else definirFase('reconectando', 'Reconectando...');
    agendar(espera());
  };
  atual.onerror = () => { try { atual.close(); } catch { /* o onclose cuida */ } };
}

/** Botão "Tentar de novo": zera a espera e tenta na hora. */
export function tentarDeNovo() {
  forcarDescoberta = true;
  tentativas = 0;
  quedas = [];
  estado.tentativasConexao = 0;
  clearTimeout(timer);
  if (ws && ws.readyState !== 1) { ws.ignorarFechamento = true; try { ws.close(); } catch { /* ok */ } ws = null; }
  if (!estado.conectado) definirFase('conectando', 'Conectando...');
  conectar();
}

addEventListener('online', () => { if (!estado.conectado) tentarDeNovo(); });
addEventListener('offline', () => definirFase('sem-internet', MSG.semInternet));

export function enviar(t, dados = {}) {
  const m = JSON.stringify({ t, ...dados });
  if (ws?.readyState === 1) ws.send(m);
  else { fila.push(m); if (fila.length > 50) fila.shift(); }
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

/** Versão instalada do aplicativo (ex.: "v1.0.8"), ou '' fora do app. */
export async function versaoApp() {
  try {
    const info = await window.Capacitor?.Plugins?.App?.getInfo?.();
    return info?.version ? `v${info.version}` : '';
  } catch { return ''; }
}
