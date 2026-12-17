/* Radar do Golo · Taças nacionais + eliminatórias europeias.
   1) Vai buscar os calendários/resultados à ESPN (por taça, em blocos de datas) e junta-os aos jogos do site (DATA.X),
      por isso aparecem em Jogos, Época, Ligas, ficha, etc. como qualquer outra competição.
   2) Desenha o "quadro" das eliminatórias (oitavos, quartos, meias-finais, final), com jogos de ida e volta agrupados.
   Se a ESPN falhar, usa a última cópia guardada no telemóvel; se não houver, o quadro usa o que o site já tem (ex.: TheSportsDB). */
(function () {
  var CUPS = [
    { liga: "Taça de Portugal", slugs: ["por.taca.portugal"], tsdb: 4510 },
    { liga: "Taça da Liga", slugs: [], tsdb: 4509 },
    { liga: "Taça de Inglaterra", slugs: ["eng.fa"] },
    { liga: "Taça da Liga Inglesa", slugs: ["eng.league_cup"] },
    { liga: "Taça de Espanha", slugs: ["esp.copa_del_rey"] },
    { liga: "Taça de Itália", slugs: ["ita.coppa_italia"] },
    { liga: "Taça da Alemanha", slugs: ["ger.dfb_pokal"] },
    { liga: "Taça de França", slugs: ["fra.coupe_de_france"] },
    { liga: "Liga dos Campeões", slugs: ["uefa.champions"], ko: true },
    { liga: "Liga Europa", slugs: ["uefa.europa"], ko: true },
    { liga: "Liga Conferência", slugs: ["uefa.europa.conf"], ko: true }
  ];
  var NOMES = {}; CUPS.forEach(function (c) { NOMES[c.liga] = c; });
  var KEY = "tc_v2_", TTL = 3 * 3600e3;

  function ymd(d) { return d.getUTCFullYear() + ("0" + (d.getUTCMonth() + 1)).slice(-2) + ("0" + d.getUTCDate()).slice(-2); }
  function epocaAno() { var n = new Date(); return n.getMonth() >= 6 ? n.getFullYear() : n.getFullYear() - 1; }
  function blocos(ko, desdeSet) {
    var a = epocaAno(), ini = ko ? (desdeSet ? new Date(Date.UTC(a, 8, 1)) : new Date(Date.UTC(a + 1, 0, 10))) : new Date(Date.UTC(a, 6, 25)), fim = new Date(Date.UTC(a + 1, 5, 30)), out = [], c = ini;
    while (c < fim) { var e = new Date(c.getTime() + 100 * 864e5); if (e > fim) e = fim; out.push(ymd(c) + "-" + ymd(e)); c = new Date(e.getTime() + 864e5); }
    return out;
  }

  /* ---------- fase (texto da ESPN → português) ---------- */
  function fasePT(t) {
    t = String(t || "").toLowerCase();
    if (!t) return "";
    if (/third|3rd place|terceiro/.test(t)) return "Disputa do 3.º lugar";
    if (/semi/.test(t)) return "Meias-finais";
    if (/quarter|quartos/.test(t)) return "Quartos de final";
    if (/round of 16|last 16|oitavos|1\/8/.test(t)) return "Oitavos de final";
    if (/round of 32|last 32|1\/16/.test(t)) return "16-avos de final";
    if (/play-?off/.test(t)) return "Play-off";
    if (/^final$|\bfinal\b/.test(t)) return "Final";
    var m = t.match(/(?:round|ronda|fase|eliminat\w+)\s*(?:of\s*)?(\d+)|(\d+)(?:st|nd|rd|th)\s*round/);
    if (m) return "Ronda " + (m[1] || m[2]);
    if (/preliminary|qualif/.test(t)) return "Pré-eliminatória";
    if (/league phase|group|matchday|jornada/.test(t)) return "";
    return "";
  }
  function faseDoEvento(ev) {
    var c = (ev.competitions || [])[0] || {}, c1 = [];
    (c.notes || ev.notes || []).forEach(function (n) { c1.push(n.headline || n.text || ""); });
    c1.push((c.type && (c.type.text || c.type.abbreviation)) || "", (ev.season && ev.season.slug) || "", ev.shortName && /final|round/i.test(ev.shortName) ? ev.shortName : "");
    for (var i = 0; i < c1.length; i++) { var f = fasePT(c1[i]); if (f) return f; }
    return "";
  }

  function parseEv(ev, cup, slug) {
    var c = (ev.competitions || [])[0]; if (!c) return null;
    var H = null, A = null; (c.competitors || []).forEach(function (x) { if (x.homeAway === "home") H = x; else if (x.homeAway === "away") A = x; });
    if (!H || !A) return null;
    var st = (ev.status || c.status || {}).type || {}, state = st.state || "pre";
    var nm = function (x) { return (x.team && (x.team.displayName || x.team.name)) || ""; };
    var o = { id: String(ev.id), slug: slug, liga: cup.liga, data: ev.date, casa: nm(H), fora: nm(A), jornada: faseDoEvento(ev),
      estado: state === "post" ? "terminado" : state === "in" ? "ao vivo" : "agendado", golos_casa: "", golos_fora: "" };
    if (state !== "pre") { o.golos_casa = parseInt(H.score, 10); o.golos_fora = parseInt(A.score, 10); if (isNaN(o.golos_casa)) { o.golos_casa = ""; o.golos_fora = ""; } }
    if (!o.casa || !o.fora || /winner|loser|vencedor|tbd/i.test(o.casa + o.fora)) return null;
    if (state === "post") { try { window.__penDeEvento && window.__penDeEvento(ev, o.casa, o.fora); } catch (e) { } }
    return o;
  }


  /* plano B (TheSportsDB, chave pública): calendário e resultados da taça se a ESPN não trouxer jogos futuros */
  async function viaTSDB(cup) {
    var a = epocaAno(), out = [], base = "https://www.thesportsdb.com/api/v1/json/123/";
    var urls = ["eventsnextleague.php?id=" + cup.tsdb, "eventspastleague.php?id=" + cup.tsdb, "eventsseason.php?id=" + cup.tsdb + "&s=" + a + "-" + (a + 1)];
    for (var i = 0; i < urls.length; i++) {
      try {
        var r = await fetchWithTimeout(base + urls[i], {}, 9000); if (!r.ok) continue;
        var j = await r.json();
        (j.events || []).forEach(function (ev) {
          if (!ev.strHomeTeam || !ev.strAwayTeam) return;
          var ts = ev.strTimestamp || (ev.dateEvent ? ev.dateEvent + "T" + (ev.strTime || "12:00:00") : ""); if (!ts) return;
          if (!/Z|[+-]\d\d:?\d\d$/.test(ts)) ts += "+00:00";
          var est = String(ev.strStatus || "").toLowerCase(), fim = /finished|^ft$|aet|pen/.test(est);
          var gc = parseInt(ev.intHomeScore, 10), gf = parseInt(ev.intAwayScore, 10);
          var o = { id: "ts" + ev.idEvent, liga: cup.liga, data: ts, casa: ev.strHomeTeam, fora: ev.strAwayTeam, jornada: "",
            estado: fim ? "terminado" : "agendado", golos_casa: "", golos_fora: "" };
          if (fim && !isNaN(gc) && !isNaN(gf)) { o.golos_casa = gc; o.golos_fora = gf; }
          if (fim && /pen/.test(est)) { try { window.__regPen && window.__regPen(o.casa, o.fora, ts, { tipo: "pen" }); } catch (e) { } } else if (fim && /aet/.test(est)) { try { window.__regPen && window.__regPen(o.casa, o.fora, ts, { tipo: "aet" }); } catch (e) { } }
          if (!out.some(function (x) { return x.id === o.id; })) out.push(o);
        });
      } catch (e) { }
    }
    return out;
  }

  /* janela curta (hoje -3 … +16 dias): resposta rápida, aparece logo em "Jogos" e "Ao vivo" */
  async function perto(cup) {
    var out = [], B = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
    for (var i = 0; i < cup.slugs.length; i++) {
      var slug = cup.slugs[i], got = false;
      try {
        var d0 = new Date(Date.now() - 3 * 864e5), d1 = new Date(Date.now() + 16 * 864e5);
        var r = await fetchWithTimeout(B + slug + "/scoreboard?dates=" + ymd(d0) + "-" + ymd(d1) + "&limit=200", {}, 9000);
        if (r.ok) { var j = await r.json(); (j.events || []).forEach(function (ev) { var o = parseEv(ev, cup, slug); if (o) { out.push(o); got = true; } }); }
      } catch (e) { }
      if (!got) {   // plano B: dia a dia (hoje e amanhã)
        for (var k = 0; k < 2; k++) {
          try {
            var r2 = await fetchWithTimeout(B + slug + "/scoreboard?dates=" + ymd(new Date(Date.now() + k * 864e5)) + "&limit=100", {}, 9000);
            if (!r2.ok) continue; var j2 = await r2.json();
            (j2.events || []).forEach(function (ev) { var o = parseEv(ev, cup, slug); if (o && !out.some(function (x) { return x.id === o.id; })) out.push(o); });
          } catch (e) { }
        }
      }
    }
    return out;
  }

  /* fase de liga da Conferência: numera as jornadas (1..6) por blocos de datas, para a classificação funcionar */
  function numerar(lst, cup) {
    if (!/Conferência|Europa|Campeões/.test(cup.liga)) return lst;
    var a = epocaAno(), ini = Date.UTC(a, 8, 1), fim = Date.UTC(a + 1, 0, 31);
    var fl = lst.filter(function (g) { var t = Date.parse(g.data); return t >= ini && t <= fim && !g.jornada; }).sort(function (x, y) { return Date.parse(x.data) - Date.parse(y.data); });
    var grupos = [], ult = null;
    fl.forEach(function (g) { var t = Date.parse(g.data); if (ult === null || t - ult > 5 * 864e5) grupos.push([]); grupos[grupos.length - 1].push(g); ult = t; });
    if (grupos.length && grupos.length <= (cup.liga === "Liga Conferência" ? 6 : 8)) grupos.forEach(function (gr, i) { gr.forEach(function (g) { g.jornada = String(i + 1); }); });
    return lst;
  }

  async function buscar(cup) {
    var ck = KEY + cup.liga;
    try { var c = JSON.parse(localStorage.getItem(ck) || "null"); if (c && Date.now() - c.t < TTL) return c.d; } catch (e) { }
    var out = [], ok = false;
    for (var s = 0; s < cup.slugs.length && !out.length; s++) {
      var slug = cup.slugs[s], bl = blocos(cup.ko, /Conferência|Europa|Campeões/.test(cup.liga));
      for (var b = 0; b < bl.length; b++) {
        try {
          var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + slug + "/scoreboard?dates=" + bl[b] + "&limit=400", {}, 9000);
          if (!r.ok) { if (r.status >= 400 && b === 0) break; continue; }
          var j = await r.json(); ok = true;
          (j.events || []).forEach(function (ev) { var o = parseEv(ev, cup, slug); if (o) out.push(o); });
        } catch (e) { }
      }
    }
    /* janela curta à volta de hoje (a ESPN preenche melhor os próximos dias do que o calendário da época inteira) */
    for (var s2 = 0; s2 < cup.slugs.length; s2++) {
      try {
        var d0 = new Date(Date.now() - 3 * 864e5), d1 = new Date(Date.now() + 16 * 864e5);
        var rn = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + cup.slugs[s2] + "/scoreboard?dates=" + ymd(d0) + "-" + ymd(d1) + "&limit=200", {}, 9000);
        if (rn.ok) {
          ok = true; var jn = await rn.json();
          (jn.events || []).forEach(function (ev) {
            var o = parseEv(ev, cup, cup.slugs[s2]); if (!o) return;
            var i = out.findIndex(function (x) { return x.id === o.id; });
            if (i >= 0) out[i] = o; else out.push(o);
          });
        }
      } catch (e) { }
    }
    if (cup.tsdb && !out.some(function (x) { return new Date(x.data) > Date.now(); })) { var ex = await viaTSDB(cup); ex.forEach(function (g) { if (!out.some(function (x) { return x.data.slice(0, 10) === g.data.slice(0, 10) && mesmo(x.casa, g.casa) && mesmo(x.fora, g.fora); })) out.push(g); }); }
    numerar(out, cup);
    if (out.length) { try { localStorage.setItem(ck, JSON.stringify({ t: Date.now(), d: out })); } catch (e) { } return out; }
    try { var old = JSON.parse(localStorage.getItem(ck) || "null"); if (old) return old.d; } catch (e) { }   // última cópia boa
    return [];
  }

  async function carregar() {
    for (var i = 0; i < 60 && !(typeof DATA !== "undefined" && DATA && DATA.G); i++) await new Promise(function (r) { setTimeout(r, 500); });
    if (typeof DATA === "undefined" || !DATA) return;
    DATA.X = DATA.X || [];
    var pend = 0, timer = null;
    function refresca() { clearTimeout(timer); timer = setTimeout(function () { try { window.__JBRESET && window.__JBRESET(); window.draw && window.draw(); } catch (e) { } }, 400); }
    function junta(g) {
      var dia = String(g.data).slice(0, 10);
      var dup = DATA.X.find(function (x) { return x.liga === g.liga && String(x.data || x.data_utc || "").slice(0, 10) === dia && mesmo(x.casa, g.casa) && mesmo(x.fora, g.fora); });
      if (!g.inicio_utc) { try { g.inicio_utc = new Date(g.data).toISOString(); } catch (e) { } }
      if (!dup) { DATA.X.push(g); return 1; }
      var mud = 0;
      if (g.jornada && ((!/^\d*$/.test(String(g.jornada)) && (!dup.jornada || /^\d+$/.test(String(dup.jornada)))) || (!dup.jornada && /^\d+$/.test(String(g.jornada))))) { dup.jornada = g.jornada; mud = 1; }
      if (g.estado === "terminado" && g.golos_casa !== "" && dup.estado !== "terminado") { dup.estado = "terminado"; dup.golos_casa = g.golos_casa; dup.golos_fora = g.golos_fora; mud = 1; }
      return mud;
    }
    CUPS.forEach(function (c) {
      if (c.slugs.length) perto(c).then(function (lst) { var n = 0; lst.forEach(function (g) { n += junta(g); }); if (n) refresca(); }).catch(function () { });
      buscar(c).then(function (lst) {
        var novos = 0;
        lst.forEach(function (g) { novos += junta(g); });
        if (novos) refresca();
      }).catch(function () { });
    });
    /* calendário de reforço (site/data/tacas_calendario.json): garante todos os jogos e a fase certa */
    fetchWithTimeout("site/data/tacas_calendario.json?v=" + Date.now(), {}, 8000).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.jogos) return;
      var n = 0; j.jogos.forEach(function (g) { g.estado = g.estado || "agendado"; g.golos_casa = g.golos_casa == null ? "" : g.golos_casa; g.golos_fora = g.golos_fora == null ? "" : g.golos_fora; n += junta(Object.assign({}, g)); });
      if (n) refresca();
    }).catch(function () { });
  }

  /* ---------- quadro de eliminatórias ---------- */
  var ORDEM = ["Pré-eliminatória", "Ronda 1", "Ronda 2", "Ronda 3", "Ronda 4", "Ronda 5", "Ronda 6", "Play-off", "16-avos de final", "Oitavos de final", "Quartos de final", "Meias-finais", "Disputa do 3.º lugar", "Final"];
  function inferir(jogos) {
    /* sem fase na fonte: NÃO adivinha "Final"/"Meias-finais". Agrupa por blocos de datas e usa o mês como título */
    var MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    var js = jogos.slice().sort(function (a, b) { return new Date(a.inicio_utc) - new Date(b.inicio_utc); }), cl = [], ult = null;
    js.forEach(function (j) { var t = +new Date(j.inicio_utc); if (ult === null || t - ult > 6 * 864e5) cl.push([]); cl[cl.length - 1].push(j); ult = t; });
    cl.forEach(function (g) { var d = new Date(g[0].inicio_utc), f = "Jogos de " + MES[d.getMonth()] + " " + d.getFullYear(); g.forEach(function (j) { if (!j._fase) j._fase = f; }); });
    return js;
  }
  function eliminatorias(liga) {
    var todos = getJogosBase().filter(function (j) { return j.liga === liga; });
    var ko = todos.filter(function (j) { return j.jornada && !/^\d+$/.test(String(j.jornada)); });
    if (!ko.length && !(NOMES[liga] && !NOMES[liga].ko)) return [];   // europa: sem eliminatórias ainda
    var base = ko.length ? ko : todos;
    var comFase = base.filter(function (j) { return fasePT(j.jornada) || ORDEM.indexOf(j.jornada) >= 0; });
    comFase.forEach(function (j) { j._fase = ORDEM.indexOf(j.jornada) >= 0 ? j.jornada : fasePT(j.jornada); });
    if (comFase.length < base.length) base = inferir(base);
    var porFase = {};
    base.forEach(function (j) { if (!j._fase) return; (porFase[j._fase] = porFase[j._fase] || []).push(j); });
    return Object.keys(porFase).sort(function (a, b) { var ia = ORDEM.indexOf(a), ib = ORDEM.indexOf(b); if (ia < 0 && ib < 0) return 0; return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib); }).map(function (f) {
      var ties = {};
      porFase[f].forEach(function (j) { var k = [nr(j.casa), nr(j.fora)].sort().join("|"); (ties[k] = ties[k] || []).push(j); });
      var arr = Object.keys(ties).map(function (k) { var g = ties[k].sort(function (a, b) { return new Date(a.inicio_utc) - new Date(b.inicio_utc); }); return { jogos: g }; });
      arr.sort(function (a, b) { return new Date(a.jogos[0].inicio_utc) - new Date(b.jogos[0].inicio_utc); });
      return { fase: f, ties: arr };
    });
  }
  function agg(t) {
    var a = t.jogos[0], eqA = a.casa, eqB = a.fora, ga = 0, gb = 0, feitos = 0;
    t.jogos.forEach(function (j) { if (!temPlacar(j)) return; feitos++; if (sameTeam(j.casa, eqA)) { ga += +j.golos_casa; gb += +j.golos_fora; } else { gb += +j.golos_casa; ga += +j.golos_fora; } });
    var acabou = feitos === t.jogos.length, venc = acabou && ga !== gb ? (ga > gb ? "A" : "B") : "";
    if (acabou && ga === gb && window.PENVENC) { var u = t.jogos[t.jogos.length - 1], pv = window.PENVENC(u); if (pv) { var casaA = sameTeam(u.casa, eqA); venc = (pv === "casa") === casaA ? "A" : "B"; } }
    return { eqA: eqA, eqB: eqB, ga: ga, gb: gb, feitos: feitos, acabou: acabou, venc: venc };
  }
  function tieHtml(t, final) {
    var g = agg(t), d = new Date(t.jogos[0].inicio_utc), dia = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "short", timeZone: TZ }).format(d).replace(".", "");
    var mostra = g.feitos > 0;
    function lin(eq, gols, w) { return '<div class="tq-l' + (w ? " w" : "") + '"><span class="team-icon">' + clubIconImg(eq, 24) + '</span><span class="tq-n">' + esc(short(eq)) + '</span><b>' + (mostra ? gols : "") + '</b></div>'; }
    var legs = t.jogos.length > 1 ? '<div class="tq-m">' + t.jogos.map(function (j, i) { return (i + 1) + '.ª mão ' + (temPlacar(j) ? j.golos_casa + "–" + j.golos_fora + (window.PST ? PST(j) : "") : fmtHour(new Date(j.inicio_utc))); }).join(" · ") + '</div>' : "";
    return '<div class="tq' + (final ? " tq-final" : "") + '"><div class="tq-d">' + (final ? "🏆 " : "") + esc(dia) + (g.acabou ? " · Terminado" : "") + '</div>' + lin(g.eqA, g.ga, g.venc === "A") + lin(g.eqB, g.gb, g.venc === "B") + legs + '</div>';
  }
  var CSS = ".tq-wrap{margin:6px 0 18px}.tq-fase{display:flex;align-items:center;gap:8px;margin:16px 0 8px}.tq-fase b{font-size:12px;letter-spacing:.12em;text-transform:uppercase;background:var(--ink);color:var(--bg);border-radius:999px;padding:4px 12px}.tq-fase i{flex:1;height:1px;background:var(--line)}" +
    ".tq-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.tq{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px}.tq-final{border:2px solid #d9a300;box-shadow:0 0 0 3px rgba(217,163,0,.15)}" +
    ".tq-d{font-size:12px;color:var(--ink);opacity:.75;margin-bottom:6px}.tq-l{display:flex;align-items:center;gap:8px;padding:3px 0}.tq-l .team-icon{width:24px;height:24px;flex:none;display:flex;align-items:center;justify-content:center}.tq-n{flex:1;min-width:0;font-weight:600;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tq-l b{font-size:17px;font-variant-numeric:tabular-nums;min-width:18px;text-align:right}.tq-l.w .tq-n,.tq-l.w b{font-weight:800}.tq-l:not(.w) .tq-n{opacity:.9}.tq-m{font-size:12px;color:var(--ink);opacity:.7;margin-top:6px;border-top:1px dashed var(--line);padding-top:5px}" +
    ".tq-ca{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 0}.tq-ca span{font-size:12px;border:1px solid var(--line);border-radius:999px;padding:3px 10px;color:var(--ink);opacity:.85}.tq-ca span.on{background:var(--ink);color:var(--bg);opacity:1}";
  (function () { var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); })();

  window.tacaQuadro = function (liga) {
    try {
      var F = eliminatorias(liga); if (!F.length) return "";
      var agora = Date.now(), atual = F.findIndex(function (f) { return f.ties.some(function (t) { return !agg(t).acabou; }); });
      var cam = '<div class="tq-ca">' + F.map(function (f, i) { return '<span class="' + (i === atual ? "on" : "") + '">' + esc(f.fase) + '</span>'; }).join("") + '</div>';
      return '<div class="tq-wrap"><h2>Eliminatórias</h2>' + cam + F.map(function (f) {
        var fin = f.fase === "Final";
        return '<div class="tq-fase"><b>' + esc(f.fase) + '</b><i></i></div><div class="tq-grid">' + f.ties.map(function (t) { return tieHtml(t, fin); }).join("") + '</div>';
      }).join("") + '</div>';
    } catch (e) { return ""; }
  };
  window.TACAS = { nomes: Object.keys(NOMES), eliminatorias: eliminatorias, parseEv: parseEv, fasePT: fasePT };
  carregar();
})();
