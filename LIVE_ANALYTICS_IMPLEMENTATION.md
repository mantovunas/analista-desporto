# Live Analytics — Implementation Summary

## Overview
Implemented a complete real-time visitor monitoring system for the Radar do Golo admin dashboard with presence tracking, historical analytics, and GDPR-compliant data handling.

## Architecture

### Backend (Supabase + Edge Functions)

#### Database Tables
1. **`live_presences`** — Active presence sessions with heartbeat tracking
   - Session tracking with UUID, visitor hash, type (authenticated/anonymous/admin)
   - Page context (path, section, match ID), device info, country code
   - Heartbeat-based expiry with configurable timeout
   - RLS: Only admins can read; writes via Edge Function with service role

2. **`live_analytics_snapshots`** — Historical aggregated data for charts
   - Time-windowed aggregates (5m, 15m, 30m, 1h)
   - Breakdowns: pages, sections, devices, countries, matches
   - RLS: Admin read-only

3. **`live_analytics_config`** — System configuration
   - Heartbeat interval, session timeout, cleanup interval
   - Feature flags (track admins separately, anonymize IPs, require consent)
   - RLS: Admin read/write

#### RPC Functions (PostgreSQL)
- `live_heartbeat()` — Register/update presence session
- `live_end_session()` — Mark session inactive
- `live_cleanup_expired_sessions()` — Mark stale sessions inactive
- `live_generate_snapshot()` — Create historical aggregate snapshot
- `live_get_current_metrics()` — Real-time dashboard metrics
- `live_get_snapshots()` — Historical data for charts
- `live_get_recent_counts()` — Visitor counts for last N minutes

#### Edge Functions (Deno/TypeScript)
1. **`live-analytics`** — Main API
   - `POST /heartbeat` — Client heartbeat (rate limited)
   - `POST /end-session` — Client session end
   - `GET /metrics` — Real-time metrics (admin)
   - `GET /snapshots` — Historical snapshots (admin)
   - `GET /recent-counts` — Recent visitor counts (admin)
   - `GET/PUT /config` — Configuration (admin)
   - `POST /admin/cleanup` — Manual cleanup (super_admin/admin)
   - `POST /admin/snapshot` — Manual snapshot (super_admin/admin)

2. **`live-analytics-cleanup`** — Cron job (every 5 min)
   - Calls `live_cleanup_expired_sessions()`
   - Authenticated via `CRON_SECRET`

3. **`live-analytics-snapshots`** — Cron job (5m, 15m, 30m, 1h)
   - Generates snapshots for all intervals
   - Authenticated via `CRON_SECRET`

#### GitHub Actions Workflows
- `.github/workflows/live-analytics-cleanup.yml` — Every 5 minutes
- `.github/workflows/live-analytics-snapshots.yml` — 5m, 15m, 30m, 1h

### Frontend (Admin Dashboard)

#### Live Analytics Section (`admin/sections/liveAnalytics.js`)
- **Real-time metrics cards**: Total, Authenticated, Anonymous, Admin
- **Charts** (Chart.js):
  - Visitors over time (line chart, 3 series)
  - Visitor types (doughnut)
  - Devices (doughnut)
  - Countries (doughnut)
  - Window selector: 5m, 15m, 30m, 1h
- **Tables**:
  - Pages being visited (path, section, count, devices)
  - Matches being watched (match, competition, spectators)
- **Configuration panel**:
  - Heartbeat interval, session timeout, cleanup interval
  - Feature toggles (track admins, anonymize IPs, require consent)
  - Action buttons: Save, Trigger Cleanup, Trigger Snapshot

#### Client-Side Tracking (`live-analytics.js`)
- **Session Management**:
  - Anonymous visitor hash (SHA-256 of fingerprint)
  - Session UUID with localStorage persistence
  - Visitor type detection (authenticated/anonymous/admin)
- **Heartbeat System**:
  - Configurable interval (default 15s)
  - Page/section change detection
  - Automatic retry on failure
- **Lifecycle**:
  - `visibilitychange` — heartbeat on tab focus
  - `beforeunload`/`pagehide` — `navigator.sendBeacon` for session end
  - Automatic session expiry detection
- **Privacy**:
  - GDPR consent check before initialization
  - No PII stored (hashed visitor IDs)
  - Admin sessions tracked separately, excluded from public metrics
  - IP anonymization (country only via Cloudflare headers)

### Integration Points

#### Admin Dashboard (`admin.html`)
- New sidebar item: "Live Analytics" with LIVE indicator
- Section rendered at `#section-live-analytics`
- Requires admin authentication (auto-initializes on auth)
- Auto-cleanup on sign out

#### Public Site (`index.html`)
- Client script loaded: `<script src="live-analytics.js">`
- CSP updated for Supabase functions endpoint
- Consent management integration point

#### Authentication (`admin/core/app.js`)
- Auto-initializes Live Analytics on admin sign-in
- Cleans up on sign-out
- Re-initializes on auth state changes

### Privacy & Compliance

#### Data Minimization
- No PII stored (visitor hash is SHA-256 of fingerprint + salt)
- No IP addresses stored (country code only via Cloudflare `cf-ipcountry`)
- Admin sessions tracked separately, excluded from public metrics
- Configurable consent requirement

#### GDPR Compliance
- Consent gate before tracking initialization
- Right to erasure: session auto-expires, manual cleanup available
- Data retention: snapshots retained 30 days (configurable)
- No cross-site tracking

#### Security
- Rate limiting on heartbeat endpoint (30 req/min per IP)
- Service role key only in Edge Functions (never in frontend)
- RLS policies enforce admin-only data access
- CORS restricted to `mantovunas.github.io`
- CSP includes Supabase functions endpoint

### Configuration (via `live_analytics_config` table)

| Key | Default | Description |
|-----|---------|-------------|
| `heartbeat_interval_seconds` | 15 | Client heartbeat interval |
| `session_timeout_seconds` | 60 | Session expiry after no heartbeat |
| `cleanup_interval_minutes` | 5 | Cleanup job frequency |
| `snapshot_intervals_seconds` | [300,900,1800,3600] | Snapshot intervals |
| `snapshot_retention_days` | 30 | Snapshot retention |
| `presence_enabled` | true | Master switch |
| `track_admins_separately` | true | Exclude admins from public metrics |
| `anonymize_ips` | true | Don't store raw IPs |
| `require_consent` | true | Require GDPR consent |

### Deployment Checklist

1. **Supabase Dashboard**:
   - Run migration `migrations/005_live_analytics.sql`
   - Deploy Edge Functions:
     ```bash
     supabase functions deploy live-analytics
     supabase functions deploy live-analytics-cleanup
     supabase functions deploy live-analytics-snapshots
     ```
   - Set secrets: `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`

2. **GitHub Actions**:
   - Add `CRON_SECRET` to repository secrets
   - Workflows auto-trigger on schedule

3. **Client Deployment**:
   - Copy `live-analytics.js` to public site root
   - Add `<script src="live-analytics.js">` to `index.html`
   - Implement consent banner integration

4. **Admin Dashboard**:
   - Deploy updated `admin.html` and `admin/` folder
   - Verify Live Analytics section appears for admins

### Testing

#### Manual Verification
1. Open admin dashboard as admin → Live Analytics section visible
2. Visit public site → Check Network tab for `/heartbeat` requests every 15s
3. Open multiple tabs → Verify single session counted
4. Close tab → Verify session ends via `sendBeacon`
5. Admin dashboard → Metrics update in real-time
6. Charts → Switch time windows, verify data loads
7. Config panel → Save changes, verify persistence

#### Automated Tests (Playwright)
```bash
# Run tests
node test_live_analytics.js
```

### Monitoring & Debugging

#### Key Metrics to Watch
- Active sessions count (should match concurrent users)
- Heartbeat success rate (>99%)
- Cleanup job expired sessions count
- Snapshot generation success rate
- Edge Function latency (<200ms p95)

#### Common Issues
| Issue | Cause | Fix |
|-------|-------|-----|
| No sessions tracked | Consent not given | Implement consent banner |
| Sessions not expiring | Cleanup job not running | Check cron secret, GitHub Actions |
| Charts empty | Snapshots not generated | Verify snapshots workflow |
| Admin count wrong | Session type detection | Check `visitor_type` logic |

### Future Enhancements
- WebSocket/Realtime subscriptions for instant updates
- Geographic heatmap visualization
- User journey / funnel analysis
- Alerting on traffic anomalies
- Export to CSV/PDF for reporting
- Integration with analytics platforms (Matomo, GA4)

---

## Files Created/Modified

### New Files
```
migrations/005_live_analytics.sql
supabase/functions/live-analytics/index.ts
supabase/functions/live-analytics-cleanup/index.ts
supabase/functions/live-analytics-snapshots/index.ts
live-analytics.js
admin/sections/liveAnalytics.js
.github/workflows/live-analytics-cleanup.yml
.github/workflows/live-analytics-snapshots.yml
LIVE_ANALYTICS_IMPLEMENTATION.md
```

### Modified Files
```
admin.html (added Live Analytics section, styles, nav item)
index.html (added live-analytics.js script)
admin/core/api.js (added Live Analytics RPC functions)
admin/core/app.js (added Live Analytics init/cleanup)
admin/sections/liveAnalytics.js (main section module)
```

---

*Implementation completed: 2026-12-18*
*Version: 1.0.0*