Bibliotecas de terceiros, usadas só pra salvar vídeo:

- `mediabunny.js`: mediabunny 1.66.8 (MPL-2.0), https://github.com/Vanilagy/mediabunny
- `aac.js`: @mediabunny/aac-encoder 1.66.8 (MPL-2.0, com o codificador AAC do
  FFmpeg, LGPL-2.1). Só é baixada quando o navegador não grava AAC sozinho.
  Única mudança: o import aponta pra `./mediabunny.js`.
