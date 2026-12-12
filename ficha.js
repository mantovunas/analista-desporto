/* ============================================================
   Radar do Golo - cartão de jogo (telemóvel) + FICHA DO JOGO
   Carregado depois do script principal do index.html.
   Substitui gameCard() e acrescenta openJogo() (onze, H2H, tabela, texto, forma).
   ============================================================ */
(function () {
  "use strict";
  var css = [
    ".game{cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".game .mrow{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px;margin:10px 0 12px}",
    ".game .tm{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;min-width:0}",
    ".game .tn{font-weight:800;font-size:15px;line-height:1.15;overflow-wrap:anywhere;font-family:var(--sans,inherit)}",
    ".game .mid{text-align:center;min-width:64px}.game .mid .t{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1}",
    ".game .mid .s{font-size:11px;margin-top:4px;color:var(--muted)}.game .mid.live .t{color:var(--bad)}",
    ".game .more{margin-top:10px;font-size:12px;font-weight:700;color:var(--accent)}",
    ".liga-h{margin:22px 0 8px!important;font-size:15px!important;font-weight:800!important;color:var(--ink)!important;letter-spacing:.02em;text-transform:uppercase;padding-bottom:6px;border-bottom:2px solid var(--ink)}",
    ".fj h2{margin:22px 0 8px}.fj .tabc{width:100%;border-collapse:collapse;font-size:13px}.fj .tabc td,.fj .tabc th{padding:6px 3px;text-align:center;border-bottom:1px solid var(--line)}",
    ".fj .tabc td.e,.fj .tabc th.e{text-align:left}.fj .tabc tr.sel{background:rgba(109,74,255,.14);font-weight:800}",
    ".fj .forma{display:flex;gap:5px}.fj .forma span{min-width:26px;text-align:center;padding:3px 0;border-radius:6px;color:#fff;font-weight:700;font-size:12px}",
    ".fj .head{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;text-align:center;margin:8px 0 4px}",
    ".fj .head .tn{font-weight:800;font-size:18px;line-height:1.1}.fj .head .big{font-size:34px;font-weight:800;font-variant-numeric:tabular-nums}",
    ".fj .txt{line-height:1.55;font-size:15px}.fj .h2h{display:flex;justify-content:space-around;text-align:center;margin:8px 0}.fj .h2h b{display:block;font-size:26px}",
    ".fj .pbar{display:flex;height:10px;border-radius:6px;overflow:hidden;margin:8px 0 4px}.fj .pbar i{display:block;height:100%}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var COR = { V: "#1f9d55", E: "#8a8f98", D: "#d64545" };

  /* estado do jogo a partir da ESPN (DATA.PL) ou do placar gravado */
  function estadoObj(r) {
    var ini = r.inicio_utc || r.data_utc || r.data, k = new Date(ini);
    if (isNaN(k.getTime())) return null;
    var dk = dayKey(k);
    var j = ((DATA.PL && DATA.PL.jogos) || []).find(function (x) { return dayKey(new Date(x.inicio_utc)) === dk && sameTeam(x.casa, r.casa) && sameTeam(x.fora, r.fora); });
    if (j && j.estado === "in") return { t: "in", placar: j.golos_casa + "–" + j.golos_fora, rel: j.ht ? "Intervalo" : (j.relogio || "Em jogo"), j: j };
    if (j && j.estado === "post") return { t: "post", placar: j.golos_casa + "–" + j.golos_fora, rel: "Terminado", j: j };
    if (temPlacar(r) || (r.estado === "resolvida" && r.golos_casa !== "" && r.golos_casa != null)) return { t: "post", placar: r.golos_casa + "–" + r.golos_fora, rel: "Terminado", j: j };
    return { t: "pre", placar: null, rel: "", j: j, k: k };
  }

  function attrs(r) {
    var ini = r.inicio_utc || r.data_utc || r.data;
    return ' data-fj="1" data-casa="' + esc(r.casa) + '" data-fora="' + esc(r.fora) + '" data-liga="' + esc(r.liga || "") + '" data-ini="' + esc(ini || "") + '"';
  }

  window.gameCard = function (r) {
    var f = fin(r); if (!f) return "";
    var raw = r.inicio_utc || r.data_utc, k = raw ? new Date(raw) : null;
    if (!k || isNaN(k.getTime())) return "";
    var e = estadoObj(r) || { t: "pre" };
    var conf = { alta: "🟢 confiança alta", "média": "🟡 confiança média", baixa: "🔴 confiança baixa" }[r.confianca] || "";
    var mid = e.t === "pre" ? '<div class="t">' + fmtHour(k) + "</div>"
      : '<div class="t">' + e.placar + '</div><div class="s">' + (e.t === "in" ? "● " : "") + esc(e.rel) + "</div>";
    return '<div class="card game"' + attrs(r) + ">" +
      '<div class="top"><span>' + (e.t === "in" ? '<span style="color:var(--bad);font-weight:700">● Em direto</span>' : e.t === "post" ? "Terminado" : "🕗 " + fmtHour(k)) + "</span><span>" + esc(r.liga || "") + "</span></div>" +
      '<div class="mrow"><div class="tm"><span class="team-icon">' + clubIconImg(r.casa, 36) + '</span><span class="tn">' + esc(short(r.casa)) + "</span></div>" +
      '<div class="mid ' + (e.t === "in" ? "live" : "") + '">' + (e.t === "pre" ? '<div class="s" style="margin:0 0 4px">vs</div>' : "") + mid + "</div>" +
      '<div class="tm"><span class="team-icon">' + clubIconImg(r.fora, 36) + '</span><span class="tn">' + esc(short(r.fora)) + "</span></div></div>" +
      '<div class="bar" role="img" aria-label="probabilidades casa, empate, fora"><i class="h" style="width:' + f[0] * 100 + '%"></i><i class="d" style="width:' + f[1] * 100 + '%"></i><i class="a" style="width:' + f[2] * 100 + '%"></i></div>' +
      '<div class="probs"><span>🏠 ' + pct(f[0]) + "</span><span>🤝 " + pct(f[1]) + "</span><span>✈️ " + pct(f[2]) + "</span></div>" +
      '<div class="chips">' + (conf ? '<span class="chip">' + conf + "</span>" : "") +
      (num(r.xg_casa) ? '<span class="chip">⚽ ' + num(r.xg_casa).toFixed(1) + "–" + num(r.xg_fora).toFixed(1) + "</span>" : "") + "</div>" +
      '<div class="more">Ver ficha do jogo ›</div></div>';
  };

  /* ---------- dados auxiliares ---------- */
  function jogosEquipa(team) {
    return getJogosBase().filter(function (j) { return temPlacar(j) && (sameTeam(j.casa, team) || sameTeam(j.fora, team)); })
      .sort(function (a, b) { return new Date(b.inicio_utc) - new Date(a.inicio_utc); });
  }
  function resDe(g, team) {
    var casa = sameTeam(g.casa, team), a = +g.golos_casa, b = +g.golos_fora, m = casa ? a : b, s = casa ? b : a;
    return { r: m > s ? "V" : m < s ? "D" : "E", casa: casa, m: m, s: s };
  }
  function formaHtml(team) {
    var L = jogosEquipa(team).slice(0, 5);
    if (!L.length) return '<div class="muted">Sem jogos recentes registados.</div>';
    var pts = 0;
    var chips = L.slice().reverse().map(function (g) { var x = resDe(g, team); pts += x.r === "V" ? 3 : x.r === "E" ? 1 : 0; return '<span title="' + esc(g.liga) + '" style="background:' + COR[x.r] + '">' + x.r + "</span>"; }).join("");
    return { html: '<div class="forma">' + chips + '</div><div class="tiny muted" style="margin-top:4px">' + pts + " pts em " + L.length + " jogos</div>", pts: pts, n: L.length };
  }
  function h2h(a, b) {
    return getJogosBase().filter(function (j) { return temPlacar(j) && ((sameTeam(j.casa, a) && sameTeam(j.fora, b)) || (sameTeam(j.casa, b) && sameTeam(j.fora, a))); })
      .sort(function (x, y) { return new Date(y.inicio_utc) - new Date(x.inicio_utc); });
  }
  function posNaTabela(tb, team) {
    if (!tb || !tb.L) return null;
    var i = tb.L.findIndex(function (e) { return sameTeam(e.nome, team); });
    return i < 0 ? null : { pos: i + 1, e: tb.L[i] };
  }
  function ord(n) { return n + ".º"; }

  function textoJogo(casa, fora, liga, k, g, f, r, tb, fc, ff, H) {
    var p = [];
    var dia = new Intl.DateTimeFormat("pt-PT", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(k);
    p.push(short(casa) + " recebe " + short(fora) + " para " + liga + (g && g.jornada && /^\d+$/.test(String(g.jornada)) ? " (jornada " + g.jornada + ")" : "") + ", " + dia + ", às " + fmtHour(k) + ".");
    var pc = posNaTabela(tb, casa), pf = posNaTabela(tb, fora);
    if (pc && pf) {
      p.push(short(casa) + " é " + ord(pc.pos) + " classificado com " + pc.e.p + " pontos; " + short(fora) + " é " + ord(pf.pos) + " com " + pf.e.p + "." +
        (Math.abs(pc.e.p - pf.e.p) <= 3 ? " Estão separados por muito pouco." : " Há " + Math.abs(pc.e.p - pf.e.p) + " pontos de diferença."));
    }
    if (fc && fc.n && ff && ff.n) {
      p.push("Nos últimos jogos, " + short(casa) + " somou " + fc.pts + " pontos em " + fc.n + " e " + short(fora) + " somou " + ff.pts + " em " + ff.n + ".");
    }
    if (f) {
      var i = f.indexOf(Math.max.apply(null, f)), fav = i === 0 ? short(casa) : i === 2 ? short(fora) : null;
      p.push("O modelo dá " + pct(f[0]) + " à vitória do " + short(casa) + ", " + pct(f[1]) + " ao empate e " + pct(f[2]) + " à vitória do " + short(fora) + (fav ? " — " + fav + " parte como favorito." : " — jogo muito equilibrado."));
      if (r && num(r.xg_casa) && num(r.xg_fora)) p.push("Esperam-se cerca de " + (num(r.xg_casa) + num(r.xg_fora)).toFixed(1).replace(".", ",") + " golos no total.");
    }
    if (H.length) {
      var v = 0, e = 0, d = 0; H.forEach(function (x) { var q = resDe(x, casa).r; if (q === "V") v++; else if (q === "E") e++; else d++; });
      p.push("Nos " + H.length + " confronto" + (H.length > 1 ? "s" : "") + " registados, " + short(casa) + " ganhou " + v + ", houve " + e + " empate" + (e === 1 ? "" : "s") + " e " + short(fora) + " ganhou " + d + ".");
    }
    return p.join(" ");
  }

  function tabelaHtml(tb, casa, fora) {
    if (!tb || !tb.L) return '<div class="muted">A classificação desta competição ainda não está completa.</div>';
    var rows = tb.L.map(function (e, i) {
      var sel = sameTeam(e.nome, casa) || sameTeam(e.nome, fora);
      return '<tr class="' + (sel ? "sel" : "") + '"><td>' + (i + 1) + '</td><td class="e"><span class="team-icon" style="vertical-align:middle">' + clubIconImg(e.nome, 18) + "</span> " + esc(short(e.nome)) + "</td><td>" + e.j + "</td><td>" + e.v + "</td><td>" + e.e + "</td><td>" + e.d + "</td><td>" + (e.gm - e.gs > 0 ? "+" : "") + (e.gm - e.gs) + "</td><td><b>" + e.p + "</b></td></tr>";
    }).join("");
    return '<table class="tabc"><tr><th>#</th><th class="e">Equipa</th><th>J</th><th>V</th><th>E</th><th>D</th><th>DG</th><th>Pts</th></tr>' + rows + "</table>";
  }

  /* ---------- a ficha ---------- */
  window.openJogo = async function (casa, fora, liga, iniISO) {
    closeFicha();
    var k = new Date(iniISO);
    var f0 = document.createElement("div"); f0.id = "ficha";
    f0.innerHTML = '<div class="fx fj"><button class="btn" id="fclose">← Voltar</button><div id="fjbody"><p class="muted">A carregar…</p></div></div>';
    document.body.appendChild(f0); document.body.style.overflow = "hidden";
    document.getElementById("fclose").onclick = closeFicha;

    var lg = ligaCanon(liga), g = getJogosBase().find(function (j) { return sameTeam(j.casa, casa) && sameTeam(j.fora, fora) && Math.abs(new Date(j.inicio_utc) - k) < 36 * 36e5; }) || { casa: casa, fora: fora, liga: lg, inicio_utc: iniISO };
    var pr = (DATA.P || []).find(function (r) { return sameTeam(r.casa, casa) && sameTeam(r.fora, fora) && Math.abs(new Date(r.inicio_utc) - k) < 36 * 36e5; }) || null;
    if (!pr) { try { var x = applyStatisticalPredictions([{ casa: casa, fora: fora, liga: lg, inicio_utc: iniISO }]); pr = x && x[0] || null; } catch (e) { } }
    var f = pr ? fin(pr) : null;
    var es = estadoObj(Object.assign({}, g, { casa: casa, fora: fora, inicio_utc: iniISO })) || { t: "pre" };
    var tb = null; try { tb = calcTabela(lg); } catch (e) { }
    var fc = formaHtml(casa), ff = formaHtml(fora), H = h2h(casa, fora);

    var h = '<div class="muted" style="margin-top:6px">' + esc(lg) + " · " + new Intl.DateTimeFormat("pt-PT", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(k) + "</div>" +
      '<div class="head"><div><span class="team-icon">' + clubIconImg(casa, 56) + '</span><div class="tn">' + esc(short(casa)) + "</div></div>" +
      '<div>' + (es.t === "pre" ? '<div class="big">' + fmtHour(k) + "</div>" : '<div class="big">' + es.placar + '</div><div class="tiny" style="color:' + (es.t === "in" ? "var(--bad)" : "var(--muted)") + '">' + (es.t === "in" ? "● " : "") + esc(es.rel) + "</div>") + "</div>" +
      '<div><span class="team-icon">' + clubIconImg(fora, 56) + '</span><div class="tn">' + esc(short(fora)) + "</div></div></div>";

    h += '<h2>Resumo</h2><div class="card txt">' + esc(textoJogo(casa, fora, lg, k, g, f, pr, tb, fc, ff, H)) + "</div>";
    if (es.j && es.j.id && (es.t === "in" || es.t === "post")) h += '<button class="btn" id="fjStats" style="width:100%;margin-top:10px">Estatísticas e lances ›</button>';

    if (f) {
      h += '<h2>Probabilidades</h2><div class="card"><div class="pbar"><i style="width:' + f[0] * 100 + '%;background:#2b6cff"></i><i style="width:' + f[1] * 100 + '%;background:#9aa0a6"></i><i style="width:' + f[2] * 100 + '%;background:#ff7a2b"></i></div>' +
        '<div class="row" style="display:flex;justify-content:space-between;font-weight:700"><span>' + esc(short(casa)) + " " + pct(f[0]) + "</span><span>Empate " + pct(f[1]) + "</span><span>" + esc(short(fora)) + " " + pct(f[2]) + "</span></div>" +
        '<div class="chips" style="margin-top:8px">' + (pr && num(pr.xg_casa) ? '<span class="chip">⚽ xG ' + num(pr.xg_casa).toFixed(1).replace(".", ",") + "–" + num(pr.xg_fora).toFixed(1).replace(".", ",") + "</span>" : "") +
        (pr && num(pr.pO25) !== null ? '<span class="chip">+2,5 golos ' + pct(num(pr.pO25)) + "</span>" : "") + (pr && num(pr.pBTTS) !== null ? '<span class="chip">Ambas marcam ' + pct(num(pr.pBTTS)) + "</span>" : "") + "</div></div>";
    }

    h += '<h2>Forma recente</h2><div class="card">' +
      [[casa, fc], [fora, ff]].map(function (t) { return '<div style="display:flex;align-items:center;gap:10px;padding:6px 0"><span class="team-icon">' + clubIconImg(t[0], 24) + '</span><b style="flex:1;min-width:0">' + esc(short(t[0])) + '</b><div>' + (t[1].html || t[1]) + "</div></div>"; }).join("") + "</div>";

    h += "<h2>Frente a frente</h2>";
    if (H.length) {
      var v = 0, e = 0, d = 0; H.forEach(function (x) { var q = resDe(x, casa).r; if (q === "V") v++; else if (q === "E") e++; else d++; });
      h += '<div class="card"><div class="h2h"><div><b>' + v + "</b><span class=\"muted\">" + esc(short(casa)) + '</span></div><div><b>' + e + '</b><span class="muted">Empates</span></div><div><b>' + d + "</b><span class=\"muted\">" + esc(short(fora)) + "</span></div></div>" +
        H.slice(0, 5).map(function (x) { return '<div class="res"><div class="m"><b>' + esc(short(x.casa)) + "</b> " + x.golos_casa + "–" + x.golos_fora + " <b>" + esc(short(x.fora)) + '</b><div class="muted">' + esc(x.liga) + " · " + new Date(x.inicio_utc).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }) + "</div></div></div>"; }).join("") + "</div>";
    } else h += '<div class="card muted">Sem confrontos diretos registados nos dados desta época.</div>';

    h += "<h2>Classificação · " + esc(lg) + '</h2><div class="card" style="overflow-x:auto">' + tabelaHtml(tb, casa, fora) + "</div>";
    h += '<h2>Onze inicial</h2><div id="fjOnze" class="card muted">A procurar onze…</div>';
    h += '<div class="muted" style="margin:12px 0 28px;font-size:12px">Textos e previsões gerados automaticamente a partir dos dados do site. Onzes: ESPN (não oficial).</div>';
    var body = document.getElementById("fjbody"); if (!body) return; body.innerHTML = h;
    var sb = document.getElementById("fjStats"); if (sb) sb.onclick = function () { openFicha(es.j.slug, es.j.id); };

    // onze inicial (ESPN): só existe perto da hora do jogo
    try {
      var ev = es.j;
      if (!ev) ev = ((DATA.PL && DATA.PL.jogos) || []).find(function (x) { return sameTeam(x.casa, casa) && sameTeam(x.fora, fora); });
      var box = document.getElementById("fjOnze"); if (!box) return;
      if (!ev || !ev.id) { box.innerHTML = "O onze é divulgado cerca de 1 hora antes do jogo. Volta nessa altura."; return; }
      var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + ev.slug + "/summary?event=" + ev.id, {}, 10000);
      if (!r.ok) throw new Error(r.status);
      var js = await r.json(), R = js.rosters || [];
      var rh = R.find(function (x) { return x.homeAway === "home"; }), ra = R.find(function (x) { return x.homeAway === "away"; });
      var px = await pitchHtml(rh, ra, short(casa), short(fora));
      if (!document.getElementById("fjOnze")) return;
      box.classList.remove("muted");
      box.innerHTML = px ? px + suplentes(rh, ra, short(casa), short(fora)) : '<span class="muted">O onze ainda não foi divulgado. Costuma sair cerca de 1 hora antes do jogo.</span>';
      if (px) box.style.padding = "8px 0 30px";
    } catch (e) {
      var b2 = document.getElementById("fjOnze"); if (b2) b2.innerHTML = "Não foi possível obter o onze agora.";
    }
  };


  /* ============================================================
     AO VIVO: todos os jogos de hoje; passam a "ao vivo" quando começam
     ============================================================ */
  [["por.2", "Liga Portugal 2"], ["ger.2", "2. Bundesliga"], ["tur.1", "Liga Turca"], ["bel.1", "Liga Belga"], ["sco.1", "Liga Escocesa"], ["usa.1", "MLS"], ["arg.1", "Liga Argentina"]]
    .forEach(function (x) { if (!ESPN.some(function (e) { return e[0] === x[0]; })) ESPN.push(x); });

  function jogosHoje() {
    var hoje = dayKey(new Date()), out = [];
    var base = getJogosBase().filter(function (j) { return dayKey(new Date(j.inicio_utc)) === hoje && !["adiado", "cancelado"].includes(j.estado || ""); });
    var espn = ((DATA.PL && DATA.PL.jogos) || []).filter(function (x) { return dayKey(new Date(x.inicio_utc)) === hoje; });
    base.forEach(function (j) {
      var e = espn.find(function (x) { return sameTeam(x.casa, j.casa) && sameTeam(x.fora, j.fora); });
      out.push({ liga: ligaCanon(j.liga), casa: j.casa, fora: j.fora, inicio_utc: j.inicio_utc, e: e || null, base: j });
    });
    espn.forEach(function (x) {
      if (!out.some(function (o) { return o.e === x || (sameTeam(o.casa, x.casa) && sameTeam(o.fora, x.fora)); }))
        out.push({ liga: ligaCanon(x.liga), casa: x.casa, fora: x.fora, inicio_utc: x.inicio_utc, e: x, base: null });
    });
    return out.sort(function (a, b) { return new Date(a.inicio_utc) - new Date(b.inicio_utc); });
  }
  function estadoDe(o) {
    if (o.e && o.e.estado === "in") return { t: "in", placar: o.e.golos_casa + "–" + o.e.golos_fora, rel: o.e.ht ? "Intervalo" : (o.e.relogio || "Em jogo") };
    if (o.e && o.e.estado === "post") return { t: "post", placar: o.e.golos_casa + "–" + o.e.golos_fora, rel: "Terminado" };
    if (o.base && temPlacar(o.base)) return { t: "post", placar: o.base.golos_casa + "–" + o.base.golos_fora, rel: "Terminado" };
    return { t: "pre", rel: fmtHour(new Date(o.inicio_utc)) };
  }
  function linhaViva(o, st) {
    var t = st.t, ev = o.e && o.e.id ? ' data-ev="' + esc(o.e.id) + '" data-slug="' + esc(o.e.slug) + '"' : "";
    var a = ev || attrs({ casa: o.casa, fora: o.fora, liga: o.liga, inicio_utc: o.inicio_utc });
    var mid = t === "pre" ? '<div class="t">' + st.rel + "</div>" : '<div class="t">' + st.placar + '</div><div class="s">' + (t === "in" ? "● " : "") + esc(st.rel) + "</div>";
    return '<div class="card game lv"' + a + ' style="padding:10px 12px;margin-bottom:8px"><div class="mrow" style="margin:0"><div class="tm"><span class="team-icon">' + clubIconImg(o.casa, 28) + '</span><span class="tn" style="font-size:14px">' + esc(short(o.casa)) + "</span></div>" +
      '<div class="mid ' + (t === "in" ? "live" : "") + '">' + mid + '</div><div class="tm"><span class="team-icon">' + clubIconImg(o.fora, 28) + '</span><span class="tn" style="font-size:14px">' + esc(short(o.fora)) + "</span></div></div>" +
      (o.e && o.e.id ? '<div style="text-align:right;margin-top:2px">' + starBtn(o.e.id, o.e.slug, o.casa, o.fora) + "</div>" : "") + "</div>";
  }
  function grupo(titulo, lista, cor) {
    if (!lista.length) return "";
    var por = {}; lista.forEach(function (x) { (por[x.o.liga] = por[x.o.liga] || []).push(x); });
    return '<h2' + (cor ? ' style="color:' + cor + '"' : "") + ">" + titulo + " (" + lista.length + ")</h2>" +
      Object.keys(por).sort(ligaCmp).map(function (l) { return '<h3 class="liga-h">' + esc(l) + "</h3>" + por[l].map(function (x) { return linhaViva(x.o, x.s); }).join(""); }).join("");
  }
  window.renderAoVivo = function (L) {
    var nt = ""; try { nt = renderNotif(); } catch (e) { }
    var J = jogosHoje().map(function (o) { return { o: o, s: estadoDe(o) }; });
    var vivos = J.filter(function (x) { return x.s.t === "in"; }), prox = J.filter(function (x) { return x.s.t === "pre"; }), fim = J.filter(function (x) { return x.s.t === "post"; });
    var h = '<div class="lead" style="padding-bottom:6px"><div class="k">' + (vivos.length ? '<span style="color:var(--bad)">● Agora a decorrer</span>' : "Jogos de hoje") + '</div><div class="big"><span class="n" style="font-size:clamp(90px,28vw,150px)">' + (vivos.length || J.length) + '</span></div><div class="cap">' +
      (vivos.length ? (vivos.length === 1 ? "jogo em direto" : "jogos em direto") + " · " + J.length + " hoje" : (J.length === 1 ? "jogo hoje" : "jogos hoje")) + "</div></div>";
    if (!J.length) h += empty("Sem jogos para hoje.");
    h += grupo("● A decorrer agora", vivos, "var(--bad)") + grupo("Por começar", prox) + grupo("Terminados hoje", fim);
    h += '<div class="muted" style="margin:6px 0 14px">Todos os jogos de hoje. Passam a ao vivo sozinhos quando começam e atualizam de 8 em 8 segundos. Toca num jogo para ver a ficha. Fonte: ESPN (não oficial).</div>';
    return nt + h;
  };

  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("button")) return;
    var c = e.target.closest && e.target.closest("[data-fj]");
    if (!c || e.target.closest("[data-ev]")) return;
    openJogo(c.dataset.casa, c.dataset.fora, c.dataset.liga, c.dataset.ini);
  });
})();
