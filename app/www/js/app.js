// Shimo Games: inicialização, rotas e comportamento de app (não de site).
import { estado, assinar, ao, conectar, tentarDeNovo, api, salvarSessao, fecharSala, versaoApp, mensagemSegura } from './net.js';
import { I, LOGO, aviso, temFolha, fecharFolha, perguntar } from './ui.js';
import { enviar } from './net.js';
import './musica.js';
import './sons.js';
import login from './telas/login.js';
import inicio from './telas/inicio.js';
import novo from './telas/novo.js';
import sala from './telas/sala.js';
import amigos from './telas/amigos.js';
import ranking from './telas/ranking.js';
import perfil from './telas/perfil.js';
import solo from './telas/solo.js';

const app = document.getElementById('app');
// No aplicativo a tela vai até as bordas e o Android nem sempre informa a
// área segura: a classe liga um respiro mínimo no topo/embaixo (ver CSS).
// A detecção não pode depender só do global do Capacitor: no aplicativo a
// página mora em https://localhost, então o endereço também denuncia o app.
const noAplicativo = Boolean(window.Capacitor?.isNativePlatform?.()) || location.hostname === 'localhost';
if (noAplicativo) {
  document.documentElement.classList.add('no-app');
  // respiro garantido mesmo se o CSS/env() falharem no aparelho
  document.documentElement.style.setProperty('--seg-topo', 'max(env(safe-area-inset-top, 0px), 52px)');
  document.documentElement.style.setProperty('--seg-baixo', 'max(env(safe-area-inset-bottom, 0px), 24px)');
}

// ───────── cara de app: sem zoom, sem menu de segurar, sem puxar pra recarregar ─────────
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dragstart', (e) => e.preventDefault());

// ───────── rotas ─────────

const ROTAS = [
  { padrao: /^\/$/, tela: inicio, abas: 'inicio', login: true },
  { padrao: /^\/novo$/, tela: novo, login: true },
  { padrao: /^\/sala\/([A-Z0-9]{4,8})$/i, tela: sala, chaves: ['id'], maiusculo: true },
  { padrao: /^\/solo\/([a-z0-9]+)$/, tela: solo, chaves: ['id'], login: true },
  { padrao: /^\/amigos$/, tela: amigos, abas: 'amigos', login: true },
  { padrao: /^\/ranking$/, tela: ranking, abas: 'ranking', login: true },
  { padrao: /^\/perfil$/, tela: perfil, abas: 'perfil', login: true },
  { padrao: /^\/login$/, tela: login },
];

let atual = null; // { rota, caminho, instancia }
let assentarTimer = null;
const pilha = []; // caminhos visitados (pra saber se dá pra voltar)

function lerHash() {
  const h = location.hash.slice(1) || '/';
  const [caminho, q = ''] = h.split('?');
  return { caminho: caminho || '/', query: new URLSearchParams(q) };
}

/** Vai pra uma tela. trocar: substitui a atual no histórico (não volta pra ela). */
export function ir(caminho, { trocar = false } = {}) {
  const alvo = `#${caminho}`;
  if (trocar) { pilha.pop(); location.replace(alvo); } else location.hash = caminho;
}

/** Volta uma tela; se não tiver pra onde, vai pro fallback. */
export function voltar(fallback = '/') {
  if (pilha.length > 1) history.back();
  else ir(fallback, { trocar: true });
}

/** Pra onde ir depois do login. */
export function depoisDoLogin() {
  const d = lerHash().query.get('depois');
  return d && d.startsWith('/') && !d.startsWith('/login') ? d : '/';
}

/** Linha embaixo da barra de cima quando a tela rola. */
export function topoRolou(raiz) {
  const tela = raiz.querySelector('.tela');
  const topo = raiz.querySelector('.topo');
  if (tela && topo) tela.addEventListener('scroll', () => topo.classList.toggle('rolou', tela.scrollTop > 4), { passive: true });
}

function rotear() {
  if (temFolha()) fecharFolha(true);
  const { caminho, query } = lerHash();
  if (pilha.at(-2) === caminho) pilha.pop(); else if (pilha.at(-1) !== caminho) pilha.push(caminho);

  const rota = ROTAS.find((r) => r.padrao.test(caminho));
  if (!rota) return ir('/', { trocar: true });

  if (!estado.pronto) { carregando(); atual = null; return; }
  if (rota.login && !estado.eu) return ir(`/login?depois=${encodeURIComponent(caminho)}`, { trocar: true });
  if (rota.tela === login && estado.eu) return ir(depoisDoLogin(), { trocar: true });

  // saiu da sala
  if (atual?.rota.tela === sala && (rota.tela !== sala || atual.caminho !== caminho)) fecharSala();
  atual?.instancia?.sair?.();

  const params = {};
  const m = caminho.match(rota.padrao);
  (rota.chaves || []).forEach((k, i) => { params[k] = rota.maiusculo ? m[i + 1].toUpperCase() : m[i + 1]; });
  app.classList.remove('assentou');
  const instancia = rota.tela(app, params, query);
  atual = { rota, caminho, instancia };
  // A animação de entrada roda uma vez; depois disso, qualquer atualização
  // na mesma tela (lobby, ação, placar) não reanima — era a piscada.
  clearTimeout(assentarTimer);
  assentarTimer = setTimeout(() => app.classList.add('assentou'), 750);
  if (rota.abas) desenharAbas(rota.abas);
  app.classList.toggle('com-abas', Boolean(rota.abas));
}

let carregandoHtml = '';
function carregando() {
  // sem resposta do servidor: mostra o motivo e um botão, em vez de girar pra sempre
  const problema = ['sem-internet', 'servidor-desligado', 'inacessivel', 'instavel'].includes(estado.faseConexao);
  const html = !problema
    ? '<div class="carregando"><div class="giro"></div></div>'
    : `<div class="carregando"><div class="sem-conexao">
    <h1>Sem conexão</h1>
    <p>${estado.mensagemConexao}</p>
    ${estado.detalheConexao ? `<p class="detalhe">${estado.detalheConexao}</p>` : ''}
    <button class="btn solido" id="tentar-de-novo" type="button">Tentar de novo</button>
  </div></div>`;
  if (html === carregandoHtml && app.querySelector('.carregando')) return;
  carregandoHtml = html;
  app.innerHTML = html;
  const btn = app.querySelector('#tentar-de-novo');
  if (btn) btn.onclick = () => { tentarDeNovo(); carregando(); };
}

let abasChave = '';
function desenharAbas(ativa) {
  const pedidos = estado.lobby.pedidos.length;
  const chave = `${ativa}|${pedidos}`;
  if (chave === abasChave && app.querySelector('nav.abas')) return;
  abasChave = chave;
  const nav = document.createElement('nav');
  nav.className = 'abas';
  nav.innerHTML = `<div class="marca-lateral">${LOGO}<span>Shimo Games</span></div>` + [
    ['inicio', '/', 'Início', I.inicio],
    ['amigos', '/amigos', 'Amigos', I.amigos],
    ['ranking', '/ranking', 'Ranking', I.ranking],
    ['perfil', '/perfil', 'Perfil', I.perfil],
  ].map(([id, href, nome, icone]) => `<a href="#${href}" class="${id === ativa ? 'ativa' : ''}" data-aba="${id}">${icone}${nome}${id === 'amigos' && pedidos ? '<span class="ponto aviso"></span>' : ''}</a>`).join('');
  // trocar de aba não empilha histórico (o voltar sai do app, como num app de verdade)
  nav.querySelectorAll('a[data-aba]').forEach((a) => {
    a.onclick = (e) => { e.preventDefault(); if (a.dataset.aba !== ativa) ir(a.getAttribute('href').slice(1), { trocar: true }); };
  });
  app.querySelector('nav.abas')?.remove();
  app.append(nav);
}


// Toque na pílula: diagnóstico curto (pra um print já mostrar a causa).
let diagEl = null;
async function mostrarDiagnostico() {
  diagEl ||= Object.assign(document.body.appendChild(document.createElement('div')), { className: 'conexao-diag' });
  const f = estado.ultimoFechamento;
  const idade = estado.enderecoEm ? `${Math.max(0, Math.round((Date.now() - estado.enderecoEm) / 60000))} min` : '?';
  const linhas = [
    `Estado: ${estado.faseConexao}${estado.conectado ? ' (conectado)' : ''}`,
    `Tentativas: ${estado.tentativasConexao}`,
    f ? `Último fechamento: código ${f.codigo ?? '?'}${f.motivo ? ` (${f.motivo})` : ''} às ${new Date(f.em).toLocaleTimeString('pt-BR')}` : 'Último fechamento: nenhum',
    `Endereço publicado há: ${idade}`,
    estado.servidorVelho ? 'Versão antiga detectada.' : null,
    `Versão: ${(await versaoApp()) || 'site'}`,
  ].filter(Boolean);
  diagEl.innerHTML = linhas.map((l) => `<div>${l.replace(/[<>&]/g, '')}</div>`).join('')
    + '<button type="button" class="btn pequeno primario">Tentar de novo</button>';
  diagEl.classList.add('on');
  diagEl.querySelector('button').onclick = (e) => { e.stopPropagation(); diagEl.classList.remove('on'); tentarDeNovo(); };
  diagEl.onclick = () => diagEl.classList.remove('on');
}

// ───────── estado → telas ─────────

let barra;
let barraTimer = null;
assinar((motivo) => {
  if (motivo === 'conexao') {
    barra ||= Object.assign(document.body.appendChild(document.createElement('div')), { className: 'conexao' });
    // SEM fallback: conectado, o rótulo é '' de propósito. O fallback antigo
    // ('Reconectando...') escrevia esse texto na pílula escondida, e o respiro
    // da área segura empurrava a pílula escondida pra dentro da tela: ficava
    // "Reconectando..." fixo no topo mesmo conectado.
    barra.textContent = estado.rotuloConexao;
    barra.title = estado.detalheConexao || 'Toque pra ver o diagnóstico';
    barra.onclick = () => mostrarDiagnostico();
    // queda rápida que se resolve sozinha nem aparece; problema de verdade
    // (sem conexão/servidor desligado) aparece na hora e fica estável.
    clearTimeout(barraTimer);
    const mostrar = !estado.conectado && estado.pronto;
    const problema = ['sem-internet', 'servidor-desligado', 'inacessivel', 'instavel'].includes(estado.faseConexao);
    if (mostrar && problema) barra.classList.add('on');
    else if (mostrar) barraTimer = setTimeout(() => barra.classList.toggle('on', !estado.conectado && estado.pronto), 1500);
    else barra.classList.remove('on');
    // ainda nem entrou: a tela de carregamento já explica o motivo com botão
    if (!estado.pronto) carregando();
    return;
  }
  if (motivo === 'eu' && (!atual || (atual.rota.login && !estado.eu))) return rotear();
  if (motivo === 'eu' && estado.eu && atual?.rota.tela === login) { ir(depoisDoLogin(), { trocar: true }); perguntarNome(); return; }
  if (motivo === 'eu') perguntarNome();
  atual?.instancia?.atualizar?.(motivo);
  if (motivo === 'lobby' && atual?.rota.abas) desenharAbas(atual.rota.abas);
});

ao('aviso', (m) => aviso(m.texto));
ao('erro', (m) => {
  if (m.login) return aviso('Entre na sua conta pra fazer isso.', { acao: () => ir(`/login?depois=${encodeURIComponent(lerHash().caminho)}`), rotulo: 'Entrar' });
  aviso(mensagemSegura(m.texto), { tipo: 'erro' });
});
ao('convite', (m) => aviso({ html: `<b>${m.de.replace(/[<>&]/g, '')}</b> te chamou<small>${m.jogo.replace(/[<>&]/g, '')}</small>` }, {
  acao: () => ir(`/sala/${m.sala}`), rotulo: 'Entrar', tempo: 12000,
}));
ao('expulso', (m) => {
  salvarSessao(null);
  aviso(mensagemSegura(m.motivo, 'Você foi desconectado.'), { tipo: 'erro', tempo: 6000 });
  estado.eu = null;
  ir('/login', { trocar: true });
});

// voltar do celular fecha a folha aberta antes de sair da tela
addEventListener('popstate', () => { if (temFolha()) fecharFolha(true); });
addEventListener('hashchange', rotear);

/** Primeiro acesso: a conta nasce como "Jogador 1234"; pergunta o nome uma vez. */
let perguntouNome = false;
async function perguntarNome() {
  if (perguntouNome || !estado.eu || !/^Jogador \d{4}$/.test(estado.eu.nome)) return;
  perguntouNome = true;
  await new Promise((r) => setTimeout(r, 400));
  const nome = await perguntar({ titulo: 'Bem-vindo!', rotulo: 'Como você quer aparecer pros outros?', valor: '', confirmar: 'Salvar', max: 24 });
  if (nome) enviar('nome', { nome });
}

// ───────── instalar como app ─────────

let pedidoInstalar = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; });
export const podeInstalar = () => Boolean(pedidoInstalar) || (/iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone);
export async function instalarApp() {
  if (pedidoInstalar) {
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice.catch(() => {});
    pedidoInstalar = null;
    return;
  }
  aviso('No Safari: toque em Compartilhar e depois em "Adicionar à Tela de Início".', { tempo: 7000 });
}
// Service worker é só pro site/PWA: dentro do aplicativo os arquivos já estão no aparelho.
if (!window.Capacitor?.isNativePlatform?.() && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Botão voltar do Android dentro do aplicativo: volta na navegação em vez de fechar direto.
try {
  window.Capacitor?.Plugins?.App?.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack || location.hash !== '#/') history.back();
    else window.Capacitor.Plugins.App.exitApp();
  });
} catch { /* sem plugin: comportamento padrão */ }

// ───────── começo ─────────

async function comecar() {
  carregando();
  // links antigos do !jogar (?l=...) não entram mais em conta nenhuma: só limpa o endereço
  if (location.search) history.replaceState(null, '', `/${location.hash}`);
  conectar();
  rotear();
}
comecar();
