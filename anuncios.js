/* Radar do Golo · espaços de anúncios.
   Por defeito ficam ESCONDIDOS (não ocupam espaço). Para ligar: preencher ADS.cliente (o teu ca-pub-...) e pôr ADS.ligado = true.
   Os espaços são colocados automaticamente entre os cartões de cada aba (sem estragar a leitura), com altura reservada para o site não "saltar". */
(function () {
  var ADS = window.ADS = Object.assign({
    ligado: false,                 // mude para true quando a conta de anúncios estiver aprovada
    cliente: "",                   // ex.: "ca-pub-1234567890123456"
    bloco: ""                      // ID do bloco de anúncios (data-ad-slot) do AdSense
  }, window.ADS || {});
  /* aba → depois de quantos cartões entra cada anúncio */
  var POS = { hoje: [5, 14], aovivo: [4], equipa: [3], epoca: [3], ligas: [4, 14], fantasy: [], homem: [3], noticias: [4, 10, 16] };
  var carregado = false;
  var st = document.createElement("style"); st.textContent = ".ad-auto{grid-column:1/-1}"; document.head.appendChild(st);

  function slot(n) {
    var d = document.createElement("div"); d.className = "ad-slot ad-auto"; d.setAttribute("data-slot", "auto-" + n);
    var i = document.createElement("div"); i.className = "ad-in";
    if (ADS.ligado && ADS.cliente && ADS.bloco) {
      i.innerHTML = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + ADS.cliente + '" data-ad-slot="' + ADS.bloco + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    }
    d.appendChild(i); return d;
  }
  function carregarScript() {
    if (carregado || !(ADS.ligado && ADS.cliente)) return; carregado = true;
    var s = document.createElement("script"); s.async = true; s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(ADS.cliente);
    document.head.appendChild(s);
  }
  function melhorLista(sec) {
    var cont = new Map(), melhor = null, n = 0;
    sec.querySelectorAll(".card,.game,.jl,.tq,.news-card").forEach(function (c) {
      var p = c.parentElement; if (!p) return;
      var k = (cont.get(p) || 0) + 1; cont.set(p, k); if (k > n) { n = k; melhor = p; }
    });
    return n >= 3 ? melhor : null;
  }
  function colocar(id) {
    var sec = document.getElementById(id); if (!sec || !POS[id] || !POS[id].length) return;
    sec.querySelectorAll(".ad-auto").forEach(function (a) { a.remove(); });
    var lista = melhorLista(sec); if (!lista) return;
    var filhos = Array.prototype.filter.call(lista.children, function (c) { return c.classList && (c.classList.contains("card") || c.classList.contains("game") || c.classList.contains("jl") || c.classList.contains("tq") || c.classList.contains("news-card")); });
    POS[id].forEach(function (p, k) { if (filhos.length > p + 1) lista.insertBefore(slot(id + k), filhos[p]); });
    if (ADS.ligado) { carregarScript(); sec.querySelectorAll(".ad-auto ins.adsbygoogle").forEach(function (x) { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { } }); }
  }
  var T = {};
  function agenda(id) { clearTimeout(T[id]); T[id] = setTimeout(function () { colocar(id); }, 250); }
  function vigiar() {
    Object.keys(POS).forEach(function (id) {
      var sec = document.getElementById(id); if (!sec || sec._ad) return; sec._ad = 1;
      new MutationObserver(function (ms) {
        if (ms.every(function (m) { return Array.prototype.every.call(m.addedNodes, function (n) { return n.classList && n.classList.contains("ad-auto"); }) && Array.prototype.every.call(m.removedNodes, function (n) { return n.classList && n.classList.contains("ad-auto"); }); })) return;
        agenda(id);
      }).observe(sec, { childList: true, subtree: true });
      agenda(id);
    });
  }
  (document.readyState === "loading" ? document.addEventListener.bind(document, "DOMContentLoaded") : function (f) { f(); })(vigiar);
})();
