/**
 * Admin Dashboard - API Client
 * Handles all communication with Supabase, Edge Functions, and external APIs
 */

import { SUPABASE_CONFIG, API_ENDPOINTS, CACHE_TTL, ENV } from './config.js';
import { createAbortController, sleep, retry } from '../utils/helpers.js';

// Supabase client instance
let supabaseClient = null;

/**
 * Initialize Supabase client
 */
export async function initSupabase() {
  if (supabaseClient) return supabaseClient;

  try {
    // Use global supabase from CDN
    const { createClient } = window.supabase;
    supabaseClient = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'radar-golo-admin-auth'
      }
    });

    // Listen for auth changes
    supabaseClient.auth.onAuthStateChange((event, session) => {
      window.dispatchEvent(new CustomEvent('admin:auth-change', {
        detail: { event, session }
      }));
    });

    return supabaseClient;
  } catch (error) {
    console.error('[Admin API] Failed to initialize Supabase:', error);
    throw error;
  }
}

export function getSupabase() {
  return supabaseClient;
}

/**
 * Generic fetch with timeout, retry, and error handling
 */
async function fetchWithTimeout(url, options = {}, timeout = 10000) {
  const controller = createAbortController(timeout);
  const defaultOptions = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    signal: controller.signal,
    ...options
  };

  try {
    const response = await fetch(url, defaultOptions);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${response.statusText} ${errorText}`);
    }

    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      return await response.json();
    }
    return await response.text();
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(`Request timeout after ${timeout}ms`);
    }
    throw error;
  } finally {
    controller.abort();
  }
}

/**
 * Supabase Edge Function call
 */
export async function callEdgeFunction(functionName, payload = {}, options = {}) {
  const url = `${API_ENDPOINTS.edgeFunctions.baseUrl}${functionName}`;
  const session = supabaseClient?.auth?.getSession();
  const accessToken = (await session)?.data?.session?.access_token;

  if (!accessToken) {
    throw new Error('Authentication required: no valid session');
  }

  return fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'apikey': SUPABASE_CONFIG.anonKey,
      'Content-Type': 'application/json',
      ...options.headers
    },
    body: JSON.stringify(payload),
    ...options
  });
}

/**
 * Generic GET with caching
 */
const cache = new Map();
const cacheTimestamps = new Map();

export async function cachedFetch(key, fetchFn, ttl = CACHE_TTL.analytics) {
  const now = Date.now();
  const cached = cache.get(key);
  const timestamp = cacheTimestamps.get(key);

  if (cached && timestamp && (now - timestamp) < ttl) {
    return { data: cached, cached: true };
  }

  try {
    const data = await fetchFn();
    cache.set(key, data);
    cacheTimestamps.set(key, now);
    return { data, cached: false };
  } catch (error) {
    // Return stale cache if available
    if (cached) {
      console.warn(`[Admin API] Using stale cache for ${key}:`, error.message);
      return { data: cached, cached: true, stale: true };
    }
    throw error;
  }
}

export function invalidateCache(key) {
  cache.delete(key);
  cacheTimestamps.delete(key);
}

export function clearCache() {
  cache.clear();
  cacheTimestamps.clear();
}

/**
 * Supabase Database Operations (via RPC/Edge Functions)
 */

// Users
export async function fetchUsers(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'list',
    ...params
  });
}

export async function fetchUserById(userId) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'get',
    userId
  });
}

export async function createUser(userData) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'create',
    ...userData
  });
}

export async function updateUser(userId, updates) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'update',
    userId,
    ...updates
  });
}

export async function deleteUser(userId) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'delete',
    userId
  });
}

export async function suspendUser(userId, reason) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'suspend',
    userId,
    reason
  });
}

export async function changeUserRole(userId, role) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminUsers, {
    action: 'changeRole',
    userId,
    role
  });
}

// Matches
export async function fetchMatches(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMatches, {
    action: 'list',
    ...params
  });
}

export async function fetchMatchById(matchId) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMatches, {
    action: 'get',
    matchId
  });
}

export async function updateMatch(matchId, updates) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMatches, {
    action: 'update',
    matchId,
    ...updates
  });
}

export async function fetchCompetitions(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMatches, {
    action: 'listCompetitions',
    ...params
  });
}

export async function updateCompetition(competitionId, updates) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMatches, {
    action: 'updateCompetition',
    competitionId,
    ...updates
  });
}

// Teams
export async function fetchTeams(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminTeams, {
    action: 'list',
    ...params
  });
}

export async function fetchTeamById(teamId) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminTeams, {
    action: 'get',
    teamId
  });
}

export async function createTeam(teamData) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminTeams, {
    action: 'create',
    ...teamData
  });
}

export async function updateTeam(teamId, updates) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminTeams, {
    action: 'update',
    teamId,
    ...updates
  });
}

export async function deleteTeam(teamId) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminTeams, {
    action: 'delete',
    teamId
  });
}

// Fantasy
export async function fetchFantasyRounds(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminFantasy, {
    action: 'listRounds',
    ...params
  });
}

export async function fetchFantasyLeagues(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminFantasy, {
    action: 'listLeagues',
    ...params
  });
}

export async function fetchFantasyCatalog(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminFantasy, {
    action: 'listCatalog',
    ...params
  });
}

export async function fetchFantasyStandings(leagueId, params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminFantasy, {
    action: 'standings',
    leagueId,
    ...params
  });
}

export async function triggerFantasySync() {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminFantasy, {
    action: 'syncCatalog'
  });
}

export async function calculateFantasyPoints(roundId) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminFantasy, {
    action: 'calculatePoints',
    roundId
  });
}

// Analytics
export async function fetchAnalytics(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminAnalytics, {
    action: 'get',
    ...params
  });
}

export async function fetchAnalyticsCharts(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminAnalytics, {
    action: 'charts',
    ...params
  });
}

// Monitoring
export async function runHealthChecks() {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMonitoring, {
    action: 'healthCheck'
  });
}

export async function fetchSyncStatus() {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMonitoring, {
    action: 'syncStatus'
  });
}

// Audit
export async function fetchAuditLog(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminAudit, {
    action: 'list',
    ...params
  });
}

export async function exportAuditLog(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminAudit, {
    action: 'export',
    ...params
  });
}

// Logs
export async function fetchLogs(params = {}) {
  return callEdgeFunction(API_ENDPOINTS.edgeFunctions.adminMonitoring, {
    action: 'logs',
    ...params
  });
}

/**
 * Direct data file fetching (fallback when Edge Functions not available)
 */
export async function fetchLocalData(path) {
  const url = path.startsWith('http') ? path : `${window.location.origin}${path}`;
  return cachedFetch(`local:${path}`, async () => {
    const response = await fetchWithTimeout(url);
    return response;
  }, CACHE_TTL[path.includes('matches') ? 'matches' : 'analytics']);
}

// Matches from local JSON files
export async function fetchAllMatches() {
  const matchFiles = Object.values(API_ENDPOINTS.localData.matches);
  const results = await Promise.allSettled(
    matchFiles.map(file => fetchLocalData(file))
  );

  const allMatches = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled' && result.value) {
      const data = result.value;
      const competition = Object.keys(API_ENDPOINTS.localData.matches).find(
        k => API_ENDPOINTS.localData.matches[k] === matchFiles[index]
      );
      if (data?.jogos) {
        data.jogos.forEach(match => {
          allMatches.push({
            ...match,
            _competition: competition,
            _source: 'local'
          });
        });
      }
    }
  });

  return allMatches;
}

// News from local JSON
export async function fetchNewsData() {
  const { data } = await cachedFetch('news:final', async () => {
    const response = await fetchLocalData(API_ENDPOINTS.localData.news.final);
    return response?.news || [];
  }, CACHE_TTL.news);
  return data || [];
}

export async function fetchPropriasNews() {
  const { data } = await cachedFetch('news:proprias', async () => {
    const response = await fetchLocalData(API_ENDPOINTS.localData.news.proprias);
    return response?.news || [];
  }, CACHE_TTL.news);
  return data || [];
}

// Fantasy catalog from local JSON
export async function fetchFantasyCatalogLocal() {
  const { data } = await cachedFetch('fantasy:catalog', async () => {
    return fetchLocalData(API_ENDPOINTS.localData.fantasy.catalog);
  }, CACHE_TTL.fantasy);
  return data;
}

// Calendar status
export async function fetchCalendarStatus() {
  const { data } = await cachedFetch('calendars:status', async () => {
    return fetchLocalData(API_ENDPOINTS.localData.calendars);
  }, CACHE_TTL.matches);
  return data;
}

// GitHub Actions
export async function fetchGitHubActions() {
  return cachedFetch('github:actions', async () => {
    const response = await fetchWithTimeout(
      `${API_ENDPOINTS.external.github}/repos/mantovunas/analista-desporto/actions/runs?per_page=100`,
      { headers: { Accept: 'application/vnd.github+json' } },
      15000
    );
    return response;
  }, CACHE_TTL.analytics);
}

// Health checks for external services
export async function checkServiceHealth(service) {
  const checks = {
    supabase: async () => {
      const { data, error } = await supabaseClient.from('fg_perfis').select('count').limit(1);
      if (error) throw error;
      return { status: 'operational', details: 'Database accessible' };
    },
    workerNotifications: async () => {
      const response = await fetchWithTimeout(
        `${API_ENDPOINTS.external.workerNotifications}/health`,
        {},
        5000
      );
      return { status: 'operational', details: `${response.subs || 0} subscriptions` };
    },
    espn: async () => {
      const response = await fetchWithTimeout(
        `${API_ENDPOINTS.external.espn}/apis/site/v2/sports/soccer/por.1/scoreboard`,
        {},
        5000
      );
      return { status: 'operational', details: `${(response.events || []).length} matches` };
    },
    sportsdb: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const response = await fetchWithTimeout(
        `${API_ENDPOINTS.external.sportsdb}/api/v1/json/123/eventsday.php?d=${today}&l=4662`,
        {},
        5000
      );
      return { status: 'operational', details: 'API responding' };
    },
    github: async () => {
      const response = await fetchWithTimeout(
        `${API_ENDPOINTS.external.github}/rate_limit`,
        { headers: { Accept: 'application/vnd.github+json' } },
        5000
      );
      return {
        status: 'operational',
        details: `${response.resources?.core?.remaining || '?'} requests remaining`
      };
    },
    fantasyWorker: async () => {
      try {
        const response = await fetchWithTimeout(
          `${API_ENDPOINTS.external.workerFantasy}/api/leagues/health`,
          {},
          5000
        );
        return { status: 'operational', details: 'Worker responding' };
      } catch {
        return { status: 'unknown', details: 'Health endpoint not implemented' };
      }
    }
  };

  const check = checks[service];
  if (!check) {
    return { status: 'unknown', details: 'No health check defined' };
  }

  try {
    const start = performance.now();
    const result = await check();
    const latency = Math.round(performance.now() - start);
    return { ...result, latency };
  } catch (error) {
    return {
      status: 'down',
      details: error.message,
      error: true
    };
  }
}

/**
 * Batch operations
 */
export async function batchOperation(items, operationFn, batchSize = 10, delay = 100) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.allSettled(
      batch.map(item => operationFn(item))
    );
    results.push(...batchResults);
    if (i + batchSize < items.length) {
      await sleep(delay);
    }
  }
  return results;
}

/**
 * Export functions for debugging
 */
export function getCacheStats() {
  return {
    size: cache.size,
    keys: Array.from(cache.keys()),
    memoryEstimate: JSON.stringify(Array.from(cache.values())).length
  };
}

// ============================================================
// Live Analytics RPC Functions
// ============================================================

function getSupabaseClient() {
  const client = getSupabase();
  if (!client) throw new Error('Supabase client not initialized');
  return client;
}

export async function liveGetCurrentMetrics() {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('live_get_current_metrics');
  if (error) throw error;
  return data;
}

export async function liveGetSnapshots(windowLabel, limit = 100) {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('live_get_snapshots', {
    p_window_label: windowLabel,
    p_limit: limit
  });
  if (error) throw error;
  return data;
}

export async function liveGetRecentCounts(minutes = [5, 15, 30, 60]) {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('live_get_recent_counts', {
    p_minutes: minutes
  });
  if (error) throw error;
  return data;
}

export async function liveCleanupExpiredSessions() {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('live_cleanup_expired_sessions');
  if (error) throw error;
  return data;
}

export async function liveGenerateSnapshot(windowLabel = '5m', windowSeconds = 300) {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('live_generate_snapshot', {
    p_window_label: windowLabel,
    p_window_seconds: windowSeconds
  });
  if (error) throw error;
  return data;
}

window.__ADMIN_API__ = {
  initSupabase,
  getSupabase,
  callEdgeFunction,
  cachedFetch,
  invalidateCache,
  clearCache,
  fetchUsers,
  fetchUserById,
  createUser,
  updateUser,
  deleteUser,
  suspendUser,
  changeUserRole,
  fetchMatches,
  fetchMatchById,
  updateMatch,
  fetchCompetitions,
  updateCompetition,
  fetchTeams,
  fetchTeamById,
  createTeam,
  updateTeam,
  deleteTeam,
  fetchFantasyRounds,
  fetchFantasyLeagues,
  fetchFantasyCatalog,
  fetchFantasyStandings,
  triggerFantasySync,
  calculateFantasyPoints,
  fetchAnalytics,
  fetchAnalyticsCharts,
  runHealthChecks,
  fetchSyncStatus,
  fetchAuditLog,
  exportAuditLog,
  fetchLogs,
  fetchAllMatches,
  fetchNewsData,
  fetchPropriasNews,
  fetchFantasyCatalogLocal,
  fetchCalendarStatus,
  fetchGitHubActions,
  checkServiceHealth,
  getCacheStats,
  liveGetCurrentMetrics,
  liveGetSnapshots,
  liveGetRecentCounts,
  liveCleanupExpiredSessions,
  liveGenerateSnapshot
};