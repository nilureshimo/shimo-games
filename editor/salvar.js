// Gera o arquivo final dentro do próprio navegador. Nada é enviado pra lugar nenhum.
import { pintar, tamanhoSaida } from './desenho.js?v=2';

export class Aviso extends Error {}
export class Cancelado extends Error {}

let lib;
export const mediabunny = () => (lib ??= import('../assets/libs/mediabunny.js').catch((err) => { lib = null; throw err; }));

export async function salvarFoto(e, img, png) {
  const [W, H] = tamanhoSaida(e, 8192, false);
  const tela = document.createElement('canvas');
  tela.width = W; tela.height = H;
  const ctx = tela.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  pintar(ctx, img, e, W, H);
  const blob = await new Promise((ok) => tela.toBlob(ok, png ? 'image/png' : 'image/jpeg', 0.93));
  if (!blob) throw new Aviso('A foto é grande demais pra este aparelho. Corte um pedaço menor.');
  return { blob, W, H, ext: png ? 'png' : 'jpg' };
}

/** Sons já somados, em blocos de 1 segundo. */
async function* misturar(MB, { trilha, volOriginal, musica, volMusica, iniMusica, rate, ini, dur }) {
  const total = Math.round(dur * rate);
  const fonte = trilha ? new MB.AudioBufferSink(trilha).buffers(ini, ini + dur) : null;
  const pend = [];
  let acabou = !fonte, seguinte = null;
  const mus = musica && [musica.getChannelData(0), musica.getChannelData(musica.numberOfChannels > 1 ? 1 : 0)];
  const musIni = musica ? Math.min(Math.round(iniMusica * rate), musica.length - 1) : 0;
  try {
    for (let a = 0; a < total; a += rate) {
      const n = Math.min(rate, total - a);
      const buf = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate });
      const sai = [buf.getChannelData(0), buf.getChannelData(1)];
      while (!acabou && !(pend.length && pend.at(-1).pos >= a + n)) {
        const { value, done } = await fonte.next();
        if (done) { acabou = true; break; }
        let pos = Math.round((value.timestamp - ini) * rate);
        // Alguns formatos arredondam o tempo: emenda o bloco no anterior pra não estalar.
        if (seguinte !== null && Math.abs(pos - seguinte) < rate * 0.005) pos = seguinte;
        seguinte = pos + value.buffer.length;
        pend.push({ pos, buffer: value.buffer });
      }
      for (const { pos, buffer } of pend) {
        const c = buffer.numberOfChannels;
        const de = Math.max(pos, a), ate = Math.min(pos + buffer.length, a + n);
        for (let k = 0; k < 2; k++) {
          const orig = buffer.getChannelData(c > 1 ? k : 0);
          const centro = c >= 5 ? buffer.getChannelData(2) : null; // 5.1: a voz fica no canal central
          for (let i = de; i < ate; i++) sai[k][i - a] += (orig[i - pos] + (centro ? centro[i - pos] * 0.7 : 0)) * volOriginal;
        }
      }
      while (pend.length && pend[0].pos + pend[0].buffer.length <= a + n) pend.shift();
      if (mus) {
        const volta = musica.length - musIni;
        for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) sai[k][i] += mus[k][musIni + ((a + i) % volta)] * volMusica;
      }
      for (const s of sai) for (let i = 0; i < n; i++) s[i] = Math.max(-1, Math.min(1, s[i]));
      yield buf;
    }
  } finally { await fonte?.return?.(); }
}

export async function salvarVideo(e, arquivo, { progresso, sinal }) {
  if (typeof VideoEncoder === 'undefined') throw new Aviso('Este navegador não consegue salvar vídeo. Abra no Chrome atualizado.');
  const MB = await mediabunny();
  const parar = () => { if (sinal.aborted) throw new Cancelado(); };
  const entrada = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(arquivo) });
  let saida;
  try {
    const vt = await entrada.getPrimaryVideoTrack();
    if (!vt || !(await vt.canDecode())) throw new Aviso('Este navegador não consegue ler o formato desse vídeo.');
    let trilha = e.som && e.volOriginal > 0 ? await entrada.getPrimaryAudioTrack() : null;
    let aviso = '';
    if (trilha && !(await trilha.canDecode())) { trilha = null; aviso = 'O som original não pôde ser lido, então o vídeo saiu sem ele.'; }

    const [W, H] = tamanhoSaida(e, 1920, true);
    const dur = e.fim - e.ini;
    const bitrate = Math.round(Math.min(12e6, Math.max(1.5e6, W * H * 4)));
    let codec = await MB.getFirstEncodableVideoCodec(['avc'], { width: W, height: H, bitrate });
    const mp4 = !!codec;
    codec ??= await MB.getFirstEncodableVideoCodec(['vp9', 'vp8'], { width: W, height: H, bitrate });
    if (!codec) throw new Aviso('Este navegador não consegue salvar vídeo. Abra no Chrome atualizado.');

    saida = new MB.Output({ format: mp4 ? new MB.Mp4OutputFormat() : new MB.WebMOutputFormat(), target: new MB.BufferTarget() });
    const tela = document.createElement('canvas');
    tela.width = W; tela.height = H;
    const ctx = tela.getContext('2d', { alpha: false });
    ctx.imageSmoothingQuality = 'high';
    const video = new MB.CanvasSource(tela, { codec, bitrate, keyFrameInterval: 2 });
    saida.addVideoTrack(video);

    let audio, musica, rate;
    if (trilha || (e.musica && e.volMusica > 0)) {
      rate = trilha ? await trilha.getSampleRate() : 48000;
      if (e.musica && e.volMusica > 0) {
        try { musica = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await e.musica.arquivo.arrayBuffer()); }
        catch { throw new Aviso('Não deu pra ler essa música. Tente um arquivo MP3 ou M4A.'); }
      }
      const rateSaida = mp4 && rate === 44100 ? 44100 : 48000;
      if (mp4 && !(await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: rateSaida, bitrate: 160000 }))) {
        (await import('../assets/libs/aac.js')).registerAacEncoder();
      }
      audio = new MB.AudioBufferSource({
        codec: mp4 ? 'aac' : 'opus', bitrate: 160000,
        ...(rate !== rateSaida && { transform: { sampleRate: rateSaida } }),
      });
      saida.addAudioTrack(audio);
    }
    parar();
    await saida.start();

    const fazerVideo = async () => {
      let ultimo = -1;
      for await (const q of new MB.CanvasSink(vt, { poolSize: 2 }).canvases(e.ini, e.fim)) {
        parar();
        const t = Math.max(0, q.timestamp - e.ini);
        if (t >= dur || t <= ultimo) continue;
        ultimo = t;
        pintar(ctx, q.canvas, e, W, H);
        await video.add(t, Math.min(q.duration, dur - t));
        progresso(t / dur);
      }
      if (ultimo < 0) throw new Aviso('Esse trecho não tem imagem. Escolha outro pedaço do vídeo.');
      video.close();
    };
    const fazerSom = async () => {
      if (!audio) return;
      for await (const b of misturar(MB, { ...e, trilha, musica, rate, dur })) { parar(); await audio.add(b); }
      audio.close();
    };
    const tarefas = [fazerVideo(), fazerSom()];
    try { await Promise.all(tarefas); } catch (err) {
      await saida.cancel().catch(() => {});
      await Promise.allSettled(tarefas);
      throw err;
    }
    parar();
    await saida.finalize();
    progresso(1);
    const ext = mp4 ? 'mp4' : 'webm';
    return { blob: new Blob([saida.target.buffer], { type: `video/${ext}` }), W, H, ext, aviso };
  } finally { entrada.dispose(); }
}

/** Miniaturas pra linha do tempo. */
export async function miniaturas(arquivo, dur, quantas, aoFazer) {
  const MB = await mediabunny();
  const entrada = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(arquivo) });
  try {
    const vt = await entrada.getPrimaryVideoTrack();
    if (!vt || !(await vt.canDecode())) return;
    const tempos = Array.from({ length: quantas }, (_, i) => ((i + 0.5) / quantas) * dur);
    let i = 0;
    for await (const q of new MB.CanvasSink(vt, { height: 96 }).canvasesAtTimestamps(tempos)) {
      if (aoFazer(i++, q?.canvas) === false) break;
    }
  } finally { entrada.dispose(); }
}

/** O vídeo tem som? */
export async function temSom(arquivo) {
  const MB = await mediabunny();
  const entrada = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(arquivo) });
  try { return !!(await entrada.getPrimaryAudioTrack()); } finally { entrada.dispose(); }
}

/** Lê quadros soltos de um vídeo, sem depender do <video>. */
export class Quadros {
  static async abrir(arquivo) {
    const MB = await mediabunny();
    const q = new Quadros();
    q.entrada = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(arquivo) });
    const vt = await q.entrada.getPrimaryVideoTrack();
    if (!vt || !(await vt.canDecode())) { q.fechar(); return null; }
    q.largura = await vt.getDisplayWidth(); q.altura = await vt.getDisplayHeight();
    q.inicio = await vt.getFirstTimestamp();
    const k = Math.min(1, 1280 / Math.max(q.largura, q.altura)); // basta pra tela do celular
    q.leitor = new MB.CanvasSink(vt, { width: Math.round(q.largura * k), height: Math.round(q.altura * k), fit: 'fill' });
    return q;
  }
  async em(t) { return (await this.leitor.getCanvas(Math.max(t, this.inicio)))?.canvas ?? null; }
  duracao() { return this.entrada.computeDuration(); }
  fechar() { this.entrada.dispose(); }
}
