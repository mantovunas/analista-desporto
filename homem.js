/* Radar do Golo · aba "Homem do jogo": cartas de jogador, pódio, votação a partir do minuto 70, hall da fama.
   Usa: DATA.PL (ESPN), ESPN /summary (jogadores), Supabase (hj_votar, hj_resumo, hj_meus, hj_historico), fotoImg, teamColor, openAuthModal. */
(function () {
  var MIN_ABRE = 70, H_FECHA = 30, SLUGS = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"];
  var ST = { vista: "hoje", resumo: {}, meus: {}, aberto: null, sel: null, cand: {}, erro: "", hist: [], ult: 0 };
  var T = null;
  var POS = { G: "GR", GK: "GR", D: "DEF", CD: "DEF", CB: "DEF", LB: "DEF", RB: "DEF", M: "MED", CM: "MED", DM: "MED", AM: "MED", F: "AVA", FW: "AVA", ST: "AVA", LW: "AVA", RW: "AVA", CF: "AVA" };

  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function sec() { return document.getElementById("homem"); }
  function user() { return (typeof currentUser !== "undefined") ? currentUser : null; }
  function ini(j) { return new Date(j.inicio_utc); }
  function cor(eq) { try { return (typeof teamColor === "function" && teamColor(eq)) || "#2b2b2b"; } catch (e) { return "#2b2b2b"; } }
  function tinta(c) { try { return inkOn(c); } catch (e) { return "#fff"; } }
  function foto(p, cls) { return window.fotoImg ? fotoImg({ nome: p.nome || p.jogador, eq: p.eq || p.equipa, espn: p.id || p.jogador_id }, cls || "hj-ph") : ""; }
  function hojeKey() { return dayKey(new Date()); }
  function ontemKey() { return dayKey(new Date(Date.now() - 86400000)); }

  function elegiveis() {
    var jogos = (typeof DATA !== "undefined" && DATA.PL && DATA.PL.jogos) || [], now = Date.now();
    return jogos.filter(function (j) {
      if (!j.id || !j.inicio_utc || SLUGS.indexOf(j.slug) < 0) return false;
      var t = ini(j).getTime();
      return (j.estado === "in" || j.estado === "post") && now >= t + MIN_ABRE * 60000 && now <= t + H_FECHA * 3600000;
    }).sort(function (a, b) { var la = a.estado === "in" ? 0 : 1, lb = b.estado === "in" ? 0 : 1; return la - lb || ini(b) - ini(a); });
  }
  async function cliente() { return (window.initSupabase ? await window.initSupabase() : null); }

  async function carregarVotos() {
    var ids = elegiveis().map(function (j) { return String(j.id); });
    try {
      var c = await cliente(); if (!c) { ST.erro = "Sem ligação ao servidor."; return; }
      if (ids.length) {
        var r = await c.rpc("hj_resumo", { p_jogos: ids });
        if (r.error) throw new Error(r.error.message);
        var m = {}; (r.data || []).forEach(function (x) { (m[x.jogo_id] = m[x.jogo_id] || []).push(x); });
        ST.resumo = m;
        if (user()) { var q = await c.rpc("hj_meus", { p_jogos: ids }); if (!q.error) { var mm = {}; (q.data || []).forEach(function (x) { mm[x.jogo_id] = x.jogador_id; }); ST.meus = mm; } } else ST.meus = {};
      }
      ST.erro = "";
    } catch (e) {
      var l = String(e.message || e).toLowerCase();
      ST.erro = (l.indexOf("hj_resumo") >= 0 || l.indexOf("schema cache") >= 0 || l.indexOf("does not exist") >= 0)
        ? "As votações ainda não estão instaladas (falta correr o ficheiro supabase_homem.sql no Supabase)." : "Não foi possível carregar os votos agora. Tenta daqui a pouco.";
    }
  }
  async function carregarHistorico() {
    try { var c = await cliente(); if (!c) return; var r = await c.rpc("hj_historico", { p_dias: 7 }); if (!r.error) ST.hist = r.data || []; } catch (e) { }
  }

  async function candidatos(j) {
    var k = String(j.id); if (ST.cand[k]) return ST.cand[k];
    var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + j.slug + "/summary?event=" + j.id, {}, 10000);
    if (!r.ok) throw new Error("espn");
    var js = await r.json(), out = [];
    (js.rosters || []).forEach(function (R) {
      var eq = (R.team && (R.team.displayName || R.team.name)) || (R.homeAway === "home" ? j.casa : j.fora);
      (R.roster || []).forEach(function (p) {
        if (!(p.starter || p.subbedIn) || !p.athlete) return;
        var pa = p.position && (p.position.abbreviation || p.position.name) || "";
        var gols = 0, am = 0, vm = 0;
        (p.plays || []).forEach(function (pl) { if (pl.scoringPlay || /goal/i.test((pl.type && pl.type.text) || "")) gols++; if (pl.yellowCard) am++; if (pl.redCard) vm++; });
        out.push({ id: String(p.athlete.id), nome: p.athlete.shortName || p.athlete.displayName || "?", eq: eq, pos: POS[String(pa).toUpperCase()] || String(pa).slice(0, 3).toUpperCase(), n: p.jersey || (p.athlete && p.athlete.jersey) || "", casa: R.homeAway === "home", g: gols, a: am, v: vm });
      });
    });
    ST.cand[k] = out; return out;
  }

  function total(rows) { return (rows || []).reduce(function (s, x) { return s + Number(x.votos || 0); }, 0); }
  function pc(n, t) { return t ? Math.round(n * 100 / t) : 0; }
  function sorted(rows) { return (rows || []).slice().sort(function (a, b) { return Number(b.votos) - Number(a.votos); }); }

  /* ---------- carta de jogador ---------- */
  function carta(p, o) {
    o = o || {}; var c = cor(p.eq || p.equipa), ink = tinta(c), nome = p.nome || p.jogador;
    var emo = (p.g ? "⚽".repeat(Math.min(p.g, 3)) : "") + (p.v ? "🟥" : p.a ? "🟨" : "");
    return '<' + (o.tag || "div") + (o.attrs ? " " + o.attrs : "") + ' class="hj-c ' + (o.cls || "") + '" style="--c:' + c + ';--t:' + ink + '">' +
      '<div class="hj-c-top"><b>' + E(p.pos || o.pos || "") + '</b><span>' + E(p.n || "") + '</span></div>' +
      '<div class="hj-c-ph">' + foto(p, "hj-ph hj-ph-c") + '</div>' +
      '<div class="hj-c-n">' + E(nome) + '</div>' +
      '<div class="hj-c-e">' + E((typeof short === "function" ? short(p.eq || p.equipa || "") : (p.eq || p.equipa || ""))) + '</div>' +
      (o.rodape ? '<div class="hj-c-f">' + o.rodape + '</div>' : (emo ? '<div class="hj-c-f">' + emo + '</div>' : '')) +
      (o.selo ? '<i class="hj-selo">' + o.selo + '</i>' : '') + '</' + (o.tag || "div") + '>';
  }

  /* pódio dos 3 mais votados de um jogo */
  function podio(rows, meu) {
    var t = total(rows), s = sorted(rows).slice(0, 3);
    if (!s.length) return '<div class="muted" style="text-align:center;padding:10px 0">Ainda ninguém votou — sê o primeiro! 🗳️</div>';
    var ordem = s.length === 3 ? [1, 0, 2] : s.length === 2 ? [1, 0] : [0];
    return '<div class="hj-pod">' + ordem.map(function (i) {
      var x = s[i], eu = meu && String(meu) === String(x.jogador_id);
      return '<div class="hj-pod-i p' + (i + 1) + '"><div class="hj-medal">' + ["🥇", "🥈", "🥉"][i] + '</div>' +
        carta({ nome: x.jogador, eq: x.equipa, id: x.jogador_id }, { cls: "peq" + (eu ? " eu" : ""), rodape: '<b>' + pc(Number(x.votos), t) + '%</b> · ' + x.votos, selo: eu ? "O teu voto" : "" }) + '</div>';
    }).join("") + '</div><div class="muted" style="text-align:center;font-size:12px;margin-top:6px">' + t + (t === 1 ? " voto" : " votos") + '</div>';
  }

  function barrasRestantes(rows, meu) {
    var t = total(rows), s = sorted(rows).slice(3, 8); if (!s.length) return "";
    return '<div style="margin-top:10px">' + s.map(function (x) {
      var p = pc(Number(x.votos), t);
      return '<div class="hj-bar' + (meu && String(meu) === String(x.jogador_id) ? " eu" : "") + '"><div class="hj-fill" style="width:' + p + '%"></div><div class="hj-in">' + foto({ jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id }) + '<span class="hj-n">' + E(x.jogador) + '</span><b>' + p + '%</b></div></div>';
    }).join("") + '</div>';
  }

  function cartaoJogo(j) {
    var k = String(j.id), rows = ST.resumo[k] || [], meu = ST.meus[k], vivo = j.estado === "in";
    var est = vivo ? '<span class="hj-live">● ' + E(j.ht ? "Intervalo" : (j.relogio || "Ao vivo")) + '</span>' : '<span class="muted">Terminado</span>';
    var h = '<div class="card hj-jogo" data-j="' + E(k) + '"><div class="hj-top"><span class="muted">' + E(j.liga || "") + '</span>' + est + '</div>' +
      '<div class="hj-score"><span>' + E(short(j.casa)) + '</span><b>' + E(j.golos_casa) + '–' + E(j.golos_fora) + '</b><span>' + E(short(j.fora)) + '</span></div>' + podio(rows, meu) + barrasRestantes(rows, meu);
    if (ST.aberto === k) {
      var c = ST.cand[k];
      h += '<div class="hj-esc"><div class="hj-esc-t">' + (meu ? "Mudar o teu voto" : "Quem foi o homem do jogo?") + '</div>';
      if (!c) h += '<div class="muted" style="text-align:center;padding:14px">A abrir o baralho…</div>';
      else if (!c.length) h += '<div class="muted" style="text-align:center;padding:14px">Os jogadores ainda não estão disponíveis. Tenta daqui a pouco.</div>';
      else {
        [true, false].forEach(function (casa) {
          h += '<div class="hj-eq">' + E(short(casa ? j.casa : j.fora)) + '</div><div class="hj-baralho">' +
            c.filter(function (p) { return p.casa === casa; }).map(function (p) {
              return carta(p, { tag: "button", attrs: 'type="button" data-v="' + E(p.id) + '"', cls: (ST.sel === p.id ? "sel " : "") + (String(meu) === p.id ? "meu" : ""), selo: ST.sel === p.id ? "✓" : "" });
            }).join("") + '</div>';
        });
        var escolhido = ST.sel && c.find(function (p) { return p.id === ST.sel; });
        h += '<div class="hj-barra"><button type="button" class="btn" data-confirmar="1"' + (escolhido ? "" : " disabled") + '>' + (escolhido ? "Votar em " + E(escolhido.nome) : "Escolhe uma carta") + '</button><button type="button" class="btn sec" data-fechar="1">Cancelar</button></div>';
      }
      h += '</div>';
    } else h += '<button type="button" class="btn" data-abrir="1" style="margin-top:12px;width:100%">' + (meu ? "🔁 Mudar o meu voto" : "🗳️ Votar") + '</button>';
    return h + '</div>';
  }

  function resumoDia(lista) {
    var agg = {}, tj = [];
    lista.forEach(function (j) {
      var rows = ST.resumo[String(j.id)] || [], t = total(rows);
      rows.forEach(function (x) { var key = x.jogador_id, o = agg[key] = agg[key] || { jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id, votos: 0 }; o.votos += Number(x.votos); });
      var top = sorted(rows)[0]; if (top) tj.push({ j: j, top: top, p: pc(Number(top.votos), t) });
    });
    return { rank: Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.votos - a.votos; }), tj: tj };
  }

  function heroDia(rd, n) {
    var r0 = rd.rank[0]; if (!r0) return '<div class="card muted" style="text-align:center">👑 O homem do dia ainda não tem votos.</div>';
    var c = cor(r0.equipa);
    return '<div class="hj-hero" style="--c:' + c + ';--t:' + tinta(c) + '"><div class="hj-hero-k">👑 Homem do dia</div>' +
      '<div class="hj-hero-b">' + carta({ nome: r0.jogador, eq: r0.equipa, id: r0.jogador_id }, { cls: "grande brilho", rodape: "<b>" + r0.votos + "</b> " + (r0.votos === 1 ? "voto" : "votos") }) + '</div>' +
      (rd.rank.length > 1 ? '<div class="hj-hero-s">A seguir: ' + rd.rank.slice(1, 4).map(function (x) { return E(x.jogador) + " (" + x.votos + ")"; }).join(" · ") + '</div>' : '') +
      '<button type="button" class="btn sec hj-share" data-share="' + E(r0.jogador) + '">📤 Partilhar</button></div>';
  }

  function hallDaFama() {
    var porDia = {};
    ST.hist.forEach(function (x) { (porDia[x.dia] = porDia[x.dia] || {})[x.jogador_id] = (porDia[x.dia][x.jogador_id] || { jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id, votos: 0 }); porDia[x.dia][x.jogador_id].votos += Number(x.votos); });
    var dias = Object.keys(porDia).sort().reverse();
    if (!dias.length) return '<div class="card muted" style="text-align:center">O hall da fama começa a encher quando houver votos. 🏆</div>';
    return '<div class="hj-hall">' + dias.map(function (d) {
      var top = Object.keys(porDia[d]).map(function (k) { return porDia[d][k]; }).sort(function (a, b) { return b.votos - a.votos; })[0];
      var dt = new Date(d + "T12:00:00");
      return '<div class="hj-hall-i"><div class="hj-hall-d">' + E(new Intl.DateTimeFormat("pt-PT", { weekday: "short", day: "numeric", month: "short" }).format(dt)) + '</div>' +
        carta({ nome: top.jogador, eq: top.equipa, id: top.jogador_id }, { cls: "peq", rodape: "<b>" + top.votos + "</b> votos" }) + '</div>';
    }).join("") + '</div>';
  }

  function render() {
    var el = sec(); if (!el) return; css();
    var todos = elegiveis(), alvo = ST.vista === "ontem" ? ontemKey() : hojeKey();
    var lista = todos.filter(function (j) { return dayKey(ini(j)) === alvo; });
    var h = '<div class="card hj-intro"><h2 style="margin:0 0 4px">🏅 Homem do jogo</h2><div class="muted" style="font-size:13px">Abre o baralho e vota no melhor de cada jogo a partir do minuto 70. Podes mudar o voto até 30 horas depois do início.</div>' +
      '<div class="hj-tabs">' + [["hoje", "Hoje"], ["ontem", "Ontem"], ["hall", "🏆 Hall da fama"]].map(function (t) { return '<button type="button" class="chip' + (ST.vista === t[0] ? " on" : "") + '" data-vista="' + t[0] + '">' + t[1] + '</button>'; }).join("") + '</div></div>';
    if (!user() && ST.vista !== "hall") h += '<div class="card" style="border-left:4px solid var(--accent)">Para votar precisas de uma conta (é grátis). <button type="button" class="btn" data-login="1" style="margin-left:6px">Entrar</button></div>';
    if (ST.erro) h += '<div class="card muted">' + E(ST.erro) + '</div>';
    if (ST.vista === "hall") h += '<h2>🏆 Hall da fama · últimos 7 dias</h2>' + hallDaFama();
    else if (!lista.length) h += '<div class="card muted" style="text-align:center">' + (ST.vista === "hoje" ? "Ainda não há jogos com votação aberta. A votação abre ao minuto 70 de cada jogo. ⏱️" : "Ontem não houve jogos com votação.") + '</div>';
    else {
      var rd = resumoDia(lista);
      h += heroDia(rd, lista.length);
      if (rd.tj.length) h += '<h2>Mais votado de cada jogo</h2><div class="hj-carrossel">' + rd.tj.map(function (x) {
        return '<div class="hj-car-i"><div class="hj-car-j">' + E(short(x.j.casa)) + ' ' + E(x.j.golos_casa) + '–' + E(x.j.golos_fora) + ' ' + E(short(x.j.fora)) + '</div>' +
          carta({ nome: x.top.jogador, eq: x.top.equipa, id: x.top.jogador_id }, { cls: "peq", rodape: "<b>" + x.p + "%</b>" }) + '</div>';
      }).join("") + '</div>';
      h += '<h2>Jogos</h2>' + lista.map(cartaoJogo).join("");
    }
    el.innerHTML = h;
  }

  function confete() {
    var b = document.createElement("div"); b.className = "hj-confete";
    var cs = ["#ffd60a", "#34c759", "#ff453a", "#0a84ff", "#ff9f0a", "#bf5af2"];
    for (var i = 0; i < 36; i++) { var s = document.createElement("i"); s.style.cssText = "left:" + Math.random() * 100 + "%;background:" + cs[i % cs.length] + ";animation-delay:" + Math.random() * .4 + "s;transform:rotate(" + Math.random() * 360 + "deg)"; b.appendChild(s); }
    document.body.appendChild(b); setTimeout(function () { b.remove(); }, 2200);
    try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) { }
  }

  function css() {
    if (document.getElementById("hjCss")) return;
    var st = document.createElement("style"); st.id = "hjCss"; st.textContent =
      '#homem .hj-jogo{margin-top:12px}#homem .hj-top{display:flex;justify-content:space-between;font-size:13px}#homem .hj-live{color:var(--accent);font-weight:800}' +
      '#homem .hj-score{display:flex;align-items:center;justify-content:center;gap:12px;margin:8px 0 14px;font-weight:700}#homem .hj-score b{font-size:22px}' +
      '#homem .hj-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}' +
      '#homem .hj-ph{width:30px;height:30px;border-radius:50%;object-fit:cover;background:#ddd;display:inline-flex;align-items:center;justify-content:center;font-weight:800;flex:none}' +
      /* carta */
      '#homem .hj-c{position:relative;display:flex;flex-direction:column;align-items:center;width:112px;padding:8px 6px 8px;border-radius:16px;border:2px solid rgba(255,255,255,.35);background:linear-gradient(165deg,var(--c) 0%,#121212 150%);color:var(--t);font:inherit;text-align:center;cursor:default;box-shadow:0 6px 16px rgba(0,0,0,.25);overflow:hidden;transition:transform .18s ease,box-shadow .2s ease}' +
      '#homem button.hj-c{cursor:pointer}#homem button.hj-c:active{transform:scale(.96)}' +
      '#homem .hj-c::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);transform:translateX(-120%);transition:transform .7s}' +
      '#homem .hj-c:hover::after,#homem .hj-c.brilho::after{transform:translateX(120%)}#homem .hj-c.brilho::after{animation:hjbrilho 3s ease-in-out infinite}' +
      '@keyframes hjbrilho{0%,60%{transform:translateX(-120%)}100%{transform:translateX(120%)}}' +
      '#homem .hj-c-top{display:flex;justify-content:space-between;width:100%;font-size:11px;font-weight:800;letter-spacing:.05em;opacity:.95}' +
      '#homem .hj-c-ph{margin:4px 0}#homem .hj-ph-c{width:64px;height:64px;border:2px solid rgba(255,255,255,.8);color:#222;font-size:22px}' +
      '#homem .hj-c-n{font-weight:800;font-size:13px;line-height:1.1;min-height:28px;display:flex;align-items:center;justify-content:center}#homem .hj-c-e{font-size:10.5px;opacity:.85}' +
      '#homem .hj-c-f{margin-top:4px;font-size:11px;background:rgba(0,0,0,.3);border-radius:999px;padding:2px 8px}' +
      '#homem .hj-c.peq{width:96px}#homem .hj-c.peq .hj-ph-c{width:52px;height:52px}#homem .hj-c.grande{width:170px;padding:12px 10px}#homem .hj-c.grande .hj-ph-c{width:100px;height:100px}#homem .hj-c.grande .hj-c-n{font-size:18px;min-height:40px}' +
      '#homem .hj-c.sel{transform:translateY(-6px) scale(1.04);border-color:#ffd60a;box-shadow:0 0 0 3px rgba(255,214,10,.5),0 10px 22px rgba(0,0,0,.35)}#homem .hj-c.meu{border-color:#34c759}' +
      '#homem .hj-c.eu{border-color:#34c759;box-shadow:0 0 0 2px rgba(52,199,89,.5),0 6px 16px rgba(0,0,0,.25)}' +
      '#homem .hj-selo{position:absolute;top:6px;right:6px;background:#ffd60a;color:#111;font-style:normal;font-weight:800;font-size:10px;border-radius:999px;padding:1px 7px}#homem .hj-c.eu .hj-selo{background:#34c759;color:#fff;top:auto;bottom:34px;right:50%;transform:translateX(50%);white-space:nowrap}' +
      /* pódio */
      '#homem .hj-pod{display:flex;justify-content:center;align-items:flex-end;gap:8px}#homem .hj-pod-i{display:flex;flex-direction:column;align-items:center}#homem .hj-pod-i.p1{margin-bottom:14px}#homem .hj-medal{font-size:22px;margin-bottom:2px}' +
      '@media(max-width:380px){#homem .hj-c.peq{width:88px}#homem .hj-pod{gap:4px}}' +
      /* baralho */
      '#homem .hj-esc{margin-top:12px;border-top:1px dashed var(--line);padding-top:10px}#homem .hj-esc-t{font-weight:800;text-align:center;margin-bottom:4px}#homem .hj-eq{font-weight:800;margin:12px 0 8px;font-size:13px;text-align:center}' +
      '#homem .hj-baralho{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#homem .hj-baralho .hj-c{width:96px}#homem .hj-baralho .hj-ph-c{width:52px;height:52px}' +
      '#homem .hj-barra{position:sticky;bottom:10px;display:flex;gap:8px;justify-content:center;margin-top:14px;padding:8px;border-radius:16px;background:var(--card);box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:3}' +
      /* barras */
      '#homem .hj-bar{position:relative;border:1px solid var(--line);border-radius:12px;margin-bottom:6px;overflow:hidden}#homem .hj-bar.eu{border-color:var(--accent)}#homem .hj-fill{position:absolute;inset:0 auto 0 0;background:var(--accent);opacity:.18;transition:width .6s ease}' +
      '#homem .hj-in{position:relative;display:flex;align-items:center;gap:8px;padding:6px 10px}#homem .hj-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      /* herói */
      '#homem .hj-hero{margin-top:12px;border-radius:24px;padding:14px 12px 16px;text-align:center;color:var(--t);background:radial-gradient(circle at 50% 0%,var(--c),#101010 130%);box-shadow:0 10px 28px rgba(0,0,0,.3)}' +
      '#homem .hj-hero-k{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}#homem .hj-hero-b{display:flex;justify-content:center;margin:12px 0 8px}#homem .hj-hero-s{font-size:12.5px;opacity:.9;margin-bottom:10px}#homem .hj-share{background:rgba(255,255,255,.18)!important;color:inherit!important;border-color:rgba(255,255,255,.5)!important}' +
      /* carrossel e hall */
      '#homem .hj-carrossel,#homem .hj-hall{display:flex;gap:10px;overflow-x:auto;padding:4px 2px 12px;scroll-snap-type:x mandatory;scrollbar-width:none}#homem .hj-carrossel::-webkit-scrollbar,#homem .hj-hall::-webkit-scrollbar{display:none}' +
      '#homem .hj-car-i,#homem .hj-hall-i{flex:none;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;gap:6px}#homem .hj-car-j,#homem .hj-hall-d{font-size:11.5px;color:var(--muted);font-weight:700;text-transform:capitalize}' +
      /* confete */
      '.hj-confete{position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden}.hj-confete i{position:absolute;top:-12px;width:9px;height:14px;border-radius:2px;animation:hjcai 1.9s ease-in forwards}@keyframes hjcai{to{top:105%;transform:translateX(40px) rotate(720deg)}}' +
      '@media (prefers-reduced-motion:reduce){#homem .hj-c::after{display:none}.hj-confete{display:none}}';
    document.head.appendChild(st);
  }

  async function votar(j, id) {
    var c = (ST.cand[String(j.id)] || []).find(function (p) { return p.id === id; }); if (!c) return;
    if (!user()) { if (window.openAuthModal) openAuthModal("login"); return; }
    try {
      var cl = await cliente();
      var r = await cl.rpc("hj_votar", { p_jogo: String(j.id), p_inicio: ini(j).toISOString(), p_jogador_id: c.id, p_jogador: c.nome, p_equipa: c.eq, p_liga: j.liga || "", p_casa: j.casa, p_fora: j.fora });
      if (r.error) throw new Error(r.error.message);
      ST.aberto = null; ST.sel = null; await carregarVotos(); render(); confete();
    } catch (e) {
      var m = String(e.message || e); if (/not authenticated|jwt|login/i.test(m)) { openAuthModal("login"); return; }
      alert(m.length < 120 ? m : "Não foi possível guardar o voto. Tenta outra vez.");
    }
  }

  function ligar() {
    var el = sec(); if (!el || el._hj) return; el._hj = 1;
    el.addEventListener("click", async function (ev) {
      var t = ev.target.closest("button"); if (!t) return;
      if (t.dataset.vista) { ST.vista = t.dataset.vista; if (ST.vista === "hall") await carregarHistorico(); render(); return; }
      if (t.dataset.login) { if (window.openAuthModal) openAuthModal("login"); return; }
      if (t.dataset.share) {
        var txt = "👑 " + t.dataset.share + " é o homem do dia no Radar do Golo! Vota também: " + location.origin + location.pathname;
        try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); t.textContent = "✅ Copiado"; } } catch (e) { }
        return;
      }
      var card = t.closest(".hj-jogo"), j = card && elegiveis().find(function (x) { return String(x.id) === card.dataset.j; });
      if (t.dataset.fechar) { ST.aberto = null; ST.sel = null; render(); return; }
      if (t.dataset.abrir && j) {
        if (!user()) { if (window.openAuthModal) openAuthModal("login"); return; }
        ST.aberto = String(j.id); ST.sel = ST.meus[String(j.id)] || null; render();
        try { await candidatos(j); } catch (e) { ST.cand[String(j.id)] = []; }
        render(); return;
      }
      if (t.dataset.v && j) { ST.sel = t.dataset.v; render(); return; }
      if (t.dataset.confirmar && j && ST.sel) votar(j, ST.sel);
    });
  }

  async function abrir() {
    ligar(); render();
    await carregarVotos(); render();
    clearInterval(T);
    T = setInterval(async function () {
      var s = sec(); if (!s || !s.classList.contains("on")) { clearInterval(T); return; }
      if (ST.aberto || ST.vista === "hall") return;
      await carregarVotos(); render();
    }, 30000);
  }

  function arrancar() {
    var b = document.querySelector('nav button[data-t="homem"]'); if (!b) return;
    b.addEventListener("click", function () { setTimeout(abrir, 0); });
    if (location.hash === "#homem") b.click();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrancar); else arrancar();
  window.HOMEM = { render: render, elegiveis: elegiveis };
})();
