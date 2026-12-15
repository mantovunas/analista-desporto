/* Radar do Golo · Liga Portugal 2 e Liga 3 "quase ao vivo".
   A ESPN não cobre estas ligas. Em vez de esperar pelo ficheiro que se atualiza de hora a hora,
   o site pergunta diretamente à TheSportsDB (chave pública gratuita) de minuto a minuto,
   só enquanto há jogos destas ligas a decorrer ou prestes a começar (poupa pedidos).
   - mostra os jogos em "Ao vivo" (minuto ESTIMADO pela hora de início, porque a fonte grátis não dá o minuto)
   - quando o jogo acaba, o resultado entra logo nas listas (Hoje, Ligas, Época). */
(function () {
  var LIGAS = [["Liga Portugal 2", 4662], ["Liga 3", 5216]];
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
            var row = procurar(nome, ev);
            if (fim && tem) {
              if (row && (row.estado !== "terminado" || +row.golos_casa !== gc || +row.golos_fora !== gf)) { row.estado = "terminado"; row.golos_casa = gc; row.golos_fora = gf; mudou = true; }
              return;
            }
            var decorre = ts && Date.now() >= +ts && Date.now() < +ts + 3 * 3600e3 && !/postp|cancel|abandon|not started|^ns$/.test(st) && (tem || /1h|2h|ht|live|in play|half/.test(st));
            if (decorre) {
              var ht = /ht|half/.test(st) || minutoEstimado(+ts) === "Intervalo";
              vivos.push({ liga: nome, casa: ev.strHomeTeam, fora: ev.strAwayTeam, golos_casa: tem ? gc : 0, golos_fora: tem ? gf : 0,
                id: undefined, slug: SLUG, estado: "in", ht: ht, relogio: minutoEstimado(+ts) || "Em jogo", inicio_utc: ts.toISOString() });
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
  window.__liga23 = { ciclo: ciclo };
  setTimeout(arranca, 4000);
})();
