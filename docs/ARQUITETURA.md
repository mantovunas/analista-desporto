# Arquitetura do Radar do Golo

## Visão Geral

O Radar do Golo é uma plataforma desportiva completa composta por:

- **Frontend Público**: SPA vanilla (HTML/CSS/JS) servido via Cloudflare Pages
- **Dashboard Administrativo**: SPA protegido com RBAC, servido na mesma origem
- **Backend**: Supabase (PostgreSQL + Auth + Realtime + Edge Functions)
- **Workers**: Cloudflare Workers (Notificações Push + Fantasy Leagues)
- **Automação**: GitHub Actions (CI/CD, bots Telegram, sincronização Fantasy)

---

## Arquitetura de Alto Nível

```
┌─────────────────────────────────────────────────────────────────┐
│                        USUÁRIOS FINAIS                          │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTPS
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    CLOUDFLARE PAGES / CDN                       │
│  • Static Assets (HTML, CSS, JS, Images)                       │
│  • Edge Cache (1 ano para assets estáticos)                    │
│  • WAF + DDoS Protection                                        │
└──────────────────────────┬──────────────────────────────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         ▼                 ▼                 ▼
┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
│  SUPABASE        │ │ CLOUDFLARE   │ │ APIS EXTERNAS    │
│  • PostgreSQL    │ │ WORKERS      │ │ • ESPN API       │
│  • Auth (Auth)   │ │ • Push Notif │ │ • TheSportsDB    │
│  • Realtime      │ │ • Fantasy    │ │ • ESPN API       │
│  • Edge Functions│ │ • KV Storage │ │ • The Odds API   │
│  • Storage       │ │ • Cron Trig  │ │ • Football-Data  │
└──────────────────┘ └──────────────┘ └──────────────────┘
```

---

## Componentes Principais

### 1. Frontend Público (`index.html` + assets)
- **Tecnologia**: HTML5, CSS Custom Properties, Vanilla JS (ES Modules)
- **PWA**: Service Worker (`sw.js`), Manifest, Icons maskable
- **Temas**: Light/Dark automático + toggle manual
- **SEO**: Meta tags, Open Graph, hreflang, sitemap.xml, robots.txt
- **Performance**: CSP, Preconnect, Resource Hints, Service Worker Cache

### 2. Dashboard Admin (`admin.html`)
- **Auth**: Supabase Auth (Email/Password, Magic Link, Google OAuth)
- **RBAC**: 5 roles (super_admin, admin, editor, moderator, read_only)
- **Secções**: Overview, Analytics, Users, Matches, Competitions, Teams, News, Fantasy, Features, Monitoring, Live Analytics, Logs, Audit
- **Real-time**: Supabase Realtime para Live Analytics
- **Charts**: Chart.js (responsive, dark mode)

### 3. Backend Supabase
| Componente | Detalhes |
|------------|----------|
| **Database** | PostgreSQL 15+ |
| **Auth** | Email/Password, Magic Link, Google OAuth, JWT |
| **Tables** | `fg_perfis`, `fg_jogadores`, `fg_rondas`, `fg_pontos`, `fg_equipas`, `fg_ligas`, `live_presences`, `live_analytics_snapshots`, `live_analytics_config`, `admin_audit_log` |
| **RLS** | Políticas por role (super_admin, admin, editor, moderator, read_only, user) |
| **Realtime** | `live_presences`, `live_analytics_snapshots` |
| **Edge Functions** | 11 funções (admin CRUD, live analytics, delete-user) |
| **Storage** | Buckets para logos, imagens notícias (opcional) |

### 4. Cloudflare Workers
| Worker | Função | Bindings |
|--------|--------|----------|
| `radar-golo` | Notificações Push (Web Push) | KV `RG`, Cron `* * * * *` |
| `radar-golo-fantasy` | Ligas Privadas Fantasy | KV `FANTASY_KV` |

### 5. Automação GitHub Actions
| Workflow | Trigger | Função |
|----------|---------|--------|
| `ci-cd.yml` | Push/PR | CI/CD, Deploy Preview/Production |
| `daily.yml` | Schedule (4x/dia) | Bot Telegram análises |
| `aovivo.yml` | Manual | Acompanhamento jogo ao vivo |
| `placar.yml` | */10 11-23h | Placar ao vivo |
| `fantasy-sync.yml` | 06:40 UTC | Sincroniza catálogo Fantasy |
| `fantasy-pontos.yml` | 09:15 UTC + 21:15 dom/seg | Calcula pontos Fantasy |
| `live-analytics-cleanup.yml` | */5 min | Limpeza sessões expiradas |
| `live-analytics-snapshots.yml` | 5m, 15m, 30m, 1h | Snapshots históricos |

---

## Fluxos de Dados Principais

### 1. Live Analytics (Presence Tracking)
```
Cliente (browser)                    Supabase
    │                                    │
    ├─ POST /heartbeat (15s) ──────────► │  RPC live_heartbeat()
    │                                    │  upsert live_presences
    │                                    │
    ├─ visibilitychange (tab hidden)    │
    ├─ POST /end-session ─────────────► │  RPC live_end_session()
    │                                    │
    │  Cron (5min) ────────────────────► │  RPC live_cleanup_expired_sessions()
    │                                    │
    │  Cron (5m/15m/30m/1h) ───────────► │  RPC live_generate_snapshot()
    │                                    │
    │  Realtime subscription ───────────► │  Broadcast live_presences changes
    ▼                                    ▼
Dashboard Admin ←───────────────────────►│  RPC live_get_current_metrics()
```

### 2. Fantasy Football Sync
```
GitHub Action (06:40 UTC)
    │
    ├─ Busca plantéis ESPN (todas as ligas fantasy)
    ├─ Calcula preços (posição + força equipa + histórico)
    ├─ Gera fantasy/jogadores_fantasy.json
    └─ Se SUPABASE_SERVICE_ROLE_KEY:
         ├─ Upsert fg_jogadores
         ├─ Calcula rondas (semanas ISO)
         ├─ Upsert fg_rondas
         └─ Commit + Push fantasy/jogadores_fantasy.json
```

### 3. Cálculo Pontos Fantasy
```
GitHub Action (09:15 UTC + dom/seg 21:15)
    │
    ├─ Para cada ronda aberta sem jogos pendentes:
    │   ├─ Busca eventos ESPN (scoreboard + summary)
    │   ├─ Parse summary (rosters, keyEvents)
    │   ├─ Calcula pontos por jogador
    │   └─ Upsert fg_pontos (ronda, jogador, pontos, detalhe)
    │
    └─ Atualiza fg_rondas estado = 'calculada'
```

---

## Variáveis de Ambiente

### Frontend (Vite-style via HTML)
| Variável | Obrigatório | Descrição |
|----------|-------------|-----------|
| `VITE_SUPABASE_URL` | ✅ | URL do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | ✅ | Chave anon pública |

### Cloudflare Workers (Secrets)
| Worker | Secret | Descrição |
|--------|--------|-----------|
| `radar-golo` | `VAPID_PUBLIC_KEY` | Chave pública VAPID |
| `radar-golo` | `VAPID_PRIVATE_KEY` | Chave privada VAPID |
| `radar-golo` | `VAPID_SUBJECT` | `mailto:email@exemplo.com` |
| `radar-golo-fantasy` | `SUPABASE_SERVICE_ROLE_KEY` | Service role key |

### GitHub Actions Secrets
| Secret | Descrição |
|--------|-----------|
| `CLOUDFLARE_API_TOKEN` | Token API Cloudflare (Pages + Workers) |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID Cloudflare |
| `CLOUDFLARE_ZONE_ID` | Zone ID domínio principal |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key Supabase |
| `SUPABASE_PROJECT_REF` | Referência projeto Supabase |
| `SUPABASE_ACCESS_TOKEN` | Personal Access Token Supabase |
| `CRON_SECRET` | Secret para autenticação cron jobs |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role (para fantasy sync) |
| `FOOTBALL_DATA_KEY` | API Key football-data.org |
| `ODDS_API_KEY` | API Key The Odds API |
| `TELEGRAM_TOKEN` | Token bot Telegram |
| `TELEGRAM_CHAT_ID` | Chat ID grupo/canal Telegram |
| `GEMINI_API_KEY` | Google Gemini API Key |
| `APIFOOTBALL_KEY` | API-Football key (lesões) |
| `OPENROUTER_API_KEY` | OpenRouter API Key |
| `GITHUB_TOKEN` | PAT GitHub (repo scope) |

---

## Estrutura de Ficheiros Principais

```
analista-desporto/
├── .github/workflows/          # CI/CD + Automação
├── admin/                      # Dashboard Admin (ES Modules)
│   ├── core/                   # Auth, API, Router, Store, Config
│   ├── sections/               # Secções do dashboard
│   ├── components/             # Componentes UI (charts, etc)
│   └── utils/                  # Helpers
├── admin.html                  # Dashboard Admin
├── index.html                  # Frontend Público
├── admin.html                  # Dashboard Admin
├── live-analytics.js           # Cliente Live Analytics
├── sw.js                       # Service Worker
├── wrangler.jsonc              # Config Cloudflare Pages
├── worker/wrangler.jsonc       # Worker Notificações
├── workers/fantasy-leagues.wrangler.jsonc  # Worker Fantasy
├── supabase/functions/         # Edge Functions
├── scripts/                    # Scripts Python (bots, sync)
├── scripts/montar-site.mjs     # Build para Cloudflare Pages
├── .github/workflows/          # CI/CD + Automação
├── migrations/                 # Migrações SQL Supabase
├── supabase/functions/         # Edge Functions
├── docs/                       # Documentação
├── .env.example                # Template variáveis
├── .env.production.example     # Configuração produção
├── package.json
├── package-lock.json
├── requirements.txt
├── playwright.config.js
├── lighthouse-budget.json
└── README.md
```

---

## Segurança

### Headers de Segurança (CSP)
```
default-src 'self';
script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com;
img-src 'self' data: https:;
connect-src 'self' https://zpxnygxrunamgubnmhwi.supabase.co 
  https://radar-golo.mantovunascomercial.workers.dev 
  https://site.api.espn.com https://www.thesportsdb.com 
  https://api.github.com https://cdn.jsdelivr.net 
  wss://zpxnygxrunamgubnmhwi.supabase.co;
base-uri 'self';
form-action 'self';
frame-ancestors 'none';
```

### Headers Adicionais
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin`
- `Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), fullscreen=()`
- `X-Frame-Options: DENY` (via `frame-ancestors 'none'`)

### RLS Supabase
- Todas as tabelas com RLS habilitado
- Policies baseadas em `fg_perfis.role` com `COALESCE(role, 'read_only')`
- Roles: `super_admin`, `admin`, `editor`, `moderator`, `read_only`, `user`

---

## Performance

### Métricas Alvo (Lighthouse)
| Métrica | Alvo |
|---------|------|
| Performance | ≥ 80 |
| Acessibilidade | ≥ 90 |
| Boas Práticas | ≥ 80 |
| SEO | ≥ 80 |
| PWA | ≥ 70 |

### Orçamentos (Lighthouse Budgets)
| Recurso | Orçamento |
|---------|-----------|
| Total | 500 KB |
| Scripts | 150 KB |
| CSS | 50 KB |
| Fontes | 50 KB |
| Imagens | 100 KB |
| Third-party | 100 KB |

### Estratégias de Cache
| Tipo | TTL Browser | TTL Edge | Estratégia |
|------|-------------|----------|------------|
| Assets estáticos (JS, CSS, imagens) | 1 ano | 1 ano | Cache First |
| HTML | 0 | 5 min | Network First |
| API calls | 0 | 0 | Network Only |
| Dados JSON (fixtures, notícias) | 5 min | 5 min | Stale While Revalidate |

---

## Monitorização e Observabilidade

### Health Checks
| Serviço | Endpoint | Frequência |
|---------|----------|------------|
| Supabase | `/rest/v1/fg_perfis?select=count` | 30s |
| Worker Notificações | `/health` | 1 min |
| ESPN API | `/scoreboard` | 5 min |
| TheSportsDB | `/eventsday.php` | 5 min |
| GitHub API | `/rate_limit` | 1 hora |
| Fantasy Worker | `/api/leagues/health` | 5 min |

### Logs
- **Admin Dashboard**: Logs de auditoria (`admin_audit_log`)
- **Edge Functions**: Logs Supabase Dashboard
- **Cloudflare Workers**: Logs Cloudflare Dashboard (Tail)
- **GitHub Actions**: Logs Actions tab

### Alertas (Telegram)
- Deploy success/failure
- Cron job failures
- Health check failures
- Rate limit exceeded
- Error rate spikes

---

## Backup e Recuperação

### Supabase
- **Backups Automáticos**: Diários (Point-in-Time Recovery 7 dias)
- **Point-in-Time Recovery**: Até 7 dias
- **Export Manual**: `supabase db dump` via CLI

### Cloudflare KV
- **Replicação**: Automática (multi-região)
- **Backup Manual**: `wrangler kv:bulk get` + export JSON

### GitHub
- **Código**: Histórico Git completo
- **Artefatos**: 7 dias retenção (configurável)
- **Releases**: Tags semânticas (v1.0.0, v1.1.0, etc.)

---

## Rollback Procedures

### Frontend (Cloudflare Pages)
```bash
# Via Dashboard: Deployments > Rollback
# Ou via CLI:
wrangler pages deployment rollback <deployment-id> --project-name=analista-desporto
```

### Supabase Edge Functions
```bash
# Rollback para versão anterior
supabase functions deploy <function-name> --project-ref <ref> --legacy-bundle-size
# Ou restaurar versão anterior via Git + redeploy
```

### Supabase Database
```bash
# Point-in-time recovery (via Dashboard)
# Ou via CLI:
supabase db dump --schema public > backup.sql
# Restore:
psql -h <host> -U postgres -d postgres < backup.sql
```

---

## Troubleshooting Comum

| Problema | Causa Provável | Solução |
|----------|----------------|---------|
| Live Analytics não carrega | Migração 005 não aplicada | Executar `005_live_analytics.sql` |
| Admin CRUD não funciona | Edge Functions não deployadas | `supabase functions deploy admin-*` |
| Push notifications falham | VAPID keys incorretas | Verificar VAPID keys no Cloudflare |
| Fantasy sync falha | ESPN API rate limit | Verificar logs GitHub Actions |
| Fantasy points não calculam | Ronda com jogos pendentes | Aguardar fim da ronda |
| Admin login falha | RLS policies | Verificar coluna `role` em `fg_perfis` |
| CSP errors | Domínios não permitidos | Adicionar domínio ao CSP |
| Service Worker não atualiza | Cache agressivo | `registration.update()` ou `skipWaiting()` |

---

## Checklist de Deploy

### Pré-deploy
- [ ] Todas as migrações aplicadas
- [ ] Edge Functions deployadas
- [ ] Secrets configurados (GitHub, Cloudflare, Supabase)
- [ ] DNS configurado (A + CNAME + Cloudflare Proxy)
- [ ] SSL/TLS: Full (Strict)
- [ ] CSP testado (Report-Only → Enforce)

### Pós-deploy
- [ ] Health checks passando
- [ ] Live Analytics funcional
- [ ] Admin dashboard CRUD funcional
- [ ] Fantasy sync agendado
- [ ] Telegram notifications funcionando
- [ ] Lighthouse CI ≥ 80/90/80/80
- [ ] Monitoramento ativo (Telegram alerts)

---

## Contatos e Escalation

| Componente | Responsável | Escalação |
|------------|-------------|-----------|
| Frontend/Admin | Dev Team | GitHub Issues |
| Supabase | Supabase Support | Dashboard > Support |
| Cloudflare | Cloudflare Support | Dashboard > Support |
| GitHub Actions | Dev Team | Actions logs |
| Telegram Bot | Dev Team | BotFather / Logs |

---

*Documentação versão 1.0 - Dezembro 2026*