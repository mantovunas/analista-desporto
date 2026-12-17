/* Radar do Golo · Prolongamento e grandes penalidades.
   A ESPN dá o resultado aos 120' (ex.: 0–0) e o desempate à parte. Aqui guardamos esse desempate
   (também no telemóvel, para não se perder) e mostramos "0–0 (4–3 g.p.)" onde quer que o resultado apareça. */
(function () {
  var KEY = "pen_v1", REG = [];
  try { REG = JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (e) { REG = []; }
  var corte = Date.now() - 400 * 864e5; REG = REG.filter(function (x) { return x.t > corte; });
  function guarda() { try { localStorage.setItem(KEY, JSON.stringify(REG.slice(-600))); } catch (e) { } }
  function ts(x) { var v = x && (x.inicio_utc || x.data_utc || x.data || x.date); var t = Date.parse(v); return isNaN(t) ? null : t; }
  /* o = { pc, pf, tipo: "pen" | "aet" } */
  window.__regPen = function (casa, fora, quando, o) {
    var t = typeof quando === "number" ? quando : Date.parse(quando); if (!casa || !fora || isNaN(t) || !o || !o.tipo) return;
    var e = REG.find(function (x) { return Math.abs(x.t - t) < 40 * 36e5 && x.c === casa && x.f === fora; });
    if (e) { e.tipo = o.tipo; if (o.pc != null && o.pc !== "") { e.pc = o.pc; e.pf = o.pf; } e.t = t; }
    else REG.push({ c: casa, f: fora, t: t, tipo: o.tipo, pc: o.pc == null ? null : o.pc, pf: o.pf == null ? null : o.pf });
    guarda();
  };
  function eq(a, b) { try { return a === b || (typeof mesmo === "function" ? mesmo(a, b) : false); } catch (e) { return false; } }
  window.PEN = function (x) {
    if (!x || !x.casa) return null; var t = ts(x);
    for (var i = REG.length - 1; i >= 0; i--) { var r = REG[i]; if (t !== null && Math.abs(r.t - t) > 40 * 36e5) continue; if (eq(r.c, x.casa) && eq(r.f, x.fora)) return r; }
    return null;
  };
  /* texto simples a juntar ao resultado */
  window.PSTT = function (x) {
    var p = window.PEN(x); if (!p) return "";
    if (p.tipo === "pen") return p.pc != null ? " (" + p.pc + "–" + p.pf + " g.p.)" : " (g.p.)";
    return " (a.p.)";
  };
  /* versão para HTML: fica entre parêntesis e mais pequena do que o resultado */
  window.PST = function (x) {
    var t = window.PSTT(x); return t ? '<span class="pst">' + t + "</span>" : "";
  };
  try {
    var st = document.createElement("style");
    st.textContent = ".pst{font-size:.62em;font-weight:600;opacity:.8;white-space:nowrap;letter-spacing:0;margin-left:.15em}";
    (document.head || document.documentElement).appendChild(st);
  } catch (e) { }
  /* quem passou (A = casa, B = fora, "") para o quadro das taças, usando penáltis quando há empate */
  window.PENVENC = function (x) { var p = window.PEN(x); if (!p || p.tipo !== "pen" || p.pc == null) return ""; return p.pc > p.pf ? "casa" : p.pc < p.pf ? "fora" : ""; };
  /* leitura de um evento da ESPN */
  window.__penDeEvento = function (ev, casa, fora) {
    try {
      var c = (ev.competitions || [])[0]; if (!c) return;
      var st = ((ev.status || c.status || {}).type) || {}, nome = String(st.name || st.description || "").toUpperCase();
      var H = null, A = null; (c.competitors || []).forEach(function (x) { if (x.homeAway === "home") H = x; else if (x.homeAway === "away") A = x; });
      if (!H || !A) return;
      var sc = function (x) { var v = x.shootoutScore != null ? x.shootoutScore : (x.shootout && x.shootout.score); var n = parseInt(v, 10); return isNaN(n) ? null : n; };
      var pc = sc(H), pf = sc(A);
      if (/PEN|SHOOTOUT/.test(nome) || (pc !== null && pf !== null && (pc || pf))) window.__regPen(casa, fora, ev.date, { tipo: "pen", pc: pc, pf: pf });
      else if (/AET|EXTRA/.test(nome) || /extra time|after extra/i.test(String(st.detail || st.shortDetail || ""))) window.__regPen(casa, fora, ev.date, { tipo: "aet" });
    } catch (e) { }
  };
})();
