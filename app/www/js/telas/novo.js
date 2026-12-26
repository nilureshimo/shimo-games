// Escolher o jogo da sala nova. Vindo de "Chamar pra jogar", já convida o amigo.
import { estado, enviar } from '../net.js';
import { esc, I, opcoes } from '../ui.js';
import { mini } from '../jogos/index.js';
import { ir, voltar } from '../app.js';

export const NIVEIS_BOT = [['facil', 'Fácil'], ['medio', 'Médio'], ['dificil', 'Difícil'], ['impossivel', 'Impossível']];

export default function novo(app, params, query) {
  const chamar = query.get('chamar');
  const jogoPedido = query.get('jogo'); // veio do catálogo: já pergunta contra quem
  const amigo = chamar && estado.lobby.amigos.find((a) => a.id === chamar);
  let criando = false;

  app.innerHTML = `
    <header class="topo"><button class="icone-btn" id="voltar" aria-label="Voltar">${I.voltar}</button>
      <div class="titulo"><b>Novo jogo</b>${amigo ? `<small>com ${esc(amigo.nome)}</small>` : ''}</div></header>
    <main class="tela"><div class="conteudo entrar">
      <p class="mudo pequeno" style="margin:6px 2px 16px">Escolha o jogo e o adversário. Contra o Shimo (bot) você joga na hora; quem entrar pelo link pode pedir o lugar dele.</p>
      <div class="jogos cascata" id="jogos"></div>
    </div></main>`;
  app.querySelector('#voltar').onclick = () => voltar('/');

  function desenhar() {
    app.querySelector('#jogos').innerHTML = estado.jogos.map((j) => `
      <button class="jogo-cartao" data-id="${esc(j.id)}"><span class="mini g">${mini(j.id)}</span>
        <span class="meio"><b>${esc(j.nome)}</b><small>${esc(j.descricao)}</small></span>${I.seta}</button>`).join('');
    app.querySelectorAll('.jogo-cartao').forEach((b) => {
      b.onclick = () => {
        if (criando) return;
        const criar = (bot) => {
          criando = true;
          b.style.opacity = '.6';
          if (chamar) sessionStorage.setItem('sg.convidar', chamar);
          enviar('sala.criar', { jogo: b.dataset.id, bot });
        };
        if (chamar) return criar(null); // chamando um amigo: sem bot
        opcoes('Contra quem?', [
          { icone: I.convidar, texto: 'Uma pessoa (mandar o link)', acao: () => criar(null) },
          ...NIVEIS_BOT.map(([id, nome]) => ({ icone: I.robo, texto: `Shimo (bot) · ${nome}`, acao: () => criar(id) })),
        ]);
      };
    });
  }
  desenhar();
  if (jogoPedido) setTimeout(() => app.querySelector(`.jogo-cartao[data-id="${CSS.escape(jogoPedido)}"]`)?.click(), 120);

  return {
    atualizar(m) {
      if (m === 'eu') desenhar();
      // a sala nova chegou: vai pra ela (sem deixar esta tela no "voltar")
      if (m === 'sala' && criando && estado.sala?.voce?.dono) ir(`/sala/${estado.sala.id}`, { trocar: true });
    },
  };
}
