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

// Partículas sutis subindo do brilho no fundo da página.
// Leve (canvas 2D, poucas partículas), pausa com a aba oculta e
// respeita prefers-reduced-motion (nesse caso, nem cria o canvas).
(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var canvas = document.createElement("canvas");
  canvas.className = "particulas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var largura = 0;
  var altura = 0;
  var particulas = [];
  var rodando = true;

  function novaParticula(inicial) {
    return {
      x: Math.random() * largura,
      y: inicial ? Math.random() * altura : altura + 4,
      raio: 0.6 + Math.random() * 1.6,
      velocidade: 0.12 + Math.random() * 0.35,
      deriva: (Math.random() - 0.5) * 0.15,
      alfa: 0.12 + Math.random() * 0.4,
      fase: Math.random() * Math.PI * 2,
    };
  }

  function redimensionar() {
    largura = window.innerWidth;
    altura = window.innerHeight;
    canvas.width = largura;
    canvas.height = altura;
    var total = Math.min(70, Math.round(largura / 18));
    particulas = [];
    for (var i = 0; i < total; i++) particulas.push(novaParticula(true));
  }

  function desenhar(tempo) {
    if (!rodando) return;
    ctx.clearRect(0, 0, largura, altura);
    for (var i = 0; i < particulas.length; i++) {
      var p = particulas[i];
      p.y -= p.velocidade;
      p.x += p.deriva + Math.sin(tempo / 1600 + p.fase) * 0.08;
      if (p.y < -4 || p.x < -4 || p.x > largura + 4) {
        particulas[i] = novaParticula(false);
        continue;
      }
      // Mais visível perto do brilho (embaixo), some ao subir.
      var brilho = Math.max(0, Math.min(1, p.y / altura));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.raio, 0, Math.PI * 2);
      ctx.fillStyle =
        "rgba(255, 255, 255, " + (p.alfa * (0.25 + 0.75 * brilho)).toFixed(3) + ")";
      ctx.fill();
    }
    requestAnimationFrame(desenhar);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      rodando = false;
    } else if (!rodando) {
      rodando = true;
      requestAnimationFrame(desenhar);
    }
  });

  window.addEventListener("resize", redimensionar);
  redimensionar();
  requestAnimationFrame(desenhar);
})();
