/* Radar do Golo · rede de segurança.
   - Ficheiros de dados do site (.json/.csv): se a rede ou o GitHub falharem, usa a última cópia boa guardada no telemóvel.
   - ESPN: se o endereço principal falhar, tenta o endereço espelho da própria ESPN; se também falhar, usa a última resposta boa (até 24 h).
   - Nada disto muda o que vês quando tudo está a funcionar. */
(function () {
  if (!window.fetch || !window.caches) return;
  var orig = window.fetch.bind(window), NOME = "rg-dados-v1", ESPN = ["site.api.espn.com", "site.web.api.espn.com"], MAX_IDADE_ESPN = 24 * 3600e3;
  function urlDe(i) { try { return typeof i === "string" ? i : (i && i.url) || ""; } catch (e) { return ""; } }
  function metodo(i, init) { return String((init && init.method) || (i && i.method) || "GET").toUpperCase(); }
  async function guardar(chave, resp) {
    try {
      var c = await caches.open(NOME), h = new Headers(resp.headers); h.set("x-rg-t", String(Date.now()));
      var corpo = await resp.blob();
      await c.put(chave, new Response(corpo, { status: 200, headers: h }));
    } catch (e) { }
  }
  async function daCache(chave, idadeMax) {
    try {
      var c = await caches.open(NOME), r = await c.match(chave, { ignoreSearch: false });
      if (!r) return null;
      var t = +r.headers.get("x-rg-t") || 0;
      if (idadeMax && Date.now() - t > idadeMax) return null;
      return r;
    } catch (e) { return null; }
  }
  function semBust(u) { return u.replace(/([?&])(_?v|t|cb|_)=[^&]*&?/g, "$1").replace(/[?&]$/, ""); }

  window.fetch = async function (input, init) {
    var url = urlDe(input), m = metodo(input, init), u;
    if (m !== "GET" || !url) return orig(input, init);
    try { u = new URL(url, location.href); } catch (e) { return orig(input, init); }
    var mesmaOrigem = u.origin === location.origin, raw = u.hostname === "raw.githubusercontent.com", jsd = u.hostname === "cdn.jsdelivr.net";
    var ehDados = (mesmaOrigem || raw || jsd) && /\.(json|csv)$/i.test(u.pathname) && !/manifest/.test(u.pathname);
    var ehEspn = ESPN.indexOf(u.hostname) >= 0;
    if (!ehDados && !ehEspn) return orig(input, init);
    var chave = ehDados ? u.origin + u.pathname : u.href;   // dados do site: ignora o ?v= do cache-buster
    var ultimoErro = null;
    var tentativas;
    if (ehDados && raw) {   // espelhos dos mesmos ficheiros: raw.githubusercontent → jsDelivr → o próprio site
      var m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/([^/]+)\/(.*)$/);
      tentativas = [url];
      if (m) { tentativas.push("https://cdn.jsdelivr.net/gh/" + m[1] + "/" + m[2] + "@" + m[3] + "/" + m[4] + u.search); tentativas.push("https://" + m[1] + ".github.io/" + m[2] + "/" + m[4] + u.search); }
    } else tentativas = null;
    if (!tentativas) tentativas = ehEspn ? ESPN.map(function (h) { var x = new URL(u.href); x.hostname = h; return x.href; }) : [url];
    if (ehEspn) tentativas.sort(function (a, b) { return (a.indexOf(u.hostname) >= 0 ? 0 : 1) - (b.indexOf(u.hostname) >= 0 ? 0 : 1); });
    for (var i = 0; i < tentativas.length; i++) {
      try {
        var r = await orig(tentativas[i], init);
        if (r.ok) { guardar(chave, r.clone()); return r; }
        ultimoErro = r;
        if (r.status < 500 && r.status !== 429 && ehEspn) return r;   // 4xx da ESPN = esse recurso não existe, não adianta insistir
        if (ehDados && r.status === 404) break;
      } catch (e) { ultimoErro = e; if (init && init.signal && init.signal.aborted) throw e; }
    }
    var c = await daCache(chave, ehEspn ? MAX_IDADE_ESPN : 0);
    if (c) { try { window.__RG_DESATUALIZADO = (window.__RG_DESATUALIZADO || 0) + 1; } catch (e) { } return c; }
    if (ultimoErro instanceof Response) return ultimoErro;
    throw ultimoErro || new Error("rede indisponível");
  };
})();
