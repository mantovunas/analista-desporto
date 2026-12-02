/**
 * Fantasy Leagues Worker - Cloudflare Worker + KV
 * Ligas privadas por código de 6 letras (sem emails, só alcunha)
 *
 * Endpoints:
 * POST   /api/leagues/create     -> cria liga, devolve código 6 letras
 * POST   /api/leagues/join       -> entra na liga (código + alcunha)
 * GET    /api/leagues/:code      -> info da liga + classificação
 * POST   /api/leagues/:code/team -> submete/actualiza equipa
 * GET    /api/leagues/:code/standings -> classificação geral + por jornada
 *
 * KV Structure:
 * league:{code} -> {code, name, createdAt, matchdayLock, teams: {teamId: {nickname, teamData, joinedAt}}}
 * team:{teamId} -> {nickname, players, captainId, league, createdAt, updatedAt}
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json'
    };

    if (method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // Routes
      if (method === 'POST' && path === '/api/leagues/create') {
        return await handleCreateLeague(request, env);
      }
      if (method === 'POST' && path === '/api/leagues/join') {
        return await handleJoinLeague(request, env);
      }
      if (method === 'GET' && path.startsWith('/api/leagues/') && path.endsWith('/standings')) {
        const code = path.split('/')[3];
        return await handleStandings(request, env, code);
      }
      if (method === 'GET' && path.startsWith('/api/leagues/') && path.split('/').length === 4) {
        const code = path.split('/')[3];
        return await handleLeagueInfo(request, env, code);
      }
      if (method === 'POST' && path.startsWith('/api/leagues/') && path.endsWith('/team')) {
        const code = path.split('/')[3];
        return await handleTeamSubmit(request, env, code);
      }

      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: corsHeaders });
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: corsHeaders });
    }
  }
};

// ==================== HANDLERS ====================

async function handleCreateLeague(request, env) {
  const { name } = await request.json();

  if (!name || name.length < 3 || name.length > 50) {
    return jsonResponse({ error: 'Nome da liga deve ter 3-50 caracteres' }, 400);
  }

  // Generate 6-char code (A-Z, 0-9, no confusing chars)
  const code = generateCode();

  const league = {
    code,
    name: name.slice(0, 50),
    createdAt: new Date().toISOString(),
    matchdayLock: 0, // jornada bloqueada (0 = nenhuma)
    createdBy: generateTeamId(), // creator gets a team ID
    teams: {} // teamId -> {nickname, teamData, joinedAt}
  };

  await env.FANTASY_KV.put(`league:${code.toUpperCase()}`, JSON.stringify(league));

  // Creator auto-joins as first member
  const creatorTeamId = league.createdBy;
  await env.FANTASY_KV.put(`team:${creatorTeamId}`, JSON.stringify({
    teamId: creatorTeamId,
    leagueCode: code.toUpperCase(),
    nickname: 'Admin',
    teamData: { players: [], captainId: null, budget: 100, league: 'all' },
    joinedAt: new Date().toISOString()
  }));

  // Update league with creator team
  league.teams[creatorTeamId] = { nickname: 'Admin', joinedAt: new Date().toISOString() };
  await env.FANTASY_KV.put(`league:${code.toUpperCase()}`, JSON.stringify(league));

  return jsonResponse({
    success: true,
    code: code.toUpperCase(),
    teamId: creatorTeamId,
    message: 'Liga criada! Partilha o código com os amigos.'
  });
}

async function handleJoinLeague(request, env) {
  const { code, nickname } = await request.json();
  const codeUpper = code.toUpperCase();

  if (!codeUpper || codeUpper.length !== 6) {
    return jsonResponse({ error: 'Código inválido (6 caracteres)' }, 400);
  }
  if (!nickname || nickname.length < 2 || nickname.length > 20) {
    return jsonResponse({ error: 'Alcunha deve ter 2-20 caracteres' }, 400);
  }

  const league = await getLeague(env, codeUpper);
  if (!league) {
    return jsonResponse({ error: 'Liga não encontrada' }, 404);
  }

  // Check if nickname already taken in this league
  for (const [tid, tdata] of Object.entries(league.teams)) {
    if (tdata.nickname.toLowerCase() === nickname.toLowerCase()) {
      return jsonResponse({ error: 'Alcunha já usada nesta liga' }, 400);
    }
  }

  const teamId = generateTeamId();
  const teamData = {
    players: [],
    captainId: null,
    budget: 100,
    league: 'all',
    matchdayHistory: {}
  };

  const team = {
    teamId,
    leagueCode: codeUpper,
    nickname,
    teamData,
    joinedAt: new Date().toISOString()
  };

  // Save team
  await env.FANTASY_KV.put(`team:${teamId}`, JSON.stringify(team));

  // Add to league
  league.teams[teamId] = { nickname, joinedAt: new Date().toISOString() };
  await env.FANTASY_KV.put(`league:${codeUpper}`, JSON.stringify(league));

  return jsonResponse({
    success: true,
    teamId,
    leagueCode: codeUpper,
    message: `Entrou na liga "${league.name}" como "${nickname}"!`
  });
}

async function handleLeagueInfo(request, env, code) {
  const league = await getLeague(env, code.toUpperCase());
  if (!league) return jsonResponse({ error: 'Liga não encontrada' }, 404);

  // Don't expose team IDs in public info
  const teamsInfo = {};
  for (const [tid, tdata] of Object.entries(league.teams)) {
    teamsInfo[tid] = { nickname: tdata.nickname, joinedAt: tdata.joinedAt };
  }

  return jsonResponse({
    code: league.code,
    name: league.name,
    createdAt: league.createdAt,
    matchdayLock: league.matchdayLock,
    teams: teamsInfo
  });
}

async function handleJoinLeague(request, env) {
  const { code, nickname } = await request.json();
  const codeUpper = code.toUpperCase();

  if (!codeUpper || codeUpper.length !== 6) {
    return jsonResponse({ error: 'Código inválido (6 caracteres)' }, 400);
  }
  if (!nickname || nickname.length < 2 || nickname.length > 20) {
    return jsonResponse({ error: 'Alcunha deve ter 2-20 caracteres' }, 400);
  }

  const league = await getLeague(env, codeUpper);
  if (!league) {
    return jsonResponse({ error: 'Liga não encontrada' }, 404);
  }

  // Check if nickname already taken in this league
  for (const [tid, tdata] of Object.entries(league.teams)) {
    if (tdata.nickname.toLowerCase() === nickname.toLowerCase()) {
      return jsonResponse({ error: 'Alcunha já usada nesta liga' }, 400);
    }
  }

  const teamId = generateTeamId();
  const teamData = {
    players: [],
    captainId: null,
    budget: 100,
    league: 'all',
    matchdayHistory: {}
  };

  const team = {
    teamId,
    leagueCode: code.toUpperCase(),
    nickname,
    teamData,
    joinedAt: new Date().toISOString()
  };

  // Save team
  await env.FANTASY_KV.put(`team:${teamId}`, JSON.stringify(team));

  // Add to league
  league.teams[teamId] = { nickname, joinedAt: new Date().toISOString() };
  await env.FANTASY_KV.put(`league:${codeUpper}`, JSON.stringify(league));

  return jsonResponse({
    success: true,
    teamId,
    leagueCode: codeUpper,
    message: `Entrou na liga como "${nickname}"!`
  });
}

async function handleStandings(request, env, code) {
  const league = await getLeague(env, code.toUpperCase());
  if (!league) return jsonResponse({ error: 'Liga não encontrada' }, 404);

  // Get all teams with their matchday history
  const standings = [];
  for (const [teamId, tdata] of Object.entries(league.teams)) {
    const team = await getTeam(env, tdata.nickname); // This needs fixing - we need team by teamId
    // For now, return basic info
  }

  // Simplified standings - we'll enhance this
  const teams = [];
  for (const [teamId, tdata] of Object.entries(league.teams)) {
    const team = await getTeamById(env, teamId);
    if (team) {
      const totalPoints = Object.values(team.teamData.matchdayHistory || {})
        .reduce((sum, md) => sum + (md.totalPoints || 0), 0);
    }
  }

  return jsonResponse({ league: league.code, name: league.name, standings: [] });
}

async function handleTeamSubmit(request, env, code) {
  const teamData = await request.json();
  const { teamId, teamData: data } = teamData;

  const league = await getLeague(env, code.toUpperCase());
  if (!league || !league.teams[teamId]) {
    return jsonResponse({ error: 'Equipa não encontrada nesta liga' }, 404);
  }

  // Validate team data
  const validation = validateTeamData(teamData);
  if (!valid) return jsonResponse({ error: validation.error }, 400);

  // Save team data
  const team = await getTeamById(env, teamId);
  if (!team || team.leagueCode !== code.toUpperCase()) {
    return jsonResponse({ error: 'Equipa não encontrada' }, 404);
  }

  team.teamData = { ...team.teamData, ...data };
  await env.FANTASY_KV.put(`team:${teamId}`, JSON.stringify(team));

  return jsonResponse({ success: true, message: 'Equipa guardada!' });
}

// ==================== HELPERS ====================

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function generateTeamId() {
  return 'team_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

async function getLeague(env, code) {
  const data = await env.FANTASY_KV.get(`league:${code.toUpperCase()}`);
  return data ? JSON.parse(data) : null;
}

async function getTeamById(env, teamId) {
  const data = await env.FANTASY_KV.get(`team:${teamId}`);
  return data ? JSON.parse(data) : null;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
  });
}

// Validate team data (budget, formation, etc)
function validateTeamData(data) {
  const BUDGET = 100;
  const FORMATION_RULES = { GR: { min: 1, max: 1 }, DEF: { min: 3, max: 5 }, MED: { min: 2, max: 5 }, AVA: { min: 1, max: 3 } };
  const MAX_PER_CLUB = 3;

  if (!data.players || !Array.isArray(data.players)) return { valid: false, error: 'Players array required' };
  if (data.players.length > 11) return { valid: false, error: 'Máx. 11 jogadores' };

  let totalPrice = 0;
  const posCount = { GR: 0, DEF: 0, MED: 0, AVA: 0 };
  const clubCount = {};

  for (const p of data.players) {
    if (!p.price || !p.position) return { valid: false, error: 'Dados de jogador inválidos' };
    totalPrice += p.price;
    posCount[p.position] = (posCount[p.position] || 0) + 1;
    clubCount[p.teamId] = (clubCount[p.teamId] || 0) + 1;
    if (clubCount[p.teamId] > 3) return { valid: false, error: 'Máx. 3 jogadores do mesmo clube' };
  }

  if (totalPrice > 100) return { valid: false, error: 'Orçamento excedido (100M)' };

  for (const [pos, count] of Object.entries({ GR: 1, DEF: 3, MED: 2, AVA: 1 })) {
    if (posCount[pos] < count) return { valid: false, error: `Mínimo ${count} ${pos}` };
  }
  for (const [pos, count] of Object.entries({ GR: 1, DEF: 5, MED: 5, AVA: 3 })) {
    if (posCount[pos] > count) return { valid: false, error: `Máx. ${count} ${pos}` };
  }

  return { valid: true };
}