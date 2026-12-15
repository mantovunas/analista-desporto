/* Radar do Golo – Notícias 100% PT-PT, com tema certo.
   Corre antes de desenhar as notícias: esconde o que não está em português de Portugal
   (inglês, espanhol, brasileiro), tira lixo dos subtítulos e volta a escolher o tema
   (Premier League, Transferências, Seleções…) pelo conteúdo e pelo clube. */
(function () {
  "use strict";
  var ES = "el los las una unos unas y pero también porque según esta este fue han sus del más su tras está ha ser sobre entre desde donde cuando hasta muy como después año años partido equipo jugador rueda prensa nuevo nueva vuelve puerta dice ante contra en resumen primera segunda final jornada gana pierde".split(" ");
  var EN = "the and with will has have his her their after against which said says of to in is for on as at by from was were be are it this that how what could would not but about over into up out he she they who more than new before keeping isn't".split(" ");
  var PT = "de o a os as que não um uma do da dos das para com em na no nos nas foi é se por mais ao à pelo pela são já mas como ter tem após sobre entre até também seu sua seus suas pelos pelas está estão ser será vai vão há muito".split(" ");
  var BR = /\b(gol|gols|golaço|time|times|torcida|torcedor|técnico|rodada|placar|elenco|goleiro|atacante|zagueiro|fenômeno|equipe|rebaixamento|campeonato brasileiro|brasileirão)\b/i;
  var NAOFUT = /\b(futebol americano|cr[ií]quete|lan[cç]ador|nata[cç][aã]o|piscina|primeiro-ministro|NBA|NFL|NHL|MLB|WNBA|Celtics|Grizzlies|Lakers|Warriors|Spurs|Knicks|Super Bowl|Fórmula 1|MotoGP|andebol|basquetebol|ténis|ténis de mesa|voleibol|hóquei|ciclismo|Volta a Portugal|G20|eleições)\b/i;
  var set = function (a) { var o = {}; a.forEach(function (x) { o[x] = 1 }); return o };
  var sES = set(ES), sEN = set(EN), sPT = set(PT);

  function toks(t) { return (t.toLowerCase().match(/[a-záéíóúâêôãõàç']+/g) || []) }
  function linguaPT(t) {
    if (/[ñ¿¡]/.test(t)) return false;
    var w = toks(t); if (w.length < 3) return true;
    var es = 0, en = 0, pt = 0;
    w.forEach(function (x) { if (sES[x]) es++; if (sEN[x]) en++; if (sPT[x]) pt++ });
    var n = w.length;
    if (es >= 2 && es >= pt * .7) return false;
    if (en >= 2 && en >= pt * .7) return false;
    if (n <= 8 && pt === 0 && (en >= 1 || es >= 1)) return false;
    return true;
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\b(fc|cf|sc|cd|ac|as|ss|sl|sk|clube|club|de|do|da|futebol|sad|sporting clube)\b/g, " ").replace(/\s+/g, " ").trim() }

  var CAT_DE_LIGA = { "Liga Portugal": "portugal", "Liga Portugal 2": "portugal", "Taça de Portugal": "portugal", "Taça da Liga": "portugal", "Premier League": "premier_league", "La Liga": "la_liga", "Serie A": "serie_a", "Bundesliga": "bundesliga", "Ligue 1": "ligue_1", "Liga dos Campeões": "champions_league", "Liga Europa": "europa_league", "Liga Conferência": "europa_league" };
  var PRINC = { "Liga Portugal": 1, "Premier League": 1, "La Liga": 1, "Serie A": 1, "Bundesliga": 1, "Ligue 1": 1 };

  var _mapa = null;
  function mapaClubes() {
    if (_mapa) return _mapa;
    var cont = {};
    try {
      var rows = [].concat((DATA.G || []), (DATA.X || []));
      rows.forEach(function (r) {
        if (!PRINC[r.liga]) return;
        [r.casa, r.fora].forEach(function (t) { var k = norm(t); if (k) (cont[k] = cont[k] || {})[r.liga] = 1 });
      });
    } catch (e) { }
    if (Object.keys(cont).length) _mapa = cont;
    return cont;
  }
  function ligaDoClube(nome) {
    var m = mapaClubes(), k = norm(nome); if (!k) return "";
    var f = m[k];
    if (!f) { // nome parcial (ex.: "Porto" vs "FC Porto"): só aceita se der uma única liga
      var achados = {};
      Object.keys(m).forEach(function (c) { if (c === k || c.split(" ").indexOf(k) > -1 || (k.split(" ").length > 1 && c.indexOf(k) > -1)) Object.keys(m[c]).forEach(function (l) { achados[l] = 1 }) });
      f = achados;
    }
    var ls = Object.keys(f || {}); return ls.length === 1 ? ls[0] : "";
  }

  function limparTexto(t, titulo) {
    t = String(t || "");
    if (titulo && t.indexOf(titulo) === 0) t = t.slice(titulo.length);
    t = t.replace(/\s*(Envolve|Tópicos:)[^.]*\.?/g, " ").replace(/\s*Fonte:\s*[^.]*\.?\s*$/g, "").replace(/\s+/g, " ").trim();
    return t.replace(/^[\s.:;·|-]+/, "");
  }
  function subtituloLixo(s) { return !s || /·\s*\||^\s*\|/.test(s) || /\|\s*(Liga|Premier|La Liga|Serie|Bundesliga|Ligue)/.test(s) || /^(Internacional|Real Madrid|Barcelona)\b.*·/.test(s) }

  function categoria(n, txt) {
    if (/\b(feminin[oa]s?|femenin[oa]s?|women)\b/i.test(txt)) return ["futebol_feminino", ""];
    var tit = n.title || "", RS = /\b(sele[cç][aã]o|sele[cç][oõ]es|mundial|nations league|liga das na[cç][oõ]es|convocat[oó]ria|roberto mart[ií]nez)\b/ig;
    if (/\b(taça de portugal|liga betclic|liga portugal|campeonato de portugal)\b/i.test(tit)) return ["portugal", "Liga Portugal"];
    if (RS.test(tit) || (txt.match(RS) || []).length >= 2) return ["selecoes", ""];
    if (/\b(transfer[eê]ncia|refor[cç]o|empr[eé]stimo|rescis[aã]o|cl[aá]usula|contrata[cç][aã]o|contratar|mercado de (inverno|ver[aã]o)|renova[cç][aã]o|renova[rç]|pretendente|proposta|negoceia|assinou|assina por|vai assinar|interesse (do|de|em))\b/i.test(txt)) return ["transferencias", ""];
    if (/\bchampions\b|liga dos campe[oõ]es/i.test(txt)) return ["champions_league", "Liga dos Campeões"];
    if (/liga europa|liga confer[eê]ncia|europa league|conference league/i.test(txt)) return ["europa_league", "Liga Europa"];
    var ligas = {};
    (n.clubs || []).forEach(function (c) { var l = ligaDoClube(c); if (l) ligas[l] = (ligas[l] || 0) + 1 });
    // clubes citados no título valem mais
    var best = "", bv = 0;
    Object.keys(ligas).forEach(function (l) { if (ligas[l] > bv) { bv = ligas[l]; best = l } });
    if (best) return [CAT_DE_LIGA[best] || "internacional", best];
    if (/\b(taça de portugal|liga portugal|liga 2|liga 3)\b/i.test(txt)) return ["portugal", "Liga Portugal"];
    if (n.league && !CAT_DE_LIGA[n.league]) return ["internacional", n.league];
    return ["ultimas_noticias", n.league || ""];
  }

  function processar(lista) {
    var out = [];
    (lista || []).forEach(function (n) {
      var txt = (n.title || "") + ". " + (n.summary || n.subtitle || "");
      if (NAOFUT.test(n.title || "")) return;
      if (n.processed_by === "fallback" || !n.processed_by) {
        if (!linguaPT(txt)) return;
        if (BR.test(txt) || /brasil/i.test(n.source || "")) return;
      } else if (!linguaPT(txt)) return;
      var m = Object.assign({}, n);
      if (m.url && !/^https?:\/\//i.test(m.url)) m.url = "#";
      if (m.image_url && !/^https:\/\//i.test(m.image_url)) m.image_url = "";
      m.summary = limparTexto(n.summary, n.title);
      m.subtitle = subtituloLixo(n.subtitle) ? "" : limparTexto(n.subtitle, n.title);
      if (m.subtitle && m.summary && m.subtitle === m.summary) m.subtitle = "";
      if (m.content) m.content = limparTexto(m.content, n.title) || m.summary;
      var c = categoria(m, (m.title || "") + " " + (m.summary || ""));
      m.category = c[0]; if (c[1]) m.league = c[1];
      out.push(m);
    });
    return out;
  }

  window.__NPT = { linguaPT: linguaPT, processar: processar };

  var orig = window.renderNoticias;
  if (typeof orig === "function") {
    window.renderNoticias = function (d) {
      try {
        if (d && d.news && !d.__pt) {
          d = Object.assign({}, d, { news: processar(d.news), filters: {}, __pt: 1 });
          d.total = d.news.length;
        }
      } catch (e) { console.warn("noticias-pt:", e) }
      return orig(d);
    };
  }
})();
