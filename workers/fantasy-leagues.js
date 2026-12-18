/**
 * Fantasy Leagues Worker - Cloudflare Worker + KV
 * Ligas privadas legadas. Todas as rotas exigem sessão Supabase válida.
 *
 * Variáveis necessárias no Worker:
 *   SUPABASE_URL      -> URL pública do projeto Supabase
 *   SUPABASE_ANON_KEY -> chave pública anon/publishable (não service_role)
 *
 * KV:
 *   FANTASY_KV
 */

const ALLOWED_ORIGIN = "https://mantovunas.github.io";
const MAX_BODY_BYTES = 16 * 1024;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    const corsHeaders = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") {
      if (origin && origin !== ALLOWED_ORIGIN) {
        return new Response(null, { status: 403, headers: corsHeaders });
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (origin && origin !== ALLOWED_ORIGIN) {
      return jsonResponse({ error: "Origem não autorizada." }, 403, corsHeaders);
    }

    if (!["GET", "POST"].includes(request.method)) {
      return jsonResponse({ error: "Método não permitido." }, 405, corsHeaders);
    }

    if (request.method === "POST") {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > MAX_BODY_BYTES) {
        return jsonResponse({ error: "Pedido demasiado grande." }, 413, corsHeaders);
      }
    }

    try {
      const user = await authenticate(request, env);
      if (!user) {
        return jsonResponse({ error: "Sessão inválida ou expirada. Inicia sessão novamente." }, 401, corsHeaders);
      }

      const path = url.pathname;
      if (request.method === "POST" && path === "/api/leagues/create") {
        return await handleCreateLeague(request, env, user, corsHeaders);
      }
      if (request.method === "POST" && path === "/api/leagues/join") {
        return await handleJoinLeague(request, env, user, corsHeaders);
      }
      if (request.method === "GET" && path.startsWith("/api/leagues/") && path.endsWith("/standings")) {
        return await handleStandings(env, path.split("/")[3], user, corsHeaders);
      }
      if (request.method === "GET" && path.startsWith("/api/leagues/") && path.split("/").length === 4) {
        return await handleLeagueInfo(env, path.split("/")[3], user, corsHeaders);
      }
      if (request.method === "POST" && path.startsWith("/api/leagues/") && path.endsWith("/team")) {
        return await handleTeamSubmit(request, env, path.split("/")[3], user, corsHeaders);
      }

      return jsonResponse({ error: "Não encontrado." }, 404, corsHeaders);
    } catch (error) {
      if (error instanceof ClientInputError) {
        return jsonResponse({ error: error.message }, error.status, corsHeaders);
      }
      // Não devolver detalhes internos, tokens ou mensagens de infraestrutura ao cliente.
      console.error("Fantasy Worker error:", error);
      return jsonResponse({ error: "Erro interno do servidor." }, 500, corsHeaders);
    }
  }
};

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const baseUrl = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = env.SUPABASE_ANON_KEY;
  if (!baseUrl || !anonKey) {
    console.error("Fantasy Worker: SUPABASE_URL/SUPABASE_ANON_KEY não configuradas.");
    return null;
  }

  const response = await fetch(baseUrl + "/auth/v1/user", {
    method: "GET",
    headers: {
      "apikey": anonKey,
      "Authorization": "Bearer " + match[1]
    }
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user && typeof user.id === "string" ? user : null;
}

class ClientInputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "ClientInputError";
    this.status = status;
  }
}

async function readJson(request) {
  if (!request.body) throw new ClientInputError("Corpo do pedido em falta.");
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new ClientInputError("Pedido demasiado grande.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let value;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    value = JSON.parse(text);
  } catch {
    throw new ClientInputError("JSON inválido.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ClientInputError("O corpo tem de ser um objeto JSON.");
  }
  return value;
}

async function handleCreateLeague(request, env, user, headers) {
  const body = await readJson(request);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 3 || name.length > 50) {
    return jsonResponse({ error: "Nome da liga deve ter 3-50 caracteres." }, 400, headers);
  }

  const code = await generateCode(env);
  const now = new Date().toISOString();
  const creatorTeamId = generateTeamId();
  const league = {
    code,
    name,
    createdAt: now,
    matchdayLock: 0,
    createdBy: creatorTeamId,
    teams: {
      [creatorTeamId]: { nickname: "Admin", joinedAt: now, ownerId: user.id }
    }
  };

  await env.FANTASY_KV.put(`league:${code}`, JSON.stringify(league));
  await env.FANTASY_KV.put(`team:${creatorTeamId}`, JSON.stringify({
    teamId: creatorTeamId,
    ownerId: user.id,
    leagueCode: code,
    nickname: "Admin",
    teamData: { players: [], captainId: null, budget: 100, league: "all" },
    joinedAt: now
  }));

  return jsonResponse({
    success: true,
    code,
    teamId: creatorTeamId,
    message: "Liga criada! Partilha o código com os amigos."
  }, 200, headers);
}

async function handleJoinLeague(request, env, user, headers) {
  const body = await readJson(request);
  const codeUpper = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";

  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(codeUpper)) {
    return jsonResponse({ error: "Código inválido (6 caracteres)." }, 400, headers);
  }
  if (nickname.length < 2 || nickname.length > 20 || !/^[\p{L}\p{N}_. -]+$/u.test(nickname)) {
    return jsonResponse({ error: "Alcunha inválida (2-20 caracteres)." }, 400, headers);
  }

  const league = await getLeague(env, codeUpper);
  if (!league) return jsonResponse({ error: "Liga não encontrada." }, 404, headers);

  for (const tdata of Object.values(league.teams || {})) {
    if (String(tdata.nickname || "").toLowerCase() === nickname.toLowerCase()) {
      return jsonResponse({ error: "Alcunha já usada nesta liga." }, 409, headers);
    }
  }

  const teamId = generateTeamId();
  const now = new Date().toISOString();
  const team = {
    teamId,
    ownerId: user.id,
    leagueCode: codeUpper,
    nickname,
    teamData: { players: [], captainId: null, budget: 100, league: "all", matchdayHistory: {} },
    joinedAt: now
  };

  await env.FANTASY_KV.put(`team:${teamId}`, JSON.stringify(team));
  league.teams ||= {};
  league.teams[teamId] = { nickname, joinedAt: now, ownerId: user.id };
  await env.FANTASY_KV.put(`league:${codeUpper}`, JSON.stringify(league));

  return jsonResponse({
    success: true,
    teamId,
    leagueCode: codeUpper,
    message: `Entraste na liga "${league.name}" como "${nickname}"!`
  }, 200, headers);
}

async function handleLeagueInfo(env, code, user, headers) {
  const league = await getLeague(env, code);
  if (!league) return jsonResponse({ error: "Liga não encontrada." }, 404, headers);
  if (!isLeagueMember(league, user.id)) return jsonResponse({ error: "Não tens acesso a esta liga." }, 403, headers);

  return jsonResponse({
    code: league.code,
    name: league.name,
    createdAt: league.createdAt,
    matchdayLock: league.matchdayLock,
    teams: Object.fromEntries(
      Object.entries(league.teams || {}).map(([teamId, member]) => [
        teamId,
        { nickname: member?.nickname || "", joinedAt: member?.joinedAt || null }
      ])
    )
  }, 200, headers);
}

async function handleStandings(env, code, user, headers) {
  const league = await getLeague(env, code);
  if (!league) return jsonResponse({ error: "Liga não encontrada." }, 404, headers);
  if (!isLeagueMember(league, user.id)) return jsonResponse({ error: "Não tens acesso a esta liga." }, 403, headers);

  const standings = [];
  for (const [teamId, member] of Object.entries(league.teams || {})) {
    const team = await getTeamById(env, teamId);
    if (!team || team.leagueCode !== league.code) continue;
    const history = team.teamData?.matchdayHistory || {};
    const totalPoints = Object.values(history).reduce((sum, item) => {
      const points = Number(item?.totalPoints);
      return sum + (Number.isFinite(points) ? points : 0);
    }, 0);
    standings.push({
      teamId,
      nickname: member.nickname,
      totalPoints,
      matchdayHistory: history
    });
  }
  standings.sort((a, b) => b.totalPoints - a.totalPoints || a.nickname.localeCompare(b.nickname));
  return jsonResponse({ league: league.code, name: league.name, standings }, 200, headers);
}

async function handleTeamSubmit(request, env, code, user, headers) {
  const body = await readJson(request);
  const teamId = typeof body.teamId === "string" ? body.teamId : "";
  const data = body.teamData;

  const league = await getLeague(env, code);
  if (!league || !league.teams?.[teamId]) {
    return jsonResponse({ error: "Equipa não encontrada nesta liga." }, 404, headers);
  }

  const team = await getTeamById(env, teamId);
  // Equipas antigas sem ownerId ficam bloqueadas para edição até serem migradas.
  if (!team || team.leagueCode !== String(code).toUpperCase() || team.ownerId !== user.id) {
    return jsonResponse({ error: "Não tens autorização para alterar esta equipa." }, 403, headers);
  }

  const validation = validateTeamData(data);
  if (!validation.valid) {
    return jsonResponse({ error: validation.error }, 400, headers);
  }

  team.teamData = { ...team.teamData, ...data };
  await env.FANTASY_KV.put(`team:${teamId}`, JSON.stringify(team));
  return jsonResponse({ success: true, message: "Equipa guardada!" }, 200, headers);
}

function isLeagueMember(league, userId) {
  return Object.values(league?.teams || {}).some(team => team?.ownerId === userId);
}

async function generateCode(env) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const code = Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
    if (!(await getLeague(env, code))) return code;
  }
  throw new Error("Não foi possível gerar um código único.");
}

function generateTeamId() {
  return "team_" + crypto.randomUUID();
}

async function getLeague(env, code) {
  const normalized = String(code || "").toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(normalized)) return null;
  const data = await env.FANTASY_KV.get(`league:${normalized}`);
  if (!data) return null;
  try { return JSON.parse(data); } catch { return null; }
}

async function getTeamById(env, teamId) {
  if (typeof teamId !== "string" || !/^team_[a-f0-9-]{36}$/i.test(teamId)) return null;
  const data = await env.FANTASY_KV.get(`team:${teamId}`);
  if (!data) return null;
  try { return JSON.parse(data); } catch { return null; }
}

function jsonResponse(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function validateTeamData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, error: "Dados da equipa inválidos." };
  }
  if (!Array.isArray(data.players) || data.players.length !== 11) {
    return { valid: false, error: "A equipa tem de ter exatamente 11 jogadores." };
  }

  let totalPrice = 0;
  const posCount = { GR: 0, DEF: 0, MED: 0, AVA: 0 };
  const clubCount = {};
  const ids = new Set();

  for (const player of data.players) {
    if (!player || typeof player !== "object") return { valid: false, error: "Jogador inválido." };
    const price = Number(player.price);
    const position = player.position;
    const team = String(player.teamId || "");
    const id = String(player.id || "");
    if (!Number.isFinite(price) || price <= 0 || !["GR", "DEF", "MED", "AVA"].includes(position) || !team || !id) {
      return { valid: false, error: "Dados de jogador inválidos." };
    }
    if (ids.has(id)) return { valid: false, error: "Existem jogadores repetidos." };
    ids.add(id);
    totalPrice += price;
    posCount[position]++;
    clubCount[team] = (clubCount[team] || 0) + 1;
    if (clubCount[team] > 3) return { valid: false, error: "Máx. 3 jogadores do mesmo clube." };
  }

  if (totalPrice > 100) return { valid: false, error: "Orçamento excedido (100M)." };
  const minimums = { GR: 1, DEF: 3, MED: 2, AVA: 1 };
  const maximums = { GR: 1, DEF: 5, MED: 5, AVA: 3 };
  for (const position of Object.keys(minimums)) {
    if (posCount[position] < minimums[position]) return { valid: false, error: `Mínimo ${minimums[position]} ${position}.` };
    if (posCount[position] > maximums[position]) return { valid: false, error: `Máx. ${maximums[position]} ${position}.` };
  }
  if (data.captainId == null || !ids.has(String(data.captainId))) {
    return { valid: false, error: "Escolhe um capitão que pertença à equipa." };
  }
  return { valid: true };
}
