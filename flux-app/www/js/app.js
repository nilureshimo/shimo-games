// Shimo Flux: telas do app (login, novo download, fila e histórico).
import {
  noApp, conexao, aoMudarConexao, descobrirServidor,
  sessao, usuarioSalvo, guardarSessao, entrar,
  criarJob, listarJobs, cancelarJob, baixarArquivo,
  versaoInstalada, procurarAtualizacao,
} from "./servidor.js";

const raiz = document.getElementById("app");
if (noApp || location.hostname === "localhost") {
  document.documentElement.classList.add("no-app");
}

// ---------- utilidades ----------

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

/** Primeiro link http(s) dentro de um texto (compartilhar costuma vir com título junto). */
function extrairLink(texto) {
  const m = String(texto || "").match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[),.;]+$/, "") : "";
}

function formatarTamanho(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  const unidades = ["KB", "MB", "GB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < unidades.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 ? 0 : 1).replace(".", ",")} ${unidades[i]}`;
}

function formatarQuando(quando) {
  const t = typeof quando === "number" ? quando : Date.parse(quando || "");
  if (!Number.isFinite(t)) return "";
  const min = Math.floor((Date.now() - t) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

/** Progresso aceito em 0..100 ou 0..1; devolve 0..100 ou null (indeterminado). */
function progressoPct(job) {
  const p = Number(job?.progresso);
  if (!Number.isFinite(p)) return null;
  if (p > 0 && p <= 1) return Math.round(p * 100);
  return Math.max(0, Math.min(100, Math.round(p)));
}

let recadoEl = null;
let recadoTimer = null;
function recado(texto) {
  recadoEl ||= document.body.appendChild(Object.assign(document.createElement("div"), { className: "recado" }));
  recadoEl.textContent = texto;
  recadoEl.classList.add("on");
  clearTimeout(recadoTimer);
  recadoTimer = setTimeout(() => recadoEl.classList.remove("on"), 3600);
}

// Seta da marca (mesma geometria do ícone), pra usar nas telas.
const SETA = `<svg viewBox="0 0 512 512" aria-hidden="true"><defs><mask id="corte-seta"><rect width="512" height="512" fill="#fff"/><polygon points="60,300 452,144 452,174 60,330" fill="#000"/></mask></defs><g mask="url(#corte-seta)" fill="#fff"><polygon points="206,118 306,74 306,238 384,238 256,378 128,238 206,238"/><polygon points="148,410 384,410 362,462 126,462"/></g></svg>`;

const ICONES_TIPO = {
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="15" height="14" rx="3"/><path d="M17.5 10.5 21.5 8v8l-4-2.5"/></svg>',
  audio: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/></svg>',
  imagem: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 18 5-5 3.5 3.5L16 13l4 4"/></svg>',
  arquivo: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5h8L19 7.5V21a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 21z"/><path d="M14 2.5v5h5"/></svg>',
};

function iconeDoJob(job) {
  const tipo = String(job?.arquivo?.tipo || "").toLowerCase();
  if (tipo.startsWith("video") || /\.(mp4|mkv|webm|mov)$/.test(job?.arquivo?.nome || "")) return ICONES_TIPO.video;
  if (tipo.startsWith("audio") || /\.(mp3|m4a|ogg|opus|wav|flac)$/.test(job?.arquivo?.nome || "")) return ICONES_TIPO.audio;
  if (tipo.startsWith("image") || /\.(jpe?g|png|webp|gif)$/.test(job?.arquivo?.nome || "")) return ICONES_TIPO.imagem;
  return ICONES_TIPO.arquivo;
}

// Partículas quase invisíveis do fundo (mesmo clima do hub).
function ligarParticulas() {
  const canvas = document.getElementById("particulas");
  if (!canvas?.getContext || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let largura = 0, altura = 0, pontos = [], rodando = true;
  const dimensionar = () => {
    largura = canvas.width = innerWidth;
    altura = canvas.height = innerHeight;
    const total = Math.min(52, Math.floor(largura / 22));
    pontos = Array.from({ length: total }, () => ({
      x: Math.random() * largura,
      y: altura - Math.random() * altura * 0.75,
      r: 0.8 + Math.random() * 1.6,
      v: 0.1 + Math.random() * 0.28,
      a: 0.08 + Math.random() * 0.32,
    }));
  };
  const desenhar = () => {
    if (!rodando) return;
    ctx.clearRect(0, 0, largura, altura);
    for (const p of pontos) {
      p.y -= p.v;
      if (p.y < altura * 0.18) { p.y = altura + 4; p.x = Math.random() * largura; }
      const fade = Math.max(0, Math.min(1, (p.y - altura * 0.15) / (altura * 0.5)));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${(p.a * fade).toFixed(3)})`;
      ctx.fill();
    }
    requestAnimationFrame(desenhar);
  };
  dimensionar();
  desenhar();
  let larguraAntes = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === larguraAntes) return; // barra mobile: fundo não mexe
    larguraAntes = innerWidth;
    dimensionar();
  });
  document.addEventListener("visibilitychange", () => {
    rodando = !document.hidden;
    if (rodando) desenhar();
  });
}

// Cara de app: sem menu de segurar, sem zoom por pinça.
document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest("input, textarea")) e.preventDefault();
});
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dragstart", (e) => e.preventDefault());

// ---------- estado da tela ----------

const ATIVOS = new Set(["fila", "baixando", "convertendo"]);
const ROTULO_ESTADO = {
  fila: "Na fila", baixando: "Baixando", convertendo: "Convertendo",
  pronto: "Pronto", erro: "Erro", cancelado: "Cancelado",
};

let telaAtual = "carregando"; // carregando | login | principal
let jobs = [];
let tipoEscolhido = "auto";
let qualidadeEscolhida = "melhor";
let linkDigitado = "";
let timerPoll = null;
let buscando = false;
let atualizacao = null;
const salvando = new Map(); // jobId -> texto do botão enquanto salva

function avisoConexaoHtml() {
  if (conexao.fase === "ok" || conexao.fase === "conectando") return "";
  return `<div class="aviso" role="alert">
    <b>${esc(conexao.mensagem)}</b>
    ${conexao.detalhe ? `<p>${esc(conexao.detalhe)}</p>` : ""}
    <button type="button" class="btn contorno pequeno" data-acao="tentar-conexao">Tentar de novo</button>
  </div>`;
}

function ligarAvisoConexao() {
  raiz.querySelector('[data-acao="tentar-conexao"]')?.addEventListener("click", async () => {
    await descobrirServidor();
    if (telaAtual === "principal") atualizarJobs(true);
    else desenhar();
  });
}

// ---------- login ----------

function desenharLogin(erro = "") {
  telaAtual = "login";
  pararPoll();
  raiz.innerHTML = `<main class="login">
    <div class="simbolo">${SETA}</div>
    <h1>Shimo Flux</h1>
    <p class="sub">Cole um link e baixe.<br>Entre com a mesma conta do Shimo Games.</p>
    ${avisoConexaoHtml()}
    <form id="form-login" autocomplete="on">
      <label class="rotulo" for="usuario">Usuário</label>
      <div class="campo"><span>@</span><input id="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="seu usuário" value="${esc(usuarioSalvo())}"></div>
      <label class="rotulo" for="senha">Senha</label>
      <div class="campo"><input id="senha" type="password" autocomplete="current-password" maxlength="64" placeholder="••••••">
        <button type="button" class="ver-senha" aria-label="Mostrar senha"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
      <div class="erro-campo" role="alert">${esc(erro)}</div>
      <div class="acoes"><button class="btn solido cheio" type="submit">Entrar</button></div>
      <p class="dica" style="text-align:center">Ainda não tem conta? Crie no Shimo Games e volte aqui — é a mesma conta.</p>
    </form>
    <div class="versao-app" id="versao-app"></div>
  </main>`;
  ligarAvisoConexao();
  versaoInstalada().then((v) => {
    const el = raiz.querySelector("#versao-app");
    if (el) el.textContent = v ? `Shimo Flux v${v}` : "Shimo Flux";
  });
  const usuario = raiz.querySelector("#usuario");
  usuario.addEventListener("input", () => {
    usuario.value = usuario.value.toLowerCase().replace(/\s/g, "");
  });
  const olho = raiz.querySelector(".ver-senha");
  olho.addEventListener("click", () => {
    const senha = raiz.querySelector("#senha");
    senha.type = senha.type === "password" ? "text" : "password";
    olho.classList.toggle("on", senha.type === "text");
  });
  raiz.querySelector("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = usuario.value.trim().replace(/^@/, "");
    const senha = raiz.querySelector("#senha").value;
    if (!nome || !senha) return desenharLogin("Digite usuário e senha.");
    const btn = raiz.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Entrando...";
    try {
      await entrar(nome, senha);
      desenharPrincipal();
      atualizarJobs(true);
    } catch (err) {
      desenharLogin(err.message);
      if (/senha/i.test(err.message)) raiz.querySelector("#senha")?.focus();
    }
  });
}

// ---------- tela principal ----------

const TIPOS = [
  ["auto", "Automático"], ["video", "Vídeo"], ["audio", "Áudio"],
  ["imagem", "Imagem"], ["arquivo", "Arquivo"],
];
const QUALIDADES = [
  ["melhor", "Melhor"], ["720p", "720p"], ["480p", "480p"], ["audio", "Só áudio"],
];

function dicaEscolha() {
  if (tipoEscolhido === "audio" || qualidadeEscolhida === "audio") {
    return "Vai baixar só o áudio, no melhor formato que der.";
  }
  if (tipoEscolhido === "imagem") return "Vai baixar a imagem do link, na maior resolução que der.";
  if (tipoEscolhido === "arquivo") return "Vai baixar o arquivo do link do jeito que ele é.";
  if (qualidadeEscolhida === "720p") return "Vídeo em até 720p: qualidade boa, arquivo menor.";
  if (qualidadeEscolhida === "480p") return "Vídeo em até 480p: leve, pra economizar espaço e dados.";
  return "Automático: o Flux descobre o que o link é e baixa na melhor qualidade.";
}

function jobHtml(job) {
  const estado = ROTULO_ESTADO[job.estado] ? job.estado : "fila";
  const titulo = job.titulo || job.arquivo?.nome || job.url || "Download";
  const partes = [];
  if (job.arquivo?.nome && job.arquivo.nome !== titulo) partes.push(job.arquivo.nome);
  const tamanho = formatarTamanho(job.arquivo?.tamanho);
  if (tamanho) partes.push(tamanho);
  const quando = formatarQuando(job.criadoEm);
  if (quando) partes.push(quando);

  let meio = "";
  if (ATIVOS.has(estado)) {
    const pct = progressoPct(job);
    const texto = estado === "fila"
      ? "Esperando a vez na fila..."
      : estado === "convertendo"
        ? "Convertendo pro formato certo..."
        : pct === null ? "Baixando..." : `Baixando... ${pct}%`;
    meio = `<div class="barra-progresso${pct === null || estado !== "baixando" ? " indeterminada" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" ${pct === null ? "" : `aria-valuenow="${pct}"`}>
        <div style="width:${pct ?? 0}%"></div>
      </div><p class="progresso-texto">${texto}</p>`;
  } else if (estado === "erro") {
    meio = `<p class="job-erro">${esc(job.erro || "Não deu pra baixar esse link. Confira se ele abre e tente de novo.")}</p>`;
  }

  let acoes = "";
  if (ATIVOS.has(estado)) {
    acoes = `<div class="job-acoes"><button type="button" class="btn contorno pequeno" data-acao="cancelar" data-id="${esc(job.id)}">Cancelar</button></div>`;
  } else if (estado === "pronto") {
    const ocupado = salvando.get(job.id);
    acoes = `<div class="job-acoes">
      <button type="button" class="btn solido pequeno" data-acao="salvar" data-id="${esc(job.id)}" ${ocupado ? "disabled" : ""}>${esc(ocupado || "Salvar no celular")}</button>
      <button type="button" class="btn contorno pequeno" data-acao="compartilhar" data-id="${esc(job.id)}" ${ocupado ? "disabled" : ""}>Compartilhar</button>
    </div>`;
  } else if (estado === "erro" || estado === "cancelado") {
    acoes = `<div class="job-acoes"><button type="button" class="btn contorno pequeno" data-acao="tentar-link" data-url="${esc(job.url || "")}">Tentar esse link de novo</button></div>`;
  }

  return `<article class="job">
    <div class="job-cabeca">
      <div class="job-icone">${iconeDoJob(job)}</div>
      <div class="job-textos">
        <p class="job-titulo">${esc(titulo)}</p>
        ${partes.length ? `<p class="job-meta">${esc(partes.join(" · "))}</p>` : ""}
      </div>
      <span class="estado ${estado}">${ROTULO_ESTADO[estado]}</span>
    </div>
    ${meio}${acoes}
  </article>`;
}

function desenharPrincipal() {
  telaAtual = "principal";
  const ativos = jobs.filter((j) => ATIVOS.has(j.estado));
  const historico = jobs.filter((j) => !ATIVOS.has(j.estado));
  const quem = usuarioSalvo();

  raiz.innerHTML = `<main>
    <header class="topo-app">
      <div class="simbolo">${SETA}</div>
      <div>
        <h1>Shimo Flux</h1>
        ${quem ? `<p class="quem">@${esc(quem)}</p>` : ""}
      </div>
      <button type="button" class="sair" data-acao="sair">Sair</button>
    </header>

    ${avisoConexaoHtml()}
    ${atualizacao ? `<div class="aviso">
      <b>Tem versão nova: v${esc(atualizacao.versao)}</b>
      <p>Baixe e instale por cima — sua conta e seus downloads ficam.</p>
      <button type="button" class="btn solido pequeno" data-acao="atualizar">Baixar atualização</button>
    </div>` : ""}

    <section class="cartao" aria-labelledby="novo-titulo">
      <h2 id="novo-titulo" class="rotulo" style="font-size:.82rem">Novo download</h2>
      <div class="linha-link">
        <div class="campo"><textarea id="link" rows="2" inputmode="url" autocapitalize="none" spellcheck="false" placeholder="Cole o link aqui — vídeo, áudio, imagem ou arquivo" aria-label="Link pra baixar">${esc(linkDigitado)}</textarea></div>
        <button type="button" class="btn-colar" data-acao="colar">Colar</button>
      </div>
      <span class="rotulo" id="rotulo-tipo">O que baixar</span>
      <div class="chips" role="group" aria-labelledby="rotulo-tipo">
        ${TIPOS.map(([valor, nome]) => `<button type="button" class="chip${tipoEscolhido === valor ? " on" : ""}" data-tipo="${valor}" aria-pressed="${tipoEscolhido === valor}">${nome}</button>`).join("")}
      </div>
      <span class="rotulo" id="rotulo-qualidade">Qualidade</span>
      <div class="chips" role="group" aria-labelledby="rotulo-qualidade">
        ${QUALIDADES.map(([valor, nome]) => `<button type="button" class="chip${qualidadeEscolhida === valor ? " on" : ""}" data-qualidade="${valor}" aria-pressed="${qualidadeEscolhida === valor}">${nome}</button>`).join("")}
      </div>
      <p class="dica" id="dica-escolha">${esc(dicaEscolha())}</p>
      <div class="erro-campo" id="erro-novo" role="alert"></div>
      <div class="acoes-novo"><button type="button" class="btn solido cheio" data-acao="baixar">Baixar</button></div>
    </section>

    ${ativos.length ? `<h2 class="secao-titulo">Baixando agora</h2>${ativos.map(jobHtml).join("")}` : ""}

    <h2 class="secao-titulo">Histórico</h2>
    ${historico.length
      ? historico.map(jobHtml).join("")
      : `<div class="vazio"><b>Nada por aqui ainda</b><p>Cole um link acima e o download aparece aqui, com o progresso ao vivo.</p></div>`}

    <div class="versao-app" id="versao-app"></div>
  </main>`;

  ligarAvisoConexao();
  versaoInstalada().then((v) => {
    const el = raiz.querySelector("#versao-app");
    if (el && v) el.textContent = `Shimo Flux v${v}`;
  });

  const campoLink = raiz.querySelector("#link");
  campoLink.addEventListener("input", () => { linkDigitado = campoLink.value; });
  campoLink.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); pedirDownload(); }
  });

  raiz.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => {
    tipoEscolhido = b.dataset.tipo;
    if (tipoEscolhido === "audio") qualidadeEscolhida = "audio";
    desenharPrincipal();
    raiz.querySelector("#link")?.focus({ preventScroll: true });
  }));
  raiz.querySelectorAll("[data-qualidade]").forEach((b) => b.addEventListener("click", () => {
    qualidadeEscolhida = b.dataset.qualidade;
    desenharPrincipal();
    raiz.querySelector("#link")?.focus({ preventScroll: true });
  }));

  raiz.querySelector('[data-acao="colar"]').addEventListener("click", colarLink);
  raiz.querySelector('[data-acao="baixar"]').addEventListener("click", pedirDownload);
  raiz.querySelector('[data-acao="sair"]').addEventListener("click", () => {
    guardarSessao(null);
    jobs = [];
    desenharLogin();
  });
  raiz.querySelector('[data-acao="atualizar"]')?.addEventListener("click", abrirAtualizacao);

  raiz.querySelectorAll('[data-acao="cancelar"]').forEach((b) =>
    b.addEventListener("click", () => cancelar(b.dataset.id, b)));
  raiz.querySelectorAll('[data-acao="salvar"]').forEach((b) =>
    b.addEventListener("click", () => salvarNoCelular(b.dataset.id, false)));
  raiz.querySelectorAll('[data-acao="compartilhar"]').forEach((b) =>
    b.addEventListener("click", () => salvarNoCelular(b.dataset.id, true)));
  raiz.querySelectorAll('[data-acao="tentar-link"]').forEach((b) =>
    b.addEventListener("click", () => {
      linkDigitado = b.dataset.url || "";
      desenharPrincipal();
      raiz.querySelector("#link")?.focus();
      scrollTo({ top: 0, behavior: "smooth" });
    }));
}

function desenhar() {
  if (telaAtual === "login") desenharLogin();
  else if (telaAtual === "principal") desenharPrincipal();
}

// ---------- ações ----------

async function colarLink() {
  let texto = "";
  try {
    const plugin = window.Capacitor?.Plugins?.Clipboard;
    if (plugin?.read) texto = (await plugin.read())?.value || "";
    else if (navigator.clipboard?.readText) texto = await navigator.clipboard.readText();
  } catch { /* sem permissão de leitura: a pessoa cola na mão */ }
  const link = extrairLink(texto) || texto.trim();
  if (!link) {
    recado("Não achei link copiado. Segure no campo e toque em Colar.");
    raiz.querySelector("#link")?.focus();
    return;
  }
  linkDigitado = link;
  desenharPrincipal();
  recado("Link colado. É só tocar em Baixar.");
}

async function pedirDownload() {
  const campo = raiz.querySelector("#link");
  const erroEl = raiz.querySelector("#erro-novo");
  const link = extrairLink(campo?.value || linkDigitado);
  if (!link) {
    if (erroEl) erroEl.textContent = "Cole um link válido (começando com http) pra baixar.";
    campo?.focus();
    return;
  }
  const btn = raiz.querySelector('[data-acao="baixar"]');
  btn.disabled = true;
  btn.textContent = "Mandando pra fila...";
  try {
    const qualidade = tipoEscolhido === "audio" ? "audio" : qualidadeEscolhida;
    await criarJob(link, tipoEscolhido, qualidade);
    linkDigitado = "";
    recado("Na fila! O progresso aparece aqui embaixo.");
    await atualizarJobs(true);
  } catch (err) {
    if (err.status === 401) return sessaoVenceu();
    desenharPrincipal();
    const el = raiz.querySelector("#erro-novo");
    if (el) el.textContent = err.message;
  }
}

async function cancelar(id, btn) {
  btn.disabled = true;
  btn.textContent = "Cancelando...";
  try {
    await cancelarJob(id);
    recado("Download cancelado.");
  } catch (err) {
    if (err.status === 401) return sessaoVenceu();
    recado(err.message);
  }
  atualizarJobs(true);
}

function sessaoVenceu() {
  guardarSessao(null);
  jobs = [];
  desenharLogin("Sua sessão venceu. Entre de novo pra continuar.");
}

// ---------- salvar / compartilhar o arquivo pronto ----------
//
// Caminho escolhido: o app baixa o arquivo do servidor já autenticado
// (a sessão não vai parar em URL de navegador), grava no aparelho com o
// plugin oficial Filesystem e abre a folha do sistema com o Share.
// Assim dá pra abrir em outro app, mandar no WhatsApp ou guardar onde
// quiser, sem depender de permissão de pasta pública do Android novo.

const CHAVE_SALVOS = "sf.salvos";
const salvos = () => {
  try { return JSON.parse(localStorage.getItem(CHAVE_SALVOS) || "{}"); }
  catch { return {}; }
};
function lembrarSalvo(id, info) {
  const todos = salvos();
  todos[id] = info;
  try { localStorage.setItem(CHAVE_SALVOS, JSON.stringify(todos)); } catch { /* ok */ }
}

function nomeSeguro(nome, job) {
  const limpo = String(nome || "").replace(/[\\/:*?"<>|]/g, "_").trim();
  return limpo || `shimo-flux-${job.id}`;
}

async function blobParaBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binario = "";
  const pedaco = 0x8000;
  for (let i = 0; i < bytes.length; i += pedaco) {
    binario += String.fromCharCode(...bytes.subarray(i, i + pedaco));
  }
  return btoa(binario);
}

async function salvarNoCelular(id, compartilhar) {
  const job = jobs.find((j) => String(j.id) === String(id));
  if (!job || salvando.has(id)) return;
  const nome = nomeSeguro(job.arquivo?.nome, job);
  const plugins = window.Capacitor?.Plugins || {};

  // Fora do app (navegador): download comum do blob.
  if (!noApp || !plugins.Filesystem) {
    salvando.set(id, "Baixando...");
    desenharPrincipal();
    try {
      const blob = await baixarArquivo(id, (p) => {
        salvando.set(id, `Baixando... ${Math.round(p * 100)}%`);
        desenharPrincipal();
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = nome;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      recado("Download iniciado no navegador.");
    } catch (err) {
      if (err.status === 401) return sessaoVenceu();
      recado(err.message);
    } finally {
      salvando.delete(id);
      desenharPrincipal();
    }
    return;
  }

  try {
    let info = salvos()[id];
    // Já salvou antes e o arquivo continua lá? Reusa, sem baixar de novo.
    if (info?.uri) {
      const existe = await plugins.Filesystem.stat({ path: info.caminho, directory: info.diretorio })
        .then(() => true).catch(() => false);
      if (!existe) info = null;
    }
    if (!info) {
      salvando.set(id, "Trazendo pro celular...");
      desenharPrincipal();
      const blob = await baixarArquivo(id, (p) => {
        salvando.set(id, `Trazendo pro celular... ${Math.round(p * 100)}%`);
        desenharPrincipal();
      });
      salvando.set(id, "Salvando...");
      desenharPrincipal();
      const dados = await blobParaBase64(blob);
      const caminho = `Shimo Flux/${nome}`;
      // Tenta a pasta pública de documentos; o Android novo costuma negar,
      // aí cai pra pasta do próprio app (a folha de compartilhar resolve o resto).
      let gravado = null;
      for (const [diretorio, onde] of [["DOCUMENTS", "Documentos/Shimo Flux"], ["DATA", "pasta do Shimo Flux"]]) {
        try {
          const r = await plugins.Filesystem.writeFile({
            path: caminho, data: dados, directory: diretorio, recursive: true,
          });
          gravado = { uri: r.uri, caminho, diretorio, onde };
          break;
        } catch { /* tenta o próximo destino */ }
      }
      if (!gravado) throw new Error("Não consegui gravar o arquivo no celular. Confira o espaço livre e tente de novo.");
      info = gravado;
      lembrarSalvo(id, info);
    }
    salvando.delete(id);
    desenharPrincipal();
    if (plugins.Share) {
      try {
        await plugins.Share.share({
          title: job.titulo || nome,
          text: compartilhar ? undefined : `Salvo em ${info.onde}. Escolha onde abrir ou guardar:`,
          files: [info.uri],
          dialogTitle: compartilhar ? "Compartilhar arquivo" : "Abrir ou guardar o arquivo",
        });
        recado(`Arquivo em ${info.onde}.`);
        return;
      } catch (err) {
        if (/cancel/i.test(err?.message || "")) {
          recado(`Arquivo salvo em ${info.onde}.`);
          return;
        }
        // folha do sistema falhou: pelo menos avisa onde o arquivo ficou
        recado(`Arquivo salvo em ${info.onde}.`);
        return;
      }
    }
    recado(`Arquivo salvo em ${info.onde}.`);
  } catch (err) {
    salvando.delete(id);
    if (err.status === 401) return sessaoVenceu();
    desenharPrincipal();
    recado(err.message || "Não deu pra salvar. Tente de novo.");
  }
}

async function abrirAtualizacao() {
  if (!atualizacao) return;
  try {
    const navegador = window.Capacitor?.Plugins?.Browser;
    if (navegador?.open) await navegador.open({ url: atualizacao.url });
    else window.open(atualizacao.url, "_blank");
  } catch {
    recado("Não consegui abrir o download da atualização.");
  }
}

// ---------- fila ao vivo (polling) ----------

async function atualizarJobs(forcar = false) {
  if (buscando && !forcar) return;
  if (!sessao()) return;
  buscando = true;
  try {
    const lista = await listarJobs();
    lista.sort((a, b) => (Date.parse(b.criadoEm) || b.criadoEm || 0) - (Date.parse(a.criadoEm) || a.criadoEm || 0));
    const mudou = JSON.stringify(lista) !== JSON.stringify(jobs);
    jobs = lista;
    if (telaAtual === "principal" && (mudou || forcar)) {
      // não rouba o foco de quem está digitando o próximo link
      const digitando = document.activeElement?.id === "link";
      const posicao = digitando ? document.activeElement.selectionStart : null;
      desenharPrincipal();
      if (digitando) {
        const campo = raiz.querySelector("#link");
        campo?.focus({ preventScroll: true });
        try { campo.setSelectionRange(posicao, posicao); } catch { /* ok */ }
      }
    }
  } catch (err) {
    if (err.status === 401) return sessaoVenceu();
    if (telaAtual === "principal") desenharPrincipal(); // mostra o aviso de conexão
  } finally {
    buscando = false;
    agendarPoll();
  }
}

function agendarPoll() {
  pararPoll();
  if (telaAtual !== "principal") return;
  const temAtivo = jobs.some((j) => ATIVOS.has(j.estado));
  timerPoll = setTimeout(() => {
    if (!document.hidden) atualizarJobs();
    else agendarPoll();
  }, temAtivo ? 2500 : 12000);
}
function pararPoll() {
  clearTimeout(timerPoll);
  timerPoll = null;
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && telaAtual === "principal") atualizarJobs();
});

// ---------- link compartilhado de outro app ----------
//
// Preparado dos dois lados que dá sem plugin extra: o app escuta links
// shimoflux://baixar?url=... e o parâmetro ?compartilhado= (que o
// workflow injeta a partir do "Compartilhar" do Android — ver README).
// Chegando um link, ele já cai preenchido na tela de novo download.

function receberLinkCompartilhado(texto) {
  const link = extrairLink(texto);
  if (!link) return;
  linkDigitado = link;
  if (telaAtual === "principal") {
    desenharPrincipal();
    recado("Link recebido. É só tocar em Baixar.");
    scrollTo({ top: 0, behavior: "smooth" });
  }
}

function ligarCompartilhamento() {
  const params = new URLSearchParams(location.search);
  receberLinkCompartilhado(params.get("compartilhado") || params.get("url") || params.get("text") || "");
  const app = window.Capacitor?.Plugins?.App;
  if (!app) return;
  const tratar = (url) => {
    try {
      const u = new URL(url);
      receberLinkCompartilhado(
        u.searchParams.get("url") || u.searchParams.get("text") ||
        decodeURIComponent(u.pathname.replace(/^\//, "")) || url);
    } catch {
      receberLinkCompartilhado(url);
    }
  };
  app.getLaunchUrl?.().then((r) => { if (r?.url) tratar(r.url); }).catch(() => {});
  app.addListener?.("appUrlOpen", (ev) => { if (ev?.url) tratar(ev.url); });
  app.addListener?.("backButton", ({ canGoBack }) => {
    if (canGoBack) history.back();
    else app.exitApp?.();
  });
}

// ---------- começo ----------

aoMudarConexao(() => {
  if (telaAtual === "login" || telaAtual === "principal") desenhar();
});

async function comecar() {
  ligarParticulas();
  ligarCompartilhamento();
  raiz.innerHTML = `<main class="carregando"><div class="giro" aria-label="Carregando"></div></main>`;
  await descobrirServidor();
  if (!sessao()) {
    desenharLogin();
    return;
  }
  desenharPrincipal();
  await atualizarJobs(true);
  procurarAtualizacao().then((nova) => {
    if (nova) { atualizacao = nova; if (telaAtual === "principal") desenharPrincipal(); }
  }).catch(() => {});
}
comecar();
