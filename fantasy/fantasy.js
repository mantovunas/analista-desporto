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
    draft: null, guardada: null, sujo: false,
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
    ".fg-fc{position:absolute;top:4px;left:50%;margin-left:-12px;width:24px;height:24px;border-radius:50%;object-fit:cover;background:#ddd;border:1.5px solid #fff}",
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
    ".fg-pitch{background:linear-gradient(#2f8f4e,#277a42);border-radius:14px;padding:14px 6px;margin-bottom:10px;border:2px solid rgba(255,255,255,.35);background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 40px,transparent 40px 80px),linear-gradient(#2f8f4e,#277a42)}",
    ".fg-line{display:flex;justify-content:space-evenly;align-items:flex-start;margin:4px 0 16px}.fg-line:last-child{margin-bottom:2px}",
    ".fg-sl{background:none;border:0;color:#fff;display:flex;flex-direction:column;align-items:center;width:78px;flex:none;cursor:pointer;padding:0;font:inherit}",
    ".fg-shirt{position:relative;display:block;width:66px;height:60px;line-height:0;filter:drop-shadow(0 3px 4px rgba(0,0,0,.4))}.fg-shirt svg{width:100%;height:100%}",
    ".fg-crest{position:absolute;left:50%;top:15px;width:19px;height:19px;margin-left:-9px;object-fit:contain;line-height:0}.fg-crest img{width:100%;height:100%;object-fit:contain}",
    ".fg-sl.cap .fg-shirt{filter:drop-shadow(0 0 5px #ffd60a) drop-shadow(0 3px 4px rgba(0,0,0,.4))}",
    ".fg-sl.vazio .fg-shirt svg path.cor{fill:rgba(255,255,255,.14)!important;stroke:#fff;stroke-dasharray:4 3}",
    ".fg-plus{font-size:26px;color:#fff;line-height:1;font-weight:400}",
    ".fg-c{position:absolute;right:-3px;top:-3px;background:#ffd60a;color:#000;border-radius:50%;width:20px;height:20px;font-size:11px;font-weight:800;line-height:20px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.4)}",
    ".fg-nm{font-size:12px;font-weight:800;color:#111;background:#fff;border-radius:6px 6px 0 0;width:74px;box-sizing:border-box;padding:3px 4px 1px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:-3px;position:relative}.fg-sl.vazio .fg-nm{background:rgba(255,255,255,.85);border-radius:6px;color:#2a2a2a;margin-top:2px}",
    ".fg-pc{font-size:10px;font-weight:700;background:#e8e6df;color:#333;border-radius:0 0 6px 6px;width:74px;box-sizing:border-box;text-align:center;padding:1px 4px 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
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
        var mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm").catch(function(){return import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")});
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
    var sg = authModo === "signup";
    function campo(id, lbl, tipo, ac, extra) { return '<label class="au-f"><span>' + lbl + '</span><input class="fg-inp" id="' + id + '" type="' + tipo + '" autocomplete="' + ac + '" ' + (extra || "") + '></label>'; }
    function pw(id, lbl, ac) { return '<label class="au-f"><span>' + lbl + '</span><div class="au-pw"><input class="fg-inp" id="' + id + '" type="password" autocomplete="' + ac + '"><button type="button" class="au-eye" data-eye="' + id + '" aria-label="Mostrar palavra-passe">👁</button></div></label>'; }
    var ic = reset ? "🔑" : login ? "👋" : "⚽";
    d.innerHTML = '<form id="fgAuth" novalidate>' +
      '<button type="button" class="au-x" aria-label="Fechar" onclick="document.getElementById(\'dlg\').close()">✕</button>' +
      '<div class="au-head"><div class="au-ic">' + ic + '</div><h2>' + titulo + '</h2><p>' + sub + '</p></div>' + (reset ? "" : google) +
      (sg ? campo("auNick", "Alcunha", "text", "nickname", 'maxlength="20" placeholder="3 a 20 caracteres"') : "") +
      campo("auEmail", "Email", "email", "email", 'placeholder="tu@email.com"') +
      (reset ? "" : sg ? '<div class="au-2">' + pw("auPass", "Palavra-passe", "new-password") + pw("auPass2", "Repetir", "new-password") + '</div><div class="au-dica">Mínimo 8 caracteres.</div>' : pw("auPass", "Palavra-passe", "current-password")) +
      '<button class="btn au-go" type="submit" id="auGo">' + (reset ? "Enviar email" : login ? "Entrar" : "Criar conta grátis") + '</button>' +
      '<div id="authMsg" class="msg au-msg"></div>' +
      '<div class="au-foot">' +
      (login ? '<button type="button" class="fg-link" data-m="reset">Esqueci-me da palavra-passe</button><span>Ainda não tens conta? <button type="button" class="fg-link" data-m="signup">Criar conta</button></span>'
        : '<span>Já tens conta? <button type="button" class="fg-link" data-m="login">Entrar</button></span>') + '</div></form>' +
      '<style>dialog#dlg:has(#fgAuth){height:fit-content!important;max-height:92dvh!important}#fgAuth{position:relative;padding:26px 22px 20px;width:min(360px,calc(100vw - 32px));box-sizing:border-box}#fgAuth .au-x{position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;border:0;background:var(--bg);color:var(--ink);cursor:pointer}' +
      '#fgAuth .au-head{text-align:center;margin-bottom:14px}#fgAuth .au-ic{width:48px;height:48px;margin:0 auto 8px;border-radius:50%;background:var(--ink);display:flex;align-items:center;justify-content:center;font-size:22px}#fgAuth h2{margin:0;font-size:21px;border:0;padding:0}#fgAuth .au-head p{margin:4px 0 0;font-size:13px;color:var(--muted)}' +
      '#fgAuth .au-f{display:block;margin-bottom:10px}#fgAuth .au-f span{display:block;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}#fgAuth .fg-inp{width:100%;box-sizing:border-box;margin:0;padding:11px 12px;font-size:16px}' +
      '#fgAuth .au-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#fgAuth .au-pw{position:relative}#fgAuth .au-pw .fg-inp{padding-right:38px}#fgAuth .au-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;font-size:15px;cursor:pointer;opacity:.6;padding:6px}' +
      '#fgAuth .au-dica{font-size:11.5px;color:var(--muted);margin:-4px 0 8px}#fgAuth .au-go{width:100%;padding:13px;margin-top:4px}#fgAuth .au-msg{text-align:center;min-height:0;margin:8px 0 0;font-size:13px}#fgAuth .au-msg:empty{display:none}' +
      '#fgAuth .au-foot{display:flex;flex-direction:column;gap:8px;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}</style>';
    d.querySelectorAll("[data-eye]").forEach(function (b) { b.onclick = function () { var i = $(b.getAttribute("data-eye")); i.type = i.type === "password" ? "text" : "password"; }; });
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
    var urls = ["fantasy/jogadores_fantasy.json?t=" + Math.floor(agora() / 600000), "fantasy/jogadores_fantasy.json?v=" + agora(),
      "https://cdn.jsdelivr.net/gh/mantovunas/analista-desporto@main/fantasy/jogadores_fantasy.json"], j = null, ult = "";
    for (var ui = 0; ui < urls.length && !j; ui++) {
      try {
        var r = await fetch(urls[ui], { cache: ui === 0 ? "default" : "no-store" });
        if (!r.ok) { ult = "HTTP " + r.status; continue; }
        var tx = await r.text();
        j = JSON.parse(tx);
      } catch (e) { ult = String(e && e.message || e); j = null; }
    }
    if (!j) throw new Error("Não consegui carregar a lista de jogadores (" + ult + "). Tenta outra vez dentro de instantes.");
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

  /* ---------- rascunho / validação (formação com 11 posições) ---------- */
  var FORMACOES = ["4-3-3", "4-4-2", "3-5-2", "4-5-1", "3-4-3", "5-3-2", "5-4-1", "5-2-3"];
  function slotsPos(f) {
    var p = f.split("-").map(Number), a = ["GR"], i;
    for (i = 0; i < p[0]; i++) a.push("DEF");
    for (i = 0; i < p[1]; i++) a.push("MED");
    for (i = 0; i < p[2]; i++) a.push("AVA");
    return a;
  }
  function novoDraft(f) { return { f: f || "4-3-3", slots: [null, null, null, null, null, null, null, null, null, null, null], cap: null }; }
  function draftDeIds(ids, cap) {
    var cnt = { DEF: 0, MED: 0, AVA: 0 };
    ids.forEach(function (id) { var p = FG.byId[id]; if (p && cnt[p.pos] !== undefined) cnt[p.pos]++; });
    var f = cnt.DEF + "-" + cnt.MED + "-" + cnt.AVA; if (FORMACOES.indexOf(f) < 0) f = "4-3-3";
    var d = novoDraft(f), pos = slotsPos(f);
    ids.forEach(function (id) {
      var p = FG.byId[id]; if (!p) return;
      for (var i = 0; i < 11; i++) if (pos[i] === p.pos && d.slots[i] == null) { d.slots[i] = id; break; }
    });
    d.cap = ids.indexOf(cap) >= 0 ? cap : null;
    return d;
  }
  function idsDraft() { return FG.draft.slots.filter(function (x) { return x != null; }); }
  function chaveRasc() { return "fg_rascunho2_" + (FG.ronda ? FG.ronda.id : "x"); }
  function lerRascunho() {
    try {
      var o = JSON.parse(lsGet(chaveRasc()) || "null");
      if (o && FORMACOES.indexOf(o.f) >= 0 && Array.isArray(o.slots) && o.slots.length === 11) {
        var pos = slotsPos(o.f), ok = true;
        o.slots = o.slots.map(function (id, i) { var p = id != null ? FG.byId[id] : null; return p && p.pos === pos[i] ? id : null; });
        if (o.cap != null && o.slots.indexOf(o.cap) < 0) o.cap = null;
        return o;
      }
    } catch (e) { }
    return novoDraft();
  }
  function guardarRascunho() { lsSet(chaveRasc(), JSON.stringify(FG.draft)); FG.sujo = true; }
  function jogs() { return idsDraft().map(function (i) { return FG.byId[i]; }).filter(Boolean); }
  function resumo(ignorar) {   // ignorar = índice de slot a não contar (para trocas)
    var pos = { GR: 0, DEF: 0, MED: 0, AVA: 0 }, cl = {}, custo = 0, L = [];
    FG.draft.slots.forEach(function (id, i) {
      if (id == null || i === ignorar) return;
      var p = FG.byId[id]; if (!p) return;
      L.push(p); pos[p.pos]++; cl[p.eq] = (cl[p.eq] || 0) + 1; custo += p.pr;
    });
    return { L: L, pos: pos, cl: cl, custo: Math.round(custo * 10) / 10 };
  }
  function motivoSlot(i, p) {   // "" = pode escolher
    if (slotsPos(FG.draft.f)[i] !== p.pos) return "Posição errada";
    var r = resumo(i);
    if (idsDraft().indexOf(p.id) >= 0 && FG.draft.slots[i] !== p.id) return "Já está na equipa";
    if ((r.cl[p.eq] || 0) >= MAX_CLUBE) return "Máx. " + MAX_CLUBE + " do mesmo clube";
    if (r.custo + p.pr > FG.orc + 1e-9) return "Sem orçamento";
    return "";
  }
  function problemas() {
    var r = resumo(), out = [];
    if (r.L.length !== N_TOTAL) out.push("Faltam " + (N_TOTAL - r.L.length) + " jogadores.");
    if (!FG.draft.cap || idsDraft().indexOf(FG.draft.cap) < 0) out.push("Toca num jogador e escolhe o capitão (C).");
    if (r.custo > FG.orc) out.push("Orçamento ultrapassado.");
    return out;
  }
  function fechada() { return !FG.ronda || new Date(FG.ronda.bloqueio).getTime() <= agora(); }

  /* ---------- ações da equipa ---------- */
  function escolherSlot(i, id) {
    var p = FG.byId[id]; if (!p || motivoSlot(i, p)) return;
    var antigo = FG.draft.slots[i]; if (antigo != null && FG.draft.cap === antigo) FG.draft.cap = null;
    FG.draft.slots[i] = id; guardarRascunho(); FG.msg = ""; fecharDlg(); pintarEquipa();
  }
  function tirarSlot(i) {
    var id = FG.draft.slots[i]; if (FG.draft.cap === id) FG.draft.cap = null;
    FG.draft.slots[i] = null; guardarRascunho(); FG.msg = ""; fecharDlg(); pintarEquipa();
  }
  function capSlot(i) { FG.draft.cap = FG.draft.slots[i]; guardarRascunho(); fecharDlg(); pintarEquipa(); }
  function mudarFormacao(f) {
    var vel = FG.draft, pos0 = slotsPos(vel.f), pos1 = slotsPos(f), d = novoDraft(f), usados = {};
    var porPos = { GR: [], DEF: [], MED: [], AVA: [] };
    vel.slots.forEach(function (id, i) { if (id != null) porPos[pos0[i]].push(id); });
    for (var i = 0; i < 11; i++) { var q = porPos[pos1[i]]; if (q && q.length) d.slots[i] = q.shift(); }
    d.cap = d.slots.indexOf(vel.cap) >= 0 ? vel.cap : null;
    FG.draft = d; guardarRascunho(); FG.msg = ""; pintarEquipa();
  }
  function limparEq() { if (!idsDraft().length || confirm("Limpar a equipa?")) { FG.draft = novoDraft(FG.draft.f); guardarRascunho(); FG.msg = ""; pintarEquipa(); } }
  function fecharDlg() { var d = $("dlg"); if (d && d.open) d.close(); }

  async function guardarEq() {
    if (!user()) { openAuthModal("login"); return; }
    var pr = problemas(); if (pr.length) { FG.msg = '<div class="fg-aviso">' + E(pr[0]) + "</div>"; pintarEquipa(); return; }
    try {
      await rpc("fg_guardar_equipa", { p_ronda: FG.ronda.id, p_jogadores: idsDraft(), p_capitao: FG.draft.cap });
      FG.guardada = { jogadores: idsDraft(), capitao: FG.draft.cap }; FG.sujo = false; FG.hist = null;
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
    return '<div class="card" style="padding:18px 16px;text-align:center"><b style="font-size:18px">Joga Fantasy grátis</b>' +
      '<div class="muted" style="margin:6px auto 16px;max-width:360px;line-height:1.45">Cria conta para guardar a equipa e jogar com amigos. Podes montar a equipa já, sem conta.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:360px;margin:0 auto"><button class="btn sec" id="fgBLogin" style="width:100%">Entrar</button><button class="btn" id="fgBSign" style="width:100%">Criar conta</button></div></div>';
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
        if (g) { FG.guardada = g; if (!FG.sujo) FG.draft = draftDeIds((g.jogadores || []).slice(), g.capitao); }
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

  /* ---------- aba Equipa (campo) ---------- */
  function foto(p) {
    if (window.fotoImg) return fotoImg({ nome: p.n, eq: p.eq, espn: p.id }, "fg-ph");
    return '<span class="fg-ph">' + E((p.n || "?").charAt(0)) + "</span>";
  }
  function abaEquipa() {
    if (!FG.ronda) return '<div class="card"><b>Sem ronda aberta</b><div class="muted">Ainda não há jornada para montar equipa.</div></div>';
    return bannerLogin() + '<div id="fgEq"></div>';
  }
  function ligarEquipa() { pintarEquipa(); }
  function camisola(c) {
    var ink = "#fff"; try { ink = inkOn(c); } catch (e) { }
    return '<svg viewBox="0 0 66 60" aria-hidden="true"><path class="cor" d="M22 3L3 14l7 15 8-4v32h30V25l8 4 7-15L44 3c-2 5-6 7-11 7s-9-2-11-7z" fill="' + c + '" stroke="rgba(0,0,0,.45)" stroke-width="1.6" stroke-linejoin="round"/><path d="M22 3c2 5 6 7 11 7s9-2 11-7" fill="none" stroke="' + ink + '" stroke-width="2.4" opacity=".9"/><path d="M3 14l7 15M63 14l-7 15" stroke="' + ink + '" stroke-width="3" opacity=".35"/></svg>';
  }
  var CAMISOLA = '<svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true"><path d="M20 6l-14 8 6 14 6-3v31h24V25l6 3 6-14-14-8c-2 5-6 7-12 7S22 11 20 6z" fill="currentColor" stroke="rgba(0,0,0,.35)" stroke-width="2" stroke-linejoin="round"/></svg>';
  function ultimoNome(n) { var t = String(n || "").trim().split(/\s+/); return t.length > 1 ? t[t.length - 1] : t[0]; }

  function pintarEquipa() {
    var box = $("fgEq"); if (!box) return;
    var r = resumo(), f = fechada(), pc = Math.min(100, r.custo / FG.orc * 100), pr = problemas(), pos = slotsPos(FG.draft.f);
    var h = FG.msg || "";
    if (f) h += '<div class="fg-aviso">A ronda ' + E(FG.ronda.id) + " já fechou. Só podes ver a equipa.</div>";
    h += '<div class="card"><div class="row"><b>Ronda ' + E(FG.ronda.id) + '</b><span class="sp"></span><span class="tiny">' + (f ? "Fechada" : 'fecha em <span id="fgCount"></span>') + "</span></div>" +
      '<div class="row" style="margin-top:6px"><span class="muted">Orçamento</span><span class="sp"></span><span class="fg-pr">' + r.custo.toFixed(1) + " / " + FG.orc + ' M</span></div><div class="fg-bar ' + (r.custo > FG.orc ? "over" : "") + '"><i style="width:' + pc + '%"></i></div>' +
      '<div class="row tiny"><span>' + r.L.length + "/" + N_TOTAL + ' jogadores · restam ' + Math.max(0, FG.orc - r.custo).toFixed(1) + ' M</span><span class="sp"></span>' +
      (f ? "<span>" + E(FG.draft.f) + "</span>" : '<select id="fgForm" aria-label="Formação">' + FORMACOES.map(function (x) { return '<option' + (x === FG.draft.f ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select>") + "</div></div>";
    // campo: linha de cima = avançados
    var linhas = ["AVA", "MED", "DEF", "GR"];
    h += '<div class="fg-pitch">';
    linhas.forEach(function (k) {
      h += '<div class="fg-line">';
      pos.forEach(function (pp, i) {
        if (pp !== k) return;
        var id = FG.draft.slots[i], p = id != null ? FG.byId[id] : null;
        var cor = "#6d4aff"; try { if (p && typeof teamColor === "function") cor = teamColor(p.eq) || cor; } catch (e) { }
        h += '<button class="fg-sl ' + (p ? "cheio" : "vazio") + (p && FG.draft.cap === id ? " cap" : "") + '" data-slot="' + i + '" ' + (f && !p ? "disabled" : "") + ' aria-label="' + (p ? E(p.n) : "Escolher " + k) + '">' +
          '<span class="fg-shirt">' + (p ? camisola(cor) + '<span class="fg-crest">' + (typeof clubIconImg === "function" ? clubIconImg(p.eq, 19) : "") + "</span>" : camisola("#fff") + '<b class="fg-plus" style="position:absolute;left:0;right:0;top:50%;transform:translateY(-55%);text-align:center">+</b>') + (p && FG.draft.cap === id ? '<b class="fg-c">C</b>' : "") + "</span>" +
          '<span class="fg-nm">' + (p ? E(ultimoNome(p.n)) : k) + "</span>" + (p ? '<span class="fg-pc">' + p.pr.toFixed(1) + " · " + E(p.eq.length > 11 ? p.eq.slice(0, 10) + "…" : p.eq) + "</span>" : "") + "</button>";
      });
      h += "</div>";
    });
    h += "</div>";
    if (!f) {
      h += '<div class="card"><div class="row" style="gap:8px"><button class="btn" id="fgSave" style="flex:1">' + (user() ? "Guardar equipa" : "Entrar para guardar") + '</button><button class="btn sec" id="fgClear">Limpar</button></div>' +
        (pr.length ? '<div class="tiny" style="margin-top:8px">' + E(pr[0]) + "</div>" : "") + '<div class="tiny" style="margin-top:6px">Toca num círculo vazio para escolher o jogador. Toca num jogador para trocar, remover ou fazer capitão.</div></div>';
    }
    box.innerHTML = h;
    box.querySelectorAll("[data-slot]").forEach(function (b) { b.onclick = function () { abrirEscolha(+b.getAttribute("data-slot")); }; });
    var s = $("fgSave"); if (s) s.onclick = guardarEq;
    var c = $("fgClear"); if (c) c.onclick = limparEq;
    var fo = $("fgForm"); if (fo) fo.onchange = function () { mudarFormacao(fo.value); };
    iniciarTick();
  }

  /* ---------- janela de escolha de jogador ---------- */
  var ESC = { i: 0, q: "", clube: "", ord: "pr", n: 40 };
  function abrirEscolha(i) {
    if (fechada()) return;
    ESC = { i: i, q: "", clube: "", ord: "pr", n: 40 };
    var d = $("dlg"); if (!d) return;
    var k = slotsPos(FG.draft.f)[i], atual = FG.draft.slots[i] != null ? FG.byId[FG.draft.slots[i]] : null;
    var clubes = {}; FG.cat.forEach(function (p) { if (p.pos === k) clubes[p.eq] = 1; });
    d.innerHTML = '<div class="fg" style="padding:16px;width:min(420px,92vw);box-sizing:border-box;position:relative"><button class="btn sec" style="position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;padding:0" aria-label="Fechar" onclick="document.getElementById(\'dlg\').close()">✕</button>' +
      "<h3>Escolher " + E(POS_NOME[k].toLowerCase()) + "</h3>" +
      (atual ? '<div class="fg-slot"><div class="sp"><b>' + E(atual.n) + '</b><div class="tiny">' + E(atual.eq) + '</div></div><button class="btn sec" id="esCap">' + (FG.draft.cap === atual.id ? "É capitão" : "Capitão") + '</button><button class="btn sec" id="esRem" style="color:var(--bad);border-color:var(--bad)">Remover</button></div>' : "") +
      '<div class="fg-filtros"><input type="search" id="esQ" placeholder="Procurar por nome…" autocomplete="off"><select id="esClube"><option value="">Todos os clubes</option>' +
      Object.keys(clubes).sort().map(function (c) { return "<option>" + E(c) + "</option>"; }).join("") + '</select><select id="esOrd"><option value="pr">Preço ↓</option><option value="pra">Preço ↑</option><option value="n">Nome</option></select></div>' +
      '<div id="esLista" style="max-height:52vh;overflow:auto"></div></div>';
    $("esQ").oninput = function () { ESC.q = this.value; ESC.n = 40; listaEscolha(); };
    $("esClube").onchange = function () { ESC.clube = this.value; ESC.n = 40; listaEscolha(); };
    $("esOrd").onchange = function () { ESC.ord = this.value; listaEscolha(); };
    var c = $("esCap"); if (c) c.onclick = function () { capSlot(i); };
    var rm = $("esRem"); if (rm) rm.onclick = function () { tirarSlot(i); };
    listaEscolha();
    if (!d.open) d.showModal();
  }
  function listaEscolha() {
    var k = slotsPos(FG.draft.f)[ESC.i], q = ESC.q.trim().toLowerCase();
    var norm = function (s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }, nq = norm(q);
    var L = FG.cat.filter(function (p) { return p.pos === k && (!ESC.clube || p.eq === ESC.clube) && (!nq || norm(p.n).indexOf(nq) >= 0); });
    if (ESC.ord === "pr") L.sort(function (a, b) { return b.pr - a.pr || a.n.localeCompare(b.n); });
    else if (ESC.ord === "pra") L.sort(function (a, b) { return a.pr - b.pr || a.n.localeCompare(b.n); });
    else L.sort(function (a, b) { return a.n.localeCompare(b.n); });
    var vis = L.slice(0, ESC.n), h = "";
    vis.forEach(function (p) {
      var mot = motivoSlot(ESC.i, p);
      h += '<div class="fg-pl">' + foto(p) + '<div class="sp"><b style="font-size:14px">' + E(p.n) + '</b><div class="tiny">' + E(p.eq) + (mot ? " · " + E(mot) : "") + '</div></div><span class="fg-pr">' + p.pr.toFixed(1) + '</span><button class="fg-add" data-esc="' + p.id + '" ' + (mot ? "disabled" : "") + ">Escolher</button></div>";
    });
    if (!L.length) h = '<div class="muted" style="padding:12px 0">Nenhum jogador encontrado.</div>';
    if (L.length > vis.length) h += '<button class="btn sec" id="esMais" style="width:100%;margin-top:8px">Mostrar mais (' + (L.length - vis.length) + ")</button>";
    var el = $("esLista"); el.innerHTML = h;
    el.querySelectorAll("[data-esc]").forEach(function (b) { b.onclick = function () { escolherSlot(ESC.i, +b.getAttribute("data-esc")); }; });
    var m = $("esMais"); if (m) m.onclick = function () { ESC.n += 40; listaEscolha(); };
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
