// Quem baixa é o outro lado do link (#b=<túnel>.<código>): o navegador não consegue pegar vídeo de outros sites.
import { baseDoLink, esperar, pedir, voltarProApp, tamanho } from '../assets/volta.js?v=1';

const $ = (id) => document.getElementById(id);
const VENCEU = 'Seu acesso venceu. Peça um link novo e abra por ele.';
const SEM_REDE = 'Sem resposta. Confira a internet e tente de novo.';
const NOMES = { 2160: '4K', 1440: '2K', 4320: '8K' };
const KBPS = [[320, 'Máxima'], [192, 'Boa'], [128, 'Leve']];

let base = null, achado = null, id = null, vez = 0;

const guardar = (v) => { try { if (v) localStorage.setItem('baixar', v); else localStorage.removeItem('baixar'); } catch { /* sem armazenamento: só não lembra */ } };
const guardado = () => { try { return localStorage.getItem('baixar'); } catch { return null; } };

function semAcesso(texto) {
  base = null; guardar(null);
  document.body.classList.add('sem-acesso');
  mostrarAchado(false);
  $('intro').textContent = texto;
  $('erro').textContent = '';
}

/** Pede e já entende a resposta: { status, ...dados }; status 0 se a internet falhar. */
async function chamar(caminho, corpo) {
  try {
    const r = await pedir(`${base}/${caminho}`, corpo && { method: 'POST', body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } });
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  } catch { return { status: 0 }; }
}

const minutos = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
const parte = (qual) => { for (const p of ['opcoes', 'andamento', 'pronto']) $(p).hidden = p !== qual; };
const escolhido = (nome) => document.querySelector(`[name=${nome}]:checked`)?.value;

function mostrarAchado(sim) {
  $('achado').hidden = $('novo').hidden = !sim;
  document.body.classList.toggle('achou', sim);
}

async function ver(ev) {
  ev?.preventDefault();
  const link = $('link').value.trim();
  if (!link) { $('link').focus(); return; }
  largar();
  const minha = ++vez;
  $('link').blur();
  $('erro').textContent = ''; mostrarAchado(false);
  $('ver').disabled = true; $('ver').textContent = 'Procurando…';
  const r = await chamar('ver', { link });
  if (minha !== vez) return;
  $('ver').disabled = false; $('ver').textContent = 'Continuar';
  if (r.status === 404) { semAcesso(VENCEU); return; }
  if (r.status !== 200) { $('erro').textContent = r.erro || SEM_REDE; return; }
  achado = r;
  $('titulo').textContent = r.titulo || (r.foto ? 'Foto' : 'Vídeo');
  $('dur').textContent = r.dur ? minutos(r.dur) : ''; $('dur').hidden = !r.dur;
  $('capa').hidden = !r.capa;
  if (r.capa) $('capa').src = r.capa;
  $('formatos').hidden = r.foto;
  document.querySelector('[name=formato][value=mp4]').checked = true;
  mostrarQualidades();
  parte('opcoes');
  mostrarAchado(true);
}

function mostrarQualidades() {
  const mp3 = escolhido('formato') === 'mp3';
  // 1080p já vem marcado: acima disso o arquivo fica enorme
  const lista = mp3 ? KBPS.map(([v, n]) => [v, n, `${v} kbps`]) : achado.foto ? [] : achado.alturas.slice(0, 8).map((h) => [h, NOMES[h] || `${h}p`, '']);
  const marcar = mp3 ? 320 : (achado.alturas.find((h) => h <= 1080) ?? achado.alturas.at(-1));
  $('qualidades').replaceChildren(...lista.map(([v, nome, nota]) => {
    const l = document.createElement('label'), i = document.createElement('input'), b = document.createElement('b');
    i.type = 'radio'; i.name = 'qualidade'; i.value = v; i.checked = v === marcar;
    b.textContent = nome;
    l.append(i, b);
    if (nota) { const s = document.createElement('span'); s.textContent = nota; l.append(s); }
    return l;
  }));
}

/** Esquece o download que estava andando ou pronto. */
function largar() {
  vez++;
  if (id && base) chamar(`cancelar/${id}`, {});
  id = null;
}

async function baixar() {
  largar();
  const minha = vez, formato = escolhido('formato'), q = Number(escolhido('qualidade'));
  $('erro').textContent = '';
  $('a-texto').textContent = 'Começando…'; $('a-barra').removeAttribute('value');
  parte('andamento');
  const falhou = (texto) => { id = null; parte('opcoes'); $('erro').textContent = texto; };
  const r = await chamar('pegar', { link: achado.link, formato, ...(formato === 'mp3' ? { kbps: q } : { altura: q || 4320 }) });
  if (minha !== vez) { if (r.id) chamar(`cancelar/${r.id}`, {}); return; }
  if (r.status === 404) { semAcesso(VENCEU); return; }
  if (r.status !== 200) { falhou(r.erro || SEM_REDE); return; }
  ({ id } = r);
  let quedas = 0;
  for (;;) {
    await esperar(1000);
    if (minha !== vez) return;
    const a = await chamar(`andamento/${id}`);
    if (minha !== vez) return;
    if (a.status === 404) { semAcesso(VENCEU); return; }
    if (a.status !== 200) { if (++quedas > 20) { falhou(SEM_REDE); return; } continue; }
    quedas = 0;
    if (a.fase === 'erro') { falhou(a.erro); return; }
    if (a.fase === 'pronto') { ficouPronto(a); return; }
    const juntando = a.fase === 'convertendo' || a.parte >= 1;
    $('a-texto').textContent = a.fase === 'convertendo' ? 'Convertendo pra MP3…' : juntando ? 'Finalizando…' : a.parte ? `Baixando… ${Math.floor(a.parte * 100)}%` : 'Baixando…';
    if (a.parte && !juntando) $('a-barra').value = a.parte; else $('a-barra').removeAttribute('value');
  }
}

function ficouPronto(a) {
  $('p-texto').textContent = `${a.nome} · ${tamanho(a.tamanho)}`;
  $('salvar').href = `${base}/arquivo/${id}`;
  $('mandar').disabled = false;
  parte('pronto');
}

async function mandar() {
  $('mandar').disabled = true; $('erro').textContent = '';
  const { status } = await chamar(`mandar/${id}`, {});
  $('mandar').disabled = false;
  if (status === 200) { $('p-texto').textContent = 'Enviado. Já vai aparecer na conversa.'; voltarProApp(); return; }
  if (status === 404) semAcesso(VENCEU); else $('erro').textContent = status === 429 ? 'Já está mandando. Espere um pouco.' : SEM_REDE;
}

$('busca').addEventListener('submit', ver);
$('formatos').addEventListener('change', mostrarQualidades);
$('baixar').addEventListener('click', baixar);
$('cancelar').addEventListener('click', () => { largar(); parte('opcoes'); });
$('outra').addEventListener('click', () => parte('opcoes'));
$('novo').addEventListener('click', () => { largar(); mostrarAchado(false); $('erro').textContent = ''; $('link').value = ''; $('link').focus(); });
$('mandar').addEventListener('click', mandar);
if (navigator.clipboard?.readText) {
  $('colar').hidden = false;
  $('colar').addEventListener('click', async () => {
    try { $('link').value = (await navigator.clipboard.readText()).trim(); ver(); } catch { $('link').focus(); }
  });
}

async function comecar() {
  const [endereco, link] = location.hash.split('&l=');
  largar();
  base = baseDoLink('b', endereco) || guardado();
  if (!base) { semAcesso('Esta ferramenta abre por um link de acesso, que vale por 30 minutos. Peça o seu e abra por ele.'); return; }
  document.body.classList.remove('sem-acesso');
  if (link) { try { $('link').value = decodeURIComponent(link); } catch { /* link cortado */ } }
  $('ver').disabled = true;
  // o endereço é novo e pode demorar uns segundos pra existir em toda a internet
  for (let i = 0; i < 8; i++) {
    if (i) await esperar(600 + i * 500);
    const { status } = await chamar('estado');
    if (status === 404) { semAcesso(VENCEU); return; }
    if (status === 200) { guardar(base); $('ver').disabled = false; if (link) ver(); return; }
  }
  $('ver').disabled = false;
  $('erro').textContent = SEM_REDE;
}
addEventListener('hashchange', comecar);
comecar();
