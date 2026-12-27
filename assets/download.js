// Shimo Hub: versão/tamanho reais do Shimo Games + partículas quase invisíveis.
// O botão de baixar é um link fixo no HTML; aqui só enriquecemos o texto.
(function () {
  "use strict";

  var meta = document.getElementById("versao-games");
  if (meta && window.fetch) {
    fetch("https://api.github.com/repos/nilureshimo/shimo-hub/releases/latest", {
      headers: { Accept: "application/vnd.github+json" }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rel) {
        if (!rel || !rel.tag_name) return;
        var apk = (rel.assets || []).filter(function (a) {
          return a.name === "shimo-games.apk";
        })[0];
        var versao = rel.tag_name.replace(/^v/, "");
        var texto = "Versão " + versao + " para Android";
        if (apk && apk.size) {
          texto += " · " + (apk.size / 1048576).toFixed(1).replace(".", ",") + " MB";
        }
        meta.textContent = texto;
      })
      .catch(function () { /* fallback: texto padrão do HTML fica */ });
  }

  var canvas = document.getElementById("particulas");
  if (!canvas || !canvas.getContext) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var ctx = canvas.getContext("2d");
  var largura = 0, altura = 0, particulas = [], rodando = true;

  function dimensionar() {
    largura = canvas.width = window.innerWidth;
    altura = canvas.height = window.innerHeight;
  }

  function criar() {
    particulas = [];
    var total = Math.min(56, Math.floor(largura / 22));
    for (var i = 0; i < total; i++) {
      particulas.push({
        x: Math.random() * largura,
        y: altura - Math.random() * altura * 0.75,
        r: 0.8 + Math.random() * 1.7,
        v: 0.12 + Math.random() * 0.3,
        a: 0.1 + Math.random() * 0.4
      });
    }
  }

  function desenhar() {
    if (!rodando) return;
    ctx.clearRect(0, 0, largura, altura);
    for (var i = 0; i < particulas.length; i++) {
      var p = particulas[i];
      p.y -= p.v;
      if (p.y < altura * 0.18) { p.y = altura + 4; p.x = Math.random() * largura; }
      var fade = Math.max(0, Math.min(1, (p.y - altura * 0.15) / (altura * 0.5)));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + (p.a * fade).toFixed(3) + ")";
      ctx.fill();
    }
    requestAnimationFrame(desenhar);
  }

  dimensionar();
  criar();
  desenhar();

  var larguraAtual = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === larguraAtual) return; // scroll/barra mobile: fundo não mexe
    larguraAtual = window.innerWidth;
    dimensionar(); criar();
  });
  document.addEventListener("visibilitychange", function () {
    rodando = !document.hidden;
    if (rodando) desenhar();
  });
})();
