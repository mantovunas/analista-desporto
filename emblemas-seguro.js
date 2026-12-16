/* Radar do Golo · Emblemas à prova de trocas.
   O site procurava o emblema "tirando" siglas do nome (CP, FC, SC…): "Atlético CP" ficava "atlético" = Atlético de Madrid.
   Regra nova: se o nome só bate certo DEPOIS de tirar palavras e o resto é um nome ambíguo
   (atlético, sporting, real, union, racing…), NÃO se usa o emblema de outro clube: aparecem as iniciais.
   Para pôr o emblema certo basta juntar o ficheiro em icons/clubs/ e a linha em EXATOS (ou emblemas-fix.js). */
(function () {
  var orig = window.clubIconUrl;
  if (typeof orig !== "function") return;
  var STOP = new Set("fc cf sc cd afc ac rc rcd ca sl cp ud sd club clube de da do dos del la le the sad as ss fk sk".split(" "));
  var AMBIG = new Set("atletico athletic sporting real union racing olympique dynamo dinamo inter internacional nacional sport deportivo independiente rangers city united town wanderers rovers albion villa olimpico juventude america central universidad estudiantes gimnasia argentino huracan defensa belgrano velez".split(" "));
  /* nomes completos que SÃO o clube certo (mesmo tendo só uma palavra "forte") */
  var OK = new Set(["sporting cp", "sporting clube de portugal", "sporting lisbon", "sporting lisboa", "sporting", "athletic club", "athletic bilbao", "athletic", "inter", "inter milan", "internacional", "nacional", "union berlin", "atletico", "real madrid", "real sociedad", "real betis", "real zaragoza", "real oviedo", "real valladolid", "olympique lyonnais", "olympique marseille", "racing santander", "rangers fc", "rangers", "racing club", "united", "city"]);
  /* emblemas certos conhecidos (nome normalizado → nome do ficheiro sem .png). Acrescenta aqui quando juntares o ficheiro. */
  var EXATOS = {};
  var SEM = (typeof ICON_BASE === "string" ? ICON_BASE : "icons/clubs/") + "_sem_emblema.png";
  function k0(n) { return String(n || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  var cache = new Map(), cacheSet = null;
  var BASE = typeof ICON_BASE === "string" ? ICON_BASE : "icons/clubs/";
  /* usa a versão .webp (3x mais leve) quando existe no índice */
  function leve(u) {
    try {
      if (!u || u.indexOf(BASE) !== 0 || typeof ICON_SET === "undefined" || !ICON_SET) return u;
      var f = decodeURIComponent(u.slice(BASE.length));
      if (/\.png$/i.test(f)) { var w = f.replace(/\.png$/i, ".webp"); if (ICON_SET.has(w)) return BASE + encodeURIComponent(w); }
    } catch (e) { }
    return u;
  }
  window.clubIconUrl = function (name) {
    var t = String(name || "").trim(), S = (typeof ICON_SET !== "undefined") ? ICON_SET : null;
    if (S !== cacheSet) { cache.clear(); cacheSet = S; }      // o índice chegou: recomeça
    if (cache.has(t)) return cache.get(t);
    var k = k0(t), toks = k.split(" ").filter(Boolean), core = toks.filter(function (w) { return !STOP.has(w); });
    var u;
    if (EXATOS[k]) u = BASE + encodeURIComponent(EXATOS[k] + ".png");
    else if (S && S.has(k + ".png")) u = BASE + encodeURIComponent(k + ".png");      // ficheiro com o nome exato do clube: é esse
    else {
      var exato = false;
      try { exato = !!(typeof ICON_ALIASES !== "undefined" && ICON_ALIASES[k]); } catch (e) { }
      if (!exato && !OK.has(k) && core.length === 1 && AMBIG.has(core[0]) && toks.length > 1) u = SEM;
      else u = orig(t);
    }
    u = leve(u);
    if (S) cache.set(t, u);
    return u;
  };
  window.__emblemasSeguro = { k0: k0 };
})();
