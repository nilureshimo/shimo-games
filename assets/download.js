/* Shimo Games — página de download
   Versão da release (com fallback), partículas sutis e entrada das seções.
   Sem bibliotecas; respeita prefers-reduced-motion. */
(function () {
  "use strict";

  var movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- versão e tamanho reais, sem travar no limite da API ---------- */
  var info = document.getElementById("info-versao");
  if (info && window.fetch) {
    fetch("https://api.github.com/repos/nilureshimo/shimo-games/releases/latest", {
      headers: { Accept: "application/vnd.github+json" }
    })
      .then(function (resposta) {
        if (!resposta.ok) throw new Error("api");
        return resposta.json();
      })
      .then(function (release) {
        var versao = (release.tag_name || "").trim();
        var apk = null;
        (release.assets || []).forEach(function (asset) {
          if (asset.name === "shimo-games.apk") apk = asset;
        });
        if (!versao) return;
        var texto = "Versão " + versao.replace(/^v/, "") + " para Android";
        if (apk && apk.size) {
          var mb = apk.size / (1024 * 1024);
          texto += " · " + mb.toFixed(1).replace(".", ",") + " MB";
        }
        info.textContent = texto;
      })
      .catch(function () {
        /* Limite da API ou sem rede: mantém o texto padrão, o botão
           continua apontando pra URL fixa da versão mais recente. */
      });
  }

  /* ---------- entrada suave das seções ---------- */
  var secoes = document.querySelectorAll(".revelar");
  if (movimentoReduzido || !("IntersectionObserver" in window)) {
    secoes.forEach(function (secao) { secao.classList.add("visivel"); });
  } else {
    var observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) {
          entrada.target.classList.add("visivel");
          observador.unobserve(entrada.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    secoes.forEach(function (secao) { observador.observe(secao); });
  }

  /* ---------- partículas subindo do brilho ---------- */
  var canvas = document.getElementById("particulas");
  if (!canvas || movimentoReduzido) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var largura = 0;
  var altura = 0;
  var particulas = [];
  var rodando = true;
  var ultimo = 0;

  function redimensionar() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = window.innerWidth;
    altura = window.innerHeight;
    canvas.width = Math.floor(largura * dpr);
    canvas.height = Math.floor(altura * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function novaParticula(inicial) {
    return {
      x: Math.random() * largura,
      y: inicial ? Math.random() * altura : altura + 6,
      r: 0.6 + Math.random() * 1.7,
      velocidade: 9 + Math.random() * 22, /* px por segundo, pra cima */
      deriva: (Math.random() - 0.5) * 7,
      fase: Math.random() * Math.PI * 2,
      brilho: 0.25 + Math.random() * 0.75
    };
  }

  function montar() {
    var quantidade = Math.max(26, Math.min(70, Math.floor(largura / 18)));
    particulas = [];
    for (var i = 0; i < quantidade; i++) particulas.push(novaParticula(true));
  }

  function desenhar(agora) {
    if (!rodando) return;
    var dt = Math.min((agora - ultimo) / 1000, 0.05);
    ultimo = agora;
    ctx.clearRect(0, 0, largura, altura);
    for (var i = 0; i < particulas.length; i++) {
      var p = particulas[i];
      p.y -= p.velocidade * dt;
      p.fase += dt * 0.9;
      p.x += (p.deriva + Math.sin(p.fase) * 5) * dt;
      if (p.y < -8 || p.x < -8 || p.x > largura + 8) {
        particulas[i] = novaParticula(false);
        continue;
      }
      /* mais visíveis perto do brilho, embaixo; somem ao subir */
      var proximidade = Math.max(0, Math.min(1, p.y / altura));
      var alfa = 0.5 * p.brilho * (0.15 + 0.85 * proximidade * proximidade);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + alfa.toFixed(3) + ")";
      ctx.fill();
    }
    window.requestAnimationFrame(desenhar);
  }

  redimensionar();
  montar();
  window.addEventListener("resize", function () {
    redimensionar();
    montar();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      rodando = false;
    } else if (!rodando) {
      rodando = true;
      ultimo = performance.now();
      window.requestAnimationFrame(desenhar);
    }
  });
  ultimo = performance.now();
  window.requestAnimationFrame(desenhar);
})();
