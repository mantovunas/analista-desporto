/**
 * Live Analytics Snapshots Cron Job — Radar do Golo
 * Generates historical snapshots at multiple intervals
 *
 * Intervals: 5m (300s), 15m (900s), 30m (1800s), 1h (3600s)
 * Deploy: supabase functions deploy live-analytics-snapshots --project-ref <ref>
 * Schedule: pg_cron or GitHub Actions at each interval
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CRON_SECRET = Deno.env.get('CRON_SECRET')!;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://mantovunas.github.io',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json'
};

// Intervalos configurados (em segundos)
const SNAPSHOT_INTERVALS = [
  { label: '5m', seconds: 300 },
  { label: '15m', seconds: 900 },
  { label: '30m', seconds: 1800 },
  { label: '1h', seconds: 3600 }
];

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
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return false;
  const token = auth.slice(7);
  return token === CRON_SECRET;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (!verifyCronAuth(req)) {
    return errorResponse('Unauthorized: invalid cron secret', 401);
  }

  try {
    const url = new URL(req.url);
    const labelParam = url.searchParams.get('label');

    // Se label específico fornecido, gerar apenas esse
    // Caso contrário, gerar todos os intervalos
    const intervals = labelParam
      ? SNAPSHOT_INTERVALS.filter(i => i.label === labelParam)
      : SNAPSHOT_INTERVALS;

    if (intervals.length === 0) {
      return errorResponse(`Invalid interval label: ${labelParam}`);
    }

    console.log(`[live-analytics-snapshots] Generating snapshots for: ${intervals.map(i => i.label).join(', ')}`);

    const results = [];

    for (const interval of intervals) {
      console.log(`[live-analytics-snapshots] Generating ${interval.label} snapshot...`);

      const { data, error } = await supabase.rpc('live_generate_snapshot', {
        p_window_label: interval.label,
        p_window_seconds: interval.seconds
      });

      if (error) {
        console.error(`[live-analytics-snapshots] Error generating ${interval.label}:`, error);
        results.push({
          label: interval.label,
          success: false,
          error: error.message
        });
      } else {
        console.log(`[live-analytics-snapshots] ${interval.label} snapshot generated:`, data);
        results.push({
          label: interval.label,
          success: true,
          data
        });
      }
    }

    return jsonResponse({
      success: true,
      job: 'live-analytics-snapshots',
      timestamp: new Date().toISOString(),
      results
    });
  } catch (err) {
    console.error('[live-analytics-snapshots] Unhandled error:', err);
    return errorResponse('Internal server error', 500);
  }
});