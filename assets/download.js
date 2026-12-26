"use strict";

// Busca a versão mais recente do Shimo Games na API do GitHub e
// preenche versão, data e tamanho do APK. Se qualquer coisa falhar,
// a página mantém o link fixo do botão e o texto genérico — sem quebrar.

(function () {
  var API_URL =
    "https://api.github.com/repos/nilureshimo/shimo-games/releases/latest";
  var NOME_APK = "shimo-games.apk";

  var botao = document.getElementById("botao-download");
  var info = document.getElementById("info-versao");
  if (!botao || !info) return;

  function formatarData(iso) {
    var data = new Date(iso);
    if (isNaN(data.getTime())) return null;
    return new Intl.DateTimeFormat("pt-BR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(data);
  }

  function formatarTamanho(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes) || bytes <= 0) {
      return null;
    }
    var mb = bytes / (1024 * 1024);
    var texto = mb.toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return texto + " MB";
  }

  fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } })
    .then(function (resposta) {
      if (!resposta.ok) throw new Error("HTTP " + resposta.status);
      return resposta.json();
    })
    .then(function (release) {
      var assets = Array.isArray(release.assets) ? release.assets : [];
      var apk = null;
      for (var i = 0; i < assets.length; i++) {
        if (assets[i] && assets[i].name === NOME_APK) {
          apk = assets[i];
          break;
        }
      }

      if (apk && typeof apk.browser_download_url === "string" && apk.browser_download_url) {
        botao.href = apk.browser_download_url;
      }

      var partes = [];
      if (typeof release.tag_name === "string" && release.tag_name) {
        partes.push("Versão " + release.tag_name);
      }
      var data = formatarData(release.published_at);
      if (data) partes.push("publicada em " + data);
      var tamanho = apk ? formatarTamanho(apk.size) : null;
      if (tamanho) partes.push(tamanho);

      if (partes.length > 0) {
        info.textContent = partes.join(" · ") + " · Android";
      }
      // Sem dados úteis, o texto genérico já presente no HTML permanece.
    })
    .catch(function () {
      // API indisponível, sem release ou sem rede: mantém o link fixo
      // do botão e o texto genérico. Nada a fazer.
    });
})();
