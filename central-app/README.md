# Shimo Central

Painel visual de tudo: serviços, monitoramento e sistema, na mesma
linguagem do Shimo Games. Fase 1: comanda os serviços que já rodam no
aparelho (Shimo Games, Shimo Bot, Shimo Flux, acesso externo) e os
serviços personalizados adicionados pelo próprio app.

## Como funciona

- Interface em `www/` (Capacitor, `com.nilureshimo.shimocentral`).
- Plugin local em `plugins/shimo-central/`: só aceita ações de uma
  lista fixa e roda a ponte `src/central.js` do shimo-lab como usuário
  do Termux. Root serve só pra atravessar a pasta privada do Termux;
  o trabalho roda sem root. Nenhum segredo mora no APK — quem autoriza
  é o dono do aparelho, na tela do Magisk, na primeira abertura.
- Serviços são dados: os de fábrica e os personalizados (guardados no
  aparelho) entram na mesma lista, sem tela nova pra cada um.
- Navegação: aba tem ícone próprio (hexágono só no Shimo Central);
  tela dentro de aba mostra só seta de voltar + nome, voltando um
  nível por vez até a tela inicial.

## Build

GitHub Actions (`.github/workflows/build-central.yml`, colado pelo
dono do repo): gera o projeto Android, ícones a partir de
`gerar-icone.js`, assina com os secrets `ANDROID_KEYSTORE_*` se
existirem (senão debug) e publica prerelease `central-v1.0.N` com
`shimo-central.apk`, sem ocupar o `releases/latest` do Shimo Games.
