// Sala: placar, tabuleiro, pedidos pra jogar, chat e quem está assistindo.
import { tocar } from '../sons.js';
import { estado, enviar, abrirSala, fecharSala } from '../net.js';
import { esc, inicial, I, folha, opcoes, aviso, copiar, hora } from '../ui.js';
import { JOGOS, mini } from '../jogos/index.js';
import { ir, voltar } from '../app.js';
import { NIVEIS_BOT } from './novo.js';

const lidas = new Map(); // sala → última mensagem vista

export default function sala(app, { id }) {
  let chat = null; // folha do chat aberta
  let convidou = false;

  app.innerHTML = `
    <header class="topo"><button class="icone-btn" id="voltar" aria-label="Voltar">${I.voltar}</button>
      <div class="titulo"><b id="t-jogo">Sala</b><small>Sala ${esc(id)}</small></div>
      <button class="icone-btn" id="compartilhar" aria-label="Compartilhar">${I.compartilhar}</button></header>
    <main class="tela"><div class="sala entrar" id="corpo"><div class="carregando"><div class="giro"></div></div></div></main>`;

  abrirSala(id);
  app.querySelector('#voltar').onclick = () => sair();
  app.querySelector('#compartilhar').onclick = () => compartilhar();

  const link = () => `${location.origin}/#/sala/${id}`;

  function compartilhar() {
    const s = estado.sala;
    const lista = [{ icone: I.copiar, texto: 'Copiar link da sala', acao: () => copiar(link()) }];
    if (navigator.share) lista.push({ icone: I.compartilhar, texto: 'Compartilhar...', acao: () => navigator.share({ title: 'Shimo Games', text: `Bora jogar ${s?.nomeJogo || ''}?`, url: link() }).catch(() => {}) });
    if (s?.voce.lugar !== null && s?.voce.logado) lista.push({ icone: I.convidar, texto: 'Chamar um amigo', acao: chamarAmigo });
    opcoes('Compartilhar sala', lista);
  }

  function chamarAmigo() {
    const amigos = estado.lobby.amigos;
    if (!amigos.length) return aviso('Adicione amigos na aba Amigos pra chamar daqui.');
    opcoes('Chamar pra jogar', amigos.map((a) => ({
      icone: `<span class="avatar p">${inicial(a.nome)}${a.online ? '<span class="ponto"></span>' : ''}</span>`,
      texto: `${a.nome}${a.online ? '' : ' (offline: recebe no WhatsApp)'}`,
      acao: () => enviar('sala.convidar', { amigo: a.id }),
    })));
  }

  function sair() {
    const s = estado.sala;
    if (s && s.estado === 'jogando' && s.voce.lugar !== null) {
      return opcoes('Sair da partida?', [
        { icone: I.sair, texto: 'Sair e perder a partida', perigo: true, acao: () => { fecharSala(); voltar('/'); } },
        { icone: I.jogar, texto: 'Continuar jogando', acao: () => {} },
      ]);
    }
    fecharSala();
    voltar('/');
  }

  // ───────── partes da tela ─────────

  function cartaoJogador(s, lugar) {
    const j = s.jogadores[lugar];
    const lado = lugar === 1 ? 'dir' : '';
    if (!j) return `<div class="jogador vazio ${lado}">vaga livre</div>`;
    const vez = s.estado === 'jogando' && s.vez === lugar;
    const eu = j.id === estado.eu?.id;
    const sub = j.bot ? `bot · ${j.bot}` : !j.online ? 'saiu' : s.estado === 'fim' && j.revanche ? 'quer revanche' : j.id === s.dono ? 'dono' : 'jogador';
    return `<button class="jogador ${lado} ${vez ? 'vez' : ''}" data-lugar="${lugar}">
      <span class="peca">${JOGOS[s.jogo]?.pecaDoLugar?.(s, lugar) || JOGOS[s.jogo]?.pecas[lugar] || ''}</span>
      <span class="info"><b>${esc(eu ? 'Você' : j.nome)}</b><small>${esc(sub)}</small></span></button>`;
  }

  function situacao(s) {
    const meu = s.voce.lugar;
    const nome = (l) => (s.jogadores[l]?.id === estado.eu?.id ? 'você' : s.jogadores[l]?.nome || '—');
    if (s.estado === 'esperando') {
      if (!s.jogadores[1]) return [s.voce.dono ? 'Esperando alguém pedir pra jogar' : 'Aguardando jogador', ''];
      return ['Pronto pra começar', ''];
    }
    const especial = JOGOS[s.jogo]?.situacao?.(s, nome);
    if (especial) return especial;
    if (s.estado === 'jogando') {
      const extra = JOGOS[s.jogo]?.prefixo?.(s, nome) || '';
      const passou = s.g?.passou != null && s.g.passou !== s.vez ? '' : s.g?.passou != null ? `${nome(s.g.passou)} passou a vez · ` : '';
      const xeque = s.jogo === 'xadrez' && s.g?.xeque != null ? 'Xeque! ' : '';
      if (meu !== null && s.vez === meu) return [`${extra}${passou}${xeque}Sua vez`, 'sua'];
      if (s.jogadores[s.vez]?.bot) return [`${extra}${passou}${xeque}${s.pensando ? 'Shimo está pensando' : 'Vez do Shimo'}`, s.pensando ? 'pensa' : ''];
      return [`${extra}${passou}${xeque}Vez de ${nome(s.vez)}`, ''];
    }
    const r = s.resultado || {};
    const motivo = r.motivo ? ` · ${r.motivo}` : '';
    if (r.vencedor === null || r.vencedor === undefined) return [`Empate${motivo}`, ''];
    const venceu = r.vencedorNome && s.jogadores[meu]?.nome === r.vencedorNome && meu !== null;
    const wo = r.wo ? ' por W.O.' : motivo;
    if (meu !== null && venceu) return [`Você venceu${wo}`, 'ganhou'];
    if (meu !== null && s.jogadores[meu] && !r.wo) return ['Você perdeu', 'perdeu'];
    return [`${r.vencedorNome || 'Alguém'} venceu${wo}`, ''];
  }

  function acoes(s) {
    const v = s.voce;
    const outro = s.jogadores[1 - (v.lugar ?? 0)];
    const html = [];
    if (v.lugar === null) {
      if (!v.logado) html.push(`<button class="btn primario cheio" data-a="entrar">Entrar pra jogar</button>`);
      else if (!s.jogadores[1] || s.jogadores[1].bot) html.push(v.pediu
        ? '<button class="btn cheio" data-a="cancelar">Cancelar pedido</button>'
        : `<button class="btn primario cheio" data-a="pedir">${I.jogar} Pedir pra jogar</button>`);
      return html.join('');
    }
    if (s.estado === 'fim' && s.jogadores[0] && s.jogadores[1]) {
      const eu = s.jogadores[v.lugar];
      html.push(eu?.revanche
        ? `<button class="btn cheio" disabled>Esperando ${esc(outro?.nome || '')}...</button>`
        : `<button class="btn primario cheio" data-a="revanche">${I.jogar} Jogar de novo</button>`);
    }
    if (s.estado === 'esperando' && v.dono && !s.jogadores[1]) {
      html.push(`<div class="btns"><button class="btn primario" data-a="chamar">${I.convidar} Chamar amigo</button><button class="btn" data-a="bot">${I.robo} Jogar com bot</button></div>`);
    }
    if (v.dono && s.estado !== 'jogando') {
      const segundo = s.jogadores[1];
      const direita = segundo?.bot ? `<button class="btn" data-a="bot">${I.robo} Nível do bot</button>`
        : segundo ? '<button class="btn" data-a="liberar">Liberar vaga</button>'
          : `<button class="btn" data-a="copiar">${I.copiar} Copiar link</button>`;
      html.push(`<div class="btns"><button class="btn" data-a="trocar">${I.trocar} Trocar jogo</button>${direita}</div>`);
    }
    return html.join('');
  }

  function naoLidas(s) {
    const visto = lidas.get(s.id) || 0;
    return s.chat.filter((m) => m.id > visto && !m.sistema && m.de !== estado.eu?.id && !m.apagada).length;
  }

  function desenhar() {
    const s = estado.sala;
    const corpo = app.querySelector('#corpo');
    if (!s) return;
    app.querySelector('#t-jogo').textContent = s.nomeJogo;

    // convite pendente (veio de "Chamar pra jogar" num amigo)
    const pendente = sessionStorage.getItem('sg.convidar');
    if (pendente && s.voce.dono && !convidou) {
      convidou = true;
      sessionStorage.removeItem('sg.convidar');
      enviar('sala.convidar', { amigo: pendente });
    }

    if (!corpo.querySelector('.placar')) {
      corpo.innerHTML = `
        <div class="sala-jogo">
          <div class="placar" id="placar"></div>
          <div class="situacao" id="situacao"></div>
          <div class="tabuleiro-area"><div class="tabuleiro" id="tabuleiro"></div></div>
        </div>
        <div class="sala-lado">
          <div id="pedidos"></div>
          <div id="resultado"></div>
          <div class="acoes-sala" id="acoes"></div>
          <div class="chat-painel"><div class="cabeca-chat">Chat da sala</div>${htmlChat()}</div>
          <div class="barra-sala">
            <button class="btn" id="b-chat">${I.chat} Chat</button>
            <button class="btn" id="b-olho">${I.olho} <span id="n-olho">0</span></button>
            <button class="btn" id="b-sair">${I.sair} Sair</button>
          </div>
        </div>`;
      ligarChat(corpo.querySelector('.chat-painel'));
      corpo.querySelector('#b-chat').onclick = abrirChat;
      corpo.querySelector('#b-olho').onclick = verQuemAssiste;
      corpo.querySelector('#b-sair').onclick = sair;
    }

    // pedidos pra jogar (só o dono vê)
    corpo.querySelector('#pedidos').innerHTML = s.pedidos.map((p) => `
      <div class="cartao pedido"><span class="avatar">${inicial(p.nome)}</span>
        <span class="meio"><b>${esc(p.nome)}</b><small>quer jogar</small></span>
        <button class="btn pequeno" data-recusar="${esc(p.id)}">Recusar</button>
        <button class="btn pequeno primario" data-aceitar="${esc(p.id)}">Aceitar</button></div>`).join('');
    corpo.querySelectorAll('[data-aceitar]').forEach((b) => { b.onclick = () => enviar('sala.aceitar', { id: b.dataset.aceitar }); });
    corpo.querySelectorAll('[data-recusar]').forEach((b) => { b.onclick = () => enviar('sala.recusar', { id: b.dataset.recusar }); });

    // placar
    const [p0, p1] = s.jogadores;
    corpo.querySelector('#placar').innerHTML = `${cartaoJogador(s, 0)}
      <div class="pontos">${p0?.pontos ?? 0}<i>–</i>${p1?.pontos ?? 0}</div>${cartaoJogador(s, 1)}`;
    corpo.querySelectorAll('.jogador[data-lugar]').forEach((b) => { b.onclick = () => tocarJogador(s.jogadores[b.dataset.lugar]); });

    const [texto, classe] = situacao(s);
    const sit = corpo.querySelector('#situacao');
    if (sit.dataset.texto !== texto) {
      sit.dataset.texto = texto;
      sit.innerHTML = `${esc(texto)}${classe === 'pensa' ? ' <span class="pensando"><i></i><i></i><i></i></span>' : ''}`;
      sit.className = `situacao troca ${classe}`;
    }

    // faixa do resultado (só no fim)
    const res = corpo.querySelector('#resultado');
    const chaveRes = s.estado === 'fim' ? `${texto}` : '';
    if (res.dataset.chave !== chaveRes) {
      res.dataset.chave = chaveRes;
      res.innerHTML = s.estado === 'fim' ? `<div class="resultado ${classe === 'perdeu' ? 'perdeu' : ''}"><b>${esc(texto)}</b>
        <small>${esc(s.jogadores[0]?.nome || '—')} ${s.jogadores[0]?.pontos ?? 0} × ${s.jogadores[1]?.pontos ?? 0} ${esc(s.jogadores[1]?.nome || '—')}</small></div>` : '';
      if (s.estado === 'fim' && classe === 'ganhou' && navigator.vibrate) navigator.vibrate([20, 60, 40]);
      if (s.estado === 'fim' && classe) tocar(classe === 'ganhou' ? 'vitoria' : 'derrota', { jogada: true });
    }

    // tabuleiro
    const minhaVez = s.estado === 'jogando' && s.voce.lugar !== null && s.vez === s.voce.lugar;
    JOGOS[s.jogo]?.desenhar(corpo.querySelector('#tabuleiro'), s, minhaVez, (jogada) => {
      if (navigator.vibrate) navigator.vibrate(8);
      enviar('sala.jogar', { jogada });
    });

    // ações
    const acoesEl = corpo.querySelector('#acoes');
    acoesEl.innerHTML = acoes(s);
    acoesEl.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = () => ({
        entrar: () => ir(`/login?depois=/sala/${s.id}`),
        pedir: () => enviar('sala.pedir'),
        cancelar: () => enviar('sala.cancelar'),
        revanche: () => enviar('sala.revanche'),
        chamar: chamarAmigo,
        copiar: () => copiar(link()),
        liberar: () => enviar('sala.liberar'),
        trocar: trocarJogo,
        bot: escolherBot,
      }[b.dataset.a]?.());
    });

    // barra
    if (painelVisivel()) desenharChat(corpo.querySelector('.chat-painel .msgs'));
    const n = naoLidas(s);
    corpo.querySelector('#b-chat').innerHTML = `${I.chat} Chat${n ? ` <span class="num">${n > 9 ? '9+' : n}</span>` : ''}`;
    corpo.querySelector('#n-olho').textContent = s.espectadores.length;
    if (chat) desenharChat(chat.el.querySelector('.msgs'));
  }

  function escolherBot() {
    const s = estado.sala;
    opcoes(s?.jogadores[1]?.bot ? 'Nível do bot' : 'Jogar com o bot', [
      ...NIVEIS_BOT.map(([id, nome]) => ({ icone: I.robo, texto: `${nome}${s?.bot === id && s?.jogadores[1]?.bot ? ' (atual)' : ''}`, acao: () => enviar('sala.bot', { nivel: id }) })),
      ...(s?.jogadores[1]?.bot ? [{ icone: I.sair, texto: 'Tirar o bot', perigo: true, acao: () => enviar('sala.bot', { nivel: null }) }] : []),
    ]);
  }

  function trocarJogo() {
    opcoes('Trocar jogo', estado.jogos.map((j) => ({
      icone: `<span class="mini" style="width:32px;height:32px;border-radius:9px">${mini(j.id)}</span>`,
      texto: j.nome,
      acao: () => enviar('sala.trocarJogo', { jogo: j.id }),
    })));
  }

  function tocarJogador(j) {
    if (j?.bot && estado.sala?.voce.dono && estado.sala.estado !== 'jogando') return escolherBot();
    if (!j || j.bot || j.id === estado.eu?.id || !estado.eu) return;
    const amigo = estado.lobby.amigos.some((a) => a.id === j.id);
    const lista = [];
    if (!amigo) lista.push({ icone: I.mais, texto: 'Adicionar amigo', acao: () => enviar('amigo.adicionar', { id: j.id }) });
    if (estado.sala?.voce.dono && estado.sala.jogadores[1]?.id === j.id && estado.sala.estado !== 'jogando') {
      lista.push({ icone: I.sair, texto: 'Liberar a vaga', acao: () => enviar('sala.liberar') });
    }
    if (lista.length) opcoes(j.nome, lista);
  }

  function verQuemAssiste() {
    const s = estado.sala;
    if (!s) return;
    const f = folha({
      titulo: `Assistindo (${s.espectadores.length})`,
      html: `<div class="corpo">${s.espectadores.length ? `<div class="lista">${s.espectadores.map((e) => `
        <div class="linha"><span class="avatar">${inicial(e.nome)}</span><span class="meio"><b>${esc(e.nome)}</b>
        <small>${e.id ? 'assistindo' : 'sem conta'}</small></span></div>`).join('')}</div>` : '<div class="vazio">Ninguém assistindo agora.</div>'}</div>`,
    });
    return f;
  }

  // ───────── chat ─────────

  function htmlChat() {
    return `<div class="chat"><div class="msgs"></div>
      ${estado.eu ? `<form><div class="campo"><input maxlength="300" placeholder="Mensagem" autocomplete="off" enterkeyhint="send"></div>
      <button type="submit" aria-label="Enviar">${I.enviar}</button></form>` : '<div class="vazio pequeno">Entre na sua conta pra conversar.</div>'}</div>`;
  }

  function ligarChat(raiz) {
    const form = raiz.querySelector('form');
    if (!form) return;
    form.onsubmit = (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const t = input.value.trim();
      if (!t) return;
      enviar('chat', { texto: t });
      input.value = '';
      input.focus();
    };
  }

  const painelVisivel = () => matchMedia('(min-width: 980px)').matches;

  function abrirChat() {
    chat = folha({ titulo: 'Chat da sala', html: htmlChat(), aoFechar: () => { chat = null; desenhar(); } });
    ligarChat(chat.el);
    desenharChat(chat.el.querySelector('.msgs'), true);
  }

  function desenharChat(caixa, rolar = false) {
    const s = estado.sala;
    if (!s || !caixa) return;
    const noFim = rolar || caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 60;
    caixa.innerHTML = s.chat.length ? s.chat.map((m) => {
      if (m.sistema) return `<div class="sis ${m.admin ? 'admin' : ''}">${esc(m.texto)}</div>`;
      const minha = m.de === estado.eu?.id;
      return `<div class="msg ${minha ? 'minha' : ''} ${m.apagada ? 'apagada' : ''}">
        <small>${minha ? '' : `${esc(m.nome)} · `}${hora(m.em)}</small>
        <p>${m.apagada ? 'mensagem apagada' : esc(m.texto)}</p></div>`;
    }).join('') : '<div class="vazio">Nenhuma mensagem ainda.</div>';
    if (noFim) caixa.scrollTop = caixa.scrollHeight;
    const ultima = s.chat.at(-1);
    if (ultima && caixa.offsetParent) lidas.set(s.id, ultima.id); // só conta como lida se está aparecendo
  }

  desenhar();
  return {
    atualizar(m) {
      if (m !== 'sala' && m !== 'lobby' && m !== 'eu') return;
      if (m === 'sala' && !estado.sala) return mostrarFechada();
      desenhar();
    },
    sair() { chat?.fechar(true); },
  };

  function mostrarFechada() {
    app.querySelector('#corpo').innerHTML = `<div class="vazio" style="margin-top:20vh">${I.vazio}Essa sala não está mais aberta.<br><br>
      <button class="btn primario" id="inicio">Voltar ao início</button></div>`;
    app.querySelector('#inicio').onclick = () => ir('/', { trocar: true });
  }
}
