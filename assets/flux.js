// Shimo Flux no hub: o botão de baixar só aparece quando existe uma
// release de verdade do Flux. As releases dele têm tag "flux-v..." e são
// prerelease (pra não ocuparem o "latest" do repo, que é do Games),
// então aqui a gente filtra a lista por tag — nunca releases/latest.
(function () {
  "use strict";

  var botao = document.getElementById("baixar-flux");
  var estado = document.getElementById("estado-flux");
  var meta = document.getElementById("versao-flux");
  var nota = document.getElementById("nota-flux");
  if (!botao || !window.fetch) return;

  fetch("https://api.github.com/repos/nilureshimo/shimo-hub/releases?per_page=30", {
    headers: { Accept: "application/vnd.github+json" }
  })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (releases) {
      if (!Array.isArray(releases)) return;
      for (var i = 0; i < releases.length; i++) {
        var rel = releases[i];
        if (rel.draft || !/^flux-v\d/.test(rel.tag_name || "")) continue;
        var apk = (rel.assets || []).filter(function (a) {
          return a.name === "shimo-flux.apk";
        })[0];
        if (!apk || !apk.browser_download_url) continue;
        botao.href = apk.browser_download_url;
        botao.hidden = false;
        if (estado) estado.hidden = true;
        if (nota) nota.hidden = true;
        if (meta) {
          var texto = "Versão " + rel.tag_name.replace(/^flux-v/, "") + " para Android";
          if (apk.size) {
            texto += " · " + (apk.size / 1048576).toFixed(1).replace(".", ",") + " MB";
          }
          meta.textContent = texto;
          meta.hidden = false;
        }
        return;
      }
      // Nenhuma release do Flux ainda: fica o "quase lá" do HTML, sem botão falso.
    })
    .catch(function () { /* sem rede/API: o texto padrão do HTML fica */ });
})();
