/* Radar do Golo · Liga Portugal 2, Liga 3 e taças portuguesas "quase ao vivo" (+ estatísticas da TheSportsDB quando existirem).
   A ESPN não cobre estas ligas. Em vez de esperar pelo ficheiro que se atualiza de hora a hora,
   o site pergunta diretamente à TheSportsDB (chave pública gratuita) de minuto a minuto,
   só enquanto há jogos destas ligas a decorrer ou prestes a começar (poupa pedidos).
   - mostra os jogos em "Ao vivo" (minuto ESTIMADO pela hora de início, porque a fonte grátis não dá o minuto)
   - quando o jogo acaba, o resultado entra logo nas listas (Hoje, Ligas, Época). */
(function () {
  var LIGAS = [["Liga Portugal 2", 4662], ["Liga 3", 5216], ["Taça de Portugal", 4510], ["Taça da Liga", 4509]];
  var NOMES = LIGAS.map(function (l) { return l[0]; });
  var ult = 0, ocupado = false, SLUG = "tsdb-liga23";

  function inicio(r) { return new Date(r.inicio_utc || r.data_utc || r.data); }
  function dia(d) { return d.toISOString().slice(0, 10); }
  function janelaAtiva() {
    try {
      var agora = Date.now();
      return getJogosBase().some(function (j) {
        if (NOMES.indexOf(j.liga) < 0) return false;
        var t = +new Date(j.inicio_utc);
        return agora > t - 15 * 60e3 && agora < t + 3 * 3600e3;
      });
    } catch (e) { return false; }
  }
  function minutoEstimado(t) {
    var m = Math.floor((Date.now() - t) / 60e3);
    if (m < 0) return "";
    if (m <= 46) return "≈" + Math.max(1, m) + "'";
    if (m <= 62) return "Intervalo";
    return "≈" + Math.min(m - 15, 95) + "'";
  }
  function procurar(nome, ev) {
    var rows = [].concat(DATA.X || []);
    var d = ev.dateEvent;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.liga !== nome) continue;
      if (String(r.data_utc || r.data || "").slice(0, 10) !== d && Math.abs(inicio(r) - new Date(ev.strTimestamp + "Z")) > 20 * 3600e3) continue;
      if (mesmo(r.casa, ev.strHomeTeam) && mesmo(r.fora, ev.strAwayTeam)) return r;
    }
    return null;
  }

  async function ciclo() {
    if (ocupado) return; ocupado = true; ult = Date.now();
    try {
      var vivos = [], mudou = false, hoje = new Date(), ontem = new Date(Date.now() - 864e5);
      var dias = [dia(hoje)]; if (hoje.getUTCHours() < 4) dias.push(dia(ontem));
      for (var li = 0; li < LIGAS.length; li++) {
        var nome = LIGAS[li][0], id = LIGAS[li][1];
        for (var di = 0; di < dias.length; di++) {
          var r;
          try { r = await fetchWithTimeout("https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=" + dias[di] + "&l=" + id, {}, 9000); } catch (e) { continue; }
          if (!r.ok) continue;
          var j = await r.json();
          (j.events || []).forEach(function (ev) {
            if (!ev.strHomeTeam || !ev.strAwayTeam) return;
            var ts = ev.strTimestamp ? new Date(ev.strTimestamp + (/Z|[+-]\d\d:?\d\d$/.test(ev.strTimestamp) ? "" : "Z")) : null;
            var st = String(ev.strStatus || "").toLowerCase();
            var fim = /finished|^ft$|aet|pen/.test(st);
            var gc = parseInt(ev.intHomeScore, 10), gf = parseInt(ev.intAwayScore, 10), tem = !isNaN(gc) && !isNaN(gf);
            var row = procurar(nome, ev); if (row && ev.idEvent) row.tsid = ev.idEvent;
            if (fim && tem) {
              if (ts && /pen|aet/.test(st)) { try { window.__regPen && window.__regPen(ev.strHomeTeam, ev.strAwayTeam, ts.getTime(), { tipo: /pen/.test(st) ? "pen" : "aet" }); mudou = true; } catch (e) { } }
              if (row && (row.estado !== "terminado" || +row.golos_casa !== gc || +row.golos_fora !== gf)) { row.estado = "terminado"; row.golos_casa = gc; row.golos_fora = gf; mudou = true; }
              return;
            }
            var decorre = ts && Date.now() >= +ts && Date.now() < +ts + 3 * 3600e3 && !/postp|cancel|abandon|not started|^ns$/.test(st) && (tem || /1h|2h|ht|live|in play|half/.test(st));
            var espnJa = Object.keys(ESPN_CACHE).some(function (k) { return k !== SLUG && (ESPN_CACHE[k] || []).some(function (g) { return g.estado === "in" && mesmo(g.casa, ev.strHomeTeam) && mesmo(g.fora, ev.strAwayTeam); }); });
            if (decorre && !espnJa) {
              var ht = /ht|half/.test(st) || minutoEstimado(+ts) === "Intervalo";
              vivos.push({ liga: nome, casa: ev.strHomeTeam, fora: ev.strAwayTeam, golos_casa: tem ? gc : 0, golos_fora: tem ? gf : 0,
                id: undefined, tsid: ev.idEvent, slug: SLUG, estado: "in", ht: ht, relogio: minutoEstimado(+ts) || "Em jogo", inicio_utc: ts.toISOString() });
              if (row && tem && (row.golos_casa !== gc || row.golos_fora !== gf)) { row.golos_casa = gc; row.golos_fora = gf; row.estado = "ao vivo"; mudou = true; }
            }
          });
        }
      }
      ESPN_CACHE[SLUG] = vivos;
      if (vivos.length) { ESPN_LIVE.add(SLUG); } else { ESPN_LIVE.delete(SLUG); }
      if (mudou) { window.__JBRESET && window.__JBRESET(); window.draw && window.draw(); }
      else if (vivos.length && window.loadPlacarAgora) window.loadPlacarAgora();
    } catch (e) { console.warn("liga23:", e); }
    ocupado = false;
  }

  function tick() {
    var ativa = janelaAtiva();
    if (ativa && Date.now() - ult >= 60e3) ciclo();
    else if (!ativa && Date.now() - ult >= 15 * 60e3 && document.visibilityState === "visible") { if (ESPN_CACHE[SLUG] && ESPN_CACHE[SLUG].length) ESPN_CACHE[SLUG] = []; }
  }
  function arranca() {
    if (typeof DATA === "undefined" || !DATA || !DATA.X) { setTimeout(arranca, 1500); return; }
    setInterval(tick, 20e3); tick();
  }

  /* ---------- estatísticas / lances / onze da TheSportsDB (ficha do jogo) ---------- */
  var NOMEST = { "shots on goal": "Remates à baliza", "shots off goal": "Remates ao lado", "total shots": "Remates", "blocked shots": "Remates bloqueados", "ball possession": "Posse de bola", "corner kicks": "Cantos", "fouls": "Faltas", "yellow cards": "Amarelos", "red cards": "Vermelhos", "offsides": "Foras de jogo", "goalkeeper saves": "Defesas", "total passes": "Passes", "passes accurate": "Passes certos", "passes %": "Passes certos %" };
  var TS = "https://www.thesportsdb.com/api/v1/json/123/";
  async function tsGet(p) { try { var r = await fetchWithTimeout(TS + p, {}, 9000); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }
  window.__tsdbFicha = async function (id, casa, fora) {
    var out = { live: "", onze: "" };
    var res = await Promise.all([tsGet("lookupeventstats.php?id=" + id), tsGet("lookuptimeline.php?id=" + id), tsGet("lookuplineup.php?id=" + id)]);
    var st = (res[0] && res[0].eventstats) || [], tl = (res[1] && res[1].timeline) || [], lu = (res[2] && res[2].lineup) || [];
    if (tl.length) {
      tl = tl.filter(function (e) { return /goal|card|pen|subst/i.test((e.strTimeline || "") + (e.strTimelineDetail || "")); }).sort(function (a, b) { return (parseInt(a.intTime, 10) || 0) - (parseInt(b.intTime, 10) || 0); });
      var ic = function (e) { var t = ((e.strTimeline || "") + " " + (e.strTimelineDetail || "")).toLowerCase(); return /red/.test(t) ? "🟥" : /yellow/.test(t) ? "🟨" : /goal|pen/.test(t) ? "⚽" : /subst/.test(t) ? "🔁" : "•"; };
      out.live += '<h2>Lances</h2><div class="card">' + tl.map(function (e) {
        var lado = String(e.strHome || "").toLowerCase() === "yes" ? casa : fora;
        return '<div class="fev"><b>' + esc((e.intTime || "") + (e.intTime ? "'" : "")) + "</b><span>" + ic(e) + " " + esc(e.strPlayer || "") + ' <span class="muted">(' + esc(short(lado)) + ")</span></span></div>";
      }).join("") + "</div>";
    }
    if (st.length) {
      out.live += '<h2>Estatísticas</h2><div class="card">' + st.map(function (x) {
        var nome = NOMEST[String(x.strStat || "").toLowerCase()] || x.strStat, va = x.intHome, vb = x.intAway, na = parseFloat(va) || 0, nb = parseFloat(vb) || 0, tot = na + nb, pc = tot > 0 ? na / tot * 100 : 50;
        return '<div class="fst"><div class="r"><span>' + esc(va) + "</span><span>" + esc(nome) + "</span><span>" + esc(vb) + '</span></div><div class="b"><i style="width:' + pc.toFixed(0) + '%;background:#2b6cff"></i><i style="width:' + (100 - pc).toFixed(0) + '%;background:#ff7a2b"></i></div></div>';
      }).join("") + '<div class="muted" style="margin-top:8px;font-size:12px">Azul: ' + esc(short(casa)) + " · Laranja: " + esc(short(fora)) + ". Fonte: TheSportsDB, pode ter atraso.</div></div>";
    }
    if (lu.length) {
      var col = function (h) { return lu.filter(function (p) { return (String(p.strHome || "").toLowerCase() === "yes") === h && String(p.strSubstitute || "").toLowerCase() !== "yes"; }).map(function (p) { return "<div>" + esc((p.intSquadNumber ? p.intSquadNumber + " · " : "") + (p.strPlayer || "")) + "</div>"; }).join(""); };
      var A = col(true), B = col(false);
      if (A || B) out.onze = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:13px;padding:6px 0"><div><b>' + esc(short(casa)) + "</b>" + A + "</div><div><b>" + esc(short(fora)) + "</b>" + B + "</div></div>";
    }
    return out;
  };
  /* procura o jogo na TheSportsDB (para onze/estatísticas quando a ESPN não tem) */
  var TSCUP = { "Taça de Portugal": 4510, "Taça da Liga": 4509, "Taça de Inglaterra": 4482, "Taça da Liga Inglesa": 4570, "Taça de Espanha": 4483 };
  var ACH = {};
  window.__tsdbAchar = async function (g) {
    try {
      var id = TSCUP[g && g.liga]; if (!id) return null;
      var t = Date.parse(g.inicio_utc || g.data_utc || g.data); if (isNaN(t)) return null;
      var dia = new Date(t).toISOString().slice(0, 10), ck = id + "|" + g.casa + "|" + g.fora + "|" + dia;
      if (ACH[ck]) return ACH[ck];
      var j = await tsGet("eventsday.php?d=" + dia + "&l=" + id), r = null;
      var par = function (a, b) { try { return sameTeam(a, b) || mesmo(a, b); } catch (e) { return false; } };
      ((j && j.events) || []).forEach(function (ev) { if (!r && par(ev.strHomeTeam, g.casa) && par(ev.strAwayTeam, g.fora)) r = String(ev.idEvent); });
      if (r) ACH[ck] = r; return r;
    } catch (e) { return null; }
  };
  window.__liga23 = { ciclo: ciclo };
  setTimeout(arranca, 4000);
})();
