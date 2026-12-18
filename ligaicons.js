/* Radar do Golo – mostra o emblema da liga/competição nos botões de filtro e nos títulos das ligas.
   Usa icons/leagues/_index.json (gerado pelo workflow "Emblemas em falta"). Sem ficheiro, não mostra nada. */
(function () {
  var BASE = "icons/leagues/", IDX = null, t = 0;
  function k(n) { return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().replace(/ /g, "_"); }
  function url(n) { if (!IDX) return null; var c = k(n); return IDX.has(c + ".webp") ? BASE + c + ".webp" : IDX.has(c + ".png") ? BASE + c + ".png" : null; }
  function marca() {
    t = 0; if (!IDX) return;
    document.querySelectorAll(".liga-chip[data-liga], h3.liga-h").forEach(function (e) {
      if (e.dataset.li) return; e.dataset.li = "1";
      var nome = e.getAttribute("data-liga") || (e.textContent || "").trim(), u = nome ? url(nome) : null; if (!u) return;
      var im = document.createElement("img"); im.src = u; im.alt = ""; im.loading = "lazy"; im.width = 18; im.height = 18;
      im.style.cssText = "width:18px;height:18px;object-fit:contain;vertical-align:middle;margin-right:6px;background:#fff;border-radius:4px;padding:1px;flex:0 0 auto";
      im.onload = function () { try {   // emblemas brancos (Eredivisie, Liga Portugal…) ficam num fundo escuro
        var c = document.createElement("canvas"); c.width = c.height = 8; var x = c.getContext("2d"); x.drawImage(im, 0, 0, 8, 8);
        var d = x.getImageData(0, 0, 8, 8).data, n = 0, l = 0; for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { n++; l += (d[i] + d[i + 1] + d[i + 2]) / 3; }
        if (n && l / n > 200) im.style.background = "#2a2a2a";
      } catch (e) { } };
      e.insertBefore(im, e.firstChild);
    });
  }
  function agenda() { if (!t) t = requestAnimationFrame(marca); }
  fetch(BASE + "_index.json").then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
    IDX = new Set(l || []); if (!IDX.size) return;
    new MutationObserver(agenda).observe(document.body, { childList: true, subtree: true }); marca();
  }).catch(function () { });
})();
