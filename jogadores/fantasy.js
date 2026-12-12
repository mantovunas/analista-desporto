/* ============================================================
   Radar do Golo - FANTASY (login, equipa, ligas privadas, classificações)
   Ficheiro carregado DEPOIS do script principal do index.html e
   substitui as funções antigas do Fantasy (renderFantasyHub, openAuthModal, ...).
   Fala com o Supabase só através de funções seguras (RPC) criadas em supabase_fantasy.sql.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- constantes ---------- */
  var MINS = { GR: 1, DEF: 3, MED: 2, AVA: 1 };
  var MAXS = { GR: 1, DEF: 5, MED: 5, AVA: 3 };
  var POS_NOME = { GR: "Guarda-redes", DEF: "Defesas", MED: "Médios", AVA: "Avançados" };
  var POS_ORDEM = ["GR", "DEF", "MED", "AVA"];
  var MAX_CLUBE = 3, N_TOTAL = 11, ORC_DEFAULT = 100;

  var FG = {
    cat: null, byId: {}, orc: ORC_DEFAULT, rondasCat: [],
    ronda: null,                // {id, bloqueio, fim} editável
    rondaRef: null,             // última ronda já fechada (para ver equipas)
    draft: { ids: [], cap: null }, guardada: null, sujo: false,
    aba: "inicio", erroCat: null,
    f: { pos: "", clube: "", liga: "", q: "", ord: "pr", n: 30 },
    ligas: null, ligaAberta: null, classLiga: {}, geral: null, hist: null, perfil: null,
    tick: null, msg: ""
  };
  window.__FG = FG;

  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function agora() { return Date.now(); }
  function fmtData(iso) {
    try {
      return new Date(iso).toLocaleString("pt-PT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" });
    } catch (e) { return iso; }
  }
  function sb() { return (typeof supabaseClient !== "undefined") ? supabaseClient : null; }
  function user() { return (typeof currentUser !== "undefined") ? currentUser : null; }
  function setUser(u) { try { currentUser = u; } catch (e) { } }

  /* ---------- estilos ---------- */
  var css = [
    ".fg{padding-top:12px}.fg h3{margin:0 0 8px;font-size:16px}",
    ".fg .row{display:flex;align-items:center;gap:8px}.fg .sp{flex:1}.fg .tiny{font-size:11px;color:var(--muted)}",
    ".fg-bar{height:8px;background:var(--line);border-radius:6px;overflow:hidden;margin:6px 0}.fg-bar>i{display:block;height:100%;background:var(--good)}",
    ".fg-bar.over>i{background:var(--bad)}",
    ".fg-slot{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;margin:6px 0;background:var(--card)}",
    ".fg-slot.vazio{border-style:dashed;color:var(--muted)}",
    ".fg-slot b{font-size:14px}.fg-pr{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}",
    ".fg-cap{border:1px solid var(--accent);color:var(--accent);background:transparent;border-radius:50%;width:26px;height:26px;font-weight:800;cursor:pointer;font-size:12px;padding:0}",
    ".fg-cap.on{background:var(--accent);color:#fff}",
    ".fg-x{border:0;background:transparent;color:var(--bad);font-size:18px;cursor:pointer;padding:0 4px}",
    ".fg-pl{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}",
    ".fg-pl:last-child{border-bottom:0}",
    ".fg-ph{width:34px;height:34px;border-radius:50%;background:var(--line);object-fit:cover;flex:0 0 34px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--muted)}",
    ".fg-pos{font-size:10px;font-weight:800;padding:1px 6px;border-radius:6px;background:var(--line);color:var(--ink)}",
    ".fg-add{border:1px solid var(--accent);background:transparent;color:var(--accent);border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer}",
    ".fg-add:disabled{opacity:.35;cursor:not-allowed}",
    ".fg select,.fg input[type=text],.fg input[type=search]{font:inherit;font-size:14px;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink);min-width:0}",
    ".fg-filtros{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}.fg-filtros input{grid-column:1/-1}",
    ".fg-tbl{width:100%;border-collapse:collapse;font-size:14px}.fg-tbl td,.fg-tbl th{padding:8px 4px;border-bottom:1px solid var(--line);text-align:left}",
    ".fg-tbl td.n,.fg-tbl th.n{text-align:right;font-variant-numeric:tabular-nums}.fg-tbl tr.eu{background:rgba(109,74,255,.08);font-weight:700}",
    ".fg-aviso{padding:10px 12px;border-radius:10px;background:rgba(217,163,0,.12);border:1px solid var(--draw);font-size:13px;margin-bottom:10px}",
    ".fg-ok{padding:10px 12px;border-radius:10px;background:rgba(31,138,76,.1);border:1px solid var(--good);font-size:13px;margin-bottom:10px}",
    ".fg-err{padding:10px 12px;border-radius:10px;background:rgba(201,55,44,.1);border:1px solid var(--bad);font-size:13px;margin-bottom:10px}",
    ".fg-code{font-family:monospace;font-size:20px;font-weight:800;letter-spacing:.2em}",
    ".fg-link{background:none;border:0;color:var(--accent);font:inherit;font-weight:700;cursor:pointer;padding:0;text-decoration:underline}",
    ".fg-inp{width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);box-sizing:border-box}",
    "#loginBtn{position:absolute;right:0;padding:4px 10px;font-size:11px;font-weight:700}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* ---------- mensagens de erro em português ---------- */
  function erroPT(e) {
    var m = String((e && (e.message || e.error_description || e.msg)) || e || "");
    var l = m.toLowerCase();
    if (l.indexOf("invalid login") >= 0) return "Email ou palavra-passe errados.";
    if (l.indexOf("already registered") >= 0 || l.indexOf("already been registered") >= 0) return "Já existe uma conta com este email. Tenta entrar.";
    if (l.indexOf("not confirmed") >= 0) return "Ainda não confirmaste o email. Abre o email que te enviámos (vê também o spam) e clica na ligação.";
    if (l.indexOf("rate limit") >= 0 || l.indexOf("too many") >= 0 || l.indexOf("security purposes") >= 0) return "Demasiadas tentativas/emails seguidos. Espera alguns minutos e tenta outra vez.";
    if (l.indexOf("password should") >= 0 || l.indexOf("weak") >= 0) return "A palavra-passe é fraca. Usa pelo menos 8 caracteres com letras e números.";
    if (l.indexOf("valid email") >= 0 || l.indexOf("invalid email") >= 0) return "Esse email não parece válido.";
    if (l.indexOf("failed to fetch") >= 0 || l.indexOf("networkerror") >= 0 || l.indexOf("load failed") >= 0) return "Sem ligação ao servidor. Verifica a internet e tenta outra vez.";
    if (l.indexOf("jwt") >= 0 || l.indexOf("not authenticated") >= 0) return "A sessão expirou. Entra outra vez.";
    if (l.indexOf("does not exist") >= 0 || l.indexOf("could not find the function") >= 0 || l.indexOf("schema cache") >= 0) return "A base de dados do Fantasy ainda não está instalada (falta correr o ficheiro supabase_fantasy.sql no Supabase).";
    return m || "Ocorreu um erro. Tenta outra vez.";
  }
  async function rpc(nome, args) {
    var c = await initSupabase();
    if (!c) throw new Error("Sem ligação ao servidor.");
    var r = await c.rpc(nome, args || {});
    if (r.error) throw new Error(r.error.message || "Erro");
    return r.data;
  }

  /* ---------- Supabase (substitui o antigo) ---------- */
  var _initP = null;
  window.initSupabase = function () {
    if (sb()) return Promise.resolve(sb());
    if (_initP) return _initP;
    _initP = (async function () {
      if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) { console.warn("[Fantasy] Falta SUPABASE_URL/ANON_KEY em config.js"); return null; }
      try {
        var mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
        var c = mod.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
        supabaseClient = c;
        var s = await c.auth.getSession();
        if (s && s.data && s.data.session) setUser(s.data.session.user);
        c.auth.onAuthStateChange(function (ev, session) {
          setUser(session ? session.user : null);
          if (ev === "PASSWORD_RECOVERY") { setTimeout(function () { abrirNovaSenha(); }, 50); }
          if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "USER_UPDATED") {
            FG.perfil = null; FG.ligas = null; FG.geral = null; FG.hist = null; FG.guardada = null; FG.classLiga = {};
            try { updateUserAvatar(); } catch (e) { }
            if (ev === "SIGNED_OUT") { FG.draft = lerRascunho(); }
            if (fantasyVisivel()) { setTimeout(function () { renderFantasyHub(); }, 0); }
          }
        });
        return c;
      } catch (e) { console.error("[Fantasy] Erro a ligar ao Supabase:", e); _initP = null; return null; }
    })();
    return _initP;
  };
  function fantasyVisivel() { var s = $("fantasy"); return !!(s && s.classList.contains("on")); }

  /* ---------- cabeçalho (avatar / botão Entrar) ---------- */
  window.updateUserAvatar = function () {
    var u = user();
    var av = $("userAvatar"), lo = $("logoutBtn"), tb = $("teamBtn"), lb = $("loginBtn");
    var md = $("mastDate"); if (md) md.style.visibility = (u && window.innerWidth < 520) ? "hidden" : "";
    if (u) {
      var nome = (FG.perfil && FG.perfil.alcunha) || (u.user_metadata && (u.user_metadata.alcunha || u.user_metadata.nickname)) || (u.email || "?").split("@")[0];
      var c = $("userAvatarCircle"), n = $("userName");
      if (c) c.textContent = String(nome).charAt(0).toUpperCase();
      if (n) n.textContent = nome;
      if (av) av.style.display = "flex";
      if (lo) { lo.style.display = "inline-flex"; lo.onclick = function () { window.logout(); }; }
      if (tb) tb.style.display = "none";
      if (lb) lb.style.display = "none";
    } else {
      if (av) av.style.display = "none";
      if (tb) tb.style.display = "inline-flex";
      if (lb) { lb.style.display = "inline-flex"; lb.onclick = function () { openAuthModal("login"); }; }
    }
  };

  window.logout = async function () {
    var c = await initSupabase();
    try { if (c) await c.auth.signOut(); } catch (e) { }
    setUser(null); FG.perfil = null;
    try { updateUserAvatar(); } catch (e) { }
    if (fantasyVisivel()) renderFantasyHub();
  };

  window.deleteAccount = async function () {
    if (!confirm("Apagar a tua conta? Isto remove o teu perfil, equipas e ligas. Não pode ser desfeito.")) return;
    if (!confirm("Tens a certeza? Todos os teus dados serão apagados para sempre.")) return;
    var c = await initSupabase(); if (!c || !user()) return;
    try {
      var s = await c.auth.getSession();
      var tk = s && s.data && s.data.session ? s.data.session.access_token : "";
      if (!tk) throw new Error("Sessão expirada. Entra outra vez e tenta de novo.");
      var r = await fetch(window.SUPABASE_URL + "/functions/v1/delete-user", {
        method: "POST", headers: { "Content-Type": "application/json", apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + tk }, body: "{}"
      });
      if (!r.ok) throw new Error("Não foi possível apagar a conta. Tenta mais tarde.");
      try { await c.auth.signOut(); } catch (e) { }
      setUser(null); FG.perfil = null;
      alert("Conta apagada.");
      try { updateUserAvatar(); } catch (e) { }
      renderFantasyHub();
    } catch (e) { alert(erroPT(e)); }
  };

  /* ---------- janela de login / criar conta ---------- */
  var authModo = "login";
  window.openAuthModal = function (modo) {
    authModo = modo || "login";
    var d = $("dlg"); if (!d) return;
    var login = authModo === "login", reset = authModo === "reset";
    var titulo = reset ? "Recuperar palavra-passe" : login ? "Entrar na conta" : "Criar conta";
    var sub = reset ? "Enviamos-te um email com uma ligação para escolheres uma nova." : login ? "Acede à tua equipa Fantasy e às tuas ligas." : "Cria a tua conta grátis para jogar Fantasy e ligas com amigos.";
    var google = window.GOOGLE_LOGIN === true
      ? '<button type="button" class="btn sec" style="width:100%;margin-bottom:12px" onclick="loginWithGoogle()">Continuar com Google</button><div class="muted" style="text-align:center;margin-bottom:10px">ou com email</div>' : "";
    d.innerHTML = '<form id="fgAuth" style="padding:22px;max-width:360px;position:relative" novalidate>' +
      '<button type="button" class="btn sec" style="position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;padding:0" aria-label="Fechar" onclick="document.getElementById(\'dlg\').close()">✕</button>' +
      '<h2 style="margin:0 0 6px;font-size:21px">' + titulo + '</h2><p class="muted" style="margin:0 0 14px">' + sub + '</p>' + (reset ? "" : google) +
      (authModo === "signup" ? '<label class="muted">Alcunha (3-20: letras, números, _ . -)</label><input class="fg-inp" id="auNick" maxlength="20" autocomplete="nickname" style="margin:4px 0 10px">' : "") +
      '<label class="muted">Email</label><input class="fg-inp" id="auEmail" type="email" autocomplete="email" style="margin:4px 0 10px">' +
      (reset ? "" : '<label class="muted">Palavra-passe' + (login ? "" : " (mín. 8 caracteres)") + '</label><input class="fg-inp" id="auPass" type="password" autocomplete="' + (login ? "current-password" : "new-password") + '" style="margin:4px 0 10px">') +
      (authModo === "signup" ? '<label class="muted">Repetir palavra-passe</label><input class="fg-inp" id="auPass2" type="password" autocomplete="new-password" style="margin:4px 0 10px">' : "") +
      '<button class="btn" type="submit" id="auGo" style="width:100%;padding:13px;margin-top:4px">' + (reset ? "Enviar email" : login ? "Entrar" : "Criar conta") + '</button>' +
      '<div id="authMsg" class="msg" style="text-align:center;min-height:20px"></div>' +
      '<p class="muted" style="text-align:center;margin:10px 0 0">' +
      (login ? '<button type="button" class="fg-link" data-m="reset">Esqueci-me da palavra-passe</button><br><br>Ainda não tens conta? <button type="button" class="fg-link" data-m="signup">Criar conta</button>'
        : '<button type="button" class="fg-link" data-m="login">Voltar a Entrar</button>') + '</p></form>';
    d.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { openAuthModal(b.getAttribute("data-m")); }; });
    $("fgAuth").onsubmit = enviarAuth;
    if (!d.open) d.showModal();
  };

  function amsg(t, ok) { var m = $("authMsg"); if (m) { m.textContent = t; m.className = "msg " + (ok ? "ok" : "err"); } }

  async function enviarAuth(ev) {
    ev.preventDefault();
    var email = ($("auEmail").value || "").trim(), pass = $("auPass") ? $("auPass").value : "";
    var go = $("auGo");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return amsg("Escreve um email válido.");
    var c = await initSupabase();
    if (!c) return amsg("Não foi possível ligar ao servidor. Tenta mais tarde.");
    go.disabled = true;
    try {
      if (authModo === "reset") {
        var rr = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (rr.error) throw rr.error;
        return amsg("Se esse email tiver conta, enviámos uma ligação para criares nova palavra-passe.", true);
      }
      if (authModo === "login") {
        if (!pass) return amsg("Escreve a palavra-passe.");
        amsg("A entrar…", true);
        var r = await c.auth.signInWithPassword({ email: email, password: pass });
        if (r.error) throw r.error;
        setUser(r.data.user);
        amsg("Sessão iniciada ✅", true);
        setTimeout(function () { $("dlg").close(); try { updateUserAvatar(); updateTeamBtn(); } catch (e) { } renderFantasyHub(); }, 600);
        return;
      }
      var nick = ($("auNick").value || "").trim(), p2 = $("auPass2").value;
      if (!/^[A-Za-z0-9_.\-]{3,20}$/.test(nick)) return amsg("Alcunha inválida: 3 a 20 caracteres, só letras, números, _ . -");
      if (pass.length < 8) return amsg("A palavra-passe precisa de pelo menos 8 caracteres.");
      if (pass !== p2) return amsg("As palavras-passe não coincidem.");
      amsg("A verificar alcunha…", true);
      var livre = await c.rpc("fg_alcunha_livre", { p_alcunha: nick });
      if (livre.error) throw livre.error;
      if (livre.data === false) return amsg("Essa alcunha já está a ser usada. Escolhe outra.");
      amsg("A criar conta…", true);
      var s = await c.auth.signUp({ email: email, password: pass, options: { data: { alcunha: nick, nickname: nick }, emailRedirectTo: location.origin + location.pathname } });
      if (s.error) throw s.error;
      if (s.data && s.data.user && s.data.user.identities && s.data.user.identities.length === 0) return amsg("Já existe uma conta com este email. Tenta entrar.");
      if (s.data && s.data.session) {
        setUser(s.data.session.user);
        amsg("Conta criada ✅ Já estás dentro!", true);
        setTimeout(function () { $("dlg").close(); try { updateUserAvatar(); updateTeamBtn(); } catch (e) { } renderFantasyHub(); }, 900);
      } else {
        amsg("Conta criada! Abre o email que te enviámos (vê o spam) e clica na ligação para confirmar. Depois entra.", true);
      }
    } catch (e) { amsg(erroPT(e)); }
    finally { if (go) go.disabled = false; }
  }
  window.handleAuthSubmit = enviarAuth;
  window.loginWithGoogle = async function () {
    var c = await initSupabase(); if (!c) return;
    var r = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
    if (r.error) amsg(erroPT(r.error));
  };

  function abrirNovaSenha() {
    var d = $("dlg"); if (!d) return;
    d.innerHTML = '<form id="fgNew" style="padding:22px;max-width:360px"><h2 style="margin:0 0 6px;font-size:21px">Nova palavra-passe</h2>' +
      '<p class="muted" style="margin:0 0 12px">Escolhe a tua nova palavra-passe (mín. 8 caracteres).</p>' +
      '<input class="fg-inp" id="np1" type="password" autocomplete="new-password" style="margin-bottom:10px"><input class="fg-inp" id="np2" type="password" autocomplete="new-password" placeholder="Repetir" style="margin-bottom:10px">' +
      '<button class="btn" type="submit" style="width:100%;padding:13px">Guardar</button><div id="authMsg" class="msg" style="text-align:center"></div></form>';
    $("fgNew").onsubmit = async function (e) {
      e.preventDefault();
      var a = $("np1").value, b = $("np2").value;
      if (a.length < 8) return amsg("Mínimo 8 caracteres.");
      if (a !== b) return amsg("As palavras-passe não coincidem.");
      try {
        var c = await initSupabase(); var r = await c.auth.updateUser({ password: a });
        if (r.error) throw r.error;
        amsg("Palavra-passe alterada ✅", true);
        setTimeout(function () { $("dlg").close(); }, 900);
      } catch (er) { amsg(erroPT(er)); }
    };
    if (!d.open) d.showModal();
  }

  /* ---------- catálogo ---------- */
  async function carregarCatalogo() {
    if (FG.cat) return;
    var r = await fetch("fantasy/jogadores_fantasy.json?t=" + Math.floor(agora() / 600000));
    if (!r.ok) throw new Error("Catálogo do Fantasy ainda não existe (corre o workflow 'Fantasy - atualizar catálogo').");
    var j = await r.json();
    if (!j.jogadores || !j.jogadores.length) throw new Error("Catálogo vazio.");
    FG.cat = j.jogadores; FG.orc = j.orcamento || ORC_DEFAULT; FG.rondasCat = j.rondas || [];
    FG.byId = {}; FG.cat.forEach(function (p) { FG.byId[p.id] = p; });
    FG.clubes = {}; FG.cat.forEach(function (p) { (FG.clubes[p.liga] = FG.clubes[p.liga] || {})[p.eq] = 1; });
  }
  async function carregarRonda() {
    var rr = null;
    try { rr = await rpc("fg_ronda_atual"); } catch (e) { rr = null; }
    if (!rr) {
      var fut = (FG.rondasCat || []).filter(function (r) { return new Date(r.bloqueio).getTime() > agora(); }).sort(function (a, b) { return a.bloqueio < b.bloqueio ? -1 : 1; });
      rr = fut[0] || null;
    }
    FG.ronda = rr;
    var pas = (FG.rondasCat || []).filter(function (r) { return new Date(r.bloqueio).getTime() <= agora(); }).sort(function (a, b) { return a.id < b.id ? 1 : -1; });
    FG.rondaRef = pas[0] ? pas[0].id : null;
  }

  /* ---------- rascunho / validação ---------- */
  function chaveRasc() { return "fg_rascunho_" + (FG.ronda ? FG.ronda.id : "x"); }
  function lerRascunho() {
    try { var o = JSON.parse(lsGet(chaveRasc()) || "null"); if (o && Array.isArray(o.ids)) return { ids: o.ids.slice(0, N_TOTAL), cap: o.cap || null }; } catch (e) { }
    return { ids: [], cap: null };
  }
  function guardarRascunho() { lsSet(chaveRasc(), JSON.stringify(FG.draft)); FG.sujo = true; }
  function jogs() { return FG.draft.ids.map(function (i) { return FG.byId[i]; }).filter(Boolean); }
  function resumo() {
    var L = jogs(), pos = { GR: 0, DEF: 0, MED: 0, AVA: 0 }, cl = {}, custo = 0;
    L.forEach(function (p) { pos[p.pos]++; cl[p.eq] = (cl[p.eq] || 0) + 1; custo += p.pr; });
    return { L: L, pos: pos, cl: cl, custo: Math.round(custo * 10) / 10 };
  }
  function podeAdicionar(p) {
    var r = resumo();
    if (FG.draft.ids.indexOf(p.id) >= 0) return "Já está na equipa";
    if (r.L.length >= N_TOTAL) return "Equipa completa";
    if (r.pos[p.pos] >= MAXS[p.pos]) return "Máx. " + MAXS[p.pos] + " " + POS_NOME[p.pos].toLowerCase();
    if ((r.cl[p.eq] || 0) >= MAX_CLUBE) return "Máx. " + MAX_CLUBE + " do mesmo clube";
    if (r.custo + p.pr > FG.orc + 1e-9) return "Sem orçamento";
    var falta = 0, np = Object.assign({}, r.pos); np[p.pos]++;
    POS_ORDEM.forEach(function (k) { falta += Math.max(0, MINS[k] - np[k]); });
    if (falta > N_TOTAL - (r.L.length + 1)) return "Não deixa lugar para as outras posições";
    return "";
  }
  function problemas() {
    var r = resumo(), out = [];
    if (r.L.length !== N_TOTAL) out.push("Faltam " + (N_TOTAL - r.L.length) + " jogadores.");
    POS_ORDEM.forEach(function (k) { if (r.pos[k] < MINS[k]) out.push("Precisas de pelo menos " + MINS[k] + " " + POS_NOME[k].toLowerCase() + "."); });
    if (!FG.draft.cap || FG.draft.ids.indexOf(FG.draft.cap) < 0) out.push("Escolhe o capitão (©).");
    if (r.custo > FG.orc) out.push("Orçamento ultrapassado.");
    return out;
  }
  function fechada() { return !FG.ronda || new Date(FG.ronda.bloqueio).getTime() <= agora(); }

  /* ---------- ações da equipa ---------- */
  function addJ(id) {
    var p = FG.byId[id]; if (!p || podeAdicionar(p)) return;
    FG.draft.ids.push(id); if (!FG.draft.cap && FG.draft.ids.length === 1) { /* sem capitão automático */ }
    guardarRascunho(); FG.msg = ""; pintarEquipa();
  }
  function remJ(id) {
    FG.draft.ids = FG.draft.ids.filter(function (x) { return x !== id; });
    if (FG.draft.cap === id) FG.draft.cap = null;
    guardarRascunho(); FG.msg = ""; pintarEquipa();
  }
  function capJ(id) { FG.draft.cap = id; guardarRascunho(); pintarEquipa(); }
  function limparEq() { if (!FG.draft.ids.length || confirm("Limpar a equipa?")) { FG.draft = { ids: [], cap: null }; guardarRascunho(); FG.msg = ""; pintarEquipa(); } }

  async function guardarEq() {
    if (!user()) { openAuthModal("login"); return; }
    var pr = problemas(); if (pr.length) { FG.msg = '<div class="fg-aviso">' + E(pr[0]) + "</div>"; pintarEquipa(); return; }
    try {
      await rpc("fg_guardar_equipa", { p_ronda: FG.ronda.id, p_jogadores: FG.draft.ids, p_capitao: FG.draft.cap });
      FG.guardada = { jogadores: FG.draft.ids.slice(), capitao: FG.draft.cap }; FG.sujo = false; FG.hist = null;
      FG.msg = '<div class="fg-ok">Equipa guardada para a ronda ' + E(FG.ronda.id) + " ✅ Podes mudá-la até ao 1.º jogo.</div>";
    } catch (e) { FG.msg = '<div class="fg-err">' + E(erroPT(e)) + "</div>"; }
    pintarEquipa();
  }

  /* ---------- UI: estrutura do hub ---------- */
  var ABAS = [["inicio", "Início"], ["equipa", "A minha equipa"], ["ligas", "Ligas"], ["class", "Classificação"], ["regras", "Regras"]];
  function subnav() {
    return '<nav class="fantasy-subnav" role="tablist" aria-label="Fantasy">' + ABAS.map(function (a) {
      return '<button role="tab" data-fg="' + a[0] + '" aria-selected="' + (FG.aba === a[0]) + '">' + a[1] + "</button>";
    }).join("") + "</nav>";
  }
  function ligarSubnav(el) {
    el.querySelectorAll("[data-fg]").forEach(function (b) { b.onclick = function () { FG.aba = b.getAttribute("data-fg"); renderFantasyHub(); window.scrollTo(0, 0); }; });
  }
  function bannerLogin() {
    if (user()) return "";
    return '<div class="card" style="padding:14px"><div class="row" style="flex-wrap:wrap"><div class="sp"><b>Joga Fantasy grátis</b><div class="muted">Cria conta para guardar a equipa e jogar com amigos. Podes montar a equipa já, sem conta.</div></div>' +
      '<button class="btn sec" id="fgBLogin">Entrar</button><button class="btn" id="fgBSign">Criar conta</button></div></div>';
  }

  window.renderFantasyHub = async function () {
    var el = $("fantasy"); if (!el) return;
    if (FG.tick) { clearInterval(FG.tick); FG.tick = null; }
    if (!FG.cat && !FG.erroCat) el.innerHTML = '<div class="fg"><div class="muted" style="text-align:center;padding:40px">A carregar Fantasy…</div></div>';
    try { await initSupabase(); } catch (e) { }
    try { await carregarCatalogo(); FG.erroCat = null; } catch (e) { FG.erroCat = e.message; }
    if (FG.erroCat) {
      el.innerHTML = '<div class="fg"><div class="card"><b>Fantasy indisponível por agora</b><div class="muted" style="margin-top:6px">' + E(FG.erroCat) + '</div><button class="btn sec" style="margin-top:10px" id="fgRetry">Tentar outra vez</button></div></div>';
      var rb = $("fgRetry"); if (rb) rb.onclick = function () { FG.erroCat = null; renderFantasyHub(); };
      return;
    }
    var primeira = !FG.ronda;
    await carregarRonda();
    if (user() && !FG.perfil) { try { FG.perfil = await rpc("fg_meu_perfil"); try { updateUserAvatar(); } catch (e) { } } catch (e) { } }
    if (FG.ronda && (primeira || FG.draftRonda !== FG.ronda.id)) {
      FG.draftRonda = FG.ronda.id; FG.draft = lerRascunho(); FG.guardada = null; FG.sujo = false;
    }
    if (user() && FG.ronda && !FG.guardada) {
      try {
        var g = await rpc("fg_minha_equipa", { p_ronda: FG.ronda.id });
        if (g) { FG.guardada = g; if (!FG.sujo) FG.draft = { ids: (g.jogadores || []).slice(), cap: g.capitao }; }
      } catch (e) { }
    }
    var corpo = "";
    if (FG.aba === "inicio") corpo = await abaInicio();
    else if (FG.aba === "equipa") corpo = abaEquipa();
    else if (FG.aba === "ligas") corpo = await abaLigas();
    else if (FG.aba === "class") corpo = await abaClass();
    else corpo = abaRegras();
    el.innerHTML = '<div class="fg">' + subnav() + '<div style="padding-top:12px">' + corpo + "</div></div>";
    ligarSubnav(el);
    var a = $("fgBLogin"); if (a) a.onclick = function () { openAuthModal("login"); };
    var b = $("fgBSign"); if (b) b.onclick = function () { openAuthModal("signup"); };
    if (FG.aba === "equipa") ligarEquipa();
    if (FG.aba === "ligas") ligarLigas();
    if (FG.aba === "inicio") ligarInicio();
    if (FG.aba === "class") ligarClass();
    iniciarTick();
  };
  window.renderFantasyTab = function () { return renderFantasyHub(); };

  function iniciarTick() {
    var c = $("fgCount"); if (!c || !FG.ronda) return;
    function t() {
      var ms = new Date(FG.ronda.bloqueio).getTime() - agora();
      if (ms <= 0) { c.textContent = "A ronda fechou"; clearInterval(FG.tick); FG.tick = null; return; }
      var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
      c.textContent = (d ? d + "d " : "") + h + "h " + m + "m " + (d ? "" : s + "s");
    }
    t(); FG.tick = setInterval(t, 1000);
  }

  /* ---------- aba Início ---------- */
  async function abaInicio() {
    var h = bannerLogin();
    if (!FG.ronda) {
      h += '<div class="card"><b>Sem ronda aberta</b><div class="muted">Não há jogos agendados nas ligas do Fantasy. Volta quando houver jornada.</div></div>';
    } else {
      var f = fechada();
      h += '<div class="card"><div class="muted">Ronda ' + E(FG.ronda.id) + "</div>" +
        (f ? '<div style="font-size:20px;font-weight:800">A ronda já fechou</div><div class="muted">A próxima abre quando houver novo calendário.</div>'
          : '<div class="muted">Fecha em</div><div id="fgCount" style="font-size:28px;font-weight:800;font-variant-numeric:tabular-nums"></div><div class="tiny">1.º jogo: ' + E(fmtData(FG.ronda.bloqueio)) + "</div>") +
        '<div style="margin-top:10px">' + (FG.guardada ? '<span class="fg-ok" style="display:inline-block;padding:4px 10px;margin:0">Equipa guardada ✅</span>' : '<span class="fg-aviso" style="display:inline-block;padding:4px 10px;margin:0">Ainda não guardaste a equipa</span>') + "</div>" +
        '<button class="btn" id="fgIrEq" style="margin-top:12px;width:100%">' + (f ? "Ver a minha equipa" : "Montar / editar equipa") + "</button></div>";
    }
    if (user()) {
      var al = (FG.perfil && FG.perfil.alcunha) || "—";
      h += '<div class="card"><h3>A minha conta</h3><div class="row"><div class="sp"><div class="muted">Email</div><div>' + E(user().email) + '</div></div></div>' +
        '<div class="row" style="margin-top:8px"><div class="sp"><div class="muted">Alcunha</div><b>' + E(al) + '</b></div><button class="btn sec" id="fgAlc">Mudar</button></div>' +
        '<div class="row" style="margin-top:12px;gap:8px"><button class="btn sec" id="fgSair">Sair</button><button class="btn sec" id="fgApagar" style="color:var(--bad);border-color:var(--bad)">Apagar conta</button></div></div>';
      try { if (!FG.hist) FG.hist = await rpc("fg_historico"); } catch (e) { FG.hist = []; }
      if (FG.hist && FG.hist.length) {
        h += '<div class="card"><h3>As minhas rondas</h3><table class="fg-tbl"><tr><th>Ronda</th><th class="n">Custo</th><th class="n">Pontos</th></tr>' +
          FG.hist.map(function (r) { return "<tr><td>" + E(r.ronda) + '</td><td class="n">' + r.custo + ' M</td><td class="n">' + (r.calculada ? r.pontos : "—") + "</td></tr>"; }).join("") + "</table></div>";
      }
    }
    return h;
  }
  function ligarInicio() {
    var a = $("fgIrEq"); if (a) a.onclick = function () { FG.aba = "equipa"; renderFantasyHub(); };
    var s = $("fgSair"); if (s) s.onclick = function () { logout(); };
    var d = $("fgApagar"); if (d) d.onclick = function () { deleteAccount(); };
    var m = $("fgAlc"); if (m) m.onclick = async function () {
      var n = prompt("Nova alcunha (3-20: letras, números, _ . -):", (FG.perfil && FG.perfil.alcunha) || "");
      if (!n) return;
      try { var r = await rpc("fg_mudar_alcunha", { p_alcunha: n }); FG.perfil = { alcunha: r.alcunha }; try { updateUserAvatar(); } catch (e) { } renderFantasyHub(); }
      catch (e) { alert(erroPT(e)); }
    };
  }

  /* ---------- aba Equipa ---------- */
  function foto(p) {
    return p.f ? '<img class="fg-ph" loading="lazy" alt="" src="https://sports.bzzoiro.com/img/player/' + p.id + '/" onerror="this.outerHTML=\'<span class=fg-ph>' + E((p.n || "?").charAt(0)) + '</span>\'">' : '<span class="fg-ph">' + E((p.n || "?").charAt(0)) + "</span>";
  }
  function abaEquipa() {
    if (!FG.ronda) return '<div class="card"><b>Sem ronda aberta</b><div class="muted">Ainda não há jornada para montar equipa.</div></div>';
    return bannerLogin() + '<div id="fgEq"></div>';
  }
  function ligarEquipa() { pintarEquipa(); }

  function pintarEquipa() {
    var box = $("fgEq"); if (!box) return;
    var r = resumo(), f = fechada(), pc = Math.min(100, r.custo / FG.orc * 100), pr = problemas();
    var h = FG.msg || "";
    if (f) h += '<div class="fg-aviso">A ronda ' + E(FG.ronda.id) + " já fechou. Só podes ver a equipa.</div>";
    h += '<div class="card"><div class="row"><b>Ronda ' + E(FG.ronda.id) + '</b><span class="sp"></span><span class="tiny">' + (f ? "Fechada" : 'fecha em <span id="fgCount"></span>') + "</span></div>" +
      '<div class="row" style="margin-top:6px"><span class="muted">Orçamento</span><span class="sp"></span><span class="fg-pr">' + r.custo.toFixed(1) + " / " + FG.orc + ' M</span></div><div class="fg-bar ' + (r.custo > FG.orc ? "over" : "") + '"><i style="width:' + pc + '%"></i></div>' +
      '<div class="tiny">' + r.L.length + "/" + N_TOTAL + " jogadores · formação " + (r.pos.DEF + "-" + r.pos.MED + "-" + r.pos.AVA) + " · restam " + Math.max(0, FG.orc - r.custo).toFixed(1) + " M</div></div>";
    POS_ORDEM.forEach(function (k) {
      var lista = r.L.filter(function (p) { return p.pos === k; });
      h += '<div class="card"><div class="row"><b>' + POS_NOME[k] + '</b><span class="sp"></span><span class="tiny">' + lista.length + " (" + MINS[k] + "–" + MAXS[k] + ")</span></div>";
      lista.forEach(function (p) {
        h += '<div class="fg-slot">' + foto(p) + '<div class="sp"><b>' + E(p.n) + '</b><div class="tiny">' + E(p.eq) + '</div></div><span class="fg-pr">' + p.pr.toFixed(1) + "</span>" +
          '<button class="fg-cap ' + (FG.draft.cap === p.id ? "on" : "") + '" data-cap="' + p.id + '" title="Capitão (pontos a dobrar)" ' + (f ? "disabled" : "") + ">C</button>" +
          (f ? "" : '<button class="fg-x" data-rem="' + p.id + '" aria-label="Remover">✕</button>') + "</div>";
      });
      if (lista.length < MINS[k]) h += '<div class="fg-slot vazio">Falta(m) ' + (MINS[k] - lista.length) + " " + POS_NOME[k].toLowerCase() + "</div>";
      h += "</div>";
    });
    if (!f) {
      h += '<div class="card"><div class="row" style="gap:8px"><button class="btn" id="fgSave" style="flex:1" ' + (pr.length ? "" : "") + ">" + (user() ? "Guardar equipa" : "Entrar para guardar") + '</button><button class="btn sec" id="fgClear">Limpar</button></div>' +
        (pr.length ? '<div class="tiny" style="margin-top:8px">' + E(pr[0]) + "</div>" : "") + "</div>";
      h += mercado();
    }
    box.innerHTML = h;
    box.querySelectorAll("[data-cap]").forEach(function (b) { b.onclick = function () { capJ(+b.getAttribute("data-cap")); }; });
    box.querySelectorAll("[data-rem]").forEach(function (b) { b.onclick = function () { remJ(+b.getAttribute("data-rem")); }; });
    var s = $("fgSave"); if (s) s.onclick = guardarEq;
    var c = $("fgClear"); if (c) c.onclick = limparEq;
    ligarMercado(box);
    iniciarTick();
  }

  function listaFiltrada() {
    var f = FG.f, q = f.q.trim().toLowerCase(), L = FG.cat.filter(function (p) {
      return (!f.pos || p.pos === f.pos) && (!f.liga || p.liga === f.liga) && (!f.clube || p.eq === f.clube) && (!q || p.n.toLowerCase().indexOf(q) >= 0);
    });
    if (f.ord === "pr") L.sort(function (a, b) { return b.pr - a.pr || a.n.localeCompare(b.n); });
    else if (f.ord === "pra") L.sort(function (a, b) { return a.pr - b.pr || a.n.localeCompare(b.n); });
    else L.sort(function (a, b) { return a.n.localeCompare(b.n); });
    return L;
  }
  function mercado() {
    var f = FG.f, ligas = Object.keys(FG.clubes || {}).sort();
    var clubes = Object.keys(f.liga ? (FG.clubes[f.liga] || {}) : Object.assign.apply(null, [{}].concat(Object.values(FG.clubes || {})))).sort();
    var L = listaFiltrada(), vis = L.slice(0, f.n);
    var h = '<div class="card"><h3>Mercado (' + L.length + ' jogadores)</h3><div class="fg-filtros">' +
      '<input type="search" id="fgQ" placeholder="Procurar jogador…" value="' + E(f.q) + '">' +
      '<select id="fgPos"><option value="">Todas as posições</option>' + POS_ORDEM.map(function (k) { return '<option value="' + k + '"' + (f.pos === k ? " selected" : "") + ">" + POS_NOME[k] + "</option>"; }).join("") + "</select>" +
      '<select id="fgOrd"><option value="pr"' + (f.ord === "pr" ? " selected" : "") + '>Preço ↓</option><option value="pra"' + (f.ord === "pra" ? " selected" : "") + '>Preço ↑</option><option value="n"' + (f.ord === "n" ? " selected" : "") + ">Nome</option></select>" +
      '<select id="fgLiga"><option value="">Todas as ligas</option>' + ligas.map(function (l) { return '<option value="' + E(l) + '"' + (f.liga === l ? " selected" : "") + ">" + E(l) + "</option>"; }).join("") + "</select>" +
      '<select id="fgClube"><option value="">Todos os clubes</option>' + clubes.map(function (c) { return '<option value="' + E(c) + '"' + (f.clube === c ? " selected" : "") + ">" + E(c) + "</option>"; }).join("") + "</select></div>";
    vis.forEach(function (p) {
      var mot = podeAdicionar(p);
      h += '<div class="fg-pl">' + foto(p) + '<div class="sp"><b style="font-size:14px">' + E(p.n) + '</b><div class="tiny"><span class="fg-pos">' + p.pos + "</span> " + E(p.eq) + (mot && mot !== "Já está na equipa" ? " · " + E(mot) : "") + '</div></div><span class="fg-pr">' + p.pr.toFixed(1) + '</span><button class="fg-add" data-add="' + p.id + '" ' + (mot ? "disabled" : "") + ">" + (mot === "Já está na equipa" ? "✓" : "+") + "</button></div>";
    });
    if (!L.length) h += '<div class="muted" style="padding:10px 0">Nenhum jogador encontrado.</div>';
    if (L.length > vis.length) h += '<button class="btn sec" id="fgMais" style="width:100%;margin-top:8px">Mostrar mais</button>';
    return h + "</div>";
  }
  function ligarMercado(box) {
    box.querySelectorAll("[data-add]").forEach(function (b) { b.onclick = function () { addJ(+b.getAttribute("data-add")); }; });
    function ch(id, k, reset) { var e = $(id); if (e) e.onchange = function () { FG.f[k] = e.value; if (reset) FG.f.clube = ""; FG.f.n = 30; pintarEquipa(); }; }
    ch("fgPos", "pos"); ch("fgOrd", "ord"); ch("fgLiga", "liga", true); ch("fgClube", "clube");
    var q = $("fgQ"); if (q) q.oninput = function () {
      FG.f.q = q.value; FG.f.n = 30; clearTimeout(FG._qt);
      FG._qt = setTimeout(function () { pintarEquipa(); var n = $("fgQ"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    };
    var m = $("fgMais"); if (m) m.onclick = function () { FG.f.n += 40; pintarEquipa(); };
  }

  /* ---------- aba Ligas ---------- */
  async function abaLigas() {
    if (!user()) return bannerLogin() + '<div class="card"><b>Ligas privadas</b><div class="muted">Cria uma liga com um código e desafia os teus amigos. Precisas de conta.</div></div>';
    try { if (!FG.ligas) FG.ligas = await rpc("fg_minhas_ligas"); } catch (e) { return '<div class="fg-err">' + E(erroPT(e)) + "</div>"; }
    var h = '<div class="card"><h3>Criar liga</h3><div class="row" style="gap:8px"><input type="text" id="lgNome" maxlength="30" placeholder="Nome da liga" class="sp"><button class="btn" id="lgCriar">Criar</button></div>' +
      '<h3 style="margin-top:14px">Entrar numa liga</h3><div class="row" style="gap:8px"><input type="text" id="lgCod" maxlength="6" placeholder="Código (6 letras)" class="sp" style="text-transform:uppercase"><button class="btn" id="lgEntrar">Entrar</button></div><div id="lgMsg"></div></div>';
    if (!FG.ligas.length) h += '<div class="card muted">Ainda não estás em nenhuma liga.</div>';
    FG.ligas.forEach(function (l) {
      var aberta = FG.ligaAberta === l.id;
      h += '<div class="card"><div class="row"><div class="sp"><b>' + E(l.nome) + "</b>" + (l.dono ? " 👑" : "") + '<div class="tiny">' + l.membros + ' jogador(es) · código <span class="fg-code" style="font-size:14px">' + E(l.codigo) + '</span></div></div><button class="btn sec" data-abrir="' + l.id + '">' + (aberta ? "Fechar" : "Classificação") + "</button></div>";
      if (aberta) {
        var c = FG.classLiga[l.id];
        h += c ? tabelaClass(c, true) : '<div class="muted" style="padding:8px 0">A carregar…</div>';
        h += '<div class="row" style="margin-top:10px;gap:8px"><button class="btn sec" data-conv="' + E(l.codigo) + '|' + E(l.nome) + '">Convidar amigos</button><button class="btn sec" data-sair="' + l.id + '" style="color:var(--bad);border-color:var(--bad)">Sair da liga</button></div>';
      }
      h += "</div>";
    });
    return h;
  }
  function tabelaClass(rows, ver) {
    if (!rows.length) return '<div class="muted">Sem jogadores.</div>';
    return '<table class="fg-tbl"><tr><th>#</th><th>Jogador</th><th class="n">Última</th><th class="n">Total</th></tr>' + rows.map(function (r, i) {
      return '<tr class="' + (r.eu ? "eu" : "") + '"><td>' + (i + 1) + "</td><td>" + E(r.alcunha) + (ver && FG.rondaRef ? ' <button class="fg-link" data-ver="' + r.utilizador + '" style="font-size:11px">equipa</button>' : "") + '</td><td class="n">' + (r.ultima == null ? "—" : r.ultima) + '</td><td class="n">' + r.pontos + "</td></tr>";
    }).join("") + "</table>";
  }
  function lmsg(t, ok) { var m = $("lgMsg"); if (m) m.innerHTML = '<div class="' + (ok ? "fg-ok" : "fg-err") + '" style="margin-top:8px">' + E(t) + "</div>"; }
  function ligarLigas() {
    var c = $("lgCriar"); if (c) c.onclick = async function () {
      try { var r = await rpc("fg_criar_liga", { p_nome: $("lgNome").value }); FG.ligas = null; FG.ligaAberta = r.id; FG.classLiga = {}; await renderFantasyHub(); lmsg("Liga criada! Código: " + r.codigo, true); }
      catch (e) { lmsg(erroPT(e)); }
    };
    var en = $("lgEntrar"); if (en) en.onclick = async function () {
      try { var r = await rpc("fg_entrar_liga", { p_codigo: $("lgCod").value }); FG.ligas = null; FG.ligaAberta = r.id; await renderFantasyHub(); lmsg(r.ja_membro ? "Já estavas nesta liga." : "Entraste na liga " + r.nome + " ✅", true); }
      catch (e) { lmsg(erroPT(e)); }
    };
    document.querySelectorAll("[data-abrir]").forEach(function (b) {
      b.onclick = async function () {
        var id = b.getAttribute("data-abrir");
        if (FG.ligaAberta === id) { FG.ligaAberta = null; return renderFantasyHub(); }
        FG.ligaAberta = id; delete FG.classLiga[id]; renderFantasyHub();
        try { FG.classLiga[id] = await rpc("fg_classificacao_liga", { p_liga: id }); } catch (e) { FG.classLiga[id] = []; }
        renderFantasyHub();
      };
    });
    if (FG.ligaAberta && !FG.classLiga[FG.ligaAberta]) {
      var id = FG.ligaAberta;
      rpc("fg_classificacao_liga", { p_liga: id }).then(function (r) { FG.classLiga[id] = r; renderFantasyHub(); }).catch(function () { FG.classLiga[id] = []; });
    }
    document.querySelectorAll("[data-sair]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm("Sair desta liga?")) return;
        try { await rpc("fg_sair_liga", { p_liga: b.getAttribute("data-sair") }); FG.ligas = null; FG.ligaAberta = null; renderFantasyHub(); } catch (e) { alert(erroPT(e)); }
      };
    });
    document.querySelectorAll("[data-conv]").forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute("data-conv").split("|"), txt = "Junta-te à minha liga \"" + p[1] + "\" no Fantasy do Radar do Golo! Código: " + p[0] + " — " + location.origin + location.pathname + "#fantasy";
        if (navigator.share) navigator.share({ text: txt }).catch(function () { });
        else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { alert("Convite copiado!"); }, function () { prompt("Copia o convite:", txt); });
        else prompt("Copia o convite:", txt);
      };
    });
    ligarVer();
  }
  function ligarVer() {
    document.querySelectorAll("[data-ver]").forEach(function (b) {
      b.onclick = async function () {
        try {
          var r = await rpc("fg_ver_equipa", { p_ronda: FG.rondaRef, p_utilizador: b.getAttribute("data-ver") });
          if (!r) return alert("Este jogador não tinha equipa na ronda " + FG.rondaRef + ".");
          var d = $("dlg");
          d.innerHTML = '<div style="padding:20px;max-width:380px;position:relative"><button class="btn sec" style="position:absolute;top:8px;right:8px;width:32px;height:32px;border-radius:50%;padding:0" onclick="document.getElementById(\'dlg\').close()">✕</button><h3>' + E(r.alcunha) + " · " + E(r.ronda) + "</h3>" +
            (r.jogadores || []).map(function (p) { return '<div class="fg-pl"><span class="fg-pos">' + p.posicao + '</span><div class="sp">' + E(p.nome) + (p.id === r.capitao ? " ©" : "") + '<div class="tiny">' + E(p.equipa || "") + '</div></div><b>' + (p.pontos == null ? "—" : p.pontos) + "</b></div>"; }).join("") + "</div>";
          d.showModal();
        } catch (e) { alert(erroPT(e)); }
      };
    });
  }

  /* ---------- aba Classificação ---------- */
  async function abaClass() {
    try { if (!FG.geral) FG.geral = await rpc("fg_classificacao_geral", { p_limite: 50 }); } catch (e) { return '<div class="fg-err">' + E(erroPT(e)) + "</div>"; }
    return bannerLogin() + '<div class="card"><h3>Classificação geral</h3>' + (FG.geral.length ? tabelaClass(FG.geral, false) : '<div class="muted">Ainda ninguém tem pontos. A primeira ronda calcula-se depois de todos os jogos terminarem.</div>') + "</div>";
  }
  function ligarClass() { }

  /* ---------- aba Regras ---------- */
  function abaRegras() {
    return '<div class="card"><h3>Como se joga</h3><ol style="padding-left:18px;line-height:1.5"><li>Escolhe <b>11 jogadores</b> com um orçamento de <b>' + ORC_DEFAULT + ' M</b>.</li><li>Formação livre: 1 guarda-redes, 3–5 defesas, 2–5 médios, 1–3 avançados.</li><li>No máximo <b>3 jogadores do mesmo clube</b>.</li><li>Escolhe um <b>capitão</b>: os pontos dele valem a dobrar.</li><li>Podes mudar a equipa até ao <b>1.º jogo da ronda</b>. Depois fica fechada.</li><li>Cada ronda é uma semana (segunda a domingo).</li></ol></div>' +
      '<div class="card"><h3>Pontos</h3><table class="fg-tbl"><tr><td>Jogar 1–59 min</td><td class="n">1</td></tr><tr><td>Jogar 60+ min</td><td class="n">2</td></tr><tr><td>Golo (GR/DEF · MED · AVA)</td><td class="n">6 · 5 · 4</td></tr><tr><td>Assistência</td><td class="n">3</td></tr><tr><td>Baliza a zero (GR/DEF · MED, 60+ min)</td><td class="n">4 · 1</td></tr><tr><td>Cada 3 defesas (GR)</td><td class="n">1</td></tr><tr><td>Cartão amarelo</td><td class="n">−1</td></tr><tr><td>Cartão vermelho</td><td class="n">−3</td></tr><tr><td>Autogolo</td><td class="n">−2</td></tr><tr><td>Penálti falhado</td><td class="n">−2</td></tr></table></div>' +
      '<div class="card"><h3>Ligas incluídas</h3><div class="muted">' + E(((FG.cat && FG.cat.length) ? Object.keys(FG.clubes || {}).join(" · ") : "")) + '</div><div class="tiny" style="margin-top:6px">Os preços dependem da posição, da força da equipa e da forma recente.</div></div>';
  }

  /* ---------- arranque ---------- */
  document.addEventListener("DOMContentLoaded", function () { });
  (function boot() {
    var h = document.querySelector(".mast-top");
    if (h && !$("loginBtn")) { var b = document.createElement("button"); b.id = "loginBtn"; b.className = "btn sec"; b.textContent = "Entrar"; b.style.display = "none"; h.appendChild(b); }
    initSupabase().then(function () { try { updateUserAvatar(); } catch (e) { } });
    try { updateUserAvatar(); } catch (e) { }
    if (location.hash === "#fantasy" || /^#fantasy/.test(location.hash)) { /* o clique no menu trata de renderizar */ }
  })();
})();
