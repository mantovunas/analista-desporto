# Radar do Golo — Guia de Produção

**Versão:** 1.0.0  
**Data:** 2026-12-18  
**Estado:** ✅ **PRONTO PARA PRODUÇÃO** (pendente configurações de infraestrutura)

---

## 🎯 VISÃO GERAL

O **Radar do Golo** é uma plataforma desportiva completa com:

- 🌐 **Frontend Público** — Previsões, odds, resultados, notícias, Fantasy
- 🔐 **Dashboard Admin** — Gestão completa (Users, Matches, Teams, News, Fantasy, Analytics, Logs, Auditoria)
- 📊 **Live Analytics** — Presence tracking em tempo real (heartbeat-based)
- ⚽ **Fantasy Football** — Catálogo, rondas, ligas privadas, pontos automáticos
- 🔔 **Notificações Push** — Web Push via Cloudflare Workers (VAPID)
- 🤖 **Automação Total** — 7 GitHub Actions workflows (diário, ao vivo, placar, fantasy sync, pontos, limpeza, snapshots)

---

## 🚀 INÍCIO RÁPIDO (DESENVOLVIMENTO)

```bash
# 1. Clonar e instalar
git clone https://github.com/mantovunas/analista-desporto.git
cd analista-desporto
npm ci
pip install -r requirements.txt

# 2. Variáveis de ambiente
cp .env.example .env
# Editar .env com as tuas chaves

# 3. Servidor local
python -m http.server 8080
# Abre http://localhost:8080

# 3. Testes
npx playwright test
npm run lint  # se configurado
```

---

## 📁 ESTRUTURA ESSENCIAL

```
analista-desporto/
├── admin.html              # Dashboard Admin
├── index.html              # Site público
├── admin/                  # Dashboard Admin (ES Modules)
│   ├── core/               # Auth, API, Router, Store, Config
│   ├── sections/           # Secções (overview, users, matches, etc)
│   ├── components/         # Charts, UI
│   └── utils/              # Helpers
├── live-analytics.js       # Cliente Presence Tracking
├── sw.js                   # Service Worker (PWA)
├── wrangler.jsonc          # Cloudflare Pages config
├── worker/                 # Worker Notificações Push
├── workers/                # Worker Fantasy Ligas
├── supabase/functions/     # Edge Functions (11)
├── scripts/                # Python (bots, sync, points)
├── .github/workflows/      # CI/CD + Automação (7 workflows)
├── migrations/             # SQL Supabase
├── docs/                   # Documentação completa
├── .env.example            # Template variáveis
├── package.json
└── README.md
```

---

## 🔑 VARIÁVEIS ESSENCIAIS

| Variável | Onde | Exemplo |
|----------|------|---------|
| `VITE_SUPABASE_URL` | Cloudflare Pages / .env | `https://zpxnygxrunamgubnmhwi.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Cloudflare Pages / .env | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Secrets / Workers | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |
| `SUPABASE_URL` | Worker Fantasy | `https://zpxnygxrunamgubnmhwi.supabase.co` |
| `VAPID_PUBLIC_KEY` | Worker Notificações | `BJx...` |
| `VAPID_PRIVATE_KEY` | Worker Notificações | `abc...` |
| `VAPID_SUBJECT` | Worker Notificações | `mailto:email@exemplo.com` |
| `CRON_SECRET` | GitHub Actions / Workers | `a1b2c3d4...` (32 bytes hex) |
| `TELEGRAM_TOKEN` | GitHub Actions / bot.py | `123456:ABC-DEF...` |
| `TELEGRAM_CHAT_ID` | GitHub Actions / bot.py | `-1001234567890` |

---

## 🚀 DEPLOY PARA PRODUÇÃO

### 1. Secrets GitHub (Settings > Secrets > Actions)
```bash
# Todos os secrets listados em DEPLOY_CHECKLIST.md
gh secret set CLOUDFLARE_API_TOKEN --body "xxx"
gh secret set CRON_SECRET --body "$(openssl rand -hex 32)"
# ... etc
```

### 2. Supabase
```bash
# Migração Live Analytics
supabase db push --project-ref <ref>
# Ou manual: executar migrations/005_live_analytics.sql no SQL Editor
# ALTER TABLE fg_perfis ADD COLUMN IF NOT EXISTS role text DEFAULT 'read_only';
```

### 3. Edge Functions (11 funções)
```bash
supabase functions deploy live-analytics --project-ref <ref>
supabase functions deploy live-analytics-cleanup --project-ref <ref>
supabase functions deploy live-analytics-snapshots --project-ref <ref>
supabase functions deploy delete-user --project-ref <ref>
# Admin (8):
supabase functions deploy admin-users admin-matches admin-teams admin-news admin-fantasy admin-features admin-audit admin-analytics admin-monitoring --project-ref <ref>
```

### 4. Cloudflare Pages
```bash
# Build
node scripts/montar-site.mjs
# Deploy via GitHub Actions (automático no push main)
# Ou manual: wrangler pages deploy dist --project-name=analista-desporto
```

### 5. Cloudflare Workers
```bash
# Worker Notificações
cd worker && wrangler deploy --env production

# Worker Fantasy
cd workers && wrangler deploy --config fantasy-leagues.wrangler.jsonc --env production
```

---

## 🧪 TESTES

```bash
# Playwright tests
npx playwright test

# Lighthouse CI
npx lighthouse-ci autorun

# Lint
npx htmlhint admin.html index.html
npx eslint admin/**/*.js scripts/**/*.js
```

---

## 📊 MONITORIZAÇÃO

| Serviço | Endpoint | Frequência |
|---------|----------|------------|
| Supabase | `/rest/v1/fg_perfis?select=count` | 30s |
| Worker Notificações | `/health` | 1 min |
| ESPN API | `/scoreboard` | 5 min |
| TheSportsDB | `/eventsday.php` | 5 min |
| GitHub API | `/rate_limit` | 1 hora |
| Fantasy Worker | `/api/leagues/health` | 5 min |

---

## 📞 SUPORTE

| Serviço | Link |
|---------|------|
| Supabase Dashboard | https://supabase.com/dashboard |
| Cloudflare Dashboard | https://dash.cloudflare.com |
| GitHub Actions | https://github.com/mantovunas/analista-desporto/actions |
| Telegram BotFather | https://t.me/BotFather |

---

## 📚 DOCUMENTAÇÃO COMPLETA

| Ficheiro | Descrição |
|----------|-----------|
| `ARQUITETURA.md` | Arquitetura completa, fluxos, deploy, troubleshooting |
| `SECURITY_AUDIT_REPORT.md` | Auditoria segurança (30 vulnerabilidades) |
| `PRODUCTION_READINESS_REPORT.md` | Relatório preparação produção |
| `DEPLOY_CHECKLIST.md` | Checklist passo-a-passo deploy |
| `QUICK_REFERENCE.md` | Comandos essenciais |
| `LIVE_ANALYTICS_IMPLEMENTATION.md` | Implementação Live Analytics |
| `ADMIN_IMPLEMENTATION_PLAN.md` | Plano implementação admin |
| `SECURITY_AUDIT_REPORT.md` | Auditoria segurança |

---

## ⚡ COMANDOS ÚTEIS (ALIASES)

Adiciona ao `.bashrc` / `.zshrc`:

```bash
alias radar-dev='cd ~/Documents/analista-desporto && python -m http.server 8080'
alias radar-build='cd ~/Documents/analista-desporto && node scripts/montar-site.mjs'
alias radar-test='cd ~/Documents/analista-desporto && npx playwright test'
alias radar-deploy='cd ~/Documents/analista-desporto && wrangler pages deploy dist --project-name=analista-desporto'
alias radar-logs='wrangler tail radar-golo --env production'
alias radar-fantasy-logs='wrangler tail radar-golo-fantasy --env production'
alias supabase-logs='supabase functions logs live-analytics --project-ref zpxnygxrunamgubnmhwi'
alias radar-git='cd ~/Documents/analista-desporto && git status'
```

---

## ✅ CHECKLIST FINAL PRÉ-LANÇAMENTO

- [ ] Secrets GitHub configurados
- [ ] Migração 005 aplicada no Supabase
- [ ] Coluna `role` em `fg_perfis`
- [ ] 11 Edge Functions deployadas
- [ ] Cloudflare Pages configurado + domínio
- [ ] 2 Workers deployados + KV + Cron + Secrets
- [ ] GitHub Actions secrets configurados
- [ ] `CRON_SECRET` gerado e configurado
- [ ] OpenRouter key removida/rotacionada
- [ ] Testes Playwright passam
- [ ] Lighthouse CI ≥ 80/90/80/80
- [ ] Deploy main branch → produção
- [ ] Validação pós-deploy completa
- [ ] Alertas Telegram a funcionar

---

**🎯 PRONTO PARA LANÇAMENTO!**  
*Basta seguir o DEPLOY_CHECKLIST.md passo a passo quando autorizado.*

---

*Radar do Golo v1.0.0 — Dezembro 2026*