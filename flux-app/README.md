# Shimo Flux (app Android)

App Capacitor (`com.nilureshimo.shimoflux`) que envolve a interface em
`www/`. O trabalho pesado fica no servidor do Shimo (o mesmo do Shimo
Games): o app só manda o link, acompanha a fila e traz o arquivo pronto
pro celular.

## Como funciona

- **Servidor**: descoberto pelo mesmo gist do app do Games, com a mesma
  trava de endereço (só túnel `trycloudflare` ou local). Sem servidor ou
  sem internet, a tela diz o motivo e oferece "Tentar de novo".
- **Conta**: a mesma do Shimo Games (`POST /api/entrar`). O token de
  sessão fica no aparelho e vai nas chamadas do Flux como
  `Authorization: Bearer <sessao>` (e `x-sessao`). Nenhum segredo vai
  embutido no APK.
- **Downloads**: contrato `POST/GET/DELETE /flux/jobs` e
  `GET /flux/jobs/:id/arquivo`. A fila atualiza sozinha (polling de
  2,5 s com download ativo). `progresso` é aceito em 0–100 ou 0–1.
- **Salvar/compartilhar**: o app baixa o arquivo já autenticado (a
  sessão não vai parar em URL de navegador), grava com o plugin oficial
  Filesystem (tenta `Documentos/Shimo Flux`; se o Android negar, pasta
  do app) e abre a folha do sistema com o plugin Share — abrir em outro
  app, mandar no WhatsApp ou guardar onde quiser.
- **Colar link**: botão "Colar" usa o plugin oficial Clipboard (com
  reserva pro `navigator.clipboard`).
- **Compartilhar de outro app**: o app já escuta
  `shimoflux://baixar?url=<link>` e `?compartilhado=<link>`. O workflow
  de build injeta no projeto Android gerado o filtro de
  compartilhamento (`ACTION_SEND` texto) e um trecho no `MainActivity`
  que entrega o texto compartilhado pra interface por esse parâmetro.
  Isso é a parte que só o celular confirma de verdade.
- **Ícone**: `gerar-icone.js` desenha a seta com corte diagonal sobre o
  fundo da marca e gera os PNGs no `postinstall` — nenhum binário
  commitado, nenhuma fonte. É a mesma geometria de `assets/flux.svg`.
- **Atualização**: o app procura na lista de releases do repo a tag
  `flux-v*` mais nova (nunca `releases/latest`, que é do Games) e avisa
  na tela quando há versão nova.

## Build

O projeto nativo `android/` não é commitado: nasce no CI. O workflow é
`.github/workflows/build-flux.yml` (arquivo entregue ao Nilure pra colar
pelo editor web do GitHub, porque o conector não escreve em workflows).
Ele publica a release `flux-v1.0.N` como **prerelease** com o asset
`shimo-flux.apk` — assim o Flux nunca ocupa o `releases/latest` do repo
e o link fixo do Shimo Games (`releases/latest/download/shimo-games.apk`)
continua valendo. Hub e app acham a release do Flux filtrando a tag.

Assinatura: usa os mesmos secrets do Games
(`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) se existirem; senão, build
debug temporário (atualizar por cima pode pedir reinstalar).
