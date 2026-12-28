/* Shimo Central — painel visual dos serviços do aparelho.
   Serviços são dados (lista abaixo + os personalizados que vêm do
   aparelho): serviço novo entra na lista sem tela nova hardcoded.
   Navegação: aba tem ícone próprio; tela dentro de aba mostra só
   seta de voltar + nome, voltando um nível por vez até o início. */
"use strict";

const $app = document.getElementById("app");
const Cap = window.Capacitor;
const plugin = Cap?.Plugins?.ShimoCentral;
const MOCK = new URLSearchParams(location.search).has("mock");
if (!Cap?.isNativePlatform?.()) document.documentElement.classList.add("no-app");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ───────── símbolos da família (branco, corte diagonal completo) ─────────
let seqSimbolo = 0;
function simbolo(nome) {
  const id = `corte${++seqSimbolo}`;
  const formas = {
    central: '<polygon points="256,106 386,181 386,331 256,406 126,331 126,181"/>',
    games: '<polygon points="120,190 190,140 322,140 392,190 420,340 350,390 290,300 222,300 162,390 92,340"/>' +
      '<rect x="150" y="215" width="34" height="90" fill="#000"/><rect x="122" y="243" width="90" height="34" fill="#000"/>' +
      '<circle cx="345" cy="220" r="17" fill="#000"/><circle cx="380" cy="255" r="17" fill="#000"/><circle cx="345" cy="290" r="17" fill="#000"/><circle cx="310" cy="255" r="17" fill="#000"/>',
    bot: '<rect x="130" y="180" width="252" height="200" rx="42"/>' +
      '<rect x="246" y="118" width="20" height="66"/><circle cx="256" cy="104" r="24"/>' +
      '<circle cx="205" cy="262" r="24" fill="#000"/><circle cx="307" cy="262" r="24" fill="#000"/>' +
      '<rect x="216" y="322" width="80" height="18" rx="9" fill="#000"/>',
    flux: '<polygon points="211,130 301,90 301,235 371,235 256,350 141,235 211,235"/>' +
      '<polygon points="161,395 371,395 351,440 141,440"/>',
    acesso: '<circle cx="256" cy="256" r="150" fill="none" stroke="#fff" stroke-width="34"/>' +
      '<ellipse cx="256" cy="256" rx="72" ry="150" fill="none" stroke="#fff" stroke-width="26"/>' +
      '<line x1="106" y1="256" x2="406" y2="256" stroke="#fff" stroke-width="26"/>',
    servicos: '<rect x="120" y="120" width="118" height="118" rx="26"/><rect x="274" y="120" width="118" height="118" rx="26"/>' +
      '<rect x="120" y="274" width="118" height="118" rx="26"/><rect x="274" y="274" width="118" height="118" rx="26"/>',
    sistema: '<circle cx="256" cy="256" r="76"/><g>' +
      [0, 60, 120, 180, 240, 300].map((a) =>
        `<rect x="232" y="92" width="48" height="84" rx="14" transform="rotate(${a} 256 256)"/>`).join("") +
      '</g><circle cx="256" cy="256" r="38" fill="#000"/>',
    inicio: '<polygon points="256,96 428,256 372,256 372,416 140,416 140,256 84,256"/>',
    generico: '<rect x="126" y="126" width="260" height="260" rx="52"/>',
  };
  const forma = formas[nome] || formas.generico;
  const semCorte = ["servicos", "sistema", "inicio"].includes(nome);
  return `<svg viewBox="0 0 512 512" aria-hidden="true">` +
    (semCorte
      ? `<g fill="#fff">${forma}</g>`
      : `<defs><mask id="${id}"><rect width="512" height="512" fill="#fff"/>` +
        `<polygon points="40,368 472,176 472,214 40,406" fill="#000"/></mask></defs>` +
        `<g fill="#fff" mask="url(#${id})">${forma}</g>`) +
    `</svg>`;
}
const iconeVoltar = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

// ───────── serviços (dados) ─────────
const SERVICOS = [
  { id: "games", nome: "Shimo Games", simbolo: "games", app: "games",
    pulso: (e) => e.games.ligado ? `${e.games.online ?? "–"} online · ${e.games.salas ?? "–"} sala${e.games.salas === 1 ? "" : "s"}` : "Desligado",
    ligado: (e) => e.games.ligado, desde: (e) => e.games.desde,
    detalhe: (e) => `${e.games.online ?? "–"} online · ${e.games.salas ?? "–"} salas · ${mb(e.games.ram)}` },
  { id: "bot", nome: "Shimo Bot", simbolo: "bot",
    pulso: (e) => e.bot.ligado ? (e.bot.estado === "online" ? "Conectado" : e.bot.estado) : "Desligado",
    ligado: (e) => e.bot.ligado, desde: (e) => e.bot.desde,
    detalhe: (e) => `${e.bot.comandos ?? "–"} comandos · ${mb(e.bot.ram)}` },
  { id: "flux", nome: "Shimo Flux", simbolo: "flux", app: "flux",
    pulso: (e) => e.flux.ligado ? `${e.flux.fila} na fila` : "Downloads desligados",
    ligado: (e) => e.flux.ligado, desde: () => null,
    detalhe: (e) => e.flux.ligado ? `Downloads ligados · ${e.flux.fila} na fila` : "Downloads desligados" },
  { id: "acesso", nome: "Acesso externo", simbolo: "acesso",
    pulso: (e) => e.acesso.ligado ? "Aberto" : "Fechado",
    ligado: (e) => e.acesso.ligado, desde: () => null,
    detalhe: (e) => e.acesso.ligado ? "Aberto" : "Fechado" },
];
const mb = (b) => b ? `${Math.round(b / 1048576)} MB` : "– MB";
const gb = (b) => b ? `${(b / 1073741824).toFixed(1).replace(".", ",")} GB` : "–";
function duracao(desde) {
  if (!desde) return "";
  const s = Math.max(0, Math.floor((Date.now() - desde) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `há ${d}d ${h}h`;
  if (h) return `há ${h}h ${m}min`;
  if (m) return `há ${m}min`;
  return "agora";
}
const hora = (t) => t ? new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";

// ───────── estado e navegação ─────────
const estado = {
  aba: "inicio",
  pilha: [], // telas dentro da aba: { titulo, tela, dados }
  dados: null, // último estado vindo do aparelho
  erro: false,
  ocupado: new Set(),
  versoes: null,
  versaoApp: "",
};
const ABAS = [
  { id: "inicio", nome: "Início", simbolo: "inicio" },
  { id: "servicos", nome: "Serviços", simbolo: "servicos" },
  { id: "sistema", nome: "Sistema", simbolo: "sistema" },
];

function irAba(aba) {
  estado.aba = aba;
  estado.pilha = [];
  desenhar(true);
}
function abrir(titulo, tela, dados) {
  estado.pilha.push({ titulo, tela, dados });
  desenhar(true);
}
function voltar() {
  if (estado.pilha.length) { estado.pilha.pop(); desenhar(true); return true; }
  if (estado.aba !== "inicio") { irAba("inicio"); return true; }
  return false;
}

// ───────── ponte com o aparelho ─────────
async function chamar(pedido, segundos = 120) {
  if (MOCK) return mock(pedido);
  if (!plugin) throw new Error("sem ponte");
  const r = await plugin.executar({ pedido: JSON.stringify(pedido), segundos });
  return JSON.parse(r.resposta);
}
async function atualizarEstado() {
  try {
    const r = await chamar({ acao: "estado" }, 60);
    if (r?.ok) { estado.dados = r; estado.erro = false; }
    else estado.erro = true;
  } catch { estado.erro = true; }
  desenhar(false);
}
let toastTimer = null;
function toast(texto) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = texto;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("on"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove("on"); setTimeout(() => el.remove(), 350); }, 2600);
}
async function agir(chave, pedido, sucesso, segundos) {
  if (estado.ocupado.has(chave)) return null;
  estado.ocupado.add(chave);
  desenhar(false);
  try {
    const r = await chamar(pedido, segundos);
    if (r?.ok) { if (sucesso) toast(sucesso); }
    else toast(r?.erro || "Erro de conexão");
    return r;
  } catch {
    toast("Erro de conexão");
    return null;
  } finally {
    estado.ocupado.delete(chave);
    await atualizarEstado();
  }
}

// ───────── peças ─────────
const interruptor = (servico, ligado) =>
  `<button class="interruptor ${ligado ? "on" : ""}" data-alternar="${esc(servico)}"
     ${estado.ocupado.has(`alt-${servico}`) ? "disabled" : ""}
     aria-label="${ligado ? "Desligar" : "Ligar"}"></button>`;
const item = (titulo, valor, acao, dados = "") =>
  `<button class="item" data-abrir="${esc(acao)}" ${dados}>
     <span class="textos"><b>${esc(titulo)}</b></span>
     ${valor ? `<span class="valor">${esc(valor)}</span>` : ""}
     <span class="seta">›</span></button>`;
const itemAcao = (titulo, valor, acao) =>
  `<button class="item" data-acao="${esc(acao)}" ${estado.ocupado.has(acao) ? "disabled" : ""}>
     <span class="textos"><b>${esc(titulo)}</b></span>
     ${estado.ocupado.has(acao) ? '<span class="girando"></span>' : valor ? `<span class="valor">${esc(valor)}</span>` : ""}
     <span class="seta">›</span></button>`;
const secao = (titulo, corpo, extra = "") =>
  `<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2>${extra}</div>${corpo}</section>`;

function servicosTodos() {
  const custom = (estado.dados?.custom || []).map((s) => ({
    id: s.id, nome: s.nome, simbolo: "generico", custom: s,
    pulso: () => s.ligado ? "Ligado" : (s.descricao || "Desligado"),
    ligado: () => s.ligado, desde: () => null,
    detalhe: () => s.descricao || (s.ligado ? "Ligado" : "Desligado"),
  }));
  return [...SERVICOS, ...custom];
}

// ───────── telas raiz ─────────
function telaInicio(e) {
  const todos = servicosTodos();
  const ligados = todos.filter((s) => s.ligado(e)).length;
  const tudo = ligados === todos.length;
  const eventos = (e.eventos || []).slice(0, 5);
  return `
  <div class="hero">
    <h1>${tudo ? "Tudo ligado" : ligados ? "Quase tudo ligado" : "Tudo desligado"}</h1>
    <p>${esc(todos.filter((s) => s.ligado(e)).map((s) => s.nome.replace("Shimo ", "")).join(", ") || "Nenhum serviço no ar")}${ligados ? " no ar." : "."}</p>
    <div class="acoes"><button class="btn solido" data-acao="reiniciarTudo" ${estado.ocupado.has("reiniciarTudo") ? "disabled" : ""}>
      ${estado.ocupado.has("reiniciarTudo") ? "Reiniciando…" : "Reiniciar tudo"}</button></div>
  </div>
  ${secao("Serviços", `<div class="grade">${todos.map((s) => `
    <button class="mini" data-servico="${esc(s.id)}">
      <span class="simbolo">${simbolo(s.simbolo)}</span>
      <b>${esc(s.nome)}</b><small>${esc(s.pulso(e))}</small>
    </button>`).join("")}</div>`)}
  ${secao("Agora", eventos.length
    ? `<div class="eventos">${eventos.map((ev) =>
        `<p>${esc(ev.texto)}<small>${hora(ev.em)}</small></p>`).join("")}</div>`
    : `<div class="vazio">Nada por aqui ainda.</div>`)}`;
}

function telaServicos(e) {
  return `
  ${servicosTodos().map((s) => `
  <div class="cartao">
    <div class="servico">
      <button class="icone" data-servico="${esc(s.id)}" aria-label="${esc(s.nome)}">${simbolo(s.simbolo)}</button>
      <button class="textos" data-servico="${esc(s.id)}" style="text-align:left">
        <b>${esc(s.nome)}</b><small>${esc(s.detalhe(e))}</small>
      </button>
      ${interruptor(s.id, s.ligado(e))}
    </div>
    <button class="configurar" data-servico="${esc(s.id)}">Configurar ›</button>
  </div>`).join("")}
  <button class="novo" data-abrir="novoServico">
    <b>+&nbsp; Novo serviço</b><small>Shimo [Nome] — entra aqui</small>
  </button>`;
}

function telaSistema(e) {
  const s = e.sistema || {};
  const f = e.flux.ferramentas || {};
  const ferramentasOk = [f.ytDlp, f.galleryDl, f.ffmpeg].filter(Boolean).length;
  const linhas = [
    ["Memória", `Games ${mb(e.games.ram)} · Bot ${mb(e.bot.ram)}`, "sistemaMemoria"],
    ["Armazenamento", s.armazenamento ? `${gb(s.armazenamento.free)} livres de ${gb(s.armazenamento.total)}` : "–", "sistemaArmazenamento"],
    ["Backup", s.backup ? `${new Date(s.backup.em).toLocaleDateString("pt-BR")} · ${hora(s.backup.em)}` : "Nenhum ainda", "sistemaBackup"],
    ["Manter vivos", "Bateria e vigia", "sistemaManterVivos"],
    ["Root", s.root ? "Ativo" : "Sem root", "sistemaRoot"],
    ["Ferramentas", `yt-dlp · gallery-dl · ffmpeg (${ferramentasOk}/3)`, "ferramentas"],
    ["Atualizar tudo", "Serviços, apps e ferramentas", "atualizarTudo"],
  ];
  return `<div class="lista" style="margin-top:8px">${linhas.map(([t, v, a]) => item(t, v, a)).join("")}</div>
  <p class="rodape">Shimo Central${estado.versaoApp ? ` v${esc(estado.versaoApp)}` : ""}</p>`;
}

// ───────── detalhe de serviço ─────────
function telaServico(e, id) {
  const s = servicosTodos().find((x) => x.id === id);
  if (!s) return `<div class="vazio">Serviço não encontrado.</div>`;
  const ligado = s.ligado(e);
  const desde = s.desde(e);
  const topo = `
  <div class="cartao"><div class="estado-topo">
    <div class="textos">
      <b>${ligado ? `Ligado${desde ? ` ${duracao(desde)}` : ""}` : "Desligado"}</b>
      <small>${esc(s.detalhe(e))}</small>
    </div>
    ${interruptor(s.id, ligado)}
  </div></div>`;
  const comuns = [
    itemAcao("Reiniciar", "", `reiniciar-${s.id}`),
    item("Logs ao vivo", "", "logs", `data-servico-log="${esc(s.id)}"`),
  ];
  let especificos = [];
  if (id === "games") especificos = [
    item("Online e salas", `${e.games.online ?? "–"} pessoas`, "gamesOnline"),
    item("Contas", `${e.games.contas ?? "–"} cadastradas`, "gamesContas"),
    item("Aviso geral", "Enviar pra todos", "gamesAviso"),
    item("App", estado.versoes?.games ? `v${estado.versoes.games}` : "", "appDetalhe", 'data-app="games"'),
  ];
  else if (id === "bot") especificos = [
    item("Verificados", "", "botVerificados"),
    itemAcao("Reconectar", "", "reiniciar-bot"),
    itemAcao("Atualizar bot", "", "botAtualizar"),
  ];
  else if (id === "flux") especificos = [
    item("Fila e downloads", `${e.flux.fila} na fila`, "fluxFila"),
    item("Ferramentas", "yt-dlp · gallery-dl · ffmpeg", "ferramentas"),
    item("App", estado.versoes?.flux ? `v${estado.versoes.flux}` : "", "appDetalhe", 'data-app="flux"'),
  ];
  else if (id === "acesso") especificos = [
    item("Endereço atual", e.acesso.link ? "Copiar" : "Fechado", "acessoEndereco"),
  ];
  else if (s.custom) especificos = [
    ...(s.custom.pacote ? [itemAcao("Abrir app", "", `abrir-custom-${s.id}`)] : []),
    item("Configurações", "Nome, descrição, comandos", "editarServico", `data-servico-editar="${esc(s.id)}"`),
  ];
  const config = s.custom ? [] : [item("Configurações", "Nome, acesso, limites", "configServico", `data-servico-config="${esc(s.id)}"`)];
  return `${topo}<div class="lista" style="margin-top:12px">${[...comuns, ...especificos, ...config].join("")}</div>`;
}

// ───────── desenho ─────────
const TELAS = {
  logs: { titulo: "Logs ao vivo", carregar: async (d) => chamar({ acao: "logs", servico: d.servico }),
    corpo: (r) => `<div class="log">${esc((r.linhas || []).join("\n"))}</div>` },
  gamesOnline: { titulo: "Online e salas", carregar: () => chamar({ acao: "gamesDetalhe" }),
    corpo: (r) => `
      ${secao("Online", r.online?.length ? `<div class="lista">${r.online.map((o) =>
        `<div class="item"><span class="ponto"></span><span class="textos"><b>${esc(o.nome)}</b></span>
         <button class="btn pequeno" data-expulsar="${esc(o.id)}">Expulsar</button></div>`).join("")}</div>`
        : `<div class="vazio">Ninguém online.</div>`)}
      ${secao("Salas", r.salas?.length ? `<div class="lista">${r.salas.map((s) =>
        `<div class="item"><span class="textos"><b>${esc(s.jogo)}</b><small>${esc(s.jogadores.join(", ") || "—")} · ${esc(s.estado)}</small></span>
         <button class="btn pequeno" data-fechar-sala="${esc(s.id)}">Fechar</button></div>`).join("")}</div>`
        : `<div class="vazio">Nenhuma sala aberta.</div>`)}` },
  gamesContas: { titulo: "Contas", carregar: () => chamar({ acao: "gamesDetalhe" }),
    corpo: (r) => r.contas?.length ? `<div class="lista" style="margin-top:8px">${r.contas.map((u) =>
      `<div class="item"><span class="ponto ${u.online ? "" : "off"}"></span>
       <span class="textos"><b>${esc(u.nome)}</b><small>${esc(u.usuario || "")} · ${u.partidas} partidas${u.banido ? " · banido" : ""}</small></span>
       <button class="btn pequeno" data-banir="${esc(u.id)}" data-banido="${u.banido ? 1 : 0}">${u.banido ? "Desbanir" : "Banir"}</button></div>`).join("")}</div>`
      : `<div class="vazio">Nenhuma conta ainda.</div>` },
  gamesAviso: { titulo: "Aviso geral", corpo: () => `
      <label class="rotulo" for="aviso-texto">Mensagem</label>
      <div class="campo"><textarea id="aviso-texto" rows="3" maxlength="300" placeholder="Escreva o aviso"></textarea></div>
      <div class="acoes"><button class="btn solido" data-acao="enviarAviso">Enviar pra todos</button></div>` },
  botVerificados: { titulo: "Verificados", carregar: () => chamar({ acao: "botDetalhe" }),
    corpo: (r) => `
      ${secao("Números", r.verificados?.numeros?.length ? `<div class="lista">${r.verificados.numeros.map((n) =>
        `<div class="item"><span class="textos"><b>${esc(n)}</b></span>
         <button class="btn pequeno" data-remover-verificado="${esc(n)}">Remover</button></div>`).join("")}</div>`
        : `<div class="vazio">Nenhum número verificado.</div>`)}
      <label class="rotulo" for="verificado-numero">Adicionar número</label>
      <div class="campo"><input id="verificado-numero" inputmode="tel" placeholder="73 98123-4567"></div>
      <div class="acoes"><button class="btn solido" data-acao="addVerificado">Adicionar</button></div>
      ${r.gruposVistos?.length ? secao("Grupos vistos", `<div class="lista">${r.gruposVistos.map((g) =>
        `<div class="item"><span class="textos"><b>${esc(g.nome || g.id)}</b></span></div>`).join("")}</div>`) : ""}` },
  fluxFila: { titulo: "Fila e downloads", carregar: () => chamar({ acao: "fluxDetalhe" }),
    corpo: (r) => `
      ${r.jobs?.length ? `<div class="lista" style="margin-top:8px">${r.jobs.map((j) =>
        `<div class="item"><span class="textos"><b>${esc(j.titulo || j.nome || "Download")}</b>
         <small>${esc(j.estado)}${j.progresso != null ? ` · ${Math.round(j.progresso)}%` : ""}</small></span>
         <button class="btn pequeno" data-flux-cancelar="${esc(j.id)}">${["fila", "baixando", "convertendo"].includes(j.estado) ? "Cancelar" : "Apagar"}</button></div>`).join("")}</div>`
        : `<div class="vazio">Nada na fila.</div>`}
      <div class="acoes"><button class="btn" data-acao="fluxLimpar">Limpar histórico</button></div>` },
  ferramentas: { titulo: "Ferramentas",
    corpo: (r, e) => {
      const f = e.flux.ferramentas || {};
      const linha = (nome, ok, qual) => `<div class="item"><span class="ponto ${ok ? "" : "off"}"></span>
        <span class="textos"><b>${nome}</b><small>${ok ? "Instalado" : "Faltando"}</small></span>
        <button class="btn pequeno" data-ferramenta="${qual}" ${estado.ocupado.has(`ferr-${qual}`) ? "disabled" : ""}>
        ${estado.ocupado.has(`ferr-${qual}`) ? "…" : ok ? "Atualizar" : "Instalar"}</button></div>`;
      return `<div class="lista" style="margin-top:8px">
        ${linha("yt-dlp", f.ytDlp, "yt")}${linha("gallery-dl", f.galleryDl, "gallery")}${linha("ffmpeg", f.ffmpeg, "ffmpeg")}
      </div>
      <div class="acoes"><button class="btn solido" data-ferramenta="tudo" ${estado.ocupado.has("ferr-tudo") ? "disabled" : ""}>Instalar e atualizar tudo</button></div>`;
    } },
  appDetalhe: { titulo: (d) => ({ games: "Shimo Games", flux: "Shimo Flux", central: "Shimo Central" })[d.app] || "App",
    corpo: (r, e, d) => `
      <div class="cartao"><div class="estado-topo"><div class="textos">
        <b>${estado.versoes?.[d.app] ? `v${esc(estado.versoes[d.app])}` : "Instalado"}</b>
        <small>Versão neste aparelho</small></div></div></div>
      <div class="acoes">
        <button class="btn" data-abrir-app="${esc(d.app)}">Abrir app</button>
        <button class="btn solido" data-atualizar-app="${esc(d.app)}" ${estado.ocupado.has(`app-${d.app}`) ? "disabled" : ""}>
          ${estado.ocupado.has(`app-${d.app}`) ? "Atualizando…" : "Atualizar app"}</button>
      </div>` },
  acessoEndereco: { titulo: "Acesso externo",
    corpo: (r, e) => e.acesso.link ? `
      <div class="cartao"><b style="word-break:break-all">${esc(e.acesso.link)}</b></div>
      <div class="acoes"><button class="btn solido" data-copiar="${esc(e.acesso.link)}">Copiar endereço</button></div>`
      : `<div class="vazio">Acesso fechado.</div>` },
  configServico: { titulo: "Configurações",
    corpo: (r, e, d) => {
      const s = servicosTodos().find((x) => x.id === d.servico);
      return `<div class="lista" style="margin-top:8px">
        <div class="item"><span class="textos"><b>Nome</b></span><span class="valor">${esc(s?.nome || "")}</span></div>
        <div class="item"><span class="textos"><b>Estado</b></span><span class="valor">${s?.ligado(e) ? "Ligado" : "Desligado"}</span></div>
        ${d.servico === "flux" ? `<div class="item"><span class="textos"><b>Downloads</b></span>${interruptor("flux", e.flux.ligado)}</div>` : ""}
        ${d.servico === "acesso" ? `<div class="item"><span class="textos"><b>Acesso</b></span>${interruptor("acesso", e.acesso.ligado)}</div>` : ""}
      </div>`;
    } },
  novoServico: { titulo: "Novo serviço", corpo: () => formServico({}) },
  editarServico: { titulo: "Configurações", carregar: (d) => chamar({ acao: "servicoDetalhe", id: d.servico }),
    corpo: (r) => formServico(r.servico || {}) },
  sistemaMemoria: { titulo: "Memória", corpo: (r, e) => {
      const m = e.sistema.memoria || {};
      const usado = m.total && m.free ? m.total - m.free : null;
      return `<div class="lista" style="margin-top:8px">
        <div class="item"><span class="textos"><b>Aparelho</b><small>${gb(usado)} de ${gb(m.total)}</small></span></div>
        <div class="item"><span class="textos"><b>Shimo Games</b></span><span class="valor">${mb(e.games.ram)}</span></div>
        <div class="item"><span class="textos"><b>Shimo Bot</b></span><span class="valor">${mb(e.bot.ram)}</span></div>
      </div>`;
    } },
  sistemaArmazenamento: { titulo: "Armazenamento", corpo: (r, e) => {
      const a = e.sistema.armazenamento || {};
      return `<div class="cartao"><b>${gb(a.free)} livres</b>
        <p style="color:var(--mudo);font-size:13.5px;margin-top:4px">de ${gb(a.total)} no aparelho</p>
        ${a.total ? `<div class="barra-progresso"><div style="width:${Math.round((1 - a.free / a.total) * 100)}%"></div></div>` : ""}</div>`;
    } },
  sistemaBackup: { titulo: "Backup", corpo: (r, e) => `
      <div class="cartao"><b>${e.sistema.backup ? "Último backup" : "Nenhum backup ainda"}</b>
      ${e.sistema.backup ? `<p style="color:var(--mudo);font-size:13.5px;margin-top:4px">
        ${new Date(e.sistema.backup.em).toLocaleDateString("pt-BR")} · ${hora(e.sistema.backup.em)} · ${mb(e.sistema.backup.tamanho)}</p>` : ""}</div>
      <div class="acoes"><button class="btn solido" data-acao="backup" ${estado.ocupado.has("backup") ? "disabled" : ""}>
        ${estado.ocupado.has("backup") ? "Fazendo backup…" : "Fazer backup agora"}</button></div>` },
  sistemaManterVivos: { titulo: "Manter vivos", corpo: () => `
      <div class="cartao"><b>Bateria liberada e vigia ativo</b>
      <p style="color:var(--mudo);font-size:13.5px;margin-top:4px">Impede o Android de matar os serviços em segundo plano.</p></div>
      <div class="acoes"><button class="btn solido" data-acao="manterVivos" ${estado.ocupado.has("manterVivos") ? "disabled" : ""}>Aplicar agora</button></div>` },
  sistemaRoot: { titulo: "Root", corpo: (r, e) => `
      <div class="cartao"><div class="estado-topo"><span class="ponto ${e.sistema.root ? "" : "off"}"></span>
      <div class="textos"><b>${e.sistema.root ? "Ativo" : "Sem root"}</b>
      <small>${esc(e.sistema.aparelho?.modelo || "")}${e.sistema.aparelho?.android ? ` · Android ${esc(e.sistema.aparelho.android)}` : ""}</small></div></div></div>` },
  atualizarTudo: { titulo: "Atualizar tudo", corpo: () => `
      <div class="lista" style="margin-top:8px">
        ${itemAcao("Serviços", "", "atualizarLab")}
        ${itemAcao("Shimo Games", estado.versoes?.games ? `v${estado.versoes.games}` : "", "app-games")}
        ${itemAcao("Shimo Flux", estado.versoes?.flux ? `v${estado.versoes.flux}` : "", "app-flux")}
        ${itemAcao("Shimo Central", estado.versoes?.central ? `v${estado.versoes.central}` : "", "app-central")}
        ${itemAcao("Ferramentas", "yt-dlp · gallery-dl · ffmpeg", "ferr-tudo")}
      </div>` },
};

function formServico(s) {
  const campo = (id, rotulo, valor, dica) => `
    <label class="rotulo" for="sv-${id}">${rotulo}</label>
    <div class="campo"><input id="sv-${id}" value="${esc(valor || "")}" placeholder="${esc(dica)}"></div>`;
  return `
  ${campo("nome", "Nome", s.nome, "Shimo [Nome]")}
  ${campo("descricao", "Descrição", s.descricao, "O que ele faz")}
  ${campo("pacote", "App (pacote, se tiver)", s.pacote, "com.exemplo.app")}
  ${campo("ligar", "Comando pra ligar", s.comandoLigar, "node servidor.js")}
  ${campo("desligar", "Comando pra desligar", s.comandoDesligar, "Opcional")}
  <div class="acoes"><button class="btn solido" data-salvar-servico="${esc(s.id || "")}">Salvar serviço</button></div>
  ${s.id ? `<div class="acoes"><button class="btn" data-remover-servico="${esc(s.id)}">Remover serviço</button></div>` : ""}`;
}

function cabecalho() {
  const atual = estado.pilha[estado.pilha.length - 1];
  if (atual) {
    // Dentro de uma aba: só seta + nome, a seta substitui o ícone.
    return `<header class="topo">
      <button class="voltar" data-voltar aria-label="Voltar">${iconeVoltar}</button>
      <b>${esc(atual.titulo)}</b><span class="avatar">N</span></header>`;
  }
  if (estado.aba === "inicio") {
    // O hexágono só aparece ao lado de "Shimo Central".
    return `<header class="topo"><span class="simbolo">${simbolo("central")}</span>
      <b>Shimo Central</b><span class="avatar">N</span></header>`;
  }
  const aba = ABAS.find((a) => a.id === estado.aba);
  return `<header class="topo"><span class="simbolo">${simbolo(aba.simbolo)}</span>
    <b>${esc(aba.nome)}</b><span class="avatar">N</span></header>`;
}

function desenhar(trocouTela) {
  const telaEl = document.querySelector(".tela");
  const rolagem = telaEl ? telaEl.scrollTop : 0;
  const e = estado.dados;
  const atual = estado.pilha[estado.pilha.length - 1];
  let corpo;
  if (!e) {
    corpo = estado.erro
      ? `<div class="aviso"><h1>Erro de conexão</h1>
         <p>Não consegui falar com os serviços deste aparelho.</p>
         <button class="btn solido" data-acao="tentarDeNovo">Tentar de novo</button></div>`
      : `<div class="aviso"><h1>Conectando…</h1><p>Um instante.</p></div>`;
  } else if (atual) {
    const def = TELAS[atual.tela];
    corpo = atual.carregando
      ? `<div class="vazio">Carregando…</div>`
      : atual.erroTela
        ? `<div class="aviso"><h1>Erro de conexão</h1><p>Tente de novo.</p>
           <button class="btn solido" data-acao="recarregarTela">Tentar de novo</button></div>`
        : def.corpo(atual.resultado || {}, e, atual.dados || {});
  } else if (estado.aba === "inicio") corpo = telaInicio(e);
  else if (estado.aba === "servicos") corpo = telaServicos(e);
  else corpo = telaSistema(e);

  $app.innerHTML = `${cabecalho()}
    <main class="tela"><div class="conteudo ${trocouTela ? "entrar" : ""}">${corpo}</div></main>
    <nav class="abas">${ABAS.map((a) => `
      <button data-aba="${a.id}" class="${estado.aba === a.id ? "ativa" : ""}" aria-label="${a.nome}">
        ${simbolo(a.simbolo)}<span>${a.nome}</span></button>`).join("")}
    </nav>`;
  const novaTela = document.querySelector(".tela");
  if (novaTela && !trocouTela) novaTela.scrollTop = rolagem;
  // índices da animação de entrada, só na troca de tela
  if (trocouTela) {
    document.querySelectorAll(".conteudo > *").forEach((el, i) => el.style.setProperty("--i", Math.min(i, 8)));
  }
}

async function abrirTela(tela, dados = {}) {
  const def = TELAS[tela];
  if (!def) return;
  const titulo = typeof def.titulo === "function" ? def.titulo(dados) : def.titulo;
  const entrada = { titulo, tela, dados, carregando: Boolean(def.carregar), resultado: null, erroTela: false };
  estado.pilha.push(entrada);
  desenhar(true);
  if (def.carregar) {
    try {
      const r = await def.carregar(dados);
      entrada.resultado = r;
      entrada.erroTela = !r?.ok;
    } catch { entrada.erroTela = true; }
    entrada.carregando = false;
    if (estado.pilha.includes(entrada)) desenhar(false);
  }
}

// ───────── toques ─────────
document.addEventListener("click", async (ev) => {
  const alvo = ev.target.closest("button");
  if (!alvo) return;
  const d = alvo.dataset;
  if (d.voltar !== undefined) return voltar();
  if (d.aba) return irAba(d.aba);
  if (d.servico) {
    const s = servicosTodos().find((x) => x.id === d.servico);
    estado.pilha.push({ titulo: s?.nome || "Serviço", tela: "servico", dados: { servico: d.servico } });
    return desenhar(true);
  }
  if (d.alternar) {
    const s = servicosTodos().find((x) => x.id === d.alternar);
    const ligar = !(s && estado.dados && s.ligado(estado.dados));
    return agir(`alt-${d.alternar}`, { acao: "alternar", servico: d.alternar, ligar });
  }
  if (d.abrir) {
    const dados = {};
    if (d.servicoLog) dados.servico = d.servicoLog;
    if (d.servicoConfig) dados.servico = d.servicoConfig;
    if (d.servicoEditar) dados.servico = d.servicoEditar;
    if (d.app) dados.app = d.app;
    return abrirTela(d.abrir, dados);
  }
  if (d.copiar) {
    try { await navigator.clipboard.writeText(d.copiar); toast("Endereço copiado"); }
    catch { toast("Não deu pra copiar"); }
    return;
  }
  if (d.expulsar) return agir("expulsar", { acao: "expulsar", id: d.expulsar }, "Expulso");
  if (d.fecharSala) return agir("fecharSala", { acao: "fecharSala", sala: d.fecharSala }, "Sala fechada");
  if (d.banir) return agir("banir", { acao: "banir", id: d.banir, banir: d.banido !== "1" }, d.banido === "1" ? "Desbanido" : "Banido");
  if (d.removerVerificado) return agir("verificado", { acao: "botVerificado", remover: true, numero: d.removerVerificado }, "Removido");
  if (d.fluxCancelar) return agir("fluxCancelar", { acao: "fluxCancelar", id: d.fluxCancelar }, "Pronto");
  if (d.ferramenta) return agir(`ferr-${d.ferramenta}`, { acao: "ferramenta", qual: d.ferramenta }, "Atualizado", 900);
  if (d.atualizarApp) return agir(`app-${d.atualizarApp}`, { acao: "atualizarApp", app: d.atualizarApp }, "App atualizado", 600);
  if (d.abrirApp) return agir("abrirApp", { acao: "abrirApp", app: d.abrirApp });
  if (d.salvarServico !== undefined) {
    const valor = (id) => document.getElementById(`sv-${id}`)?.value || "";
    const r = await agir("salvarServico", {
      acao: "servicoSalvar", id: d.salvarServico || undefined,
      nome: valor("nome"), descricao: valor("descricao"), pacote: valor("pacote"),
      comandoLigar: valor("ligar"), comandoDesligar: valor("desligar"),
    }, "Serviço salvo");
    if (r?.ok) voltar();
    return;
  }
  if (d.removerServico) {
    const r = await agir("removerServico", { acao: "servicoRemover", id: d.removerServico }, "Serviço removido");
    if (r?.ok) { estado.pilha = []; desenhar(true); }
    return;
  }
  const acao = d.acao;
  if (!acao) return;
  if (acao === "tentarDeNovo") return atualizarEstado();
  if (acao === "recarregarTela") {
    const atual = estado.pilha.pop();
    if (atual) return abrirTela(atual.tela, atual.dados);
    return;
  }
  if (acao === "reiniciarTudo") return agir("reiniciarTudo", { acao: "reiniciarTudo" }, "Tudo reiniciado", 300);
  if (acao.startsWith("reiniciar-")) {
    const servico = acao.slice("reiniciar-".length);
    return agir(acao, { acao: "reiniciar", servico }, "Reiniciado", 300);
  }
  if (acao.startsWith("abrir-custom-")) {
    const s = estado.dados?.custom?.find((x) => x.id === acao.slice("abrir-custom-".length));
    return agir(acao, { acao: "abrirApp", pacote: s?.pacote });
  }
  if (acao.startsWith("app-")) {
    const app = acao.slice(4);
    return agir(acao, { acao: "atualizarApp", app }, "App atualizado", 600);
  }
  if (acao === "ferr-tudo") return agir("ferr-tudo", { acao: "ferramenta", qual: "tudo" }, "Ferramentas atualizadas", 900);
  if (acao === "enviarAviso") {
    const texto = document.getElementById("aviso-texto")?.value || "";
    const r = await agir("aviso", { acao: "avisoGeral", texto }, "Aviso enviado");
    if (r?.ok) voltar();
    return;
  }
  if (acao === "addVerificado") {
    const numero = document.getElementById("verificado-numero")?.value || "";
    const r = await agir("verificado", { acao: "botVerificado", numero }, "Verificado adicionado");
    if (r?.ok) { const atual = estado.pilha.pop(); if (atual) abrirTela(atual.tela, atual.dados); }
    return;
  }
  const simples = {
    botAtualizar: [{ acao: "botAtualizar" }, "Bot atualizado", 600],
    fluxLimpar: [{ acao: "fluxLimpar" }, "Histórico limpo"],
    backup: [{ acao: "backup" }, "Backup pronto", 300],
    manterVivos: [{ acao: "manterVivos" }, "Aplicado"],
    atualizarLab: [{ acao: "atualizarLab" }, "Serviços atualizados", 300],
  }[acao];
  if (simples) return agir(acao, simples[0], simples[1], simples[2]);
});

// Detalhe de serviço é tela própria (não está em TELAS porque o título
// é o nome do serviço e o corpo lê o estado ao vivo).
const desenharOriginal = desenhar;
desenhar = function (trocouTela) {
  const atual = estado.pilha[estado.pilha.length - 1];
  if (atual?.tela === "servico" && estado.dados) {
    const telaEl = document.querySelector(".tela");
    const rolagem = telaEl ? telaEl.scrollTop : 0;
    $app.innerHTML = `${cabecalho()}
      <main class="tela"><div class="conteudo ${trocouTela ? "entrar" : ""}">${telaServico(estado.dados, atual.dados.servico)}</div></main>
      <nav class="abas">${ABAS.map((a) => `
        <button data-aba="${a.id}" class="${estado.aba === a.id ? "ativa" : ""}" aria-label="${a.nome}">
          ${simbolo(a.simbolo)}<span>${a.nome}</span></button>`).join("")}
      </nav>`;
    const novaTela = document.querySelector(".tela");
    if (novaTela && !trocouTela) novaTela.scrollTop = rolagem;
    if (trocouTela) {
      document.querySelectorAll(".conteudo > *").forEach((el, i) => el.style.setProperty("--i", Math.min(i, 8)));
    }
    return;
  }
  desenharOriginal(trocouTela);
};

// ───────── mock só pra preview no navegador (?mock=1) ─────────
function mock(pedido) {
  const agora = Date.now();
  const respostas = {
    estado: {
      ok: true, agora,
      games: { ligado: true, desde: agora - 3.2 * 3600e3, ram: 84 * 1048576, online: 3, salas: 1, contas: 8 },
      acesso: { ligado: true, link: "https://exemplo.trycloudflare.com" },
      bot: { ligado: true, estado: "online", desde: agora - 3.2 * 3600e3, comandos: 12, ram: 61 * 1048576 },
      flux: { ligado: true, fila: 2, prontos: 5, ferramentas: { ytDlp: true, galleryDl: true, ffmpeg: true } },
      custom: [],
      eventos: [
        { em: agora - 120e3, texto: "nilure entrou" },
        { em: agora - 900e3, texto: "Sala de Xadrez criada" },
      ],
      sistema: {
        memoria: { total: 8 * 1073741824, free: 3 * 1073741824 },
        armazenamento: { total: 128 * 1073741824, free: 64 * 1073741824 },
        aparelho: { modelo: "Motorola Edge 30 Neo", android: "14" },
        root: true, backup: { em: agora - 86400e3, tamanho: 38 * 1048576 },
      },
    },
    versoes: { ok: true, games: "1.0.16", flux: "1.0.6", central: "1.0.1" },
    logs: { ok: true, linhas: ["[games] Shimo Games no ar", "[games] nilure entrou"] },
    gamesDetalhe: { ok: true, online: [{ id: "1", nome: "nilure" }], salas: [{ id: "s1", jogo: "Xadrez", estado: "jogando", jogadores: ["nilure", "pedro"] }], contas: [{ id: "1", nome: "nilure", usuario: "nilure", online: true, partidas: 42, banido: false }], eventos: [] },
    botDetalhe: { ok: true, verificados: { numeros: ["5573981234567"], grupos: [] }, gruposVistos: [] },
    fluxDetalhe: { ok: true, ligado: true, jobs: [{ id: "j1", titulo: "Vídeo de exemplo", estado: "baixando", progresso: 64 }], ferramentas: { ytDlp: true, galleryDl: true, ffmpeg: true } },
  };
  return Promise.resolve(respostas[pedido.acao] || { ok: true });
}

// ───────── início ─────────
(async () => {
  desenhar(true);
  try {
    const info = await Cap?.Plugins?.App?.getInfo?.();
    if (info?.version) estado.versaoApp = info.version;
  } catch { /* sem versão no navegador */ }
  await atualizarEstado();
  chamar({ acao: "versoes" }, 60).then((r) => { if (r?.ok) { estado.versoes = r; desenhar(false); } }).catch(() => {});
  setInterval(() => { if (!document.hidden) atualizarEstado(); }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) atualizarEstado(); });
  Cap?.Plugins?.App?.addListener?.("backButton", () => {
    if (!voltar()) Cap.Plugins.App.exitApp();
  });
})();
