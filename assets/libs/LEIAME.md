Bibliotecas de terceiros.

Pra salvar vídeo:

- `mediabunny.js`: mediabunny 1.66.8 (MPL-2.0), https://github.com/Vanilagy/mediabunny
- `aac.js`: @mediabunny/aac-encoder 1.66.8 (MPL-2.0, com o codificador AAC do
  FFmpeg, LGPL-2.1). Só é baixada quando o navegador não grava AAC sozinho.
  Única mudança: o import aponta pra `./mediabunny.js`.

Pra PDF:

- `pdf-lib.js`: @cantoo/pdf-lib 2.11.1 (MIT), https://github.com/cantoo-scribe/pdf-lib.
  Monta o arquivo. Só é baixada ao apertar Pronto.
- `pdfjs/`: pdfjs-dist 6.5.438, versão `legacy` (Apache-2.0),
  https://github.com/mozilla/pdf.js. Mostra as páginas de um PDF aberto e só é
  baixada nessa hora. `wasm/` lê imagens de PDFs escaneados e `fontes/` cobre os
  PDFs que não trazem a própria fonte.

Pra rodar os modelos de `../modelos/`:

- `ort/`: onnxruntime-web 1.31.1 (MIT), https://github.com/microsoft/onnxruntime.
  `ort.wasm` usa o processador; `ort.jspi` usa a placa de vídeo (WebGPU), quando o
  navegador tem. Só é baixado ao apertar Melhorar.
