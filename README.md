# Shimo Hub

Site de ferramentas simples pra usar no navegador, em
https://nilureshimo.github.io/shimo-hub/. Cada ferramenta tem a própria aba;
a primeira é o editor de vídeo e foto (`editor/`).

## Estrutura

```
index.html          página principal
editor/             editor: editor.js (tela), desenho.js (corte e textos),
                    salvar.js (gera o arquivo)
assets/site.css     estilo comum, usado por todas as páginas
assets/fontes/      Onest e Anton (licença OFL)
assets/libs/        bibliotecas de terceiros (ver LEIAME.md de lá)
assets/fundo*.webp  fundo azul de destaque (deitado e em pé, pro celular)
assets/previa.jpg   imagem que aparece quando o link é compartilhado
sw.js               limpa o cache do site antigo em quem já visitou
```

Não tem build: o GitHub Pages publica a `main` como está.

O editor roda inteiro no aparelho da pessoa: nenhum arquivo é enviado. Vídeo é
salvo com WebCodecs (Chrome, Edge, Safari novo); foto funciona em qualquer navegador.

## Criar uma ferramenta

1. Crie a pasta dela com um `index.html` (ex.: `nome/index.html`). O
   endereço fica `/shimo-hub/nome/`.
2. Use `../assets/site.css` pra manter o mesmo visual.
3. Adicione um item na lista de ferramentas do `index.html`.

O repositório é público: nada de número de telefone, senha ou chave aqui.

## O que tinha antes

Os apps Shimo Games, Shimo Flux e Shimo Central ficavam neste repositório. O
código continua no histórico do git (até o commit `7bc4208`) e os APKs, nas
[releases](../../releases).
