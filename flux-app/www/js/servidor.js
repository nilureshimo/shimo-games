// Conversa com o servidor do Shimo (o mesmo do Shimo Games).
//
// O app mora no aparelho, então o endereço atual do servidor é descoberto
// pelo gist que o celular atualiza quando o túnel muda — mesmo esquema do
// app do Games. Só aceitamos endereço de túnel (trycloudflare) ou local:
// a senha e a sessão nunca vão pra outro lugar.
//
// Sessão: a mesma conta do Games. O login devolve um token de sessão que
// guardamos no aparelho e mandamos nas chamadas do Flux como
// "Authorization: Bearer <sessao>" (e também em "x-sessao", pro servidor
// aceitar qualquer um dos dois). Nada de token embutido no APK.

const GIST = "635e19c738c7db167a175d980ec910e5";
const CHAVE_SESSAO = "sf.sessao";
const CHAVE_SERVIDOR = "sf.servidor";
const CHAVE_USUARIO = "sf.usuario";
const CHAVE_APARELHO = "sf.aparelho";

// Sem conta, o servidor separa os downloads por aparelho.
function aparelho() {
  let id = localStorage.getItem(CHAVE_APARELHO);
  if (!id) {
    id = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36));
    localStorage.setItem(CHAVE_APARELHO, id);
  }
  return id;
}

export const noApp = Boolean(window.Capacitor?.isNativePlatform?.());

// Estado da conexão, pra tela mostrar o motivo quando algo não conecta
// (em vez de girar pra sempre): ok | sem-internet | desligado | inacessivel
export const conexao = {
  fase: "conectando",
  mensagem: "Conectando...",
  detalhe: "",
  enderecoEm: null,
};

const ouvintes = new Set();
export function aoMudarConexao(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}
function definirConexao(fase, mensagem, detalhe = "") {
  conexao.fase = fase;
  conexao.mensagem = mensagem;
  conexao.detalhe = detalhe;
  for (const fn of ouvintes) fn(conexao);
}

// Pro usuário, falha de conexão é só isso: genérica e curta, sem
// citar bastidores nem explicar o óbvio. O botão de tentar de novo
// já aparece junto do aviso.
const MSG = {
  semInternet: "Sem internet",
  desligado: "Erro de conexão",
  desligadoDetalhe: "",
  inacessivel: "Erro de conexão",
  inacessivelDetalhe: "",
};

// Erro vindo de fora nunca mostra bastidores pro usuário: se citar
// lab/servidor/ferramenta interna, vira o genérico curto.
const BASTIDORES = /\blab\b|termux|servidor|desligad|desativad|túnel|tunel|gist|yt-dlp|gallery-dl|ffmpeg|backend/i;
function mensagemSegura(msg, padrao = "Erro de conexão") {
  if (typeof msg !== "string" || !msg.trim()) return padrao;
  return BASTIDORES.test(msg) ? "Erro de conexão" : msg.trim();
}


let servidor = localStorage.getItem(CHAVE_SERVIDOR) || null;

export const sessao = () => localStorage.getItem(CHAVE_SESSAO);
export const usuarioSalvo = () => localStorage.getItem(CHAVE_USUARIO) || "";
export function guardarSessao(token, usuario) {
  if (token) localStorage.setItem(CHAVE_SESSAO, token);
  else localStorage.removeItem(CHAVE_SESSAO);
  if (usuario) localStorage.setItem(CHAVE_USUARIO, usuario);
}

async function fetchPrazo(url, opcoes = {}, ms = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...opcoes, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

function enderecoAceitavel(url) {
  return typeof url === "string" &&
    /^(https:\/\/[a-z0-9-]+\.trycloudflare\.com|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(url);
}

/** Lê o gist e atualiza o endereço. Devolve true se há servidor pra chamar. */
export async function descobrirServidor() {
  if (navigator.onLine === false) {
    definirConexao("sem-internet", MSG.semInternet);
    return Boolean(servidor);
  }
  const rotas = [
    async () => {
      const r = await fetchPrazo(`https://api.github.com/gists/${GIST}`, { cache: "no-store" }, 8000);
      if (!r.ok) throw new Error(String(r.status));
      return JSON.parse((await r.json()).files["servidor.json"].content);
    },
    async () => {
      const r = await fetchPrazo(
        `https://gist.githubusercontent.com/nilureshimo/${GIST}/raw/servidor.json?t=${Date.now()}`,
        { cache: "no-store" }, 8000);
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    },
  ];
  for (const rota of rotas) {
    try {
      const dados = await rota();
      const url = enderecoAceitavel(dados?.url) ? dados.url : null;
      conexao.enderecoEm = Number(dados?.em) || null;
      servidor = url;
      if (url) localStorage.setItem(CHAVE_SERVIDOR, url);
      else localStorage.removeItem(CHAVE_SERVIDOR);
      if (!url) definirConexao("desligado", MSG.desligado, MSG.desligadoDetalhe);
      return Boolean(url);
    } catch { /* tenta a próxima rota */ }
  }
  definirConexao("sem-internet", MSG.semInternet);
  return Boolean(servidor);
}

function cabecalhos(comCorpo) {
  const h = {};
  if (comCorpo) h["content-type"] = "application/json";
  h["x-aparelho"] = aparelho();
  const token = sessao();
  if (token) {
    h.authorization = `Bearer ${token}`;
    h["x-sessao"] = token;
  }
  return h;
}

class ErroApi extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status;
  }
}

/**
 * Chamada JSON ao servidor. Se a rede falhar, redescobre o endereço pelo
 * gist e tenta mais uma vez (o túnel pode ter mudado). Erros do servidor
 * viram Error com a mensagem dele (campo "erro") e .status HTTP.
 */
export async function api(metodo, caminho, corpo, timeoutMs = 12000) {
  if (!servidor && !(await descobrirServidor())) {
    throw new ErroApi(conexao.mensagem || MSG.inacessivel, 0);
  }
  const pedir = () => fetchPrazo(`${servidor}${caminho}`, {
    method: metodo,
    headers: cabecalhos(corpo !== undefined),
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  }, timeoutMs);
  let resposta;
  try {
    resposta = await pedir();
  } catch (err) {
    // Estourou o prazo: não é endereço velho, então nada de repetir a
    // chamada (a análise levaria o dobro do tempo pra falhar de novo).
    if (err?.name === "AbortError") throw new ErroApi("Demorou demais. Tente de novo.", 0);
    const antes = servidor;
    if (!(await descobrirServidor()) || servidor === antes) {
      if (conexao.fase !== "sem-internet" && conexao.fase !== "desligado") {
        definirConexao("inacessivel", MSG.inacessivel, MSG.inacessivelDetalhe);
      }
      throw new ErroApi(conexao.mensagem || MSG.inacessivel, 0);
    }
    try {
      resposta = await pedir();
    } catch {
      definirConexao("inacessivel", MSG.inacessivel, MSG.inacessivelDetalhe);
      throw new ErroApi(MSG.inacessivel, 0);
    }
  }
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new ErroApi(
      resposta.status >= 500 ? "Erro de conexão"
        : mensagemSegura(dados.erro, mensagemPadrao(resposta.status)),
      resposta.status);
  }
  if (conexao.fase !== "ok") definirConexao("ok", "");
  return dados;
}

function mensagemPadrao(status) {
  if (status === 401) return "Sessão vencida. Entre de novo no Perfil.";
  if (status === 404) return "Não encontrado.";
  if (status === 429) return "Espere um pouco e tente de novo.";
  if (status >= 500) return "Erro de conexão";
  return "Não deu certo. Tente de novo.";
}

/** Entrar com a mesma conta do Shimo Games. */
export async function entrar(usuario, senha) {
  const r = await api("POST", "/api/entrar", { usuario, senha });
  if (!r?.sessao) throw new ErroApi("Erro de conexão", 0);
  guardarSessao(r.sessao, usuario);
  return r;
}

// ---------- downloads (contrato /flux/analisar + /flux/jobs) ----------

/**
 * Analisa o link e devolve { titulo, categorias: [{ nome, opcoes:
 * [{ rotulo, detalhe, escolha }] }] }. Pode levar ~60s, daí o prazo maior.
 */
export const analisarLink = (url) => api("POST", "/flux/analisar", { url }, 90000);

/** Cria o download na opção escolhida (a "escolha" vem da análise). */
export const criarJob = (url, escolha) =>
  api("POST", "/flux/jobs", {
    url,
    tipo: escolha?.tipo,
    qualidade: escolha?.qualidade,
    opcao: escolha,
  });

export async function listarJobs() {
  const r = await api("GET", "/flux/jobs");
  const lista = Array.isArray(r) ? r : r?.jobs;
  if (!Array.isArray(lista)) return [];
  // erro do job também passa pelo filtro de bastidores
  return lista.map((j) => (j?.erro ? { ...j, erro: mensagemSegura(j.erro) } : j));
}

export const cancelarJob = (id) => api("DELETE", `/flux/jobs/${encodeURIComponent(id)}`);

/**
 * Baixa o arquivo pronto pro aparelho, com progresso (0..1) quando o
 * servidor informa o tamanho. Devolve um Blob.
 */
export async function baixarArquivo(id, aoProgresso) {
  if (!servidor && !(await descobrirServidor())) throw new ErroApi(conexao.mensagem, 0);
  const url = `${servidor}/flux/jobs/${encodeURIComponent(id)}/arquivo`;
  let resposta;
  try {
    resposta = await fetch(url, { headers: cabecalhos(false) });
  } catch {
    const antes = servidor;
    if ((await descobrirServidor()) && servidor !== antes) {
      resposta = await fetch(`${servidor}/flux/jobs/${encodeURIComponent(id)}/arquivo`,
        { headers: cabecalhos(false) }).catch(() => null);
    }
    if (!resposta) throw new ErroApi(MSG.inacessivel, 0);
  }
  if (!resposta.ok) {
    const dados = await resposta.json().catch(() => ({}));
    throw new ErroApi(
      resposta.status >= 500 ? "Erro de conexão"
        : mensagemSegura(dados.erro, mensagemPadrao(resposta.status)),
      resposta.status);
  }
  const total = Number(resposta.headers.get("content-length")) || 0;
  if (!resposta.body?.getReader) return resposta.blob();
  const leitor = resposta.body.getReader();
  const pedacos = [];
  let recebido = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    pedacos.push(value);
    recebido += value.length;
    if (total && aoProgresso) aoProgresso(Math.min(1, recebido / total));
  }
  return new Blob(pedacos, { type: resposta.headers.get("content-type") || "application/octet-stream" });
}

/** Versão instalada (ex.: "1.0.3"), ou "" fora do app. */
export async function versaoInstalada() {
  try {
    const info = await window.Capacitor?.Plugins?.App?.getInfo?.();
    return info?.version || "";
  } catch {
    return "";
  }
}

/**
 * Procura a release mais nova do Flux no GitHub. As releases do Flux têm
 * tag "flux-v..." e são publicadas como prerelease, pra nunca ocuparem o
 * "latest" do repo (que é do Shimo Games e sustenta o link fixo dele).
 * Por isso aqui filtramos a lista por tag, sem usar releases/latest.
 */
export async function procurarAtualizacao() {
  const atual = await versaoInstalada();
  if (!atual) return null;
  const r = await fetchPrazo(
    "https://api.github.com/repos/nilureshimo/shimo-hub/releases?per_page=30",
    { headers: { accept: "application/vnd.github+json" } }, 8000).catch(() => null);
  if (!r?.ok) return null;
  const releases = await r.json().catch(() => []);
  for (const rel of Array.isArray(releases) ? releases : []) {
    if (rel.draft || !/^flux-v\d/.test(rel.tag_name || "")) continue;
    const apk = (rel.assets || []).find((a) => a.name === "shimo-flux.apk");
    if (!apk) continue;
    const versao = rel.tag_name.replace(/^flux-v/, "");
    return compararVersao(versao, atual) > 0
      ? { versao, url: apk.browser_download_url }
      : null;
  }
  return null;
}

function compararVersao(a, b) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}
