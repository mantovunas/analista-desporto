/* ============================================================
   Radar do Golo - cartão de jogo (telemóvel) + FICHA DO JOGO
   Carregado depois do script principal do index.html.
   Substitui gameCard() e acrescenta openJogo() (onze, H2H, tabela, texto, forma).
   ============================================================ */
(function () {
  "use strict";
  function par(a, b) { return sameTeam(a, b) || mesmo(a, b); }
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
    ".fj .pbar{display:flex;height:10px;border-radius:6px;overflow:hidden;margin:8px 0 4px}.fj .pbar i{display:block;height:100%}",
    ".game .probs{display:grid!important;grid-template-columns:repeat(3,1fr);text-align:center;gap:4px;margin-top:6px}.game .probs span{display:block;text-align:center}",
    ".game .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:8px}.game .more{text-align:center}.game .top .star{font-size:22px;padding:0 2px 0 6px;margin:-4px -2px -4px 0}",
    ".fj .prow{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;gap:4px;font-weight:700;margin-top:4px}.fj .prow span{display:block}",
    ".fth{display:flex;align-items:center;gap:8px;margin:14px 0 4px;font-weight:800}.fth small{margin-left:auto;font-weight:700;color:var(--muted)}",
    ".fpt{position:relative;width:100%;max-width:440px;aspect-ratio:4/5;margin:6px auto 4px;border-radius:12px;overflow:hidden;border:2px solid rgba(255,255,255,.55);background:repeating-linear-gradient(0deg,#2f8f55 0,#2f8f55 12.5%,#2a8250 12.5%,#2a8250 25%)}",
    ".fpt:before{content:'';position:absolute;left:50%;bottom:0;width:46%;height:17%;border:2px solid rgba(255,255,255,.55);border-bottom:0;transform:translateX(-50%)}",
    ".fpt:after{content:'';position:absolute;left:50%;top:-18%;width:30%;aspect-ratio:1;border:2px solid rgba(255,255,255,.55);border-radius:50%;transform:translateX(-50%)}",
    ".fpp{position:absolute;transform:translate(-50%,-50%);width:22%;display:flex;flex-direction:column;align-items:center;text-align:center}",
    ".fpp .c{position:relative;width:34px;height:34px;border-radius:50%;background:#16202b;color:#fff;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}",
    ".fpp.a .c{background:#d9531e}.fpp .c img{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover;background:#ddd}",
    ".fpp .n{margin-top:3px;max-width:100%;font-size:11px;font-weight:800;color:#fff;background:rgba(0,0,0,.45);padding:1px 6px;border-radius:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".fpp .bd{position:absolute;top:-7px;right:-12px;font-size:12px;line-height:1;white-space:nowrap}.fpp .bo{position:absolute;bottom:-5px;left:-14px;font-size:9px;font-weight:800;color:#fff;background:#d64545;border-radius:6px;padding:0 3px}",
    ".fsub{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;font-size:13px}.fsub div{padding:3px 0;border-bottom:1px solid var(--line)}",
    ".fst{padding:9px 0;border-bottom:1px solid var(--line)}.fst .r{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;font-weight:800;gap:6px}.fst .r span:nth-child(2){font-weight:600;color:var(--muted);font-size:13px;text-align:center}.fst .r span:last-child{text-align:right}",
    ".fst .b{display:flex;height:6px;border-radius:4px;overflow:hidden;margin-top:5px;background:var(--line)}.fst .b i{display:block;height:100%}",
    ".fev{display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px;align-items:baseline}.fev b{min-width:34px}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var COR = { V: "#1f9d55", E: "#8a8f98", D: "#d64545" };

  /* estado do jogo a partir da ESPN (DATA.PL) ou do placar gravado */
  function estadoObj(r) {
    var ini = r.inicio_utc || r.data_utc || r.data, k = new Date(ini);
    if (isNaN(k.getTime())) return null;
    var dk = dayKey(k);
    var j = ((DATA.PL && DATA.PL.jogos) || []).find(function (x) { return dayKey(new Date(x.inicio_utc)) === dk && par(x.casa, r.casa) && par(x.fora, r.fora); });
    if (j && j.estado === "in") return { t: "in", placar: j.golos_casa + "–" + j.golos_fora, rel: j.ht ? "Intervalo" : (j.relogio || "Em jogo"), j: j };
    if (j && j.estado === "post") return { t: "post", placar: j.golos_casa + "–" + j.golos_fora + (window.PST ? PST(j) : ""), rel: "Terminado", j: j };
    if (temPlacar(r) || (r.estado === "resolvida" && r.golos_casa !== "" && r.golos_casa != null)) return { t: "post", placar: r.golos_casa + "–" + r.golos_fora + (window.PST ? PST(r) : ""), rel: "Terminado", j: j };
    return { t: "pre", placar: null, rel: "", j: j, k: k };
  }

  function attrs(r) {
    var ini = r.inicio_utc || r.data_utc || r.data;
    return ' data-fj="1" data-casa="' + esc(r.casa) + '" data-fora="' + esc(r.fora) + '" data-liga="' + esc(r.liga || "") + '" data-ini="' + esc(ini || "") + '"';
  }

  window.gameCard = function (r) {
    var f = fin(r);
    var raw = r.inicio_utc || r.data_utc || r.data, k = raw ? new Date(raw) : null;
    if (!k || isNaN(k.getTime())) return "";
    var e = estadoObj(r) || { t: "pre" };
    var conf = { alta: "🟢 confiança alta", "média": "🟡 confiança média", baixa: "🔴 confiança baixa" }[r.confianca] || "";
    var mid = e.t === "pre" ? '<div class="t">' + fmtHour(k) + "</div>"
      : '<div class="t">' + e.placar + '</div><div class="s">' + (e.t === "in" ? "● " : "") + esc(e.rel) + "</div>";
    return '<div class="card game"' + attrs(r) + ">" +
      '<div class="top"><span>' + (e.t === "in" ? '<span style="color:var(--bad);font-weight:700">● Em direto</span>' : e.t === "post" ? "Terminado" : "🕗 " + fmtHour(k)) + "</span><span style=\"display:flex;align-items:center;gap:4px\">" + esc(r.liga || "") + (e.j && e.j.id ? starBtn(e.j.id, e.j.slug, r.casa, r.fora) : "") + "</span></div>" +
      '<div class="mrow"><div class="tm"><span class="team-icon">' + clubIconImg(r.casa, 36) + '</span><span class="tn">' + esc(short(r.casa)) + "</span></div>" +
      '<div class="mid ' + (e.t === "in" ? "live" : "") + '">' + (e.t === "pre" ? '<div class="s" style="margin:0 0 4px">vs</div>' : "") + mid + "</div>" +
      '<div class="tm"><span class="team-icon">' + clubIconImg(r.fora, 36) + '</span><span class="tn">' + esc(short(r.fora)) + "</span></div></div>" +
      (f ? (      '<div class="bar" role="img" aria-label="probabilidades casa, empate, fora"><i class="h" style="width:' + f[0] * 100 + '%"></i><i class="d" style="width:' + f[1] * 100 + '%"></i><i class="a" style="width:' + f[2] * 100 + '%"></i></div>' +
      '<div class="probs"><span>🏠 ' + pct(f[0]) + "</span><span>🤝 " + pct(f[1]) + "</span><span>✈️ " + pct(f[2]) + "</span></div>" ) : '') +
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

    var lg = ligaCanon(liga), g = getJogosBase().find(function (j) { return par(j.casa, casa) && par(j.fora, fora) && Math.abs(new Date(j.inicio_utc) - k) < 36 * 36e5; }) || { casa: casa, fora: fora, liga: lg, inicio_utc: iniISO };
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

    if (es.t !== "pre") h += '<div id="fjLive"></div>';
    h += '<h2>Resumo</h2><div class="card txt">' + esc(textoJogo(casa, fora, lg, k, g, f, pr, tb, fc, ff, H)) + "</div>";

    if (f) {
      h += '<h2>Probabilidades</h2><div class="card"><div class="pbar"><i style="width:' + f[0] * 100 + '%;background:#2b6cff"></i><i style="width:' + f[1] * 100 + '%;background:#9aa0a6"></i><i style="width:' + f[2] * 100 + '%;background:#ff7a2b"></i></div>' +
        '<div class="prow"><span>' + esc(short(casa)) + " " + pct(f[0]) + "</span><span>Empate " + pct(f[1]) + "</span><span>" + esc(short(fora)) + " " + pct(f[2]) + "</span></div>" +
        '<div class="chips" style="margin-top:8px">' + (pr && num(pr.xg_casa) ? '<span class="chip">⚽ xG ' + num(pr.xg_casa).toFixed(1).replace(".", ",") + "–" + num(pr.xg_fora).toFixed(1).replace(".", ",") + "</span>" : "") +
        (pr && num(pr.pO25) !== null ? '<span class="chip">+2,5 golos ' + pct(num(pr.pO25)) + "</span>" : "") + (pr && num(pr.pBTTS) !== null ? '<span class="chip">Ambas marcam ' + pct(num(pr.pBTTS)) + "</span>" : "") + "</div></div>";
    }

    h += '<h2>Forma recente</h2><div class="card">' +
      [[casa, fc], [fora, ff]].map(function (t) { return '<div style="display:flex;align-items:center;gap:10px;padding:6px 0"><span class="team-icon">' + clubIconImg(t[0], 24) + '</span><b style="flex:1;min-width:0">' + esc(short(t[0])) + '</b><div>' + (t[1].html || t[1]) + "</div></div>"; }).join("") + "</div>";

    h += "<h2>Frente a frente</h2>";
    if (H.length) {
      var v = 0, e = 0, d = 0; H.forEach(function (x) { var q = resDe(x, casa).r; if (q === "V") v++; else if (q === "E") e++; else d++; });
      h += '<div class="card"><div class="h2h"><div><b>' + v + "</b><span class=\"muted\">" + esc(short(casa)) + '</span></div><div><b>' + e + '</b><span class="muted">Empates</span></div><div><b>' + d + "</b><span class=\"muted\">" + esc(short(fora)) + "</span></div></div>" +
        H.slice(0, 5).map(function (x) { return '<div class="res"><div class="m"><b>' + esc(short(x.casa)) + "</b> " + x.golos_casa + "–" + x.golos_fora + (window.PST ? PST(x) : "") + " <b>" + esc(short(x.fora)) + '</b><div class="muted">' + esc(x.liga) + " · " + new Date(x.inicio_utc).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }) + "</div></div></div>"; }).join("") + "</div>";
    } else h += '<div class="card muted">Sem confrontos diretos registados nos dados desta época.</div>';

    h += "<h2>Classificação · " + esc(lg) + '</h2><div class="card" style="overflow-x:auto">' + tabelaHtml(tb, casa, fora) + "</div>";
    h += '<h2>Onze inicial</h2><div id="fjOnze" class="card muted">A procurar onze…</div>';
    h += '<div class="muted" style="margin:12px 0 28px;font-size:12px">Textos e previsões gerados automaticamente a partir dos dados do site. Onzes: ESPN (não oficial).</div>';
    var body = document.getElementById("fjbody"); if (!body) return; body.innerHTML = h;

    // ESPN: onzes + (se o jogo já começou) lances e estatísticas, a atualizar sozinhos enquanto decorre
    var ev = es.j;
    if (!ev) ev = ((DATA.PL && DATA.PL.jogos) || []).find(function (x) { return par(x.casa, casa) && par(x.fora, fora); });
    if (!ev && g && g.id && g.slug && !/^ts/.test(String(g.id))) ev = { id: g.id, slug: g.slug };
    var vezes = 0;
    async function lerEspn() {
      if (!ev && window.__acharEventoEspn && g) { var ach = await window.__acharEventoEspn(g); if (ach) ev = ach; }
      var box = document.getElementById("fjOnze"); if (!box) { clearInterval(FICHA_T); return; }
      var tsid = (ev && ev.tsid) || (g && g.tsid);
      if (tsid && !(ev && ev.id) && window.__tsdbFicha) {
        /* só chega aqui se a ESPN não tem este jogo */
        var T = await window.__tsdbFicha(tsid, casa, fora);
        var lv0 = document.getElementById("fjLive");
        if (lv0) lv0.innerHTML = T.live || '<div class="card muted" style="margin-top:12px">Para este jogo ainda não há estatísticas em direto (a fonte gratuita nem sempre as tem em jogos destas competições).</div>';
        box = document.getElementById("fjOnze"); if (!box) return;
        box.classList.remove("muted"); box.innerHTML = T.onze || '<span class="muted">Onze ainda não disponível para este jogo.</span>';
        vezes++; return;
      }
      if ((!ev || !ev.id) && !tsid && es.t !== "pre" && window.__tsdbAchar && window.__tsdbFicha) {
        var tid0 = await window.__tsdbAchar({ casa: casa, fora: fora, liga: lg, inicio_utc: iniISO });
        if (tid0) {
          var T0 = await window.__tsdbFicha(tid0, casa, fora), lv9 = document.getElementById("fjLive");
          if (lv9 && T0.live) lv9.innerHTML = T0.live;
          box = document.getElementById("fjOnze"); if (box && T0.onze) { box.classList.remove("muted"); box.innerHTML = T0.onze; return; }
        }
      }
      if (!ev || !ev.id) { box.innerHTML = "O onze é divulgado cerca de 1 hora antes do jogo. Volta nessa altura."; return; }
      try {
        var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + ev.slug + "/summary?event=" + ev.id, {}, 10000);
        if (!r.ok) throw new Error(r.status);
        var js = await r.json(), R = js.rosters || [];
        var rh = R.find(function (x) { return x.homeAway === "home"; }), ra = R.find(function (x) { return x.homeAway === "away"; });
        var lv = document.getElementById("fjLive");
        var lh0 = ""; if (lv) { var lh = liveHtml(js, casa, fora); lh0 = lh; lv.innerHTML = lh || '<div class="card muted" style="margin-top:12px">' + (es.t === "post" ? "A fonte (ESPN) não tem estatísticas detalhadas para este jogo." : "As estatísticas ainda não estão disponíveis. Voltam a aparecer em poucos minutos.") + '</div>'; }
        var px = await pitchHtml(rh, ra, short(casa), short(fora), js);
        box = document.getElementById("fjOnze"); if (!box) return;
        box.classList.remove("muted");
        box.innerHTML = px ? px + suplentes(rh, ra, short(casa), short(fora)) : '<span class="muted">O onze ainda não foi divulgado. Costuma sair cerca de 1 hora antes do jogo.</span>';
        if (px) box.style.padding = "8px 0 30px";
        /* taças: se a ESPN não tem onze/estatísticas, tenta a TheSportsDB */
        if ((!px || !lv || !lh0) && window.__tsdbFicha && es.t !== "pre") {
          var tid = (g && g.tsid) || (window.__tsdbAchar ? await window.__tsdbAchar({ casa: casa, fora: fora, liga: lg, inicio_utc: iniISO }) : null);
          if (tid) {
            var T2 = await window.__tsdbFicha(tid, casa, fora);
            if (!px && T2.onze) { box = document.getElementById("fjOnze"); if (box) { box.classList.remove("muted"); box.innerHTML = T2.onze; } }
            var lv2 = document.getElementById("fjLive"); if (lv2 && !lh0 && T2.live) lv2.innerHTML = T2.live;
          }
        }
      } catch (e) {
        if (!vezes) { var b2 = document.getElementById("fjOnze"); if (b2) b2.innerHTML = "Não foi possível obter o onze agora."; }
      }
      vezes++;
    }
    await lerEspn();
    if (es.t === "in") FICHA_T = setInterval(lerEspn, 20000);
  };


  /* ============================================================
     Onzes (campo) + lances e estatísticas do jogo
     ============================================================ */
  var STAT_X = [["possessionPct", "Posse de bola (%)"], ["totalShots", "Remates"], ["shotsOnTarget", "Remates à baliza"], ["blockedShots", "Remates bloqueados"], ["wonCorners", "Cantos"],
    ["foulsCommitted", "Faltas"], ["offsides", "Foras de jogo"], ["saves", "Defesas"], ["totalPasses", "Passes"], ["accuratePasses", "Passes certos"], ["passPct", "Precisão de passe"],
    ["totalCrosses", "Cruzamentos"], ["totalLongBalls", "Bolas longas"], ["tackleCount", "Desarmes"], ["effectiveTackles", "Desarmes certos"], ["interceptions", "Intercepções"],
    ["totalClearance", "Cortes"], ["yellowCards", "Cartões amarelos"], ["redCards", "Cartões vermelhos"]];

  function ultimoNome(p) {
    var a = p.athlete || {}, n = a.shortName || a.displayName || "";
    n = String(n).trim(); if (!n) return "";
    var t = n.split(/\s+/);
    return /^[A-ZÀ-Ý]\.$/.test(t[0]) && t.length > 1 ? t.slice(1).join(" ") : (t.length > 2 ? t.slice(-1)[0] : n);
  }
  function emblemas(p) {
    var g = 0, y = 0, r = 0, minOut = "";
    (p.plays || []).forEach(function (x) {
      if (x.scoringPlay && !x.ownGoal) g++;
      if (x.yellowCard) y++;
      if (x.redCard) r++;
      if (x.substitution && p.subbedOut) minOut = (x.clock && x.clock.displayValue) || minOut;
    });
    var s = ""; for (var i = 0; i < g; i++) s += "⚽"; if (y) s += "🟨"; if (r) s += "🟥";
    return { bd: s, out: p.subbedOut ? (minOut || "↓") : "" };
  }
  function campoEquipa(r, away, nome, formacao) {
    var rows = lineRows(r); if (!rows) return "";
    var k = rows.length, h = "";
    rows.forEach(function (row, ri) {
      var y = k > 1 ? 90 - ri * (79 / (k - 1)) : 50;
      row.forEach(function (p, i) {
        var x = (i + 0.5) / row.length * 100, a = p.athlete || {}, em = emblemas(p);
        var foto = window.fotoImg ? fotoImg({ nome: a.displayName || a.fullName || "", eq: nome, espn: a.id }, "", "position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover;background:#ddd", true) : "";
        h += '<div class="fpp ' + (away ? "a" : "") + '" style="left:' + x.toFixed(1) + "%;top:" + y.toFixed(1) + '%"><div class="c">' + esc(p.jersey || "") + foto +
          (em.bd ? '<span class="bd">' + em.bd + "</span>" : "") + (em.out ? '<span class="bo">↓' + esc(String(em.out).replace("'", "")) + "'</span>" : "") + '</div><div class="n">' + esc(ultimoNome(p)) + "</div></div>";
      });
    });
    return '<div class="fth"><span class="team-icon">' + clubIconImg(nome, 24) + "</span><span>" + esc(nome) + "</span>" + (formacao ? "<small>" + esc(formacao) + "</small>" : "") + '</div><div class="fpt">' + h + "</div>";
  }
  window.pitchHtml = async function (rh, ra, hn, an) {
    var a = campoEquipa(rh, false, hn, rh && rh.formation), b = campoEquipa(ra, true, an, ra && ra.formation);
    return a || b ? a + b : "";
  };
  window.suplentes = function (rh, ra, hn, an) {
    function col(r, n) {
      var ps = ((r && r.roster) || []).filter(function (p) { return !p.starter; });
      if (!ps.length) return "";
      return "<div><b>" + esc(n) + '</b><div class="muted" style="margin-top:4px">' + ps.map(function (p) {
        var a = p.athlete || {}, ent = "";
        if (p.subbedIn) { var pl = (p.plays || []).find(function (x) { return x.substitution; }); ent = ' <span style="color:#1f9d55;font-weight:700">↑' + esc(pl && pl.clock ? pl.clock.displayValue : "") + "</span>"; }
        return '<div style="padding:3px 0;border-bottom:1px solid var(--line)">' + (p.jersey ? esc(p.jersey) + " · " : "") + esc(a.shortName || a.displayName || "") + ent + "</div>";
      }).join("") + "</div></div>";
    }
    var A = col(rh, hn), B = col(ra, an);
    return A || B ? '<details open class="card" style="margin-top:10px"><summary><b>Suplentes ▾</b></summary><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px;font-size:13px">' + A + B + "</div></details>" : "";
  };
  /* junta os lances de todas as fontes que a ESPN tem (keyEvents, details do cabeçalho, jogadas dos plantéis) */
  function lancesEspn(js, Hc) {
    var comp = ((js.header || {}).competitions || [{}])[0] || {}, out = [], vistos = {};
    function lado(e) { var id = e.team && e.team.id != null ? String(e.team.id) : ""; return id && Hc.team && id === String(Hc.team.id) ? "c" : (id ? "f" : ""); }
    function tipo(e) {
      var t = String((e.type || {}).text || "").toLowerCase();
      if (e.redCard || /red/.test(t)) return "red";
      if (e.yellowCard || /yellow/.test(t)) return "yellow";
      if (e.ownGoal || /own goal/.test(t)) return "og";
      if (e.penaltyKick && e.scoringPlay) return "pen";
      if (e.scoringPlay || /goal/.test(t)) return "goal";
      if (/penalty/.test(t)) return "pen";
      return "";
    }
    function add(e, nomeJog) {
      var t = tipo(e); if (!t) return;
      var min = (e.clock && e.clock.displayValue) || (e.time && e.time.displayValue) || "";
      var nm = nomeJog || (((e.athletesInvolved || e.participants || [])[0]) || {}).displayName || ((((e.participants || [])[0]) || {}).athlete || {}).displayName || "";
      var k = t + "|" + min + "|" + String(nm).toLowerCase() + "|" + lado(e);
      if (vistos[k]) return; vistos[k] = 1;
      out.push({ t: t, min: min, nome: nm, lado: lado(e), txt: e.shortText || e.text || "", shoot: !!e.shootout || /shootout/i.test((e.type || {}).text || "") });
    }
    (js.keyEvents || []).forEach(function (e) { add(e); });
    (comp.details || []).forEach(function (e) { add(e); });
    /* cartões/golos por jogador (plantéis) quando as listas acima vêm vazias */
    (js.rosters || []).forEach(function (r) {
      var ld = r.homeAway === "home" ? "c" : "f";
      (r.roster || []).forEach(function (p) {
        (p.plays || []).forEach(function (x) {
          var t = x.redCard ? "red" : x.yellowCard ? "yellow" : (x.scoringPlay ? (x.ownGoal ? "og" : x.penaltyKick ? "pen" : "goal") : "");
          if (!t) return;
          var min = (x.clock && x.clock.displayValue) || "", nm = (p.athlete || {}).displayName || (p.athlete || {}).shortName || "";
          var k = t + "|" + min + "|" + nm.toLowerCase() + "|" + ld;
          var k2 = t + "|" + min + "|" + nm.toLowerCase() + "|";
          if (vistos[k] || vistos[k2]) return; vistos[k] = 1;
          /* já existe o mesmo lance vindo de outra fonte (nome com outra grafia)? compara pelo minuto e tipo */
          if (out.some(function (o) { return o.t === t && o.min === min && o.lado === ld; })) return;
          out.push({ t: t, min: min, nome: nm, lado: ld, txt: "", shoot: false });
        });
      });
    });
    out.sort(function (a, b) { return (parseInt(a.min, 10) || 0) - (parseInt(b.min, 10) || 0); });
    return out;
  }
  var IC_L = { goal: "⚽", pen: "⚽", og: "⚽", yellow: "🟨", red: "🟥" };
  function liveHtml(js, casa, fora) {
    var h = "";
    var comp = ((js.header || {}).competitions || [{}])[0] || {}, C = comp.competitors || [];
    var Hc = C.find(function (x) { return x.homeAway === "home"; }) || {};
    var L = lancesEspn(js, Hc), jogo = L.filter(function (x) { return !x.shoot; });
    if (jogo.length) {
      h += "<h2>Lances</h2><div class=\"card\">" + jogo.map(function (e) {
        var txt = e.nome ? e.nome : String(e.txt || "").replace(/\s*(Goal|Yellow Card|Red Card|Penalty).*$/i, "").trim();
        var extra = e.t === "pen" ? " (penálti)" : e.t === "og" ? " (autogolo)" : "";
        return '<div class="fev"><b>' + esc(e.min) + "</b><span>" + IC_L[e.t] + " " + esc(txt) + extra + (e.lado ? ' <span class="muted">(' + esc(short(e.lado === "c" ? casa : fora)) + ")</span>" : "") + "</span></div>";
      }).join("") + "</div>";
    }
    var T = (js.boxscore || {}).teams || [];
    var tid = function (x) { return String(((x || {}).team || {}).id); };
    var TH = T.find(function (t) { return tid(t) === String((Hc.team || {}).id); }) || T[0], TA = T.find(function (t) { return t !== TH; });
    var rows = [], a = {}, b = {};
    if (TH && TA) {
      var mp = function (t) { var o = {}; (t.statistics || []).forEach(function (s) { o[s.name] = s; }); return o; }; a = mp(TH); b = mp(TA);
      rows = STAT_X.filter(function (x) { return a[x[0]] && b[x[0]]; }).map(function (x) { return [x[1], a[x[0]].displayValue, b[x[0]].displayValue]; });
    }
    /* estatísticas derivadas dos lances quando a ESPN não envia a tabela, ou lhe faltam os cartões */
    if (jogo.length || (js.rosters || []).length) {
      var cnt = function (t, ld) { return L.filter(function (x) { return !x.shoot && x.lado === ld && (Array.isArray(t) ? t.indexOf(x.t) >= 0 : x.t === t); }).length; };
      var tem = function (nome) { return rows.some(function (r) { return r[0] === nome; }); };
      var subs = function (r) { return ((r && r.roster) || []).filter(function (p) { return p.subbedIn; }).length; };
      var R = js.rosters || [], rh = R.find(function (x) { return x.homeAway === "home"; }), ra = R.find(function (x) { return x.homeAway === "away"; });
      var ad = function (nome, va, vb) { if (!tem(nome) && (va || vb)) rows.push([nome, String(va), String(vb)]); };
      if (!tem("Golos") && !rows.length) ad("Golos", cnt(["goal", "pen"], "c") + cnt("og", "f"), cnt(["goal", "pen"], "f") + cnt("og", "c"));
      ad("Cartões amarelos", cnt("yellow", "c"), cnt("yellow", "f"));
      ad("Cartões vermelhos", cnt("red", "c"), cnt("red", "f"));
      if (!tem("Substituições")) ad("Substituições", subs(rh), subs(ra));
    }
    if (rows.length) {
      h += "<h2>Estatísticas</h2><div class=\"card\">" + rows.map(function (x) {
        var va = x[1], vb = x[2], na = parseFloat(va) || 0, nb = parseFloat(vb) || 0, tot = na + nb, pc = tot > 0 ? na / tot * 100 : 50;
        return '<div class="fst"><div class="r"><span>' + esc(va) + "</span><span>" + x[0] + "</span><span>" + esc(vb) + '</span></div><div class="b"><i style="width:' + pc.toFixed(0) + '%;background:#2b6cff"></i><i style="width:' + (100 - pc).toFixed(0) + '%;background:#ff7a2b"></i></div></div>';
      }).join("") + '<div class="muted" style="margin-top:8px;font-size:12px">Azul: ' + esc(short(casa)) + " · Laranja: " + esc(short(fora)) + ". Fonte: ESPN, atualiza sozinho durante o jogo." + (TH && TA && Object.keys(a).length ? "" : " Em jogos de taça a ESPN nem sempre envia a tabela completa; os valores acima foram contados a partir dos lances.") + "</div></div>";
    }
    var pn = L.filter(function (x) { return x.shoot; });
    if (pn.length) {
      h += "<h2>Desempate por penáltis</h2><div class=\"card\">" + pn.map(function (e) {
        return '<div class="fev"><b>' + (e.t === "goal" || e.t === "pen" ? "⚽" : "❌") + "</b><span>" + esc(e.nome || e.txt) + (e.lado ? ' <span class="muted">(' + esc(short(e.lado === "c" ? casa : fora)) + ")</span>" : "") + "</span></div>";
      }).join("") + "</div>";
    }
    return h;
  }

  /* ============================================================
     AO VIVO: todos os jogos de hoje; passam a "ao vivo" quando começam
     ============================================================ */
  function addExtraLeagues() {
    var extra = [["por.2", "Liga Portugal 2"], ["ger.2", "2. Bundesliga"], ["tur.1", "Liga Turca"], ["bel.1", "Liga Belga"], ["sco.1", "Liga Escocesa"], ["usa.1", "MLS"], ["arg.1", "Liga Argentina"]];
    if (window.ESPN && Array.isArray(window.ESPN)) {
      extra.forEach(function (x) { if (!window.ESPN.some(function (e) { return e[0] === x[0]; })) window.ESPN.push(x); });
    }
  }
  // Chama a função se ESPN já existe, senão aguarda
  if (window.ESPN && Array.isArray(window.ESPN)) {
    addExtraLeagues();
  } else {
    // Aguarda ESPN ser definido
    var checkESPN = setInterval(function () {
      if (window.ESPN && Array.isArray(window.ESPN)) {
        clearInterval(checkESPN);
        addExtraLeagues();
      }
    }, 50);
  }

  function jogosHoje() {
    var hoje = dayKey(new Date()), out = [];
    var dkS = function (v) { try { return dayKey(new Date(v)); } catch (e) { return ""; } };
    var base = getJogosBase().filter(function (j) { return dkS(j.inicio_utc) === hoje && !["adiado", "cancelado"].includes(j.estado || ""); });
    var espn = ((DATA.PL && DATA.PL.jogos) || []).filter(function (x) { return dkS(x.inicio_utc) === hoje; });
    base.forEach(function (j) {
      var e = espn.find(function (x) { return par(x.casa, j.casa) && par(x.fora, j.fora); });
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
    if (o.e && o.e.estado === "post") return { t: "post", placar: o.e.golos_casa + "–" + o.e.golos_fora + (window.PST ? PST(o.e) : ""), rel: "Terminado" };
    if (o.base && temPlacar(o.base)) return { t: "post", placar: o.base.golos_casa + "–" + o.base.golos_fora + (window.PST ? PST(o.base) : ""), rel: "Terminado" };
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
    var vivos = J.filter(function (x) { return x.s.t === "in"; }), prox = J.filter(function (x) { return x.s.t === "pre" && (function (d) { return d <= 30 * 60000 && d > -10 * 60000; })(new Date(x.o.inicio_utc) - Date.now()); }), fim = J.filter(function (x) { return x.s.t === "post"; });
    var h = '<div class="lead" style="padding-bottom:6px"><div class="k">' + (vivos.length ? '<span style="color:var(--bad)">● Agora a decorrer</span>' : "Jogos de hoje") + '</div><div class="big"><span class="n" style="font-size:clamp(90px,28vw,150px)">' + (vivos.length || prox.length) + '</span></div><div class="cap">' +
      (vivos.length ? (vivos.length === 1 ? "jogo em direto" : "jogos em direto") + " · " + J.length + " hoje" : (prox.length === 1 ? "jogo a começar" : "jogos a começar")) + "</div></div>";
    if (!vivos.length && !prox.length) h += empty("Neste momento não há jogos a decorrer nem a começar nos próximos 30 minutos. Vê os jogos de hoje e de amanhã na aba Jogos.");
    h += grupo("● A decorrer agora", vivos, "var(--bad)") + grupo("A começar em menos de 30 minutos", prox);
    h += '<div class="muted" style="margin:6px 0 14px">Só jogos a decorrer ou a começar em menos de 30 minutos. Passam a ao vivo sozinhos quando começam e atualizam de 8 em 8 segundos. Toca num jogo para ver a ficha. Fonte: ESPN (não oficial).</div>';
    return nt + h;
  };

  var drawOrig = window.draw;
  if (drawOrig) window.draw = function () { var r = drawOrig.apply(this, arguments);
    try { var e = document.querySelector("#dstrip .on"); if (e) e.parentNode.scrollLeft = e.offsetLeft - e.parentNode.clientWidth / 2 + e.offsetWidth / 2; } catch (x) { } return r; };
  var rnOrig = window.rerenderNotif;
  window.rerenderNotif = function () {
    if (rnOrig) rnOrig();
    document.querySelectorAll("button.star[data-star]").forEach(function (b) { var d = b.dataset; if (b.closest("#aovivo")) return; b.outerHTML = starBtn(d.star, d.slug, d.casa, d.fora, b.classList.contains("big")); });
  };
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("button")) return;
    var c = e.target.closest && e.target.closest("[data-fj]");
    if (!c || e.target.closest("[data-ev]")) return;
    openJogo(c.dataset.casa, c.dataset.fora, c.dataset.liga, c.dataset.ini);
  });
})();
