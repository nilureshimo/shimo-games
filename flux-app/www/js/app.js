// Shimo Flux — mesma cara do Shimo Games. Sem login obrigatório:
// abre e baixa. Conta é opcional, no Perfil.
import {
  noApp, conexao, aoMudarConexao, descobrirServidor,
  sessao, usuarioSalvo, guardarSessao, entrar,
  analisarLink, criarJob, listarJobs, cancelarJob, baixarArquivo,
  versaoInstalada, procurarAtualizacao,
} from "./servidor.js";

const raiz = document.getElementById("app");
if (noApp || location.hostname === "localhost") document.documentElement.classList.add("no-app");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

function extrairLink(texto) {
  const m = String(texto || "").match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[),.;]+$/, "") : "";
}
function formatarTamanho(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB"];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 ? 0 : 1).replace(".", ",")} ${u[i]}`;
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
function progressoPct(job) {
  const p = Number(job?.progresso);
  if (!Number.isFinite(p)) return null;
  if (p > 0 && p <= 1) return Math.round(p * 100);
  return Math.max(0, Math.min(100, Math.round(p)));
}

let recadoEl = null, recadoTimer = null;
function recado(texto) {
  recadoEl ||= document.body.appendChild(Object.assign(document.createElement("div"), { className: "recado" }));
  recadoEl.textContent = texto;
  recadoEl.classList.add("on");
  clearTimeout(recadoTimer);
  recadoTimer = setTimeout(() => recadoEl.classList.remove("on"), 3200);
}

const SETA = `<svg viewBox="0 0 512 512" aria-hidden="true"><defs><mask id="corte-seta"><rect width="512" height="512" fill="#fff"/><polygon points="60,300 452,144 452,174 60,330" fill="#000"/></mask></defs><g mask="url(#corte-seta)" fill="#fff"><polygon points="206,118 306,74 306,238 384,238 256,378 128,238 206,238"/><polygon points="148,410 384,410 362,462 126,462"/></g></svg>`;
const ICO = {
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="15" height="14" rx="3"/><path d="M17.5 10.5 21.5 8v8l-4-2.5"/></svg>',
  audio: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/></svg>',
  imagem: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 18 5-5 3.5 3.5L16 13l4 4"/></svg>',
  arquivo: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5h8L19 7.5V21a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 21z"/><path d="M14 2.5v5h5"/></svg>',
  inicio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10.5 9-7.5 9 7.5"/><path d="M5.5 9.5V21h13V9.5"/></svg>',
  downloads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11m0 0 4.5-4.5M12 14 7.5 9.5"/><path d="M4 19h16"/></svg>',
  perfil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5"/></svg>',
};
function iconeDoJob(job) {
  const tipo = String(job?.arquivo?.tipo || "").toLowerCase();
  const nome = job?.arquivo?.nome || "";
  if (tipo.startsWith("video") || /\.(mp4|mkv|webm|mov)$/.test(nome)) return ICO.video;
  if (tipo.startsWith("audio") || /\.(mp3|m4a|ogg|opus|wav|flac)$/.test(nome)) return ICO.audio;
  if (tipo.startsWith("image") || /\.(jpe?g|png|webp|gif)$/.test(nome)) return ICO.imagem;
  return ICO.arquivo;
}

document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest("input, textarea")) e.preventDefault();
});
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dragstart", (e) => e.preventDefault());

const ATIVOS = new Set(["fila", "baixando", "convertendo"]);
const ROTULO_ESTADO = { fila: "Na fila", baixando: "Baixando", convertendo: "Convertendo",
  pronto: "Pronto", erro: "Erro", cancelado: "Cancelado" };
let aba = "inicio"; // inicio | downloads | perfil
let jobs = [];
let linkDigitado = "";
// Opções da última análise, fora do DOM: o polling redesenha a tela sem
// apagar o que o usuário está olhando.
let analise = null; // { url, titulo, categorias: [{ nome, opcoes }] }
let erroNovo = "";
let analisando = false;
let urlAnalisando = "";
let analiseSeq = 0; // invalida análise de link que já foi trocado
let enviando = null; // "categoria-opcao" do quadradinho tocado

function limparOpcoes() {
  analise = null;
  erroNovo = "";
  analisando = false;
  urlAnalisando = "";
  analiseSeq++;
}
// Troca o link; se não é mais o link analisado, as opções somem junto.
function trocarLink(novo) {
  if (extrairLink(novo) !== analise?.url) limparOpcoes();
  linkDigitado = novo;
}
let timerPoll = null;
let ultimoAviso = "";
let buscando = false;
let atualizacao = null;
let erroPerfil = "";
const salvando = new Map();

function avisoConexaoHtml() {
  if (conexao.fase === "ok" || conexao.fase === "conectando") return "";
  return `<div class="aviso" role="alert"><b>${esc(conexao.mensagem)}</b>
    ${conexao.detalhe ? `<p>${esc(conexao.detalhe)}</p>` : ""}
    <button type="button" class="btn pequeno" data-acao="tentar-conexao">Tentar de novo</button></div>`;
}

function jobHtml(job) {
  const estado = ROTULO_ESTADO[job.estado] ? job.estado : "fila";
  const titulo = job.titulo || job.arquivo?.nome || job.url || "Download";
  const partes = [];
  const tamanho = formatarTamanho(job.arquivo?.tamanho);
  if (tamanho) partes.push(tamanho);
  const quando = formatarQuando(job.criadoEm);
  if (quando) partes.push(quando);
  let meio = "", acoes = "";
  if (ATIVOS.has(estado)) {
    const pct = progressoPct(job);
    const texto = estado === "fila" ? "Na fila"
      : estado === "convertendo" ? "Convertendo"
      : pct === null ? "Baixando" : `Baixando · ${pct}%`;
    meio = `<div class="barra-progresso${pct === null || estado !== "baixando" ? " indeterminada" : ""}">
        <div style="width:${pct ?? 0}%"></div></div>
      <p class="progresso-texto">${texto}</p>`;
    acoes = `<div class="job-acoes"><button type="button" class="btn pequeno" data-acao="cancelar" data-id="${esc(job.id)}">Cancelar</button></div>`;
  } else if (estado === "pronto") {
    const ocupado = salvando.get(job.id);
    const jaSalvo = salvos()[job.id];
    acoes = `<div class="job-acoes">
      ${jaSalvo ? `<span class="salvo-em">Salvo em ${esc(jaSalvo.onde || "Download")}</span>`
        : `<button type="button" class="btn solido pequeno" data-acao="salvar" data-id="${esc(job.id)}" ${ocupado ? "disabled" : ""}>${esc(ocupado || "Salvar")}</button>`}
      <button type="button" class="btn pequeno" data-acao="compartilhar" data-id="${esc(job.id)}" ${ocupado ? "disabled" : ""}>Compartilhar</button>
    </div>`;
  } else {
    if (estado === "erro") meio = `<p class="job-erro">${esc(job.erro || "Não deu pra baixar esse link.")}</p>`;
    acoes = `<div class="job-acoes"><button type="button" class="btn pequeno" data-acao="tentar-link" data-url="${esc(job.url || "")}">Tentar de novo</button></div>`;
  }
  return `<article class="job">
    <div class="job-cabeca">
      <div class="job-icone">${iconeDoJob(job)}</div>
      <div class="job-textos"><p class="job-titulo">${esc(titulo)}</p>
      ${partes.length ? `<p class="job-meta">${esc(partes.join(" · "))}</p>` : ""}</div>
      <span class="estado ${estado}">${ROTULO_ESTADO[estado]}</span>
    </div>${meio}${acoes}</article>`;
}

function listaJobsHtml(lista) {
  return lista.length
    ? `<div class="lista">${lista.map(jobHtml).join("")}</div>`
    : `<div class="vazio">Nada por aqui ainda.</div>`;
}

function opcoesHtml() {
  if (!analise) return "";
  const nova = !analise.animou;
  analise.animou = true;
  const travado = analisando || enviando !== null;
  return `
    ${analise.titulo ? `<p class="titulo-analise${nova ? " surge" : ""}" style="--i:1">${esc(analise.titulo)}</p>` : ""}
    ${analise.categorias.map((categoria, i) => `
    <section class="secao opcoes${nova ? " surge" : ""}" style="--i:${i + 2}">
      <div class="secao-topo"><h2>${esc(categoria.nome)}</h2></div>
      <div class="grade-opcoes">
        ${categoria.opcoes.map((opcao, j) => `
          <button type="button" class="quadradinho${enviando === `${i}-${j}` ? " on" : ""}"
            data-opcao="${i}-${j}" ${travado ? "disabled" : ""}>
            <b>${esc(opcao.rotulo)}</b>${opcao.detalhe ? `<small>${esc(opcao.detalhe)}</small>` : ""}
          </button>`).join("")}
      </div>
    </section>`).join("")}`;
}

function telaInicio() {
  const ativos = jobs.filter((j) => ATIVOS.has(j.estado));
  const iAtivos = 2 + (analise?.categorias.length || 0);
  return `
    ${avisoConexaoHtml()}
    ${atualizacao ? `<div class="aviso"><b>Versão nova: v${esc(atualizacao.versao)}</b>
      <p></p><button type="button" class="btn solido pequeno" data-acao="atualizar">Baixar atualização</button></div>` : ""}
    <section class="hero" style="--i:0">
      <h1>Baixar</h1>
      <div class="campo">
        <textarea id="link" rows="2" inputmode="url" autocapitalize="none" spellcheck="false"
          placeholder="Cole o link" aria-label="Link pra baixar">${esc(linkDigitado)}</textarea>
        <button type="button" class="btn-colar" data-acao="colar">Colar</button>
      </div>
      <div class="erro-campo" id="erro-novo" role="alert">${esc(erroNovo)}</div>
      <div class="acoes"><button type="button" class="btn solido cheio" data-acao="baixar"
        ${analisando || enviando !== null ? "disabled" : ""}>${analisando ? "Analisando..." : "Baixar"}</button></div>
    </section>
    ${opcoesHtml()}
    ${ativos.length ? `<section class="secao" style="--i:${iAtivos}">
      <div class="secao-topo"><h2>Baixando agora</h2><span>${ativos.length}</span></div>
      ${listaJobsHtml(ativos)}</section>` : ""}`;
}

function telaDownloads() {
  const ativos = jobs.filter((j) => ATIVOS.has(j.estado));
  const historico = jobs.filter((j) => !ATIVOS.has(j.estado));
  return `${avisoConexaoHtml()}
    ${ativos.length ? `<section class="secao" style="margin-top:8px;--i:0">
      <div class="secao-topo"><h2>Baixando agora</h2><span>${ativos.length}</span></div>
      ${listaJobsHtml(ativos)}</section>` : ""}
    <section class="secao" style="${ativos.length ? "" : "margin-top:8px"}--i:1">
      <div class="secao-topo"><h2>Histórico</h2>${historico.length ? `<span>${historico.length}</span>` : ""}</div>
      ${listaJobsHtml(historico)}
    </section>`;
}

function telaPerfil() {
  const quem = sessao() ? usuarioSalvo() : "";
  return `<section style="--i:0">
    <div class="perfil-cabeca">
      <div class="avatar">${quem ? esc(quem[0].toUpperCase()) : ICO.perfil}</div>
      <div><h1>${quem ? esc(quem) : "Sem conta"}</h1>
      <p>${quem ? "Conta do Shimo Games" : "Conta é opcional"}</p></div>
    </div>
    ${quem ? `<div class="acoes"><button type="button" class="btn cheio" data-acao="sair">Sair da conta</button></div>`
    : `<form id="form-login" autocomplete="on">
      <label class="rotulo" for="usuario">Usuário</label>
      <div class="campo solo"><input id="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="Usuário" value="${esc(usuarioSalvo())}"></div>
      <label class="rotulo" for="senha">Senha</label>
      <div class="campo solo"><input id="senha" type="password" autocomplete="current-password" maxlength="64" placeholder="Senha">
        <button type="button" class="ver-senha" aria-label="Mostrar senha"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
      <div class="erro-campo" role="alert">${esc(erroPerfil)}</div>
      <div class="acoes"><button class="btn solido cheio" type="submit">Entrar</button></div>
    </form>`}
    <div class="versao-app" id="versao-app"></div>
  </section>`;
}

function desenhar(animar = false) {
  // Redesenho (polling, conexão, ação) NÃO anima: a animação de entrada
  // (opacity 0 -> 1 em tudo) rodando a cada redesenho era a piscada.
  // Só troca de aba / primeira abertura anima.
  const focado = document.activeElement?.id === "link" ? document.activeElement : null;
  const cursor = focado ? [focado.selectionStart, focado.selectionEnd] : null;
  const rolagem = raiz.querySelector(".tela")?.scrollTop || 0;
  const quem = sessao() ? usuarioSalvo() : "";
  const telas = { inicio: telaInicio, downloads: telaDownloads, perfil: telaPerfil };
  raiz.innerHTML = `
    <header class="topo">
      <div class="simbolo">${SETA}</div><b>Shimo Flux</b>
      <button type="button" class="avatar" data-aba="perfil" aria-label="Perfil">${quem ? esc(quem[0].toUpperCase()) : ICO.perfil}</button>
    </header>
    <div class="tela"><main class="conteudo${animar ? " entrar" : ""}">${telas[aba]()}</main></div>
    <nav class="abas">
      ${[["inicio", "Início", ICO.inicio], ["downloads", "Downloads", ICO.downloads], ["perfil", "Perfil", ICO.perfil]]
        .map(([valor, nome, icone]) => `<button type="button" class="${aba === valor ? "ativa" : ""}" data-aba="${valor}">${icone}${nome}</button>`).join("")}
    </nav>`;
  ligar();
  const tela = raiz.querySelector(".tela");
  if (tela && rolagem) tela.scrollTop = rolagem;
  if (cursor) {
    const campo = raiz.querySelector("#link");
    if (campo) {
      campo.focus({ preventScroll: true });
      try { campo.setSelectionRange(cursor[0], cursor[1]); } catch { /* ok */ }
    }
  }
}

function ligar() {
  raiz.querySelectorAll("[data-aba]").forEach((b) => b.addEventListener("click", () => {
    if (aba === b.dataset.aba) return;
    aba = b.dataset.aba;
    desenhar(true);
    if (aba === "inicio") colarAutomatico();
  }));
  raiz.querySelector('[data-acao="tentar-conexao"]')?.addEventListener("click", async () => {
    await descobrirServidor();
    atualizarJobs(true);
  });
  raiz.querySelector('[data-acao="atualizar"]')?.addEventListener("click", abrirAtualizacao);
  const campo = raiz.querySelector("#link");
  if (campo) {
    campo.addEventListener("input", () => {
      linkDigitado = campo.value;
      const link = extrairLink(campo.value);
      // Mexeu no link: opções e erro do link anterior somem na hora.
      if ((analise && link !== analise.url) ||
          (analisando && link !== urlAnalisando) || erroNovo) {
        limparOpcoes();
        desenhar();
      }
    });
    campo.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); pedirAnalise(); }
    });
  }
  raiz.querySelector('[data-acao="colar"]')?.addEventListener("click", () => colarLink(true));
  raiz.querySelector('[data-acao="baixar"]')?.addEventListener("click", pedirAnalise);
  raiz.querySelectorAll("[data-opcao]").forEach((b) => b.addEventListener("click", () => {
    const [i, j] = b.dataset.opcao.split("-").map(Number);
    baixarOpcao(i, j);
  }));
  raiz.querySelectorAll('[data-acao="cancelar"]').forEach((b) =>
    b.addEventListener("click", () => cancelar(b.dataset.id, b)));
  raiz.querySelectorAll('[data-acao="salvar"]').forEach((b) =>
    b.addEventListener("click", () => {
      tentadosSalvar.delete(String(b.dataset.id));
      const job = jobs.find((j) => String(j.id) === String(b.dataset.id));
      if (job) agendarSalvar(job);
    }));
  raiz.querySelectorAll('[data-acao="compartilhar"]').forEach((b) =>
    b.addEventListener("click", () => salvarNoCelular(b.dataset.id, true)));
  raiz.querySelectorAll('[data-acao="tentar-link"]').forEach((b) =>
    b.addEventListener("click", () => {
      trocarLink(b.dataset.url || "");
      aba = "inicio";
      desenhar();
    }));
  raiz.querySelector('[data-acao="sair"]')?.addEventListener("click", () => {
    guardarSessao(null);
    jobs = [];
    limparOpcoes();
    desenhar();
    atualizarJobs(true);
  });
  const olho = raiz.querySelector(".ver-senha");
  olho?.addEventListener("click", () => {
    const senha = raiz.querySelector("#senha");
    senha.type = senha.type === "password" ? "text" : "password";
    olho.classList.toggle("on", senha.type === "text");
  });
  const usuario = raiz.querySelector("#usuario");
  usuario?.addEventListener("input", () => {
    usuario.value = usuario.value.toLowerCase().replace(/\s/g, "");
  });
  raiz.querySelector("#form-login")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = usuario.value.trim().replace(/^@/, "");
    const senha = raiz.querySelector("#senha").value;
    if (!nome || !senha) { erroPerfil = "Digite usuário e senha."; return desenhar(); }
    const btn = raiz.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Entrando...";
    try {
      await entrar(nome, senha);
      erroPerfil = "";
      jobs = [];
      limparOpcoes();
      desenhar();
      atualizarJobs(true);
    } catch (err) {
      erroPerfil = err.message;
      desenhar();
    }
  });
  versaoInstalada().then((v) => {
    const el = raiz.querySelector("#versao-app");
    if (el && v) el.textContent = `Shimo Flux v${v}`;
  });
}

// ---------- clipboard ----------

async function lerClipboard() {
  try {
    const plugin = window.Capacitor?.Plugins?.Clipboard;
    if (plugin?.read) return (await plugin.read())?.value || "";
    if (navigator.clipboard?.readText) return await navigator.clipboard.readText();
  } catch { /* sem permissão */ }
  return "";
}
let ultimoClipboard = "";
async function colarAutomatico() {
  if (aba !== "inicio" || linkDigitado) return;
  const link = extrairLink(await lerClipboard());
  if (!link || link === ultimoClipboard) return;
  ultimoClipboard = link;
  trocarLink(link);
  desenhar();
}
async function colarLink(avisar) {
  const texto = await lerClipboard();
  const link = extrairLink(texto) || texto.trim();
  if (!link) {
    if (avisar) recado("Nenhum link copiado.");
    raiz.querySelector("#link")?.focus();
    return;
  }
  ultimoClipboard = link;
  trocarLink(link);
  desenhar();
}

// ---------- ações ----------

async function pedirAnalise() {
  if (analisando || enviando !== null) return;
  const link = extrairLink(raiz.querySelector("#link")?.value || linkDigitado);
  if (!link) {
    limparOpcoes();
    erroNovo = "Cole um link válido.";
    desenhar();
    raiz.querySelector("#link")?.focus();
    return;
  }
  const seq = ++analiseSeq;
  analisando = true;
  urlAnalisando = link;
  analise = null;
  erroNovo = "";
  desenhar();
  try {
    const r = await analisarLink(link);
    if (seq !== analiseSeq) return; // link trocou no meio da análise
    const categorias = (Array.isArray(r?.categorias) ? r.categorias : [])
      .map((c) => ({
        nome: String(c?.nome || ""),
        opcoes: (Array.isArray(c?.opcoes) ? c.opcoes : []).filter((o) => o?.rotulo),
      }))
      .filter((c) => c.nome && c.opcoes.length);
    if (!categorias.length) throw new Error("Nenhuma opção pra esse link.");
    analise = { url: link, titulo: String(r?.titulo || "").trim(), categorias };
  } catch (err) {
    if (seq !== analiseSeq) return;
    erroNovo = err.message || "Não deu pra analisar esse link.";
  } finally {
    if (seq === analiseSeq) {
      analisando = false;
      urlAnalisando = "";
      desenhar();
    }
  }
}

async function baixarOpcao(i, j) {
  if (analisando || enviando !== null) return;
  const opcao = analise?.categorias[i]?.opcoes[j];
  if (!opcao) return;
  const url = analise.url;
  enviando = `${i}-${j}`;
  erroNovo = "";
  desenhar();
  try {
    await criarJob(url, opcao.escolha);
    ultimoClipboard = url; // não cola o mesmo de novo sozinho
    if (analise?.url === url) {
      analise = null;
      linkDigitado = "";
    }
    enviando = null;
    aba = "downloads";
    desenhar(true);
    await atualizarJobs(true);
  } catch (err) {
    enviando = null;
    erroNovo = err.message || "Não deu pra baixar.";
    desenhar(); // opções continuam na tela
    recado(erroNovo);
  }
}

async function cancelar(id, btn) {
  btn.disabled = true;
  btn.textContent = "Cancelando...";
  try { await cancelarJob(id); } catch (err) { recado(err.message); }
  atualizarJobs(true);
}

// ---------- salvar / compartilhar ----------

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
function mostrarProgressoSalvar(id, texto) {
  salvando.set(id, texto);
  const btn = raiz.querySelector(`[data-acao="salvar"][data-id="${CSS.escape(String(id))}"]`);
  if (btn) { btn.disabled = true; btn.textContent = texto; }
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
  const jaSalvo = salvos()[id];
  if (compartilhar && jaSalvo?.uri && window.Capacitor?.Plugins?.Share) {
    try {
      await window.Capacitor.Plugins.Share.share({
        title: job.titulo || nomeSeguro(job.arquivo?.nome, job),
        files: [jaSalvo.uri],
        dialogTitle: "Compartilhar",
      });
    } catch { /* cancelou a folha */ }
    return;
  }
  const nome = nomeSeguro(job.arquivo?.nome, job);
  const plugins = window.Capacitor?.Plugins || {};
  if (!noApp || !plugins.Filesystem) {
    salvando.set(id, "Baixando...");
    desenhar();
    try {
      const blob = await baixarArquivo(id, (p) =>
        mostrarProgressoSalvar(id, `${Math.round(p * 100)}%`));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = nome;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (err) { recado(err.message); }
    finally { salvando.delete(id); desenhar(); }
    return;
  }
  try {
    let info = salvos()[id];
    if (info?.uri) {
      const existe = await plugins.Filesystem.stat({ path: info.caminho, directory: info.diretorio })
        .then(() => true).catch(() => false);
      if (!existe) info = null;
    }
    if (!info) {
      salvando.set(id, "Baixando...");
      desenhar();
      const blob = await baixarArquivo(id, (p) =>
        mostrarProgressoSalvar(id, `${Math.round(p * 100)}%`));
      const dados = await blobParaBase64(blob);
      const caminho = `Shimo Flux/${nome}`;
      let gravado = null;
      for (const [diretorio, onde] of [["DOCUMENTS", "Documentos/Shimo Flux"], ["DATA", "pasta do Shimo Flux"]]) {
        try {
          const r = await plugins.Filesystem.writeFile({
            path: caminho, data: dados, directory: diretorio, recursive: true,
          });
          gravado = { uri: r.uri, caminho, diretorio, onde };
          break;
        } catch { /* próximo destino */ }
      }
      if (!gravado) throw new Error("Não consegui salvar. Confira o espaço livre.");
      info = gravado;
      lembrarSalvo(id, info);
    }
    salvando.delete(id);
    desenhar();
    if (plugins.Share) {
      try {
        await plugins.Share.share({
          title: job.titulo || nome,
          files: [info.uri],
          dialogTitle: compartilhar ? "Compartilhar" : "Abrir ou guardar",
        });
      } catch { /* cancelou a folha */ }
    }
    recado(`Salvo em ${info.onde}.`);
  } catch (err) {
    salvando.delete(id);
    desenhar();
    recado(err.message || "Não deu pra salvar.");
  }
}

// Terminou de baixar, já cai na pasta Download do celular, sem apertar nada.
const tentadosSalvar = new Set();
const filaSalvar = [];
let salvandoAutomatico = false;
function agendarSalvar(job) {
  const id = String(job.id);
  if (salvos()[id] || tentadosSalvar.has(id) || salvando.has(id)) return;
  if (filaSalvar.some((j) => String(j.id) === id)) return;
  filaSalvar.push(job);
  processarFilaSalvar();
}
async function processarFilaSalvar() {
  if (salvandoAutomatico) return;
  const job = filaSalvar.shift();
  if (!job) return;
  salvandoAutomatico = true;
  tentadosSalvar.add(String(job.id));
  try { await salvarNaPastaDownload(job); }
  finally {
    salvandoAutomatico = false;
    processarFilaSalvar();
  }
}
async function salvarNaPastaDownload(job) {
  const id = job.id;
  const nome = nomeSeguro(job.arquivo?.nome, job);
  const plugin = window.Capacitor?.Plugins?.ShimoDownloads;
  if (!noApp || !plugin?.salvar) return salvarNoCelular(id, false);
  salvando.set(id, "Salvando...");
  desenhar();
  try {
    const blob = await baixarArquivo(id, (p) =>
      mostrarProgressoSalvar(id, `${Math.round(p * 100)}%`));
    const dados = await blobParaBase64(blob);
    const r = await plugin.salvar({
      nome,
      tipo: job.arquivo?.tipo || blob.type || "application/octet-stream",
      base64: dados,
    });
    lembrarSalvo(id, { uri: r?.uri || "", onde: "Download" });
    recado("Salvo em Download.");
  } catch (err) {
    recado(err.message || "Não deu pra salvar.");
  } finally {
    salvando.delete(id);
    desenhar();
  }
}

async function abrirAtualizacao() {
  if (!atualizacao) return;
  try {
    const navegador = window.Capacitor?.Plugins?.Browser;
    if (navegador?.open) await navegador.open({ url: atualizacao.url });
    else window.open(atualizacao.url, "_blank");
  } catch { recado("Não consegui abrir a atualização."); }
}

// ---------- fila ao vivo ----------

async function atualizarJobs(forcar = false) {
  if (buscando && !forcar) return;
  buscando = true;
  try {
    const lista = await listarJobs();
    lista.sort((a, b) => (Date.parse(b.criadoEm) || b.criadoEm || 0) - (Date.parse(a.criadoEm) || a.criadoEm || 0));
    const mudou = JSON.stringify(lista) !== JSON.stringify(jobs);
    jobs = lista;
    if (mudou || forcar) desenhar(); // opções e foco sobrevivem (estado fora do DOM)
    for (const job of jobs) {
      if (job.estado === "pronto") agendarSalvar(job);
    }
  } catch {
    const aviso = `${conexao.fase}|${conexao.mensagem}`;
    if (aviso !== ultimoAviso) { ultimoAviso = aviso; desenhar(); }
  } finally {
    buscando = false;
    agendarPoll();
  }
}
function agendarPoll() {
  clearTimeout(timerPoll);
  const temAtivo = jobs.some((j) => ATIVOS.has(j.estado));
  timerPoll = setTimeout(() => {
    if (!document.hidden) atualizarJobs();
    else agendarPoll();
  }, temAtivo ? 2500 : 12000);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  atualizarJobs();
  colarAutomatico();
});

// ---------- link compartilhado / voltar ----------

function receberLink(texto) {
  const link = extrairLink(texto);
  if (!link) return;
  trocarLink(link);
  ultimoClipboard = link;
  aba = "inicio";
  desenhar();
}
function ligarCompartilhamento() {
  const params = new URLSearchParams(location.search);
  receberLink(params.get("compartilhado") || params.get("url") || params.get("text") || "");
  const app = window.Capacitor?.Plugins?.App;
  if (!app) return;
  const tratar = (url) => {
    try {
      const u = new URL(url);
      receberLink(u.searchParams.get("url") || u.searchParams.get("text") ||
        decodeURIComponent(u.pathname.replace(/^\//, "")) || url);
    } catch { receberLink(url); }
  };
  app.getLaunchUrl?.().then((r) => { if (r?.url) tratar(r.url); }).catch(() => {});
  app.addListener?.("appUrlOpen", (ev) => { if (ev?.url) tratar(ev.url); });
  app.addListener?.("appStateChange", ({ isActive }) => {
    if (isActive) { atualizarJobs(); colarAutomatico(); }
  });
  app.addListener?.("backButton", ({ canGoBack }) => {
    if (aba !== "inicio") { aba = "inicio"; desenhar(); }
    else if (canGoBack) history.back();
    else app.exitApp?.();
  });
}

aoMudarConexao(() => {
  const aviso = `${conexao.fase}|${conexao.mensagem}`;
  if (aviso === ultimoAviso) return; // mesmo estado: nada de redesenhar/piscar
  ultimoAviso = aviso;
  desenhar();
});

async function comecar() {
  ligarCompartilhamento();
  raiz.innerHTML = `<div class="carregando"><div class="giro" aria-label="Carregando"></div></div>`;
  await descobrirServidor();
  desenhar(true);
  colarAutomatico();
  await atualizarJobs(true);
  procurarAtualizacao().then((nova) => {
    if (nova) { atualizacao = nova; desenhar(); }
  }).catch(() => {});
}
comecar();
