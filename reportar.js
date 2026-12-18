/* Radar do Golo – "Reportar problema": abre um aviso no GitHub já preenchido com o separador/jogo aberto e os últimos erros.
   Não envia nada sozinho: só abre a página do GitHub, onde confirmas. Não inclui o endereço do site. */
(function () {
  var ERROS = [];
  function guarda(m) { ERROS.push(String(m).slice(0, 200)); if (ERROS.length > 8) ERROS.shift(); }
  window.addEventListener("error", function (e) { guarda((e.message || "erro") + " @" + String(e.filename || "").split("/").pop() + ":" + (e.lineno || "")); });
  window.addEventListener("unhandledrejection", function (e) { guarda("promessa: " + ((e.reason && e.reason.message) || e.reason)); });
  var REPO = "https://github.com/mantovunas/analista-desporto/issues/new";
  function ondeEstou() {
    var f = document.querySelector("#ficha .muted"), t = document.querySelector("nav button.active, nav button[aria-selected=true]");
    return (f ? "Ficha de jogo: " + f.textContent.trim() : "Separador: " + (t ? t.textContent.trim() : "desconhecido"));
  }
  function abrir() {
    var corpo = "**O que aconteceu?** (descreve aqui)\n\n\n---\nOnde: " + ondeEstou() + "\nEcrã: " + innerWidth + "x" + innerHeight + "\nNavegador: " + navigator.userAgent.slice(0, 120) +
      "\nErros recentes: " + (ERROS.length ? "\n- " + ERROS.join("\n- ") : "nenhum");
    window.open(REPO + "?labels=bug-do-site&title=" + encodeURIComponent("Problema no site") + "&body=" + encodeURIComponent(corpo), "_blank", "noopener");
  }
  function monta() {
    var ft = document.querySelector("footer"); if (!ft || document.getElementById("btnReportar")) return;
    var b = document.createElement("button"); b.id = "btnReportar"; b.type = "button"; b.textContent = "🐞 Reportar problema";
    b.style.cssText = "margin:8px auto 0;display:block;background:none;border:1px solid var(--line,#ccc);color:inherit;border-radius:999px;padding:6px 14px;font-size:12px;cursor:pointer;opacity:.8";
    b.onclick = abrir; ft.appendChild(b);
  }
  if (document.readyState !== "loading") monta(); else document.addEventListener("DOMContentLoaded", monta);
})();
