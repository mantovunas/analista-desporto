/* Radar do Golo – ajustes para PC + bloqueio do deslize.
   1) Quando há uma janela aberta (equipa, Fantasy, notícia, conta, ficha de jogo, pesquisa) a página de trás
      fica "bloqueada": a roda do rato / o dedo só mexem dentro da janela.
   2) Corrige o aspeto no PC: notícias em colunas, janela de conta centrada, escolha de jogadores do Fantasy,
      botões de ligas na escolha de equipa. */
(function () {
  var st = document.createElement("style");
  st.textContent =
    /* bloqueio */
    "html{scrollbar-gutter:stable}html.travado,html.travado body{overflow:hidden!important}" +
    "dialog,dialog *,#ficha,#srch{overscroll-behavior:contain}" +
    /* notícias: cada dia ocupa a largura toda e dentro dele há várias colunas */
    ".news-grid .news-date-group{grid-column:1/-1}" +
    /* janelas de conta/Fantasy centradas */
    "dialog#dlg:not(:has(.news-modal-form))>form,dialog#dlg:not(:has(.news-modal-form))>div{margin-left:auto;margin-right:auto}" +
    /* Fantasy: escolha de jogadores */
    ".fg-filtros select{width:100%;min-width:0;box-sizing:border-box}" +
    "#esLista{max-height:calc(90vh - 210px)!important;max-height:calc(90dvh - 210px)!important;overscroll-behavior:contain}" +
    /* escolha de equipa: no PC as ligas ficam em várias linhas (não há como deslizar de lado) */
    "@media (hover:hover) and (min-width:700px){.tp-l{flex-wrap:wrap;overflow:visible!important;padding-top:6px!important;padding-bottom:6px!important}}";
  document.head.appendChild(st);

  var raiz = document.documentElement, mo2 = null;
  function aberto() {
    if (document.querySelector("dialog[open]") || document.getElementById("ficha")) return true;
    var s = document.getElementById("srch"); return !!(s && s.classList.contains("on"));
  }
  function atualiza() { raiz.classList.toggle("travado", aberto()); ligaSrch(); }
  function ligaSrch() {
    var s = document.getElementById("srch"); if (!s || s.__trava) return; s.__trava = 1;
    new MutationObserver(function () { raiz.classList.toggle("travado", aberto()); }).observe(s, { attributes: true, attributeFilter: ["class"] });
  }
  new MutationObserver(atualiza).observe(raiz, { subtree: true, attributes: true, attributeFilter: ["open"] });
  new MutationObserver(atualiza).observe(document.body, { childList: true });
  atualiza();
})();
