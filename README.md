# Shimo Hub

Hub de downloads do Shimo, em https://nilureshimo.github.io/shimo-hub/.
Hoje ele entrega o **Shimo Games** (app Android; jogar é pelo app) e anuncia
o **Shimo Flux** (em breve). Este repositório é a parte **pública** do
projeto: a página do hub, o código do app e os APKs prontos para instalar.

- **Baixar o app:** página de download (GitHub Pages deste repo) ou direto
  na [release mais recente](../../releases/latest) — arquivo
  `shimo-games.apk`.
- **Jogar:** pelo app Android. Ele precisa de internet: descobre o
  servidor do jogo por um gist público e conecta via HTTPS/WSS
  (`*.trycloudflare.com`). Se o servidor estiver desligado, o jogo não
  entra — é só tentar mais tarde.

## Estrutura do repositório

```
.
├── index.html                  # Shimo Hub (GitHub Pages)
├── assets/                     # arquivos do hub (CSS, JS e símbolos SVG)
├── app/                        # projeto Capacitor (Android)
│   ├── package.json
│   ├── capacitor.config.json   # appId com.nilureshimo.shimogames
│   └── www/                    # cópia do jogo (sincronizada, ver abaixo)
└── .github/workflows/
    └── build-apk.yml           # compila o APK e publica a release
```

> **`app/android/` não é commitado.** O projeto nativo é gerado no CI a
> cada build (`npx cap add android`), e ícones, splash, versão e
> assinatura são aplicados sobre ele na hora. Não adianta editar arquivos
> de um `android/` local esperando que valham para o APK oficial — o que
> manda é `app/capacitor.config.json`, `app/www/` e o workflow.

## Como funciona

1. O código-fonte do jogo mora no **shimo-lab** (repo privado, roda no
   celular via Termux).
2. Publicar atualização do app pelo shimo-lab sincroniza o jogo para cá:
   copia `games/public/` para `app/www/` e faz o commit/push neste repo
   (a página de download da raiz não é tocada).
3. Push na `main` mexendo em `app/**` dispara o workflow
   **Build APK** (`.github/workflows/build-apk.yml`), que:
   - instala Node 20 + JDK 17, roda `npm install` e gera o projeto
     Android com `npx cap add android`;
   - gera os ícones (mipmaps) e a splash a partir de
     `app/www/img/icone-512.png`, desenhado em código por
     `app/gerar-icone.js` no `npm install` (controle branco com corte
     diagonal sobre o fundo da marca; PNG não é commitado);
   - sincroniza o jogo com `npx cap sync android`;
   - define `versionCode` = número da execução do workflow e
     `versionName` = `1.0.<número>` (sempre crescentes, para o Android
     aceitar atualizar por cima);
   - compila o APK (assinado, se os secrets estiverem configurados —
     ver abaixo; senão, build debug temporário);
   - publica uma **GitHub Release** `v1.0.<número>` com o asset
     `shimo-games.apk`.
4. A página de download no GitHub Pages (`index.html`) aponta para a
   release mais recente.

O app em si é o jogo web dentro de um WebView (Capacitor), servido de
dentro do APK (`webDir: "www"`, esquema `https`). Não há `server.url`:
o
jogo não é carregado de um site remoto, só conversa com o servidor do
jogo pela rede, Contas, senhas e dados ficam no servidor no Termux, como sempre.

## Como publicar uma nova versão

Normalmente é automático: publicar atualização do app pelo shimo-lab (que sincroniza
`app/www/`) já dispara o build e a release nova.

Para gerar um APK sem mudar o jogo (ex.: testar o workflow, ou depois de
configurar os secrets de assinatura): aba **Actions → Build APK → Run
workflow** (`workflow_dispatch`). Cada execução gera uma versão nova
(`1.0.<número da execução>`) e uma release nova.

Para acompanhar: aba **Actions** mostra o build; quando termina, o APK
está em **Releases**. Se o build falhar, nenhum APK novo é publicado e a
release anterior continua valendo.

## Instalar/atualizar pelo Termux: `lab app`

No celular do Nilure (Termux + shimo-lab):

```bash
lab app            # baixa o APK da release mais recente e instala/atualiza
lab app --forcar   # baixa e instala mesmo se já estiver na versão mais nova
```

O comando consulta a release mais recente deste repo, baixa o
`shimo-games.apk` e abre o instalador do Android (é preciso confirmar a
instalação na tela). Atualizar por cima mantém os dados do jogo, desde
que a assinatura seja a mesma da versão instalada (ver aviso abaixo).

Quem não usa Termux instala manualmente: baixar o `shimo-games.apk` da
página de download ou da release, abrir o arquivo e confirmar (o Android
pode pedir para permitir instalar apps do navegador/gerenciador de
arquivos).

## Assinatura do APK (secrets)

Sem nenhuma configuração, o workflow compila com a **chave de debug**
temporária. Serve para testar a instalação, mas atenção: essa chave é
gerada no servidor de build (runner efêmero), então ela **muda a cada
execução** — um APK debug novo pode não atualizar por cima do anterior,
exigindo desinstalar e instalar do zero. Não é a assinatura definitiva;
configure os secrets abaixo o quanto antes.

Para assinar de verdade, criar uma keystore uma única vez e cadastrar
quatro secrets em **Settings → Secrets and variables → Actions** deste
repo:

| Secret | Valor |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | keystore codificada em base64 (uma linha) |
| `ANDROID_KEYSTORE_PASSWORD` | senha da keystore |
| `ANDROID_KEY_ALIAS` | alias da chave (ex.: `shimo`) |
| `ANDROID_KEY_PASSWORD` | senha da chave |

Gerando a keystore (precisa de um JDK instalado; `keytool` vem com ele):

```bash
keytool -genkeypair -v \
  -keystore shimo-release.keystore \
  -alias shimo \
  -keyalg RSA -keysize 2048 \
  -validity 10000
# responde as perguntas e define as senhas; depois codifica em base64:
base64 -w0 shimo-release.keystore   # cole a saída no secret ANDROID_KEYSTORE_BASE64
```

Com os quatro secrets presentes, o próximo build já sai como
`assembleRelease` assinado (o workflow injeta a configuração de
assinatura no `build.gradle` gerado, lendo as senhas de variáveis de
ambiente — nenhuma senha é escrita em arquivo nem aparece no log).

> ⚠️ **Avisos importantes**
>
> - **Trocar de debug para release exige desinstalar uma vez.** O Android
>   não atualiza um app por cima se a assinatura mudar. Quem instalou a
>   versão debug precisa desinstalar o Shimo Games e só então instalar a
>   primeira versão assinada (dados locais do app podem se perder nessa
>   troca). Depois disso, as atualizações voltam a ser por cima.
> - **Guarde backup da keystore e das senhas** (fora do GitHub, ex.:
>   gerenciador de senhas + cópia do arquivo). Se a chave se perder, não
>   há como assinar atualizações que instalem por cima das versões já
>   distribuídas — todo mundo teria que desinstalar e reinstalar, como na
>   troca debug → release.
> - **Nunca commite** a keystore nem as senhas neste repo (o
>   `app/.gitignore` já ignora `*.keystore`/`*.jks`, mas confira antes de
>   commitar). Este repo é público.

## Desenvolvimento local (opcional)

Não é necessário para publicar — o CI faz tudo. Para abrir o projeto no
Android Studio localmente:

```bash
cd app
npm install
npx cap add android   # gera app/android/ (ignorado pelo git)
npm run sync          # copia www/ para dentro do projeto Android
npm run open-android  # abre no Android Studio
```

Requisitos: Node ≥ 20 e JDK 17. Mudanças no jogo devem ser feitas no
shimo-lab (a fonte), não direto em `app/www/` — a próxima sincronização
sobrescreve esta cópia.
