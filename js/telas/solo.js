// Tela de um jogo solo. O recorde fica salvo na conta (aparece no perfil e no ranking).
import { estado, enviar } from '../net.js';
import { I } from '../ui.js';
import { SOLO } from '../solo/index.js';
import { voltar } from '../app.js';

export default function solo(app, { id }, query) {
  const jogo = SOLO[id];
  if (!jogo) { voltar('/'); return {}; }
  app.innerHTML = `
    <header class="topo"><button class="icone-btn" id="voltar" aria-label="Voltar">${I.voltar}</button>
      <div class="titulo"><b>${jogo.nome}</b><small>jogo solo</small></div></header>
    <main class="tela"><div class="conteudo solo entrar" id="area"></div></main>`;
  app.querySelector('#voltar').onclick = () => voltar('/');
  const instancia = jogo.montar(app.querySelector('#area'), {
    nivel: query.get('nivel') || undefined,
    recorde: (chave = id) => estado.eu?.recordes?.[chave],
    terminar: (valor, chave = id) => enviar('solo.fim', { jogo: chave, valor }),
  });
  return { sair: () => instancia?.sair?.() };
}
