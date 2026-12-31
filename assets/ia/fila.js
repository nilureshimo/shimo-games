// Reparte o trabalho entre alguns trabalhadores. Usa a placa de vídeo quando o navegador deixa;
// se ela falhar ou errar a conta, refaz tudo no processador.
import { planejar, pedaco } from './motor.js?v=1';

export class Cancelado extends Error {}

const GUARDADOS = 'shimo-modelos-1';

/** Baixa um modelo uma vez só: depois ele fica guardado no navegador. `aoBaixar` recebe de 0 a 1. */
async function baixarModelo(nome, sinal, aoBaixar) {
  const url = new URL(`../modelos/${nome}.onnx`, import.meta.url).href;
  const caixa = await globalThis.caches?.open(GUARDADOS).catch(() => null);
  const antes = await caixa?.match(url).catch(() => null);
  if (antes) return new Uint8Array(await antes.arrayBuffer());
  const res = await fetch(url, { signal: sinal });
  if (!res.ok) throw new Error(`modelo ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0, partes = [];
  let veio = 0;
  for (const leitor = res.body.getReader(); ;) {
    const { value, done } = await leitor.read();
    if (done) break;
    partes.push(value); veio += value.length;
    if (total) aoBaixar(Math.min(1, veio / total));
  }
  const blob = new Blob(partes);
  await caixa?.put(url, new Response(blob)).catch(() => {}); // sem espaço: baixa de novo na próxima
  return new Uint8Array(await blob.arrayBuffer());
}

function novoTrabalhador() {
  const w = new Worker(new URL('./trabalho.js?v=1', import.meta.url), { type: 'module' });
  return {
    pedir: (m, passar = [], prazo = 0) => new Promise((ok, ruim) => {
      const t = prazo && setTimeout(() => ruim(new Error('demorou')), prazo);
      w.onmessage = ({ data }) => { clearTimeout(t); if (data.tipo === 'erro') ruim(new Error(data.texto)); else ok(data); };
      w.onerror = (ev) => { clearTimeout(t); ev.preventDefault?.(); ruim(new Error(ev.message || 'trabalhador')); };
      w.postMessage(m, passar);
    }),
    fim: () => w.terminate(),
  };
}

/** Quantos trabalhadores no processador: metade dos núcleos, e menos se a memória for pouca. */
function quantos(modelo) {
  const nucleos = navigator.hardwareConcurrency || 4, memoria = navigator.deviceMemory || 4;
  return Math.max(1, Math.min(4, Math.ceil(nucleos / 2), Math.floor(memoria / (modelo === 'foto-forte' ? 1.5 : 1))));
}

export const temGpu = async () => {
  try { return 'Suspending' in WebAssembly && !!(await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })); } catch { return false; }
};

/**
 * Melhora a foto do canvas. Vai entregando os pedaços prontos em `aoColar(ImageData, x, y, plano)`.
 * `aviso({ fase: 'modelo' | 'foto', parte, falta })`: parte de 0 a 1 e segundos que faltam (ou null).
 */
export async function melhorar(tela, nivel, { sinal, aoPlanejar, aoColar, aviso, gpu }) {
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  let dados = null;
  const tentar = async (comGpu) => {
    const p = planejar(tela.width, tela.height, nivel, { gpu: comGpu });
    aoPlanejar(p);
    const grupo = [];
    const parar = () => { for (const t of grupo) t.fim(); };
    const cancelou = new Promise((_, ruim) => {
      if (sinal.aborted) ruim(new Cancelado());
      sinal.addEventListener('abort', () => ruim(new Cancelado()), { once: true });
    });
    cancelou.catch(() => {});
    try {
      aviso({ fase: 'modelo', parte: 0, falta: null });
      dados ??= await baixarModelo(p.modelo, sinal, (parte) => aviso({ fase: 'modelo', parte, falta: null }));
      const n = comGpu ? 1 : Math.min(quantos(p.modelo), p.ladrilhos.length);
      const lista = [...p.ladrilhos.keys()];
      let feitos = 0, comeco = 0;
      aviso({ fase: 'foto', parte: 0, falta: null });
      const trabalhar = async (t, sozinho) => {
        try {
          await t.pedir({ tipo: 'preparar', gpu: comGpu, modelo: dados }, [], comGpu ? 60_000 : 0);
        } catch (err) { if (sozinho) throw err; t.fim(); return; } // faltou memória pra mais um: segue com menos
        comeco ||= performance.now();
        await esvaziar(t, sozinho);
      };
      const esvaziar = async (t, sozinho) => {
        while (lista.length) {
          const i = lista.shift(), l = p.ladrilhos[i], r = pedaco(p, l);
          const { data } = ctx.getImageData(r.x, r.y, r.w, r.h);
          let px;
          try { ({ px } = await t.pedir({ tipo: 'ladrilho', p: { ...p, ladrilhos: null }, l, r, d: data }, [data.buffer], comGpu ? 45_000 : 0)); } catch (err) {
            if (sozinho || comGpu) throw err;
            lista.unshift(i); t.fim();
            return;
          }
          aoColar(new ImageData(px, l.larg, l.alt), l.X, l.Y, p);
          feitos++;
          const gasto = (performance.now() - comeco) / 1000;
          aviso({ fase: 'foto', parte: feitos / p.ladrilhos.length, falta: feitos >= n * 2 ? gasto / feitos * (p.ladrilhos.length - feitos) : null });
        }
      };
      for (let i = 0; i < n; i++) grupo.push(novoTrabalhador());
      await Promise.race([Promise.all(grupo.map((t, i) => trabalhar(t, i === 0))).then(() => esvaziar(grupo[0], true)), cancelou]); // o fim pega o que sobrou de um que caiu
      return p;
    } catch (err) {
      if (sinal.aborted) throw new Cancelado();
      throw err;
    } finally { parar(); }
  };
  if (gpu) {
    try { return await tentar(true); } catch (err) {
      if (err instanceof Cancelado) throw err;
      console.warn('A placa de vídeo não deu conta, indo pelo processador:', err);
    }
  }
  return tentar(false);
}

/** Roda um modelo qualquer uma vez só, no processador. */
export async function rodarUmaVez(modelo, dados, forma, { sinal, aoBaixar = () => {} }) {
  const peso = await baixarModelo(modelo, sinal, aoBaixar), t = novoTrabalhador();
  try {
    const parar = new Promise((_, ruim) => { sinal.addEventListener('abort', () => ruim(new Cancelado()), { once: true }); });
    return await Promise.race([(async () => {
      await t.pedir({ tipo: 'preparar', gpu: false, modelo: peso });
      return (await t.pedir({ tipo: 'direto', dados, forma })).px;
    })(), parar]);
  } finally { t.fim(); }
}
