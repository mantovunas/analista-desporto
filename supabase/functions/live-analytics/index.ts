/**
 * Live Analytics Edge Function — Radar do Golo
 * Handles presence tracking: heartbeat, session end, admin metrics
 *
 * Deploy: supabase functions deploy live-analytics --project-ref <ref>
 * Requires: SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') || 'https://mantovunas.github.io';

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info',
  'Access-Control-Max-Age': '86400',
  'Content-Type': 'application/json'
};

// Rate limiting simples (em memória, por IP)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30; // 30 requests per minute
const RATE_LIMIT_WINDOW_MS = 60_000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }

  entry.count++;
  return true;
}

function getClientIP(req: Request): string {
  // Tentar obter IP real via headers (Cloudflare, etc.)
  const cfIP = req.headers.get('cf-connecting-ip');
  if (cfIP) return cfIP;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();

  // Fallback - em Deno Deploy não temos acesso direto ao IP remoto
  return 'unknown';
}

// ============================================================
// Helpers
// ============================================================

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders
  });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ success: false, error: message }, status);
}

// ============================================================
// Validar JWT do admin (para endpoints protegidos)
// ============================================================
async function verifyAdminAuth(req: Request): Promise<{ userId: string; role: string } | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;

  const token = authHeader.slice(7);
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return null;

    // Verificar role no fg_perfis
    const { data: profile } = await supabase
      .from('fg_perfis')
      .select('role')
      .eq('utilizador', user.id)
      .single();

    const adminRoles = ['super_admin', 'admin', 'moderator', 'read_only'];
    if (profile && adminRoles.includes(profile.role)) {
      return { userId: user.id, role: profile.role };
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================
// Endpoint: Heartbeat (cliente público)
// POST /heartbeat
// ============================================================
async function handleHeartbeat(req: Request): Promise<Response> {
  // Rate limiting por IP
  const ip = getClientIP(req);
  if (!checkRateLimit(ip)) {
    return errorResponse('Rate limit exceeded', 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return errorResponse('Invalid JSON');
  }

  // Validar campos obrigatórios
  const {
    session_id,
    visitor_hash,
    visitor_type,
    page_path,
    page_title,
    section,
    match_id,
    device_type,
    browser_family,
    os_family,
    country_code,
    metadata
  } = body;

  if (!session_id || !visitor_hash || !visitor_type || !page_path) {
    return errorResponse('Missing required fields: session_id, visitor_hash, visitor_type, page_path');
  }

  if (!['authenticated', 'anonymous', 'admin'].includes(visitor_type as string)) {
    return errorResponse('Invalid visitor_type');
  }

  // Para visitantes autenticados, verificar se o hash corresponde
  // (opcional: validar assinatura do hash)

  // Chamar RPC live_heartbeat
  const { data, error } = await supabase.rpc('live_heartbeat', {
    p_session_id: session_id,
    p_visitor_hash: visitor_hash,
    p_visitor_type: visitor_type,
    p_user_id: visitor_type === 'authenticated' ? body.user_id : null,
    p_page_path: page_path,
    p_page_title: page_title || null,
    p_section: section || null,
    p_match_id: match_id || null,
    p_device_type: device_type || 'unknown',
    p_browser_family: browser_family || null,
    p_os_family: os_family || null,
    p_country_code: country_code || null,
    p_metadata: metadata || {}
  });

  if (error) {
    console.error('[live-analytics] heartbeat error:', error);
    return errorResponse('Failed to process heartbeat', 500);
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: End Session (cliente público)
// POST /end-session
// ============================================================
async function handleEndSession(req: Request): Promise<Response> {
  const ip = getClientIP(req);
  if (!checkRateLimit(ip)) {
    return errorResponse('Rate limit exceeded', 429);
  }

  let body: { session_id?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse('Invalid JSON');
  }

  if (!body.session_id) {
    return errorResponse('Missing session_id');
  }

  const { data, error } = await supabase.rpc('live_end_session', {
    p_session_id: body.session_id
  });

  if (error) {
    console.error('[live-analytics] end-session error:', error);
    return errorResponse('Failed to end session', 500);
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: Get Current Metrics (admin)
// GET /metrics?include_admin=true
// ============================================================
async function handleGetMetrics(req: Request, admin: { userId: string; role: string } | null): Promise<Response> {
  if (!admin) {
    return errorResponse('Unauthorized: admin access required', 401);
  }

  const url = new URL(req.url);
  const includeAdmin = url.searchParams.get('include_admin') === 'true';

  const { data, error } = await supabase.rpc('live_get_current_metrics');

  if (error) {
    console.error('[live-analytics] get-metrics error:', error);
    return errorResponse('Failed to fetch metrics', 500);
  }

  // Se não incluir admin, remover contagem de admin
  if (!includeAdmin && data) {
    data.admin_count = 0;
    data.total_visitors = data.authenticated_count + data.anonymous_count;
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: Get Snapshots (admin)
// GET /snapshots?window=5m&limit=100
// ============================================================
async function handleGetSnapshots(req: Request, admin: { userId: string; role: string } | null): Promise<Response> {
  if (!admin) {
    return errorResponse('Unauthorized: admin access required', 401);
  }

  const url = new URL(req.url);
  const windowLabel = url.searchParams.get('window') || '5m';
  const limit = parseInt(url.searchParams.get('limit') || '100', 10);

  const { data, error } = await supabase.rpc('live_get_snapshots', {
    p_window_label: windowLabel,
    p_limit: Math.min(limit, 500)
  });

  if (error) {
    console.error('[live-analytics] get-snapshots error:', error);
    return errorResponse('Failed to fetch snapshots', 500);
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: Get Recent Counts (admin)
// GET /recent-counts?minutes=5,15,30,60
// ============================================================
async function handleGetRecentCounts(req: Request, admin: { userId: string; role: string } | null): Promise<Response> {
  if (!admin) {
    return errorResponse('Unauthorized: admin access required', 401);
  }

  const url = new URL(req.url);
  const minutesParam = url.searchParams.get('minutes') || '5,15,30,60';
  const minutes = minutesParam.split(',').map(m => parseInt(m.trim(), 10)).filter(m => !isNaN(m) && m > 0);

  if (minutes.length === 0) {
    return errorResponse('Invalid minutes parameter');
  }

  const { data, error } = await supabase.rpc('live_get_recent_counts', {
    p_minutes: minutes
  });

  if (error) {
    console.error('[live-analytics] get-recent-counts error:', error);
    return errorResponse('Failed to fetch recent counts', 500);
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: Admin Cleanup (manual trigger)
// POST /admin/cleanup
// ============================================================
async function handleAdminCleanup(req: Request, admin: { userId: string; role: string } | null): Promise<Response> {
  if (!admin || !['super_admin', 'admin'].includes(admin.role)) {
    return errorResponse('Unauthorized: super_admin or admin required', 401);
  }

  const { data, error } = await supabase.rpc('live_cleanup_expired_sessions');

  if (error) {
    console.error('[live-analytics] cleanup error:', error);
    return errorResponse('Cleanup failed', 500);
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: Admin Generate Snapshot (manual trigger)
// POST /admin/snapshot
// ============================================================
async function handleAdminSnapshot(req: Request, admin: { userId: string; role: string } | null): Promise<Response> {
  if (!admin || !['super_admin', 'admin'].includes(admin.role)) {
    return errorResponse('Unauthorized: super_admin or admin required', 401);
  }

  let body: { window_label?: string; window_seconds?: number };
  try {
    body = await req.json();
  } catch {
    return errorResponse('Invalid JSON');
  }

  const windowLabel = body.window_label || '5m';
  const windowSeconds = body.window_seconds || 300;

  const { data, error } = await supabase.rpc('live_generate_snapshot', {
    p_window_label: windowLabel,
    p_window_seconds: windowSeconds
  });

  if (error) {
    console.error('[live-analytics] snapshot error:', error);
    return errorResponse('Snapshot generation failed', 500);
  }

  return jsonResponse(data);
}

// ============================================================
// Endpoint: Config (admin)
// GET/PUT /config
// ============================================================
async function handleConfig(req: Request, admin: { userId: string; role: string } | null): Promise<Response> {
  if (!admin) {
    return errorResponse('Unauthorized: admin access required', 401);
  }

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('live_analytics_config')
      .select('*')
      .order('key');

    if (error) {
      return errorResponse('Failed to fetch config', 500);
    }

    return jsonResponse(data);
  }

  if (req.method === 'PUT' && admin.role !== 'read_only' && admin.role !== 'moderator') {
    let body: { key: string; value: unknown; description?: string };
    try {
      body = await req.json();
    } catch {
      return errorResponse('Invalid JSON');
    }

    if (!body.key || body.value === undefined) {
      return errorResponse('Missing key or value');
    }

    const { data, error } = await supabase
      .from('live_analytics_config')
      .upsert({
        key: body.key,
        value: body.value,
        description: body.description,
        updated_by: admin.userId,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) {
      return errorResponse('Failed to update config', 500);
    }

    return jsonResponse(data);
  }

  return errorResponse('Method not allowed', 405);
}

// ============================================================
// Router Principal
// ============================================================
serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const path = url.pathname.replace('/functions/v1/live-analytics', '');

  try {
    // Rotas públicas (não requerem auth admin)
    if (req.method === 'POST' && path === '/heartbeat') {
      return handleHeartbeat(req);
    }

    if (req.method === 'POST' && path === '/end-session') {
      return handleEndSession(req);
    }

    // Rotas protegidas (requerem admin)
    const admin = await verifyAdminAuth(req);

    if (req.method === 'GET' && path === '/metrics') {
      return handleGetMetrics(req, admin);
    }

    if (req.method === 'GET' && path === '/snapshots') {
      return handleGetSnapshots(req, admin);
    }

    if (req.method === 'GET' && path === '/recent-counts') {
      return handleGetRecentCounts(req, admin);
    }

    if (req.method === 'GET' && path === '/config') {
      return handleConfig(req, admin);
    }

    if (req.method === 'PUT' && path === '/config') {
      return handleConfig(req, admin);
    }

    if (req.method === 'POST' && path === '/admin/cleanup') {
      return handleAdminCleanup(req, admin);
    }

    if (req.method === 'POST' && path === '/admin/snapshot') {
      return handleAdminSnapshot(req, admin);
    }

    return errorResponse('Not found', 404);
  } catch (err) {
    console.error('[live-analytics] Unhandled error:', err);
    return errorResponse('Internal server error', 500);
  }
});