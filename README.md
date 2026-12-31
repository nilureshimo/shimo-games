# Shimo

O site do Shimo Bot, em https://nilureshimo.github.io/shimo-hub/.

A ideia: a pessoa manda o comando no WhatsApp (ex.: `!f edit` com um vídeo ou
link) e o bot responde com um link direto pra aba daquela ferramenta.
Por enquanto só existe a página principal.

## Estrutura

```
index.html          página principal
assets/site.css     estilo comum, usado por todas as páginas
assets/fontes/      fonte Onest (licença OFL)
assets/fundo*.webp  fundo azul de destaque (deitado e em pé, pro celular)
assets/previa.jpg   imagem que aparece quando o link é compartilhado
sw.js               limpa o cache do site antigo em quem já visitou
```

Não tem build: o GitHub Pages publica a `main` como está.

## Criar uma ferramenta

1. Crie a pasta dela com um `index.html` (ex.: `figurinha/index.html`). O
   endereço fica `/shimo-hub/figurinha/`, que é o link que o comando manda.
2. Use `../assets/site.css` pra manter o mesmo visual.
3. Adicione um item na lista de ferramentas do `index.html`.

O repositório é público: nada de número de telefone, senha ou chave aqui.

## O que tinha antes

Os apps Shimo Games, Shimo Flux e Shimo Central ficavam neste repositório. O
código continua no histórico do git (até o commit `7bc4208`) e os APKs, nas
[releases](../../releases).
