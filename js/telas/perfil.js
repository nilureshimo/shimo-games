// Perfil: nome, números das partidas, instalar o app e sair.
import { estado, enviar, api, sessao, salvarSessao } from '../net.js';
import { esc, inicial, I, perguntar, aviso, opcoes } from '../ui.js';
import { mini } from '../jogos/index.js';
import { RECORDES, formatarRecorde } from '../solo/index.js';
import { ir, topoRolou, instalarApp, podeInstalar } from '../app.js';
import { nivel as nivelMusica, definir as definirMusica } from '../musica.js';
import { ligados as sonsLigados, definir as definirSons, tocar } from '../sons.js';

const NOMES_MUSICA = { desligada: 'Desligada', baixa: 'Baixa', media: 'Média' };

export default function perfil(app) {
  app.innerHTML = `
    <header class="topo"><div class="titulo"><b>Perfil</b></div></header>
    <main class="tela"><div class="conteudo entrar" id="c"></div></main>`;
  topoRolou(app);

  function atualizar() {
    const eu = estado.eu;
    if (!eu) return;
    const stats = eu.stats || {};
    const total = Object.values(stats).reduce((t, s) => ({ v: t.v + s.v, e: t.e + s.e, d: t.d + s.d }), { v: 0, e: 0, d: 0 });
    const desde = new Date(eu.criado).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    app.querySelector('#c').innerHTML = `
      <div class="perfil-topo"><span class="avatar g">${inicial(eu.nome)}</span>
        <h1>${esc(eu.nome)}</h1><p>${eu.usuario ? `@${esc(eu.usuario)} · ` : ''}desde ${esc(desde)}</p></div>
      <div class="numeros"><div><b>${total.v}</b><small>vitórias</small></div><div><b>${total.e}</b><small>empates</small></div><div><b>${total.d}</b><small>derrotas</small></div></div>
      <section class="secao"><div class="secao-topo"><h2>Por jogo</h2></div>
        <div class="lista">${estado.jogos.map((j) => {
          const s = stats[j.id] || { v: 0, e: 0, d: 0 };
          const n = s.v + s.e + s.d;
          return `<div class="linha"><span class="mini">${mini(j.id)}</span><span class="meio"><b>${esc(j.nome)}</b>
            <small>${n ? `${n} ${n === 1 ? 'partida' : 'partidas'}` : 'ainda não jogou'}</small></span>
            <span class="lado">${s.v} V · ${s.e} E · ${s.d} D</span></div>`;
        }).join('')}</div></section>
      <section class="secao"><div class="secao-topo"><h2>Recordes solo</h2></div>
        <div class="lista">${Object.entries(RECORDES).map(([id, r]) => `<div class="linha" style="min-height:52px"><span class="meio"><b>${esc(r.nome)}</b></span>
          <span class="lado"><span class="pts">${formatarRecorde(id, eu.recordes?.[id])}</span></span></div>`).join('')}</div></section>
      <section class="secao"><div class="lista">
        <button class="linha" id="nome"><span class="mini">${I.editar}</span><span class="meio"><b>Mudar nome</b><small>como os outros te veem</small></span><span class="lado">${I.seta}</span></button>
        <button class="linha" id="musica"><span class="mini">${nivelMusica() === 'desligada' ? I.mudo : I.som}</span><span class="meio"><b>Música de fundo</b><small>ambiente calmo enquanto navega</small></span><span class="lado">${NOMES_MUSICA[nivelMusica()]}${I.seta}</span></button>
        <button class="linha" id="sons"><span class="mini">${sonsLigados() ? I.som : I.mudo}</span><span class="meio"><b>Efeitos sonoros</b><small>cliques, peças e explosões</small></span><span class="lado">${sonsLigados() ? 'Ligados' : 'Desligados'}</span></button>
        <button class="linha" id="senha"><span class="mini">${I.cadeado}</span><span class="meio"><b>Trocar senha</b><small>${eu.telefone ? `WhatsApp ${esc(eu.telefone)}` : 'sua conta fica salva neste aparelho'}</small></span><span class="lado">${I.seta}</span></button>
        ${podeInstalar() ? `<button class="linha" id="instalar"><span class="mini">${I.baixar}</span><span class="meio"><b>Instalar app</b><small>abre direto, em tela cheia</small></span><span class="lado">${I.seta}</span></button>` : ''}
        <button class="linha" id="sair"><span class="mini">${I.sair}</span><span class="meio"><b style="color:var(--ruim)">Sair da conta</b></span></button>
      </div></section>`;
    app.querySelector('#nome').onclick = async () => {
      const n = await perguntar({ titulo: 'Seu nome', rotulo: 'Como os outros vão te ver', valor: eu.nome, max: 24 });
      if (n) { enviar('nome', { nome: n }); aviso('Nome atualizado.'); }
    };
    app.querySelector('#musica').onclick = () => opcoes('Música de fundo', Object.entries(NOMES_MUSICA).map(([id, texto]) => ({
      icone: id === 'desligada' ? I.mudo : I.som,
      texto: id === nivelMusica() ? `${texto} ✓` : texto,
      acao: () => { definirMusica(id); atualizar(); },
    })));
    app.querySelector('#sons').onclick = () => { definirSons(!sonsLigados()); tocar('peca'); atualizar(); };
    app.querySelector('#senha').onclick = async () => {
      const atual = await perguntar({ titulo: 'Trocar senha', rotulo: 'Senha atual', tipo: 'password', confirmar: 'Continuar', max: 64 });
      if (!atual) return;
      const nova = await perguntar({ titulo: 'Trocar senha', rotulo: 'Senha nova (4 ou mais caracteres)', tipo: 'password', confirmar: 'Trocar', max: 64 });
      if (nova) enviar('conta.senha', { atual, nova });
    };
    app.querySelector('#instalar')?.addEventListener('click', instalarApp);
    app.querySelector('#sair').onclick = () => opcoes('Sair da conta?', [
      { icone: I.sair, texto: 'Sair', perigo: true, acao: sair },
      { icone: I.voltar, texto: 'Cancelar', acao: () => {} },
    ]);
  }

  async function sair() {
    try { await api('/api/sair', { sessao: sessao() }); } catch { /* já saiu */ }
    salvarSessao(null);
    estado.eu = null;
    enviar('ola', { sessao: null });
    ir('/login', { trocar: true });
  }

  atualizar();
  return { atualizar: (m) => { if (m === 'eu') atualizar(); } };
}
