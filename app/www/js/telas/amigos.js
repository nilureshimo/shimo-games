// Amigos: pedidos, lista com quem está online, chamar pra jogar.
import { estado, enviar } from '../net.js';
import { esc, inicial, I, opcoes, perguntar, tempoAtras } from '../ui.js';
import { ir, topoRolou } from '../app.js';

export default function amigos(app) {
  app.innerHTML = `
    <header class="topo"><div class="titulo"><b>Amigos</b></div>
      <button class="icone-btn" id="add" aria-label="Adicionar amigo">${I.mais}</button></header>
    <main class="tela"><div class="conteudo entrar">
      <div id="pedidos"></div>
      <section class="secao" style="margin-top:8px"><div class="secao-topo"><h2>Seus amigos</h2><span id="n"></span></div><div id="lista"></div></section>
    </div></main>`;
  topoRolou(app);

  app.querySelector('#add').onclick = async () => {
    const usuario = await perguntar({
      titulo: 'Adicionar amigo',
      rotulo: 'Usuário da pessoa',
      prefixo: '@',
      confirmar: 'Enviar pedido',
      max: 21,
    });
    if (usuario) enviar('amigo.adicionar', { usuario: usuario.replace(/^@/, '').toLowerCase() });
  };

  function atualizar() {
    const { amigos: lista, pedidos } = estado.lobby;
    app.querySelector('#pedidos').innerHTML = pedidos.length ? `
      <section class="secao" style="margin-top:4px"><div class="secao-topo"><h2>Pedidos</h2><span>${pedidos.length}</span></div>
      <div class="lista">${pedidos.map((p) => `<div class="linha"><span class="avatar">${inicial(p.nome)}</span>
        <span class="meio"><b>${esc(p.nome)}</b><small>quer ser seu amigo</small></span>
        <span class="lado"><button class="btn pequeno" data-recusar="${esc(p.id)}">Recusar</button>
        <button class="btn pequeno primario" data-aceitar="${esc(p.id)}">Aceitar</button></span></div>`).join('')}</div></section>` : '';
    app.querySelectorAll('[data-aceitar]').forEach((b) => { b.onclick = () => enviar('amigo.aceitar', { id: b.dataset.aceitar }); });
    app.querySelectorAll('[data-recusar]').forEach((b) => { b.onclick = () => enviar('amigo.recusar', { id: b.dataset.recusar }); });

    const on = lista.filter((a) => a.online).length;
    app.querySelector('#n').textContent = lista.length ? `${on} online` : '';
    app.querySelector('#lista').innerHTML = lista.length
      ? `<div class="lista">${lista.map((a, i) => `<button class="linha" data-i="${i}">
          <span class="avatar">${inicial(a.nome)}<span class="ponto ${a.online ? '' : 'off'}"></span></span>
          <span class="meio"><b>${esc(a.nome)}</b><small>${a.online ? esc(a.status?.texto || 'online') : `visto ${tempoAtras(a.visto) || 'há um tempo'}`}</small></span>
          <span class="lado">${I.seta}</span></button>`).join('')}</div>`
      : `<div class="lista"><div class="vazio">${I.amigos}Você ainda não tem amigos aqui.<br>Toque em + e adicione pelo @usuário da pessoa.</div></div>`;
    app.querySelectorAll('#lista .linha').forEach((b) => {
      b.onclick = () => {
        const a = lista[b.dataset.i];
        const op = [];
        if (a.status?.sala) op.push({ icone: I.olho, texto: 'Ir pra sala dele', acao: () => ir(`/sala/${a.status.sala}`) });
        op.push({ icone: I.convidar, texto: a.online ? 'Chamar pra jogar' : 'Chamar pra jogar (pelo WhatsApp)', acao: () => ir(`/novo?chamar=${a.id}`) });
        op.push({ icone: I.lixo, texto: 'Remover amigo', perigo: true, acao: () => confirmarRemover(a) });
        opcoes(a.nome, op);
      };
    });
  }

  function confirmarRemover(a) {
    opcoes(`Remover ${a.nome}?`, [
      { icone: I.lixo, texto: 'Remover dos amigos', perigo: true, acao: () => enviar('amigo.remover', { id: a.id }) },
      { icone: I.voltar, texto: 'Cancelar', acao: () => {} },
    ]);
  }

  atualizar();
  return { atualizar: (m) => { if (m === 'lobby') atualizar(); } };
}
