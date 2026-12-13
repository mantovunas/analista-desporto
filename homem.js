/* Radar do Golo · aba "Homem do jogo": votação a partir do minuto 70.
   Usa: DATA.PL (ESPN), ESPN /summary (jogadores), Supabase (hj_votar, hj_resumo, hj_meus), fotoImg, openAuthModal. */
(function () {
  var MIN_ABRE = 70, H_FECHA = 30, SLUGS = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"];
  var ST = { dia: "hoje", resumo: {}, meus: {}, aberto: null, cand: {}, erro: "", tinha: false };
  var T = null;

  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function sec() { return document.getElementById("homem"); }
  function user() { return (typeof currentUser !== "undefined") ? currentUser : null; }
  function ini(j) { return new Date(j.inicio_utc); }

  function elegiveis() {
    var jogos = (typeof DATA !== "undefined" && DATA.PL && DATA.PL.jogos) || [], now = Date.now();
    return jogos.filter(function (j) {
      if (!j.id || !j.inicio_utc || SLUGS.indexOf(j.slug) < 0) return false;
      var t = ini(j).getTime();
      return (j.estado === "in" || j.estado === "post") && now >= t + MIN_ABRE * 60000 && now <= t + H_FECHA * 3600000;
    }).sort(function (a, b) {
      var la = a.estado === "in" ? 0 : 1, lb = b.estado === "in" ? 0 : 1;
      return la - lb || ini(b) - ini(a);
    });
  }
  function aVotar(j) { return j.estado === "in" || Date.now() <= ini(j).getTime() + H_FECHA * 3600000; }
  function diaDe(j) { return dayKey(ini(j)); }
  function hojeKey() { return dayKey(new Date()); }
  function ontemKey() { return dayKey(new Date(Date.now() - 86400000)); }

  async function cliente() { return (window.initSupabase ? await window.initSupabase() : null); }

  async function carregarVotos() {
    var ids = elegiveis().map(function (j) { return String(j.id); });
    if (!ids.length) return;
    try {
      var c = await cliente(); if (!c) { ST.erro = "Sem ligação ao servidor."; return; }
      var r = await c.rpc("hj_resumo", { p_jogos: ids });
      if (r.error) throw new Error(r.error.message);
      var m = {};
      (r.data || []).forEach(function (x) { (m[x.jogo_id] = m[x.jogo_id] || []).push(x); });
      ST.resumo = m; ST.erro = "";
      if (user()) {
        var q = await c.rpc("hj_meus", { p_jogos: ids });
        if (!q.error) { var mm = {}; (q.data || []).forEach(function (x) { mm[x.jogo_id] = x.jogador_id; }); ST.meus = mm; }
      } else ST.meus = {};
    } catch (e) {
      var l = String(e.message || e).toLowerCase();
      ST.erro = (l.indexOf("hj_resumo") >= 0 || l.indexOf("schema cache") >= 0 || l.indexOf("does not exist") >= 0)
        ? "As votações ainda não estão instaladas (falta correr o ficheiro supabase_homem.sql no Supabase)."
        : "Não foi possível carregar os votos agora. Tenta daqui a pouco.";
    }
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
        out.push({ id: String(p.athlete.id), nome: p.athlete.shortName || p.athlete.displayName || "?", eq: eq, pos: (p.position && (p.position.abbreviation || p.position.name)) || "", casa: R.homeAway === "home" });
      });
    });
    ST.cand[k] = out; return out;
  }

  function total(rows) { return (rows || []).reduce(function (s, x) { return s + Number(x.votos || 0); }, 0); }
  function pcts(n, t) { return t ? Math.round(n * 100 / t) : 0; }
  function sorted(rows) { return (rows || []).slice().sort(function (a, b) { return Number(b.votos) - Number(a.votos); }); }

  function foto(p, cls) { return window.fotoImg ? fotoImg({ nome: p.nome || p.jogador, eq: p.eq || p.equipa, espn: p.id || p.jogador_id }, cls || "hj-ph") : ""; }

  function barras(rows, meu) {
    var t = total(rows), s = sorted(rows).slice(0, 5);
    if (!s.length) return '<div class="muted" style="font-size:13px">Ainda ninguém votou. Sê o primeiro!</div>';
    return s.map(function (x, i) {
      var p = pcts(Number(x.votos), t), eu = meu && String(meu) === String(x.jogador_id);
      return '<div class="hj-bar' + (eu ? " eu" : "") + '"><div class="hj-fill" style="width:' + p + '%"></div><div class="hj-in">' +
        foto({ jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id }) +
        '<span class="hj-n">' + (i === 0 ? "👑 " : "") + E(x.jogador) + (eu ? ' <i>· o teu voto</i>' : "") + '</span><b>' + p + '%</b></div></div>';
    }).join("") + '<div class="muted" style="font-size:12px;margin-top:6px">' + t + (t === 1 ? " voto" : " votos") + '</div>';
  }

  function cartaz(x, rotulo, sub) {
    var c = "#141210"; try { c = (typeof teamColor === "function" && teamColor(x.equipa)) || c; } catch (e) { }
    var ink = "#fff"; try { ink = inkOn(c); } catch (e) { }
    return '<div class="hj-poster" style="background:linear-gradient(160deg,' + c + ' 0%,#141210 135%);color:' + ink + '">' +
      '<div class="hj-pk">' + E(rotulo) + '</div><div class="hj-pbody">' +
      foto({ jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id }, "hj-ph big") +
      '<div class="hj-pn">' + E(x.jogador) + '</div><div class="hj-pe">' + E(x.equipa || "") + '</div></div><div class="hj-ps">' + sub + '</div></div>';
  }

  function cartaoJogo(j) {
    var k = String(j.id), rows = ST.resumo[k] || [], meu = ST.meus[k], vivo = j.estado === "in";
    var est = vivo ? '<span class="hj-live">● ' + E(j.ht ? "Intervalo" : (j.relogio || "Ao vivo")) + '</span>' : '<span class="muted">Terminado</span>';
    var h = '<div class="card hj-card" data-j="' + E(k) + '"><div class="hj-top"><span class="muted">' + E(j.liga || "") + '</span>' + est + '</div>' +
      '<div class="hj-score"><span>' + E(short(j.casa)) + '</span><b>' + E(j.golos_casa) + '–' + E(j.golos_fora) + '</b><span>' + E(short(j.fora)) + '</span></div>';
    var lid = sorted(rows)[0];
    if (lid) h += cartaz(lid, '👑 Homem do jogo', pcts(Number(lid.votos), total(rows)) + '% dos votos · ' + lid.votos + (Number(lid.votos) === 1 ? ' voto' : ' votos'));
    h += '<div class="hj-res" style="margin-top:10px">' + barras(rows, meu) + '</div>';
    if (ST.aberto === k) {
      var c = ST.cand[k];
      h += '<div class="hj-esc"><div style="font-weight:800;margin:10px 0 6px">' + (meu ? "Mudar o meu voto" : "Quem foi o homem do jogo?") + '</div>';
      if (!c) h += '<div class="muted">A carregar jogadores…</div>';
      else if (!c.length) h += '<div class="muted">Os jogadores ainda não estão disponíveis. Tenta daqui a pouco.</div>';
      else {
        [true, false].forEach(function (casa) {
          h += '<div class="hj-eq">' + E(short(casa ? j.casa : j.fora)) + '</div><div class="hj-grid">' +
            c.filter(function (p) { return p.casa === casa; }).map(function (p) {
              return '<button type="button" class="hj-pl' + (String(meu) === p.id ? " sel" : "") + '" data-v="' + E(p.id) + '">' + foto(p) + '<span>' + E(p.nome) + '</span></button>';
            }).join("") + '</div>';
        });
      }
      h += '<button type="button" class="btn sec" data-fechar="1" style="margin-top:10px">Fechar</button></div>';
    } else {
      h += '<button type="button" class="btn" data-abrir="1" style="margin-top:10px;width:100%">' + (meu ? "Mudar o meu voto" : "🗳️ Votar") + '</button>';
    }
    return h + '</div>';
  }

  /* resumo por dia: homem do dia + mais votado de cada jogo */
  function resumoDia(lista) {
    var agg = {}, tj = [];
    lista.forEach(function (j) {
      var rows = ST.resumo[String(j.id)] || [], t = total(rows);
      rows.forEach(function (x) {
        var key = x.jogador_id + "|" + x.jogador, o = agg[key] = agg[key] || { jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id, votos: 0, jogo: j };
        o.votos += Number(x.votos);
      });
      var top = sorted(rows)[0]; if (top) tj.push({ j: j, top: top, p: pcts(Number(top.votos), t) });
    });
    var rank = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.votos - a.votos; });
    return { rank: rank, tj: tj };
  }

  function render() {
    var el = sec(); if (!el) return;
    var todos = elegiveis(), alvo = ST.dia === "hoje" ? hojeKey() : ontemKey();
    var lista = todos.filter(function (j) { return diaDe(j) === alvo; });
    var h = '<div class="card"><h2 style="margin:0 0 4px">🏅 Homem do jogo</h2><div class="muted" style="font-size:13px">Vota no melhor jogador de cada jogo a partir do minuto 70. Podes mudar o teu voto enquanto a votação estiver aberta (até 30 horas depois do início).</div>' +
      '<div class="chips" style="margin-top:10px;display:flex;gap:6px"><button type="button" class="chip' + (ST.dia === "hoje" ? " on" : "") + '" data-dia="hoje">Hoje</button><button type="button" class="chip' + (ST.dia === "ontem" ? " on" : "") + '" data-dia="ontem">Ontem</button></div></div>';
    if (!user()) h += '<div class="card" style="border-left:4px solid var(--accent)">Para votar precisas de uma conta (é grátis). <button type="button" class="btn" data-login="1" style="margin-left:6px">Entrar</button></div>';
    if (ST.erro) h += '<div class="card muted">' + E(ST.erro) + '</div>';
    if (!lista.length) {
      h += '<div class="card muted">' + (ST.dia === "hoje" ? "Ainda não há jogos com votação aberta. A votação abre ao minuto 70 de cada jogo." : "Ontem não houve jogos com votação.") + '</div>';
    } else {
      var rd = resumoDia(lista);
      h += '<div class="card"><div style="font-weight:800;margin-bottom:8px">👑 Homem do dia</div>';
      if (rd.rank[0]) {
        var r0 = rd.rank[0];
        h += cartaz(r0, '👑 Homem do dia', r0.votos + (r0.votos === 1 ? ' voto' : ' votos') + ' em ' + lista.length + (lista.length === 1 ? ' jogo' : ' jogos'));
        if (rd.rank.length > 1) h += '<div class="muted" style="font-size:13px;margin-top:6px">A seguir: ' + rd.rank.slice(1, 4).map(function (x) { return E(x.jogador) + " (" + x.votos + ")"; }).join(" · ") + '</div>';
      } else h += '<div class="muted" style="font-size:13px">Ainda sem votos.</div>';
      h += '</div>';
      if (rd.tj.length) {
        h += '<div class="card"><div style="font-weight:800;margin-bottom:8px">Mais votado de cada jogo</div>' + rd.tj.map(function (x) {
          return '<div class="hj-lin"><span class="muted">' + E(short(x.j.casa)) + ' ' + E(x.j.golos_casa) + '–' + E(x.j.golos_fora) + ' ' + E(short(x.j.fora)) + '</span><b>' + E(x.top.jogador) + ' · ' + x.p + '%</b></div>';
        }).join("") + '</div>';
      }
      h += lista.map(cartaoJogo).join("");
    }
    css(); el.innerHTML = h;
  }

  function css() {
    if (document.getElementById("hjCss")) return;
    var st = document.createElement("style"); st.id = "hjCss"; st.textContent =
      '#homem .hj-card{margin-top:12px}#homem .hj-top{display:flex;justify-content:space-between;font-size:13px}' +
      '#homem .hj-live{color:var(--accent);font-weight:800}#homem .hj-score{display:flex;align-items:center;justify-content:center;gap:12px;margin:8px 0 12px;font-weight:700}#homem .hj-score b{font-size:22px}' +
      '#homem .hj-bar{position:relative;border:1px solid var(--line,#ddd);border-radius:10px;margin-bottom:6px;overflow:hidden}#homem .hj-bar.eu{border-color:var(--accent)}' +
      '#homem .hj-fill{position:absolute;inset:0 auto 0 0;background:var(--accent);opacity:.18}#homem .hj-in{position:relative;display:flex;align-items:center;gap:8px;padding:6px 10px}' +
      '#homem .hj-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#homem .hj-n i{font-weight:400;font-size:12px}' +
      '#homem .hj-ph{width:30px;height:30px;border-radius:50%;object-fit:cover;background:#ddd;display:inline-flex;align-items:center;justify-content:center;font-weight:800;flex:none}' +
      '#homem .hj-eq{font-weight:800;margin:10px 0 6px;font-size:13px}#homem .hj-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}' +
      '#homem .hj-pl{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border:1px solid var(--line,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer}' +
      '#homem .hj-pl.sel{border-color:var(--accent);background:rgba(0,0,0,.05)}#homem .hj-pl span:last-child{text-align:center;line-height:1.15}#homem .hj-pl .hj-ph{width:44px;height:44px}' +
      '#homem .hj-poster{border-radius:16px;padding:14px;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.25);position:relative;overflow:hidden}' +
      '#homem .hj-pk{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;opacity:.9}' +
      '#homem .hj-pbody{display:flex;flex-direction:column;align-items:center;gap:4px;margin:10px 0 6px}' +
      '#homem .hj-ph.big{width:96px;height:96px;border:3px solid rgba(255,255,255,.85);color:#222}' +
      '#homem .hj-pn{font-family:Georgia,serif;font-size:24px;font-weight:800;line-height:1.1}#homem .hj-pe{font-size:13px;opacity:.85}' +
      '#homem .hj-ps{font-size:13px;font-weight:700;background:rgba(0,0,0,.28);display:inline-block;padding:4px 12px;border-radius:999px}' +
      '#homem .hj-champ{display:flex;align-items:center;gap:10px}#homem .hj-champ .hj-ph{width:52px;height:52px}' +
      '#homem .hj-lin{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid var(--line,#eee);font-size:14px}' +
      '';
    document.head.appendChild(st);
  }

  async function votar(j, id) {
    var c = (ST.cand[String(j.id)] || []).find(function (p) { return p.id === id; }); if (!c) return;
    if (!user()) { if (window.openAuthModal) openAuthModal("login"); return; }
    try {
      var cl = await cliente();
      var r = await cl.rpc("hj_votar", { p_jogo: String(j.id), p_inicio: ini(j).toISOString(), p_jogador_id: c.id, p_jogador: c.nome, p_equipa: c.eq, p_liga: j.liga || "", p_casa: j.casa, p_fora: j.fora });
      if (r.error) throw new Error(r.error.message);
      ST.aberto = null; await carregarVotos(); render();
    } catch (e) {
      var m = String(e.message || e); if (/not authenticated|jwt|login/i.test(m)) { openAuthModal("login"); return; }
      alert(m.length < 120 ? m : "Não foi possível guardar o voto. Tenta outra vez.");
    }
  }

  function ligar() {
    var el = sec(); if (!el || el._hj) return; el._hj = 1;
    el.addEventListener("click", async function (ev) {
      var t = ev.target.closest("button"); if (!t) return;
      if (t.dataset.dia) { ST.dia = t.dataset.dia; render(); return; }
      if (t.dataset.login) { if (window.openAuthModal) openAuthModal("login"); return; }
      var card = t.closest(".hj-card"), j = card && elegiveis().find(function (x) { return String(x.id) === card.dataset.j; });
      if (t.dataset.fechar) { ST.aberto = null; render(); return; }
      if (t.dataset.abrir && j) {
        if (!user()) { if (window.openAuthModal) openAuthModal("login"); return; }
        ST.aberto = String(j.id); render();
        try { await candidatos(j); } catch (e) { ST.cand[String(j.id)] = []; }
        render(); return;
      }
      if (t.dataset.v && j) votar(j, t.dataset.v);
    });
  }

  async function abrir() {
    ligar(); render();
    await carregarVotos(); render();
    clearInterval(T);
    T = setInterval(async function () {
      var s = sec(); if (!s || !s.classList.contains("on")) { clearInterval(T); return; }
      if (ST.aberto) return;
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
