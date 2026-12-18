/**
 * Live Analytics Cleanup Cron Job — Radar do Golo
 * Runs every 5 minutes to clean up expired sessions
 *
 * Deploy: supabase functions deploy live-analytics-cleanup --project-ref <ref>
 * Schedule: pg_cron or GitHub Actions every 5 minutes
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CRON_SECRET = Deno.env.get('CRON_SECRET')!; // Shared secret for auth

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://mantovunas.github.io',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json'
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders
  });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ success: false, error: message }, status);
}

function verifyCronAuth(req: Request): boolean {
  // Verificar header Authorization com CRON_SECRET
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return false;
  const token = auth.slice(7);
  return token === CRON_SECRET;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Verificar autenticação do cron
  if (!verifyCronAuth(req)) {
    return errorResponse('Unauthorized: invalid cron secret', 401);
  }

  try {
    console.log('[live-analytics-cleanup] Starting cleanup job...');

    // Executar limpeza de sessões expiradas
    const { data, error } = await supabase.rpc('live_cleanup_expired_sessions');

    if (error) {
      console.error('[live-analytics-cleanup] Cleanup error:', error);
      return errorResponse('Cleanup failed', 500);
    }

    console.log('[live-analytics-cleanup] Cleanup completed:', data);

    return jsonResponse({
      success: true,
      job: 'live-analytics-cleanup',
      timestamp: new Date().toISOString(),
      result: data
    });
  } catch (err) {
    console.error('[live-analytics-cleanup] Unhandled error:', err);
    return errorResponse('Internal server error', 500);
  }
});