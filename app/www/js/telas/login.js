// Entrar com usuário e senha, ou criar conta (nome, usuário, senha e, se quiser, o número).
// O login fica salvo no aparelho: não precisa entrar de novo.
import { api, enviar, salvarSessao, estado, assinar, tentarDeNovo, versaoApp } from '../net.js';
import { esc, LOGO, aviso } from '../ui.js';
import { ir, depoisDoLogin } from '../app.js';

/** (11) 98888-1111 enquanto digita. */
function formatar(d) {
  d = d.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

const OLHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';

export default function login(app) {
  let modo = 'entrar';
  const dados = { usuario: '', senha: '', nome: '', telefone: '' };
  let espera = null;
  const destino = depoisDoLogin();
  const podeAssistir = destino.startsWith('/sala/');

  const campoSenha = (id, auto) => `<div class="campo"><input id="${id}" type="password" autocomplete="${auto}" maxlength="64" placeholder="••••••">
    <button type="button" class="ver-senha" aria-label="Mostrar senha">${OLHO}</button></div>`;

  function ligarOlhos() {
    app.querySelectorAll('.ver-senha').forEach((b) => {
      b.onclick = () => {
        const i = b.parentElement.querySelector('input');
        i.type = i.type === 'password' ? 'text' : 'password';
        b.classList.toggle('on', i.type === 'text');
      };
    });
  }

  function tela(erro = '') {
    clearInterval(espera);
    const criar = modo === 'criar';
    app.innerHTML = `<main class="tela"><div class="login entrar">
      ${LOGO}
      <h1>Shimo Games</h1>
      <p class="sub">${criar ? 'Crie sua conta. É rapidinho.' : 'Entre na sua conta pra jogar.'}</p>
      <div class="sem-conexao-aviso" id="aviso-conexao" hidden></div>
      <div class="abas-login" role="tablist">
        <button role="tab" data-modo="entrar" class="${criar ? '' : 'on'}">Entrar</button>
        <button role="tab" data-modo="criar" class="${criar ? 'on' : ''}">Criar conta</button>
        <span class="marcador" style="transform:translateX(${criar ? 100 : 0}%)"></span>
      </div>
      <form id="f" autocomplete="on">
        ${criar ? `<label class="rotulo" for="nome">Seu nome</label>
        <div class="campo"><input id="nome" autocomplete="nickname" maxlength="24" placeholder="Como os outros vão te ver" value="${esc(dados.nome)}"></div>` : ''}
        <label class="rotulo" for="usuario">Usuário</label>
        <div class="campo"><span>@</span><input id="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="${criar ? 'ex: joao.silva' : 'seu usuário'}" value="${esc(dados.usuario)}"></div>
        <label class="rotulo" for="senha">Senha</label>
        ${campoSenha('senha', criar ? 'new-password' : 'current-password')}
        ${criar ? `<label class="rotulo" for="tel">WhatsApp <em>opcional</em></label>
        <div class="campo"><span>+55</span><input id="tel" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(11) 98888-1111" value="${esc(formatar(dados.telefone))}"></div>
        <p class="dica">Com o número você recebe convites no WhatsApp. Se já jogava antes, coloque o mesmo número pra manter seu placar.</p>` : ''}
        <div class="erro-campo">${esc(erro)}</div>
        <div class="acoes"><button class="btn solido cheio" type="submit">${criar ? 'Criar conta' : 'Entrar'}</button></div>
      </form>
      ${podeAssistir ? '<div class="rodape"><button id="assistir">Só assistir, sem entrar</button></div>' : ''}
      <div class="versao-app" id="versao-app"></div>
    </div></main>`;
    // versão instalada, discreta no rodapé: acaba a dúvida "atualizou ou não?"
    versaoApp().then((v) => { const el = app.querySelector('#versao-app'); if (el && v) el.textContent = `Shimo Games ${v}`; });

    ligarOlhos();
    app.querySelectorAll('[data-modo]').forEach((b) => {
      b.onclick = () => { if (b.dataset.modo !== modo) { guardar(); modo = b.dataset.modo; tela(); } };
    });
    const tel = app.querySelector('#tel');
    if (tel) tel.oninput = () => { tel.value = formatar(tel.value); };
    const usuario = app.querySelector('#usuario');
    usuario.oninput = () => { usuario.value = usuario.value.toLowerCase().replace(/\s/g, ''); };
    app.querySelector('#senha').value = dados.senha;
    app.querySelector('#f').onsubmit = (e) => { e.preventDefault(); guardar(); enviarForm(); };
    app.querySelector('#assistir')?.addEventListener('click', () => ir(destino, { trocar: true }));
    pintarConexao();
  }

  function guardar() {
    const v = (id) => app.querySelector(`#${id}`)?.value;
    dados.usuario = (v('usuario') ?? dados.usuario).trim().replace(/^@/, '');
    dados.senha = v('senha') ?? dados.senha;
    if (modo === 'criar') {
      dados.nome = (v('nome') ?? dados.nome).trim();
      dados.telefone = (v('tel') ?? dados.telefone).replace(/\D/g, '');
    }
  }

  async function enviarForm() {
    if (!estado.conectado && ['sem-internet', 'servidor-desligado', 'inacessivel', 'instavel'].includes(estado.faseConexao)) {
      pintarConexao();
      tela(`${estado.mensagemConexao} Ligue o servidor no Shimo Lab e tente de novo.`);
      return;
    }
    const btn = app.querySelector('button[type=submit]');
    const texto = btn.textContent;
    btn.disabled = true;
    btn.textContent = modo === 'criar' ? 'Criando...' : 'Entrando...';
    try {
      if (modo === 'entrar') {
        if (!dados.usuario || !dados.senha) throw new Error('Digite usuário e senha.');
        entrou(await api('/api/entrar', { usuario: dados.usuario, senha: dados.senha }));
      } else {
        if (dados.telefone && dados.telefone.length < 10) throw new Error('Número: DDD + número (ou deixe em branco).');
        const r = await api('/api/cadastrar', { ...dados, telefone: dados.telefone ? `55${dados.telefone}` : '' });
        if (r.precisaCodigo) return codigo(r.antiga);
        entrou(r);
      }
    } catch (err) {
      tela(err.message);
      if (modo === 'entrar' && /senha/.test(err.message)) app.querySelector('#senha')?.focus();
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.textContent = texto; }
    }
  }

  /** Confirmar o número com o código que chega no WhatsApp. */
  function codigo(antiga, erro = '') {
    app.innerHTML = `<main class="tela"><div class="login entrar">
      ${LOGO}
      <h1>Confirme o número</h1>
      <p class="sub">Mandamos um código de 6 dígitos pro WhatsApp ${esc(formatar(dados.telefone))}.${antiga ? ' Achamos sua conta antiga: o placar e os amigos continuam.' : ''}</p>
      <form id="f">
        <div class="campo codigo"><input id="cod" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></div>
        <div class="erro-campo">${esc(erro)}</div>
        <div class="acoes"><button class="btn solido cheio" type="submit">Confirmar</button></div>
      </form>
      <div class="rodape"><span id="reenviar"></span> · <button id="voltar">Voltar</button></div>
    </div></main>`;
    const input = app.querySelector('#cod');
    setTimeout(() => input.focus(), 200);
    const confirmar = async () => {
      const cod = input.value.replace(/\D/g, '');
      if (cod.length !== 6) return;
      input.blur();
      try {
        entrou(await api('/api/cadastrar', { ...dados, telefone: `55${dados.telefone}`, codigo: cod }));
      } catch (err) { codigo(antiga, err.message); }
    };
    input.oninput = () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); if (input.value.length === 6) confirmar(); };
    app.querySelector('#f').onsubmit = (e) => { e.preventDefault(); confirmar(); };
    app.querySelector('#voltar').onclick = () => tela();
    contagem(antiga);
  }

  function contagem(antiga) {
    clearInterval(espera);
    let s = 60;
    const el = app.querySelector('#reenviar');
    const pintar = () => {
      if (s > 0) { el.textContent = `Reenviar em ${s}s`; return; }
      clearInterval(espera);
      el.innerHTML = '<button>Reenviar código</button>';
      el.querySelector('button').onclick = async () => {
        try {
          await api('/api/cadastrar', { ...dados, telefone: `55${dados.telefone}` });
          aviso('Código reenviado.');
          contagem(antiga);
        } catch (err) { aviso(err.message, { tipo: 'erro' }); }
      };
    };
    pintar();
    espera = setInterval(() => { s -= 1; pintar(); }, 1000);
  }

  function entrou(r) {
    clearInterval(espera);
    salvarSessao(r.sessao);
    // o app muda de tela sozinho quando o servidor confirmar quem é (evento "eu")
    enviar('ola', { sessao: r.sessao });
  }

  /** Sem servidor não dá pra entrar nem criar conta: avisa na tela, sem erro confuso. */
  function pintarConexao() {
    const el = app.querySelector('#aviso-conexao');
    if (!el) return;
    const problema = !estado.conectado && ['sem-internet', 'servidor-desligado', 'inacessivel', 'instavel'].includes(estado.faseConexao);
    el.hidden = !problema;
    if (problema) el.innerHTML = `<b>${esc(estado.mensagemConexao)}</b> Entrar e criar conta só funciona com o servidor ligado. <button type="button" id="tentar-conexao" style="text-decoration:underline">Tentar de novo</button>`;
    el.querySelector('#tentar-conexao')?.addEventListener('click', () => tentarDeNovo());
  }
  const desassinar = assinar((motivo) => { if (motivo === 'conexao') pintarConexao(); });

  tela();
  pintarConexao();
  return { sair: () => { clearInterval(espera); desassinar(); } };
}
