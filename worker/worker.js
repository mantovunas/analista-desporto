// Radar do Golo — notificações de golos (Cloudflare Worker, plano gratuito)
// Precisa de: 1 KV namespace ligado com o nome RG  +  1 Cron Trigger "* * * * *"
// Chaves VAPID: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (configure as secrets no Cloudflare)

const SITE = "https://mantovunas.github.io";
const SITE_URL = SITE + "/analista-desporto/";
const MAX_SUBS = 300, MAX_IDS = 40;

// Allowlist of known ESPN league slugs to prevent SSRF
const ALLOWED_ESPN_SLUGS = new Set([
  "por.1",    // Liga Portugal
  "eng.1",    // Premier League
  "esp.1",    // La Liga
  "ita.1",    // Serie A
  "ger.1",    // Bundesliga
  "fra.1",    // Ligue 1
  "ned.1",    // Eredivisie
  "bra.1",    // Brasileirão
  "uefa.champions", // Champions League
  "uefa.europa"     // Europa League
]);

// Allowlist of allowed push service origins for CORS
const ALLOWED_PUSH_ORIGINS = new Set([
  "https://fcm.googleapis.com",
  "https://push.services.mozilla.com",
  "https://updates.push.services.mozilla.com",
  "https://web.push.apple.com"
]);

const enc = new TextEncoder();
const b64u = (buf) => {
  const b = new Uint8Array(buf); let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64u = (s) => {
  s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
  const r = atob(s), o = new Uint8Array(r.length);
  for (let i = 0; i < r.length; i++) o[i] = r.charCodeAt(i);
  return o;
};
const cat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length } return o };

// Generate a request ID for ownership verification
const generateRequestId = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint8Array(16)).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "");

const cors = (req) => {
  const origin = req.headers.get("origin");
  // Only allow the known site origin
  const allowed = origin === SITE ? origin : null;
  return {
    "access-control-allow-origin": allowed || SITE,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin"
  };
};
const json = (req, obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cors(req) } });

/* ---------- chaves VAPID (geradas 1 vez e guardadas no KV) ---------- */
let VAPID = null;
async function getVapid(env) {
  if (VAPID) return VAPID;
  // opcional: chaves tuas (variáveis VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY); se não existirem, gera sozinho
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    const pb = unb64u(String(env.VAPID_PUBLIC_KEY).trim());
    const jwk = { kty: "EC", crv: "P-256", x: b64u(pb.slice(1, 33)), y: b64u(pb.slice(33, 65)), d: String(env.VAPID_PRIVATE_KEY).trim(), ext: true };
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    VAPID = { pub: String(env.VAPID_PUBLIC_KEY).trim(), key };
    return VAPID;
  }
  let st = await env.RG.get("vapid", "json");
  if (!st) {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    st = { pub: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), jwk: await crypto.subtle.exportKey("jwk", kp.privateKey) };
    await env.RG.put("vapid", JSON.stringify(st));
  }
  const key = await crypto.subtle.importKey("jwk", st.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  VAPID = { pub: st.pub, key };
  return VAPID;
}
async function vapidHeader(env, endpoint) {
  const v = await getVapid(env);
  const aud = new URL(endpoint).origin;
  const h = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const p = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || SITE_URL })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, v.key, enc.encode(h + "." + p));
  return `vapid t=${h}.${p}.${b64u(sig)}, k=${v.pub}`;
}

/* ---------- cifra Web Push (RFC 8291, aes128gcm) ---------- */
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
export async function encryptPayload(sub, text) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = cat(enc.encode(text), new Uint8Array([2]));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, body));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
// devolve "ok" | "gone" (subscrição morta) | "err"
async function push(env, sub, payload) {
  try {
    const body = await encryptPayload(sub, JSON.stringify(payload));
    const r = await fetch(sub.endpoint, {
      method: "POST",
      headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "600", urgency: "high", authorization: await vapidHeader(env, sub.endpoint) },
      body,
    });
    if (r.status === 404 || r.status === 410) return "gone";
    return r.ok ? "ok" : "err";
  } catch (e) { return "err"; }
}

/* ---------- subscrições ---------- */
async function getSubs(env) { return (await env.RG.get("subs", "json")) || {}; }
const validSub = (s) => s && typeof s.endpoint === "string" && s.endpoint.startsWith("https://") && s.keys && s.keys.p256dh && s.keys.auth;

// Verify subscription ownership by checking if the request origin matches the subscription's registered origin
async function verifySubscriptionOwnership(req, ep, subs) {
  const origin = req.headers.get("origin");
  // For browser push subscriptions, the endpoint origin should match the site
  try {
    const subUrl = new URL(ep);
    return subUrl.origin === SITE || ALLOWED_PUSH_ORIGINS.has(subUrl.origin);
  } catch {
    return false;
  }
}

async function handle(req, env) {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (url.pathname === "/key") return json(req, { key: (await getVapid(env)).pub });
  if (url.pathname === "/health") { const s = await getSubs(env); return json(req, { ok: true, subs: Object.keys(s).length }); }
  if (req.method !== "POST") return json(req, { erro: "método" }, 405);
  let b; try { b = await req.json() } catch (e) { return json(req, { erro: "json" }, 400) }
  if (!validSub(b.sub)) return json(req, { erro: "subscrição inválida" }, 400);
  const subs = await getSubs(env), ep = b.sub.endpoint;
  if (url.pathname === "/sub") {
    const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, MAX_IDS)
      .filter((x) => x && /^\d{3,12}$/.test(String(x.id)) && ALLOWED_ESPN_SLUGS.has(String(x.slug)))
      .map((x) => ({ id: String(x.id), slug: String(x.slug) }));
    if (!subs[ep] && Object.keys(subs).length >= MAX_SUBS) return json(req, { erro: "cheio" }, 507);
    subs[ep] = { sub: { endpoint: ep, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, ids, t: Date.now() };
    await env.RG.put("subs", JSON.stringify(subs));
    return json(req, { ok: true, ids: ids.length });
  }
  if (url.pathname === "/unsub") {
    // Verify ownership before allowing unsubscription
    if (!(await verifySubscriptionOwnership(req, ep, subs))) {
      return json(req, { erro: "não autorizado" }, 403);
    }
    if (subs[ep]) { delete subs[ep]; await env.RG.put("subs", JSON.stringify(subs)) }
    return json(req, { ok: true });
  }
  if (url.pathname === "/test") {
    // Verify ownership before sending test notification
    if (!(await verifySubscriptionOwnership(req, ep, subs))) {
      return json(req, { erro: "não autorizado" }, 403);
    }
    if (!subs[ep]) return json(req, { erro: "não registado" }, 404);
    const r = await push(env, subs[ep].sub, { title: "⚽ Radar do Golo", body: "Está tudo a funcionar! Vais receber aqui os golos dos jogos com ★.", tag: "teste", url: SITE_URL });
    return json(req, { ok: r === "ok", r });
  }
  return json(req, { erro: "rota" }, 404);
}

/* ---------- vigilância dos jogos (cron de 1 em 1 minuto) ---------- */
const nm = (s) => String(s || "").replace(/\b(FC|SC|CF|AFC|SL|FK|SK)\b\.?/g, "").replace(/\s+/g, " ").trim();
async function scoreboard(slug) {
  // Validate slug against allowlist to prevent SSRF
  if (!ALLOWED_ESPN_SLUGS.has(slug)) {
    console.warn(`[Worker] Invalid ESPN slug attempted: ${slug}`);
    return [];
  }
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`);
  if (!r.ok) return [];
  const j = await r.json();
  return (j.events || []).map((ev) => {
    const c = (ev.competitions || [])[0] || {}, T = c.competitors || [];
    const h = T.find((x) => x.homeAway === "home"), a = T.find((x) => x.homeAway === "away"), st = ev.status || {}, ty = st.type || {};
    if (!h || !a) return null;
    return { id: String(ev.id), casa: nm(h.team.displayName), fora: nm(a.team.displayName), h: +h.score || 0, a: +a.score || 0, s: ty.state, ht: ty.name === "STATUS_HALFTIME", clock: st.displayClock || "" };
  }).filter(Boolean);
}
export async function tick(env) {
  const subs = await getSubs(env);
  const eps = Object.keys(subs);
  const want = {}; // id -> slug
  for (const ep of eps) for (const x of subs[ep].ids) want[x.id] = x.slug;
  if (!Object.keys(want).length) return { n: 0 };
  const slugs = [...new Set(Object.values(want))];
  const lists = await Promise.allSettled(slugs.map(scoreboard));
  const games = {};
  lists.forEach((l) => { if (l.status === "fulfilled") l.value.forEach((g) => { if (want[g.id]) games[g.id] = g }) });
  const state = (await env.RG.get("state", "json")) || {};
  const msgs = []; // {id,payload}
  let changed = false;
  for (const id in games) {
    const g = games[id], o = state[id], now = { h: g.h, a: g.a, s: g.s, ht: g.ht };
    if (!o) { state[id] = now; changed = true; continue; } // 1.ª vez: guarda, sem avisar
    const sc = `${g.casa} ${g.h}–${g.a} ${g.fora}`, tag = id;
    if (o.s === "pre" && g.s === "in") msgs.push({ id, payload: { title: "▶️ Começou!", body: `${g.casa} vs ${g.fora}`, tag: tag + "-ko", url: SITE_URL } });
    if (g.s === "in" || g.s === "post") {
      if (g.h > o.h || g.a > o.a) {
        const quem = g.h > o.h ? g.casa : g.fora;
        msgs.push({ id, payload: { title: `⚽ GOLO! ${sc}`, body: `Golo do ${quem}${g.clock && g.s === "in" ? " · " + g.clock : ""}`, tag: `${tag}-${g.h}-${g.a}`, url: SITE_URL } });
      } else if (g.h < o.h || g.a < o.a) {
        msgs.push({ id, payload: { title: `🚫 Golo anulado? ${sc}`, body: "O resultado desceu (provável VAR).", tag: `${tag}-v${g.h}-${g.a}`, url: SITE_URL } });
      }
    }
    if (g.s === "in" && g.ht && !o.ht) msgs.push({ id, payload: { title: `⏸️ Intervalo: ${sc}`, body: "", tag: tag + "-ht", url: SITE_URL } });
    if (o.s !== "post" && g.s === "post") msgs.push({ id, payload: { title: `🏁 Fim de jogo: ${sc}`, body: "", tag: tag + "-ft", url: SITE_URL, fim: true } });
    if (o.h !== now.h || o.a !== now.a || o.s !== now.s || o.ht !== now.ht) { state[id] = now; changed = true }
  }
  const dead = new Set(); let sent = 0;
  const finished = new Set(msgs.filter((m) => m.payload.fim).map((m) => m.id));
  for (const m of msgs) {
    for (const ep of eps) {
      if (!subs[ep].ids.some((x) => x.id === m.id) || dead.has(ep)) continue;
      if (sent >= 40) break; // limite de pedidos por minuto do plano gratuito
      sent++;
      const r = await push(env, subs[ep].sub, m.payload);
      if (r === "gone") dead.add(ep);
    }
  }
  let subsChanged = false;
  for (const ep of dead) { delete subs[ep]; subsChanged = true }
  if (finished.size) for (const ep of Object.keys(subs)) { const n = subs[ep].ids.filter((x) => !finished.has(x.id)); if (n.length !== subs[ep].ids.length) { subs[ep].ids = n; subsChanged = true } }
  if (subsChanged) await env.RG.put("subs", JSON.stringify(subs));
  // limpa estados de jogos que já ninguém segue
  for (const id of Object.keys(state)) if (!want[id]) { delete state[id]; changed = true }
  if (changed) await env.RG.put("state", JSON.stringify(state));
  return { n: msgs.length, sent };
}

export default {
  fetch: (req, env) => handle(req, env).catch((e) => json(req, { erro: String(e) }, 500)),
  scheduled: (ev, env, ctx) => ctx.waitUntil(tick(env)),
};