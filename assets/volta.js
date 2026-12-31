// Conversa com o endereço temporário de quem abriu a ferramenta por um link.
// O que fica depois do # não é enviado pro servidor do site.

export class Aviso extends Error {}

/** #a=<túnel>.<código> → https://<túnel>.trycloudflare.com/<código>, ou null. */
export function baseDoLink(letra = 'a', texto = location.hash) {
  const m = texto.match(/^#(\w)=([a-z0-9-]{3,80})\.([\w-]{20,64})$/);
  return m && m[1] === letra ? `https://${m[2]}.trycloudflare.com/${m[3]}` : null;
}

export const esperar = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

export const pedir = (endereco, opcoes = {}) => fetch(endereco, { cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit', ...opcoes });

/** Busca a foto do link. O endereço é novo e pode demorar uns segundos pra existir em toda a internet. */
export async function baixarFoto(base, vale, progresso) {
  for (let i = 0; i < 8 && vale(); i++) {
    if (i) await esperar(600 + i * 500);
    try {
      const res = await pedir(base);
      if (res.status === 404) throw new Aviso('Esse link já venceu. Peça outro ou escolha uma foto.');
      if (!res.ok) continue;
      const tipo = (res.headers.get('content-type') || '').split(';')[0], total = Number(res.headers.get('content-length')) || 0;
      if (!tipo.startsWith('image/')) throw new Aviso('Esse link não tem uma foto.');
      const partes = [];
      let veio = 0;
      for (const leitor = res.body.getReader(); ;) {
        const { value, done } = await leitor.read();
        if (done) break;
        partes.push(value); veio += value.length;
        if (total) progresso(Math.min(99, Math.floor(veio / total * 100)));
      }
      if (total && veio < total) continue;
      return new File(partes, 'foto', { type: tipo });
    } catch (err) { if (err instanceof Aviso) throw err; }
  }
  throw new Aviso('Não consegui carregar a foto desse link. Confira a internet e recarregue a página.');
}

/** Devolve um arquivo pronto. `progresso` de 0 a 1. Resolve com o status (0 se a internet falhar). */
export function enviar(destino, arquivo, progresso) {
  return new Promise((ok) => {
    const x = new XMLHttpRequest(); // o fetch não diz quanto já subiu
    x.open('POST', destino);
    x.setRequestHeader('content-type', arquivo.type);
    x.upload.onprogress = (ev) => { if (ev.lengthComputable) progresso(ev.loaded / ev.total); };
    x.onload = () => ok(x.status);
    x.onerror = () => ok(0);
    x.send(arquivo);
  });
}

export const falhaDoEnvio = (status) => (status === 404 ? 'O link venceu. Peça outro pra continuar.'
  : status === 413 ? 'O arquivo passou de 64 MB e não dá pra mandar por aqui. Salve no dispositivo.'
    : status === 429 ? 'Já tem um envio andando, ou esse link chegou no limite. Espere um pouco e tente de novo.'
      : 'Não consegui mandar. Confira a internet e tente de novo.');

/** Abre o app da conversa e, quando ele aparecer, fecha esta aba. */
export function voltarProApp() {
  if (!matchMedia('(pointer: coarse)').matches) { window.close(); return; }
  const escondeu = () => { if (document.hidden) { clearTimeout(plano); document.removeEventListener('visibilitychange', escondeu); window.close(); } };
  document.addEventListener('visibilitychange', escondeu);
  const plano = setTimeout(() => { if (!document.hidden) location.href = 'whatsapp://send'; }, 1500); // nem toda versão conhece o primeiro
  location.href = 'whatsapp://app';
}

export const tamanho = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : b < 1e9 ? `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0).replace('.', ',')} MB` : `${(b / 1e9).toFixed(1).replace('.', ',')} GB`);
