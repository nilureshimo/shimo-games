// Ranking: geral e por jogo. Vitória vale 3, empate 1.
import { estado, enviar } from '../net.js';
import { esc, inicial, I } from '../ui.js';
import { topoRolou } from '../app.js';
import { RECORDES, formatarRecorde } from '../solo/index.js';

let filtro = 'geral';

export default function ranking(app) {
  app.innerHTML = `
    <header class="topo"><div class="titulo"><b>Ranking</b><small>duelos: vitória 3 · empate 1</small></div></header>
    <main class="tela"><div class="conteudo entrar">
      <div class="segmento" id="seg"></div>
      <div id="lista"><div class="carregando" style="height:120px"><div class="giro"></div></div></div>
    </div></main>`;
  topoRolou(app);

  const ehSolo = () => filtro.startsWith('solo:');
  function pedir() { enviar('ranking', { jogo: filtro === 'geral' ? null : filtro }); }

  function abas() {
    const op = [{ id: 'geral', nome: 'Geral' }, ...estado.jogos, ...Object.entries(RECORDES).map(([id, r]) => ({ id: `solo:${id}`, nome: r.nome.replace('Campo Minado', 'Minado') }))];
    app.querySelector('#seg').innerHTML = op.map((o) => `<button data-id="${esc(o.id)}" class="${o.id === filtro ? 'ativo' : ''}">${esc(o.nome)}</button>`).join('');
    app.querySelectorAll('#seg button').forEach((b) => {
      b.onclick = () => { filtro = b.dataset.id; abas(); lista(); pedir(); };
    });
  }

  function lista() {
    const dados = estado.ranking[filtro];
    const el = app.querySelector('#lista');
    if (!dados) { el.innerHTML = '<div class="carregando" style="height:120px"><div class="giro"></div></div>'; return; }
    const solo = ehSolo();
    el.innerHTML = dados.length ? `<div class="lista">${dados.map((r) => {
      const eu = r.id === estado.eu?.id;
      return `<div class="linha"><span class="pos ${r.pos <= 3 ? 'top' : ''}">${r.pos}</span>
        <span class="avatar p">${inicial(r.nome)}</span>
        <span class="meio"><b>${esc(r.nome)}${eu ? ' <span class="mudo pequeno">· você</span>' : ''}</b>
        <small>${solo ? 'recorde' : `${r.v} V · ${r.e} E · ${r.d} D`}</small></span>
        <span class="lado">${solo ? `<span class="pts">${formatarRecorde(filtro.slice(5), r.valor)}</span>` : `<span class="pts">${r.pts}</span> pts`}</span></div>`;
    }).join('')}</div>` : `<div class="lista"><div class="vazio">${I.ranking}${solo ? 'Ninguém tem recorde aqui ainda.' : 'Ninguém pontuou ainda.<br>Jogue uma partida pra aparecer aqui.'}</div></div>`;
  }

  abas();
  lista();
  pedir();
  return {
    atualizar(m) {
      if (m === 'ranking') lista();
      if (m === 'eu') abas();
    },
  };
}
