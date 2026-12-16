/* Radar do Golo · "A minha equipa": escolha de equipa nova (grelha de emblemas + pesquisa)
   e troca rápida entre as equipas usadas recentemente. */
(function () {
  "use strict";
  var REC = "radar_equipas_recentes";
  function lerRec() { try { return JSON.parse(localStorage.getItem(REC) || "[]").filter(Boolean).slice(0, 5); } catch (e) { return []; } }
  function gravaRec(t) { if (!t) return; var l = lerRec().filter(function (x) { return x !== t; }); l.unshift(t); try { localStorage.setItem(REC, JSON.stringify(l.slice(0, 5))); } catch (e) { } }

  var setOrig = window.setTeam;
  window.setTeam = function (t) { setOrig(t); gravaRec(t); };
  try { var a = getTeam(); if (a) gravaRec(a); } catch (e) { }


  /* Lista de clubes por liga só com os clubes da época atual (a lista do bot traz clubes descidos/antigos) */
  var TAM = { "Premier League": 20, "La Liga": 20, "Serie A": 20, "Bundesliga": 18, "Ligue 1": 18, "Liga Portugal": 18, "Eredivisie": 18, "Championship": 24, "Brasileirão": 20 };
  var teamIndexOrig = window.teamIndex;
  window.teamIndex = function () {
    var idx = teamIndexOrig(), real = {}, hoje = new Date(), ano = hoje.getUTCMonth() >= 6 ? hoje.getUTCFullYear() : hoje.getUTCFullYear() - 1, corte = Date.UTC(ano, 6, 1);
    try { getJogosBase().forEach(function (j) { var t = Date.parse(j.inicio_utc || j.data_utc || j.data || ""); if (t && t < corte) return; (real[j.liga] = real[j.liga] || []).push(j.casa, j.fora); }); } catch (e) { }
    var chave = function (t) { var u = ""; try { u = clubIconUrl(t); } catch (e) { } return /_sem_emblema/.test(u) || !u ? "n:" + normalizaEquipa(t) : u; };
    Object.keys(idx).forEach(function (l) {
      var N = TAM[l], R = real[l]; if (!N || !R) return;
      var uniq = [], vis = {}; R.forEach(function (t) { if (!t) return; var k = chave(t), n = "n:" + normalizaEquipa(t); if (vis[k] || vis[n]) return; vis[k] = vis[n] = 1; uniq.push(t); });
      /* junta variantes do mesmo clube: "PSV" / "PSV Eindhoven", "Como" / "Como 1907", "Zwolle" / "PEC Zwolle" */
      var GEN = /^(paris|manchester|real|atletico|sporting|inter|union|olympique|borussia|west|sheffield|nottingham|athletic|racing|dynamo|aston|milan|madrid|united|city|newcastle united)$/;
      var tk = function (t) { return normalizaEquipa(t).split(" ").filter(Boolean); };
      uniq = uniq.filter(function (a) { var ta = tk(a); if (ta.length !== 1 || GEN.test(ta[0])) return true; return !uniq.some(function (b) { if (b === a) return false; var tb = tk(b); return tb.length > ta.length && tb.indexOf(ta[0]) > -1; }); });
      if (uniq.length >= Math.ceil(N * 0.85)) {
        var out = uniq.slice();
        idx[l] = out.sort(function (a, b) { return short(a).localeCompare(short(b), "pt"); });
      }
    });
    return idx;
  };

  var css = document.createElement("style");
  css.textContent = [
    /* banner */
    ".tbanner{border-radius:22px;padding:20px 22px 22px!important}",
    ".tbanner:after{content:'';position:absolute;inset:0;background:radial-gradient(120% 90% at 100% 0%,rgba(255,255,255,.22),transparent 55%);pointer-events:none}",
    ".tbanner>*{position:relative;z-index:1}",
    ".tb-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
    ".tb-sw{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
    ".tb-chip{width:38px;height:38px;border-radius:50%;border:2px solid transparent;background:rgba(255,255,255,.9);display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;transition:transform .15s,border-color .15s}",
    ".tb-chip:hover{transform:translateY(-2px) scale(1.06)}.tb-chip.on{border-color:currentColor;box-shadow:0 0 0 2px rgba(255,255,255,.55)}",
    ".tb-chip .club-icon-wrap,.tb-chip img{width:24px!important;height:24px!important}",
    ".tb-btn{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:9px 16px;font:inherit;font-size:13px;font-weight:800;letter-spacing:.02em;cursor:pointer;background:rgba(255,255,255,.18);backdrop-filter:blur(6px);border:1.5px solid currentColor;color:inherit;transition:background .15s,transform .15s}",
    ".tb-btn:hover{background:rgba(255,255,255,.32);transform:translateY(-1px)}",
    "@media(min-width:900px){.tbanner{padding:26px 34px 30px!important}.tbanner .team-name-large{font-size:clamp(44px,5vw,72px)}.tbanner .team-logo-right .club-icon,.tbanner .team-logo-right img{width:190px!important;height:190px!important}}",
    /* seletor */
    "dialog#dlg:has(.tp){width:min(94vw,780px)!important;max-height:90dvh!important;padding:0!important;overflow:hidden!important}",
    ".tp{display:flex;flex-direction:column;max-height:90dvh}",
    ".tp-h{padding:20px 22px 10px}.tp-h h3{margin:0;font-family:var(--serif);font-size:26px;letter-spacing:-.02em}",
    ".tp-s{margin:12px 0 0;position:relative}.tp-s input{width:100%;box-sizing:border-box;padding:13px 16px 13px 42px;border-radius:14px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:16px}",
    ".tp-s:before{content:'🔎';position:absolute;left:14px;top:50%;transform:translateY(-50%);font-size:16px}",
    ".tp-l{flex:0 0 auto;min-height:52px;display:flex;gap:8px;overflow-x:auto;padding:10px 22px;scrollbar-width:none}.tp-l::-webkit-scrollbar{display:none}",
    ".tp-l button{flex:0 0 auto;white-space:nowrap;line-height:1.2;height:36px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:8px 14px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}",
    ".tp-l button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}",
    ".tp-g{flex:1;overflow-y:auto;padding:6px 22px 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;align-content:start;min-height:200px}",
    "@media(min-width:640px){.tp-g{grid-template-columns:repeat(5,1fr)}}",
    ".tp-t{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 6px 10px;border-radius:16px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font:inherit;transition:transform .15s,border-color .15s,box-shadow .15s}",
    ".tp-t:hover{transform:translateY(-2px);border-color:var(--ink)}",
    ".tp-t.on{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 25%,transparent);background:color-mix(in srgb,var(--accent) 7%,var(--card))}",
    ".tp-t span.n{font-size:12px;font-weight:800;line-height:1.15;text-align:center;overflow-wrap:anywhere}",
    ".tp-t small{font-size:10px;color:var(--muted);margin-top:-4px}",
    ".tp-f{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:14px 22px;border-top:1px solid var(--line);background:var(--card)}",
    ".tp-f .sel{font-weight:800;font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".tp-f .ctas{display:flex;gap:8px;margin:0}",
    "@media(max-width:560px){.tp-f{flex-wrap:wrap}.tp-f .sel{flex:1 0 100%}.tp-f .ctas{flex:1 0 100%}.tp-f .ctas .btn{flex:1}}",
    ".tp-vazio{grid-column:1/-1;text-align:center;color:var(--muted);padding:30px 0}"
  ].join("\n");
  document.head.appendChild(css);

  window.teamBanner = function (team) {
    var c = teamColor(team) || "#141210", ink = inkOn(c);
    var icon = clubIconImg(team, 160, { noBg: true, noWrap: true, radius: 0, shadow: false });
    var rec = lerRec().filter(function (t) { return t !== team; }).slice(0, 4);
    var chips = rec.map(function (t) { return '<button class="tb-chip" data-team="' + esc(t) + '" title="' + esc(short(t)) + '" aria-label="Mudar para ' + esc(short(t)) + '">' + clubIconImg(t, 24) + "</button>"; }).join("");
    return '<div class="tbanner" style="background:' + c + ";color:" + ink + ';min-height:180px">' +
      '<div class="tb-top"><div class="tk">A tua equipa</div><div class="tb-sw">' + chips + '<button class="tb-btn" id="pick" type="button">⇄ Trocar de equipa</button></div></div>' +
      '<div class="tn-banner"><div class="team-info-left"><div class="team-name-large">' + esc(short(team)) + '</div></div><div class="team-logo-right">' + icon + "</div></div></div>";
  };

  window.bindTeamButtons = function () {
    var b = document.getElementById("pick"); if (b) b.onclick = function () { openTeamDialog(false); };
    document.querySelectorAll(".tb-chip").forEach(function (x) {
      x.onclick = function () { setTeam(x.dataset.team); try { updateTeamBtn(); } catch (e) { } draw(); };
    });
  };

  window.openTeamDialog = function (first) {
    var d = document.getElementById("dlg"), cur = getTeam(), idx = teamIndex(), ligas = Object.keys(idx).sort(ligaCmp);
    var sel = cur, ligaSel = ligas.find(function (l) { return idx[l].some(function (t) { return t === cur || (cur && mesmo(t, cur)); }); }) || ligas[0] || "", q = "";
    if (!ligas.length) {
      d.innerHTML = '<div class="tp"><div class="tp-h"><h3>A tua equipa favorita</h3><p class="muted">As equipas aparecem assim que houver dados de jogos.</p></div><div class="tp-f"><span></span><div class="ctas"><button class="btn sec" id="tc" type="button">Fechar</button></div></div></div>';
      d.querySelector("#tc").onclick = function () { d.close(); }; if (!d.open) d.showModal(); return;
    }
    d.innerHTML = '<form method="dialog" class="tp" id="tf"><div class="tp-h"><h3>' + (first ? "Bem-vindo ao Radar do Golo 👋" : "Escolhe a tua equipa") + "</h3>" +
      '<div class="muted" style="margin-top:4px;font-size:13px">' + (first ? "Vês aqui o próximo jogo, a forma e as hipóteses na época. " : "") + 'Fica guardada neste dispositivo.</div>' +
      '<div class="tp-s"><input id="tq" type="search" placeholder="Procurar clube…" autocomplete="off"></div></div>' +
      '<div class="tp-l" id="tl"></div><div class="tp-g" id="tg"></div>' +
      '<div class="tp-f"><span class="sel" id="ts"></span><div class="ctas">' + (cur ? '<button class="btn sec" type="button" id="tr">Remover</button>' : "") +
      '<button class="btn sec" type="button" id="tc">' + (first ? "Agora não" : "Fechar") + '</button><button class="btn" type="submit" id="tk">Guardar</button></div></div></form>';
    var nl = d.querySelector("#tl"), ng = d.querySelector("#tg"), ns = d.querySelector("#ts"), nk = d.querySelector("#tk");
    function pinta() {
      nl.innerHTML = ligas.map(function (l) { return '<button type="button" data-l="' + esc(l) + '" class="' + (!q && l === ligaSel ? "on" : "") + '">' + esc(l) + "</button>"; }).join("");
      var lista;
      if (q) {
        var nq = q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), vistos = {}; lista = [];
        ligas.forEach(function (l) { idx[l].forEach(function (t) { var n = (t + " " + short(t)).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); if (n.indexOf(nq) > -1 && !vistos[t]) { vistos[t] = 1; lista.push([t, l]); } }); });
      } else lista = (idx[ligaSel] || []).map(function (t) { return [t, ligaSel]; });
      ng.innerHTML = lista.length ? lista.map(function (p) { return '<button type="button" class="tp-t ' + (p[0] === sel || (sel && mesmo(p[0], sel)) ? "on" : "") + '" data-t="' + esc(p[0]) + '"><span class="team-icon">' + clubIconImg(p[0], 44) + '</span><span class="n">' + esc(short(p[0])) + "</span>" + (q ? "<small>" + esc(p[1]) + "</small>" : "") + "</button>"; }).join("") : '<div class="tp-vazio">Nenhum clube encontrado.</div>';
      ns.textContent = sel ? "⭐ " + short(sel) : "Escolhe um clube"; nk.disabled = !sel;
    }
    nl.onclick = function (e) { var b = e.target.closest("button[data-l]"); if (!b) return; ligaSel = b.dataset.l; q = ""; d.querySelector("#tq").value = ""; pinta(); };
    function guarda() { if (!sel) return; setTeam(sel); try { localStorage.setItem("radar_visto", "1"); } catch (e) { } d.close(); try { updateTeamBtn(); } catch (e) { } draw(); var nb = document.querySelector('nav button[data-t="equipa"]'); if (nb) nb.click(); }
    ng.onclick = function (e) { var b = e.target.closest("button[data-t]"); if (!b) return; sel = b.dataset.t; pinta(); };
    ng.ondblclick = function (e) { var b = e.target.closest("button[data-t]"); if (b) { sel = b.dataset.t; guarda(); } };
    d.querySelector("#tq").oninput = function (e) { q = e.target.value.trim(); pinta(); };
    d.querySelector("#tc").onclick = function () { if (first) { try { localStorage.setItem("radar_visto", "1"); } catch (e) { } } d.close(); };
    var tr = d.querySelector("#tr"); if (tr) tr.onclick = function () { setTeam(""); d.close(); try { updateTeamBtn(); } catch (e) { } draw(); };
    d.querySelector("#tf").onsubmit = function (e) { e.preventDefault(); guarda(); };
    pinta(); if (!d.open) d.showModal();
    try { var on = nl.querySelector("button.on"); if (on) nl.scrollLeft = on.offsetLeft - 22; } catch (e) { }
  };
})();
