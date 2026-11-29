// Radar do Golo — Cloudflare Worker para Web Push (notificações de golos)
// Deploy em dash.cloudflare.com → Workers & Pages → Create Worker
// Bind KV namespace "RG" em Settings → Variables → KV Namespace Bindings
// Environment Variables: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function cors(res) {
  Object.entries(CORS_HEADERS).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

function json(data, status = 200) {
  return cors(new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } }));
}

// --- Web Push com Web Crypto API (compatível com Cloudflare Workers) ---

// Converte chave VAPID base64url para ArrayBuffer
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return new Uint8Array([...rawData].map(c => c.charCodeAt(0)));
}

// Assina JWT para VAPID usando Web Crypto (ECDSA P-256 + SHA-256)
async function signVapidJwt(privateKeyB64, subject, audience, expiration) {
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    urlBase64ToUint8Array(privateKeyB64).buffer,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const header = { alg: "ES256", typ: "JWT" };
  const payload = {
    sub: subject,
    aud: audience,
    exp: expiration,
  };

  const encoder = new TextEncoder();
  const headerB64 = btoa(JSON.stringify(header)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const payloadB64 = btoa(JSON.stringify(payload)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const unsigned = `${headerB64}.${payloadB64}`;

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    encoder.encode(unsigned)
  );

  // Converter assinatura raw (r||s) para formato DER
  const sig = new Uint8Array(signature);
  const r = sig.slice(0, 32);
  const s = sig.slice(32);

  function toDer(intArray) {
    let hex = Array.from(intArray).map(b => b.toString(16).padStart(2, "0")).join("");
    hex = hex.replace(/^0+/, "");
    if (hex.length % 2) hex = "0" + hex;
    if (parseInt(hex[0], 16) >= 8) hex = "00" + hex;
    const len = hex.length / 2;
    return "02" + len.toString(16).padStart(2, "0") + hex;
  }

  const der = "30" + (toDer(r).length / 2 + toDer(s).length / 2 + 2).toString(16).padStart(2, "0") + toDer(r) + toDer(s);
  const derBytes = new Uint8Array(der.match(/.{1,2}/g).map(b => parseInt(b, 16)));
  const sigB64 = btoa(String.fromCharCode(...derBytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

  return `${unsigned}.${sigB64}`;
}

// Envia notificação push usando Web Push Protocol (RFC 8030)
async function sendPush(env, subscription, payload) {
  const endpoint = subscription.endpoint;
  const p256dh = subscription.keys.p256dh;
  const auth = subscription.keys.auth;

  // Derivar chaves de encriptação (ECDH)
  // generateKey para ECDH retorna CryptoKeyPair { privateKey, publicKey }
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"]
  );

  const publicKey = await crypto.subtle.exportKey("raw", keyPair.publicKey);
  const publicKeyB64 = btoa(String.fromCharCode(...new Uint8Array(publicKey)))
    .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

  const peerPublicKey = await crypto.subtle.importKey(
    "raw",
    urlBase64ToUint8Array(p256dh),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const sharedSecret = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPublicKey },
    keyPair.privateKey,
    256
  );

  // HKDF para derivar chaves de encriptação (RFC 8188)
  // 1. HKDF-Extract: PRK = HMAC-SHA256(salt=auth, IKM=sharedSecret)
  const authKey = urlBase64ToUint8Array(auth);
  const ikm = new Uint8Array(sharedSecret);

  const prkKey = await crypto.subtle.importKey(
    "raw",
    authKey,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const prk = await crypto.subtle.sign("HMAC", prkKey, ikm);

  // 2. HKDF-Expand: key = HMAC-SHA256(PRK, info || 0x01) truncated to 16 bytes
  const info = new TextEncoder().encode("Content-Encoding: auth\0");
  const infoWithCounter = new Uint8Array(info.length + 1);
  infoWithCounter.set(info);
  infoWithCounter[info.length] = 1;

  const prkImported = await crypto.subtle.importKey(
    "raw",
    prk,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const keyMaterial = await crypto.subtle.sign("HMAC", prkImported, infoWithCounter);
  const aesKeyRaw = new Uint8Array(keyMaterial).slice(0, 16); // 128 bits para AES-GCM

  // Importar chave AES-GCM
  const aesKey = await crypto.subtle.importKey(
    "raw",
    aesKeyRaw,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );

  // Encriptar payload
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    payloadBytes
  );

  // Headers para Web Push
  const vapidToken = await signVapidJwt(
    env.VAPID_PRIVATE_KEY,
    env.VAPID_SUBJECT,
    new URL(endpoint).origin,
    Math.floor(Date.now() / 1000) + 86400 // 24h
  );

  const pushHeaders = {
    "Content-Encoding": "aesgcm",
    "Content-Type": "application/octet-stream",
    "TTL": "86400",
    "Authorization": `vapid t=${vapidToken},k=${env.VAPID_PUBLIC_KEY}`,
    "Crypto-Key": `dh=${publicKeyB64};p256ecdsa=${env.VAPID_PUBLIC_KEY}`,
  };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: pushHeaders,
    body: encrypted,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Push falhou: ${response.status} ${text}`);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (req.method === "OPTIONS") return cors(new Response(null, { status: 204 }));

    // GET /key → devolve a chave pública VAPID (base64url)
    if (url.pathname === "/key" && req.method === "GET") {
      return json({ key: env.VAPID_PUBLIC_KEY });
    }

    // POST /sub → guarda subscrição + jogos com estrela no KV
    if (url.pathname === "/sub" && req.method === "POST") {
      try {
        const { sub, ids } = await req.json();
        if (!sub || !sub.endpoint) return json({ erro: "sub inválida" }, 400);
        const key = `sub:${sub.endpoint}`;
        await env.RG.put(key, JSON.stringify({ sub, ids: ids || [], updated: Date.now() }));
        return json({ ok: true });
      } catch (e) {
        return json({ erro: "JSON inválido" }, 400);
      }
    }

    // POST /unsub → remove subscrição
    if (url.pathname === "/unsub" && req.method === "POST") {
      try {
        const { sub } = await req.json();
        if (!sub || !sub.endpoint) return json({ erro: "sub inválida" }, 400);
        await env.RG.delete(`sub:${sub.endpoint}`);
        return json({ ok: true });
      } catch (e) {
        return json({ erro: "JSON inválido" }, 400);
      }
    }

    // POST /test → envia notificação de teste para a subscrição atual
    if (url.pathname === "/test" && req.method === "POST") {
      try {
        const { sub } = await req.json();
        if (!sub || !sub.endpoint) return json({ erro: "sub inválida" }, 400);
        await sendPush(env, sub, {
          title: "Radar do Golo",
          body: "✅ Avisos de golos ativados! Vais receber notificações de golos, intervalo e fim de jogo.",
          tag: "test",
          url: "./",
        });
        return json({ ok: true });
      } catch (e) {
        return json({ erro: String(e) }, 500);
      }
    }

    // GET /health → health check
    if (url.pathname === "/health" && req.method === "GET") {
      return json({ ok: true, time: new Date().toISOString() });
    }

    // Cron: a cada minuto, verifica jogos com estrela na ESPN e envia notificações
    // Configurado em Settings → Triggers → Cron: "* * * * *"
    if (url.pathname === "/cron" && req.method === "GET") {
      try {
        await cronTick(env);
        return json({ ok: true });
      } catch (e) {
        return json({ erro: String(e) }, 500);
      }
    }

    return json({ erro: "Não encontrado" }, 404);
  },

  // Scheduled handler para o cron trigger
  async scheduled(event, env, ctx) {
    if (event.cron === "* * * * *") {
      ctx.waitUntil(cronTick(env));
    }
  },
};

async function cronTick(env) {
  // 1. Buscar scoreboard da ESPN (todas as ligas que o Radar acompanha)
  const leagues = [
    "por.1", "eng.1", "eng.2", "esp.1", "ita.1",
    "ger.1", "fra.1", "ned.1", "bra.1",
    "uefa.champions", "uefa.europa"
  ];

  let allEvents = [];
  for (const slug of leagues) {
    try {
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`);
      if (!r.ok) continue;
      const j = await r.json();
      const events = (j.events || []).map(ev => ({ ...ev, leagueSlug: slug }));
      allEvents.push(...events);
    } catch (e) {
      console.error(`ESPN ${slug}:`, e);
    }
  }

  // 2. Ler todas as subscrições ativas do KV
  const subs = [];
  for await (const key of env.RG.list({ prefix: "sub:" })) {
    try {
      const val = await env.RG.get(key.name);
      if (val) subs.push(JSON.parse(val));
    } catch (e) {}
  }

  if (!subs.length) return;

  // 3. Para cada subscrição, verifica se há jogos com estrela que mudaram de estado
  for (const { sub, ids } of subs) {
    if (!ids.length) continue;

    // ids = [{id, slug}, ...] — id = event ID da ESPN, slug = league slug
    for (const { id, slug } of ids) {
      const ev = allEvents.find(e => String(e.id) === String(id) && e.leagueSlug === slug);
      if (!ev) continue;

      const comp = (ev.competitions || [])[0] || {};
      const status = comp.status || {};
      const type = status.type || {};
      const state = type.state; // "pre" | "in" | "post"
      const clock = status.displayClock || type.shortDetail || "";
      const competitors = comp.competitors || [];
      const home = competitors.find(c => c.homeAway === "home") || {};
      const away = competitors.find(c => c.homeAway === "away") || {};
      const hScore = +home.score || 0;
      const aScore = +away.score || 0;
      const hName = home.team?.displayName || "Casa";
      const aName = away.team?.displayName || "Fora";

      // Estado anterior guardado no KV
      const stateKey = `state:${sub.endpoint}:${id}`;
      const prev = await env.RG.get(stateKey);
      let prevState = prev ? JSON.parse(prev) : { state: "pre", hScore: 0, aScore: 0, clock: "" };

      // Detectar mudanças que merecem notificação
      let notification = null;

      if (prevState.state === "pre" && state === "in") {
        notification = { title: "⚽ Começou!", body: `${hName} ${hScore}–${aScore} ${aName} — Início do jogo` };
      } else if (prevState.state === "in" && state === "in" && (hScore !== prevState.hScore || aScore !== prevState.aScore)) {
        // Golo
        const scorer = hScore > prevState.hScore ? hName : aName;
        notification = { title: "⚽ GOLO!", body: `${hName} ${hScore}–${aScore} ${aName} — Golo de ${scorer} (${clock})` };
      } else if (prevState.state === "in" && state === "post") {
        notification = { title: "🏁 Fim de jogo", body: `${hName} ${hScore}–${aScore} ${aName} — Resultado final` };
      } else if (prevState.state === "in" && type.name === "STATUS_HALFTIME") {
        notification = { title: "⏸️ Intervalo", body: `${hName} ${hScore}–${aScore} ${aName} — Intervalo` };
      }

      // Atualizar estado guardado
      await env.RG.put(stateKey, JSON.stringify({ state, hScore, aScore, clock }));

      if (notification) {
        await sendPush(env, sub, { ...notification, tag: `game-${id}`, url: "./" });
      }
    }
  }
}