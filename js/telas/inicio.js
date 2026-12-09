// Início: destaque, catálogo de jogos, salas abertas agora e quem está online.
import { estado, enviar } from '../net.js';
import { esc, inicial, I, LOGO, opcoes } from '../ui.js';
import { mini } from '../jogos/index.js';
import { SOLO } from '../solo/index.js';
import { ir, topoRolou } from '../app.js';

export default function inicio(app) {
  app.innerHTML = `
    <header class="topo"><div class="marca">${LOGO.replace('class="logo"', 'width="30" height="30"')}<b>Shimo Games</b></div>
      <button class="icone-btn" id="perfil" aria-label="Perfil"></button></header>
    <main class="tela"><div class="conteudo entrar">
      <section class="hero" style="--i:0">
        <h1 id="ola">Olá</h1>
        <p id="resumo"></p>
        <div class="btns"><button class="btn solido" id="criar">${I.mais} Criar sala</button><button class="btn" id="chamar">${I.convidar} Chamar amigo</button></div>
      </section>
      <section class="secao" style="--i:1"><div class="secao-topo"><h2>Jogos</h2></div><div class="catalogo cascata" id="catalogo"></div></section>
      <div class="inicio-cols" style="--i:2">
        <section class="secao"><div class="secao-topo"><h2>Salas agora</h2><span id="n-salas"></span></div><div id="salas"></div></section>
        <section class="secao"><div class="secao-topo"><h2>Online</h2><span id="n-online"></span></div><div id="online"></div></section>
      </div>
    </div></main>`;
  topoRolou(app);
  app.querySelector('#criar').onclick = () => ir('/novo');
  app.querySelector('#perfil').onclick = () => ir('/perfil');
  app.querySelector('#chamar').onclick = () => {
    const amigos = estado.lobby.amigos;
    if (!amigos.length) return ir('/amigos');
    opcoes('Chamar pra jogar', amigos.map((a) => ({
      icone: `<span class="avatar p">${inicial(a.nome)}${a.online ? '<span class="ponto"></span>' : ''}</span>`,
      texto: `${a.nome}${a.online ? '' : ' (pelo WhatsApp)'}`,
      acao: () => ir(`/novo?chamar=${a.id}`),
    })));
  };

  function catalogo() {
    const duelos = estado.jogos.map((j) => `<button class="jogo-tile" data-jogo="${esc(j.id)}">
      <span class="tag">duelo</span><span class="arte">${mini(j.id)}</span>
      <span><b>${esc(j.nome)}</b><small>${esc(j.descricao)}</small></span></button>`);
    const solos = Object.values(SOLO).map((j) => `<a class="jogo-tile" href="#/solo/${j.id}">
      <span class="tag">solo</span><span class="arte">${j.mini}</span>
      <span><b>${esc(j.nome)}</b><small>${esc(j.descricao)}</small></span></a>`);
    app.querySelector('#catalogo').innerHTML = [...duelos, ...solos].join('');
    app.querySelectorAll('[data-jogo]').forEach((b) => { b.onclick = () => ir(`/novo?jogo=${b.dataset.jogo}`); });
  }

  function atualizar() {
    const { eu, lobby } = estado;
    const amigosOn = lobby.amigos.filter((a) => a.online).length;
    app.querySelector('#perfil').innerHTML = `<span class="avatar p">${inicial(eu?.nome)}</span>`;
    app.querySelector('#ola').textContent = `Olá, ${eu?.nome?.split(' ')[0] || 'visitante'}`;
    app.querySelector('#resumo').textContent = amigosOn
      ? `${amigosOn} ${amigosOn === 1 ? 'amigo online agora' : 'amigos online agora'}. Bora jogar?`
      : 'Crie uma sala, jogue contra o Shimo ou chame alguém.';

    // salas
    const salas = lobby.salas;
    app.querySelector('#n-salas').textContent = salas.length || '';
    app.querySelector('#salas').innerHTML = salas.length
      ? `<div class="lista cascata">${salas.map((s) => {
        const [a, b] = s.jogadores;
        const quem = b ? `${esc(a?.nome || '—')} × ${esc(b.nome)}` : `${esc(a?.nome || '—')} esperando`;
        const etiqueta = s.estado === 'jogando' ? '<span class="etiqueta vivo">Ao vivo</span>' : s.estado === 'fim' ? '<span class="etiqueta">Fim</span>' : '<span class="etiqueta">Aberta</span>';
        return `<a class="linha" href="#/sala/${esc(s.id)}"><span class="mini">${mini(s.jogo)}</span>
          <span class="meio"><b>${esc(s.nomeJogo)}</b><small>${quem}${s.espectadores ? ` · ${s.espectadores} assistindo` : ''}</small></span>
          <span class="lado">${etiqueta}</span></a>`;
      }).join('')}</div>`
      : `<div class="lista"><div class="vazio">${I.vazio}Nenhuma sala aberta.<br>Crie uma e chame alguém.</div></div>`;

    // online
    const online = lobby.online.filter((o) => o.id !== eu?.id);
    app.querySelector('#n-online').textContent = online.length || '';
    app.querySelector('#online').innerHTML = online.length
      ? `<div class="lista cascata">${online.map((o, i) => `<button class="linha" data-i="${i}">
          <span class="avatar">${inicial(o.nome)}<span class="ponto"></span></span>
          <span class="meio"><b>${esc(o.nome)}</b><small>${esc(o.status?.texto || '')}</small></span>
          <span class="lado">${I.seta}</span></button>`).join('')}</div>`
      : `<div class="lista"><div class="vazio">${I.amigos}Só você por aqui agora.</div></div>`;
    app.querySelectorAll('#online .linha').forEach((b) => {
      b.onclick = () => {
        const o = online[b.dataset.i];
        const amigo = lobby.amigos.some((a) => a.id === o.id);
        const lista = [];
        if (o.status?.sala) lista.push({ icone: I.olho, texto: 'Ir pra sala', acao: () => ir(`/sala/${o.status.sala}`) });
        if (amigo) lista.push({ icone: I.convidar, texto: 'Chamar pra jogar', acao: () => ir(`/novo?chamar=${o.id}`) });
        else lista.push({ icone: I.mais, texto: 'Adicionar amigo', acao: () => enviar('amigo.adicionar', { id: o.id }) });
        opcoes(o.nome, lista);
      };
    });
  }

  catalogo();
  atualizar();
  return {
    atualizar: (m) => {
      if (m === 'eu') catalogo();
      if (m === 'lobby' || m === 'eu') atualizar();
    },
  };
}
