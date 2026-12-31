// Um trabalhador: carrega o modelo e resolve um ladrilho por vez, sem travar a tela.
import { entrada, confere, saida } from './motor.js?v=1';

const LIBS = new URL('../libs/ort/', import.meta.url).href;
let ort, sessao, gpu;

async function preparar(m) {
  gpu = m.gpu;
  if (gpu) {
    // só dá certo se o navegador tiver mesmo uma placa pra usar
    const placa = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
    if (!placa || !('Suspending' in WebAssembly)) throw new Error('sem gpu');
  }
  const base = `ort-wasm-simd-threaded${gpu ? '.jspi' : ''}`;
  ort = await import(`../libs/ort/ort.${gpu ? 'jspi' : 'wasm'}.min.mjs`);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: `${LIBS}${base}.mjs`, wasm: `${LIBS}${base}.wasm` };
  ort.env.logLevel = 'error';
  sessao = await ort.InferenceSession.create(m.modelo, { executionProviders: [gpu ? 'webgpu' : 'wasm'], enableMemPattern: false, enableCpuMemArena: false });
}

async function rodar(dados, forma) {
  const x = new ort.Tensor('float32', dados, forma);
  const r = await sessao.run({ [sessao.inputNames[0]]: x });
  const y = r[sessao.outputNames[0]];
  const v = await y.getData();
  return { v, soltar: () => { for (const t of Object.values(r)) t.dispose(); } };
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.tipo === 'preparar') { await preparar(m); postMessage({ tipo: 'pronto' }); return; }
    if (m.tipo === 'direto') { // qualquer outro modelo: entra e sai um bloco de números
      const { v, soltar } = await rodar(m.dados, m.forma);
      const copia = Float32Array.from(v);
      soltar();
      postMessage({ tipo: 'feito', px: copia }, [copia.buffer]);
      return;
    }
    const { p, l, r, d } = m, ent = entrada(p, l, r, d);
    const { v, soltar } = await rodar(ent.slice(), [1, 3, p.T, p.T]);
    if (!confere(ent, v, p.T)) throw new Error('resultado estranho');
    const px = saida(p, l, r, d, ent, v);
    soltar();
    postMessage({ tipo: 'feito', px }, [px.buffer]);
  } catch (err) { postMessage({ tipo: 'erro', texto: String(err?.message || err) }); }
};
