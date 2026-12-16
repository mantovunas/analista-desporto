/* Radar do Golo – completa resultados em falta com o placar da ESPN.
   Os ficheiros de calendário (CSV) só são atualizados de tempos a tempos, por isso jogos já terminados
   (ontem, anteontem…) ficavam sem resultado. Aqui perguntamos à ESPN, dia a dia, e preenchemos
   os jogos que já deviam ter acabado: ligas principais, outras ligas com cobertura ESPN, taças e competições europeias. */
(function () {
  var SLUG_LIGA = {
    "Liga Portugal": "por.1", "Premier League": "eng.1", "Championship": "eng.2", "La Liga": "esp.1", "Serie A": "ita.1",
    "Bundesliga": "ger.1", "2. Bundesliga": "ger.2", "Ligue 1": "fra.1", "Eredivisie": "ned.1", "Liga Turca": "tur.1", "Liga Belga": "bel.1",
    "Taça de Portugal": "por.taca.portugal", "Taça de Inglaterra": "eng.fa", "Taça da Liga Inglesa": "eng.league_cup",
    "Taça de Espanha": "esp.copa_del_rey", "Taça de Itália": "ita.coppa_italia", "Taça da Alemanha": "ger.dfb_pokal", "Taça de França": "fra.coupe_de_france",
    "Liga dos Campeões": "uefa.champions", "Liga Europa": "uefa.europa", "Liga Conferência": "uefa.europa.conf"
  };
  var SLUG_COMP = { champions: "uefa.champions", europa: "uefa.europa", conference: "uefa.europa.conf" };
  /* procura na ESPN o jogo (id) de um jogo antigo, para a ficha mostrar estatísticas/onze depois de o jogo sair do placar de hoje */
  var ACHADOS = {};
  window.__acharEventoEspn = async function (g) {
    try {
      var slug = (g && g.slug) || SLUG_LIGA[g && g.liga]; if (!slug) return null;
      var t = Date.parse(g.inicio_utc || g.data_utc || g.data); if (isNaN(t)) return null;
      var ck = slug + "|" + g.casa + "|" + g.fora + "|" + new Date(t).toISOString().slice(0, 10);
      if (ACHADOS[ck] !== undefined) return ACHADOS[ck];
      var out = null;
      for (var d = -1; d <= 1 && !out; d++) {
        var dt = new Date(t + d * 864e5), ds = dt.getUTCFullYear() + ("0" + (dt.getUTCMonth() + 1)).slice(-2) + ("0" + dt.getUTCDate()).slice(-2);
        var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + slug + "/scoreboard?dates=" + ds + "&limit=300", {}, 9000);
        if (!r.ok) continue; var js = await r.json();
        (js.events || []).forEach(function (ev) {
          var c = (ev.competitions || [])[0]; if (!c || out) return;
          var H = (c.competitors || []).find(function (x) { return x.homeAway === "home"; }), A = (c.competitors || []).find(function (x) { return x.homeAway === "away"; });
          if (H && A && par(g.casa, (H.team || {}).displayName) && par(g.fora, (A.team || {}).displayName)) { out = { id: String(ev.id), slug: slug, casa: g.casa, fora: g.fora }; try { window.__penDeEvento && __penDeEvento(ev, g.casa, g.fora); } catch (e) { } }
        });
      }
      ACHADOS[ck] = out; return out;
    } catch (e) { return null; }
  };
  function par(a, b) { try { return sameTeam(a, b) || mesmo(a, b); } catch (e) { return false; } }
  function vazio(v) { return v == null || v === ""; }
  function semPlacar(j) { return vazio(j.golos_casa) || vazio(j.golos_fora); }
  function quando(j) { return new Date(j.inicio_utc || j.data_utc || j.data).getTime(); }
  function ymd(t) { return new Date(t).toISOString().slice(0, 10).replace(/-/g, ""); }

  var correndo = false;
  async function preencher() {
    if (correndo) return; correndo = true;
    try {
      var agora = Date.now(), tar = {}, linhas = [];
      function junta(slug, j) {
        var t = quando(j);
        if (!slug || isNaN(t) || t > agora - 2.2 * 3600e3 || t < agora - 10 * 864e5) return;
        if (!semPlacar(j) && (j.estado === "terminado" || j.estado === "resolvida")) return;
        if (!semPlacar(j) && j.estado !== "agendado" && j.estado !== "") return;
        // jogos depois da meia-noite UTC contam para o dia anterior na ESPN
        var dias = [ymd(t)]; if (new Date(t).getUTCHours() < 5) dias.push(ymd(t - 864e5));
        dias.forEach(function (d) { (tar[slug + "|" + d] = tar[slug + "|" + d] || []).push(j); });
      }
      [].concat(DATA.G || [], DATA.X || []).forEach(function (j) { junta(SLUG_LIGA[j.liga], j); });
      var comp = DATA.J && DATA.J.competicoes;
      if (comp) Object.keys(comp).forEach(function (k) { (comp[k].jogos || []).forEach(function (j) { junta(SLUG_COMP[k], j); }); });
      var chaves = Object.keys(tar).slice(0, 60), mudou = false, i = 0;
      async function trabalha() {
        while (i < chaves.length) {
          var ch = chaves[i++], p = ch.split("|");
          try {
            var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + p[0] + "/scoreboard?dates=" + p[1] + "&limit=300", {}, 10000);
            if (!r.ok) continue;
            var js = await r.json();
            (js.events || []).forEach(function (ev) {
              var c = (ev.competitions || [])[0]; if (!c || !c.status || !c.status.type || c.status.type.state !== "post") return;
              var H = (c.competitors || []).find(function (x) { return x.homeAway === "home"; }), A = (c.competitors || []).find(function (x) { return x.homeAway === "away"; });
              if (!H || !A || H.score == null || A.score == null) return;
              tar[ch].forEach(function (j) {
                if (par(j.casa, (H.team || {}).displayName) && par(j.fora, (A.team || {}).displayName)) {
                  if (semPlacar(j) || j.estado !== "terminado") { j.golos_casa = +H.score; j.golos_fora = +A.score; j.estado = "terminado"; mudou = true; }
                  try { window.__penDeEvento && __penDeEvento(ev, j.casa, j.fora); } catch (e) { }
                }
              });
            });
          } catch (e) { }
        }
      }
      await Promise.all([trabalha(), trabalha(), trabalha(), trabalha()]);
      if (mudou) { try { window.__JBRESET && window.__JBRESET(); } catch (e) { } try { _JB = null; } catch (e) { } try { draw(); } catch (e) { } }
    } finally { correndo = false; }
  }
  window.__preencherResultados = preencher;
  var n = 0, t = setInterval(function () {
    n++;
    if (typeof DATA !== "undefined" && DATA && DATA.G && typeof getJogosBase === "function") { clearInterval(t); setTimeout(preencher, 1500); setInterval(preencher, 8 * 60e3); }
    else if (n > 60) clearInterval(t);
  }, 500);
})();
