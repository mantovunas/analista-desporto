# Quick Reference — Radar do Golo

**Comandos essenciais para desenvolvimento e deploy**

---

## 🚀 COMANDOS DE DESENVOLVIMENTO

```bash
# Instalar dependências
npm ci
pip install -r requirements.txt

# Servidor local (porta 8080)
python -m http.server 8080

# Build para Cloudflare Pages
node scripts/montar-site.mjs

# Testes Playwright
npx playwright test

# Lighthouse CI
npx lighthouse-ci autorun

# Verificar HTML
npx htmlhint admin.html index.html

# Verificar JS
npx eslint admin/**/*.js scripts/**/*.js
```

---

## ☁️ CLOUDFLARE WRANGLER

```bash
# Login
wrangler login

# Deploy Pages (após build)
wrangler pages deploy dist --project-name=analista-desporto

# Deploy Worker Notificações
cd worker && wrangler deploy --env production

# Deploy Worker Fantasy
cd workers && wrangler deploy --config fantasy-leagues.wrangler.jsonc --env production

# Ver logs em tempo real
wrangler tail radar-golo --env production
wrangler tail radar-golo-fantasy --env production

# Ver KV
wrangler kv:key list --binding=RG --env production
wrangler kv:key get "key" --binding=RG --env production

# Ver logs cron
wrangler tail radar-golo --env production --format=pretty
```

---

## 🗄️ SUPABASE CLI

```bash
# Login
supabase login

# Link project
supabase link --project-ref <project-ref>

# Ver status
supabase status

# Aplicar migrações
supabase db push

# Gerar tipos TypeScript
supabase gen types typescript --project-id <ref> > types/supabase.ts

# Deploy Edge Functions
supabase functions deploy <function-name> --project-ref <ref>

# Ver logs Edge Function
supabase functions logs <function-name> --project-ref <ref>

# Backup DB
supabase db dump --schema public > backup.sql

# Restore
psql -h <host> -U postgres -d postgres < backup.sql
```

---

## 🐍 PYTHON SCRIPTS

```bash
# Fantasy sync (catálogo + preços)
python scripts/fantasy_sync.py

# Fantasy pontos (cálculo pontos)
python scripts/fantasy_pontos.py

# Bot principal (análise diária)
python bot.py

# Bot resultados (noite)
MODO=resultados python bot.py

# Bot ao vivo
MODO=aovivo JOGO="Benfica" python bot.py

# Testar APIs
python scripts/fantasy_sondar.py
```

---

## 🔧 GIT / GITHUB

```bash
# Commit convencional
git commit -m "feat: descrição da feature"
git commit -m "fix: correção de bug"
git commit -m "chore: atualização de dependências"
git commit -m "docs: atualização documentação"

# Tag de release
git tag -a v1.2.0 -m "Release v1.2.0"
git push origin v1.2.0

# Ver diff antes de commit
git diff --staged

# Stash temporário
git stash
git stash pop

# Ver branches remotas
git branch -r

# Limpar branches merged
git branch --merged | grep -v main | xargs git branch -d
```

---

## 🔐 GESTÃO DE SECRETS

```bash
# Gerar secret forte
openssl rand -hex 32

# Gerar VAPID keys (para push notifications)
npx web-push generate-vapid-keys

# Ver secrets GitHub
gh secret list

# Definir secret
gh secret set SECRET_NAME --body "value"

# Listar secrets Supabase
supabase secrets list --project-ref <ref>
```

---

## 📊 MONITORIZAÇÃO RÁPIDA

```bash
# Health check Supabase
curl -s "https://zpxnygxrunamgubnmhwi.supabase.co/rest/v1/fg_perfis?select=count" \
  -H "apikey: <anon_key>" -H "Authorization: Bearer <anon_key>"

# Health check Worker Notificações
curl -s "https://radar-golo.mantovunascomercial.workers.dev/health"

# Health check Worker Fantasy
curl -s "https://radar-golo-fantasy.mantovunascomercial.workers.dev/api/leagues/health"

# Health check GitHub Actions
curl -s "https://api.github.com/repos/mantovunas/analista-desporto/actions/runs?per_page=5" \
  -H "Authorization: Bearer $GITHUB_TOKEN"

# Rate limit GitHub
curl -s "https://api.github.com/rate_limit" \
  -H "Authorization: Bearer $GITHUB_TOKEN"

# Ver logs Supabase Edge Function
supabase functions logs live-analytics --project-ref <ref>
```

---

## 🌐 DNS / DOMÍNIO (quando tiver domínio próprio)

```
Tipo    Nome    Valor                              Proxy
A       @       76.76.21.21                        Proxied (laranja)
CNAME   www     analista-desporto.pages.dev        Proxied (laranja)
TXT     @       v=spf1 include:_spf.google.com ~all  Proxied
```

**Cloudflare SSL/TLS:**
- SSL/TLS: Full (Strict)
- Always Use HTTPS: ON
- Automatic HTTPS Rewrites: ON
- Minimum TLS Version: 1.2

---

## 🎯 COMANDOS DE EMERGÊNCIA

```bash
# Rollback Cloudflare Pages
wrangler pages deployment rollback <deployment-id> --project-name=analista-desporto

# Rollback Edge Function
supabase functions deploy <function> --project-ref <ref> --legacy-bundle-size

# Rollback Worker
wrangler rollback <deployment-id> --name=radar-golo --env production

# Limpar cache Cloudflare
wrangler kv:bulk delete --binding=RG --env production  # CUIDADO!

# Verificar status deploy
wrangler pages deployment list --project-name=analista-desporto

# Ver logs em tempo real (útil para debug)
wrangler tail radar-golo --env production --format=pretty
```

---

## 📱 TESTES RÁPIDOS (Browser Console)

```javascript
// Verificar Live Analytics
window.__LIVE_ANALYTICS__.sendHeartbeat(true)

// Verificar Supabase client
window.__ADMIN_API__.getSupabase()

// Verificar auth state
window.__ADMIN_AUTH__.getAuthState()

// Verificar store
window.uiStore.getState()

// Forçar sync fantasy
window.__ADMIN_API__.triggerFantasySync()

// Verificar CSP
document.querySelector('meta[http-equiv="Content-Security-Policy"]').content
```

---

## 📁 ESTRUTURA DE PASTAS CHAVE

```
analista-desporto/
├── admin/                    # Dashboard Admin (ES Modules)
│   ├── core/                 # Auth, API, Router, Store, Config
│   ├── sections/             # Secções (overview, users, matches, etc)
│   ├── components/           # Charts, UI components
│   └── utils/                # Helpers
├── admin.html                # Dashboard Admin
├── index.html                # Site público
├── live-analytics.js         # Cliente presence tracking
├── sw.js                     # Service Worker
├── wrangler.jsonc            # Cloudflare Pages config
├── worker/                   # Worker Notificações
│   ├── wrangler.jsonc
│   └── worker.js
├── workers/                  # Worker Fantasy
│   ├── fantasy-leagues.js
│   └── fantasy-leagues.wrangler.jsonc
├── supabase/functions/       # Edge Functions
├── scripts/                  # Python scripts (bots, sync)
├── .github/workflows/        # CI/CD + Automação
├── migrations/               # SQL migrations
├── docs/                     # Documentação
├── .env.example              # Template variáveis
├── .env.production.example   # Config produção
└── package.json
```

---

## 🎯 ALIASES ÚTEIS (adicionar ao .bashrc/.zshrc)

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

## 🔑 VARIÁVEIS DE AMBIENTE ESSENCIAIS

| Variável | Onde | Exemplo |
|----------|------|---------|
| `VITE_SUPABASE_URL` | Cloudflare Pages / .env | `https://zpxnygxrunamgubnmhwi.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Cloudflare Pages / .env | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Secrets / Cloudflare Workers | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |
| `SUPABASE_URL` | Worker Fantasy | `https://zpxnygxrunamgubnmhwi.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker Fantasy / Edge Functions | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |
| `VAPID_PUBLIC_KEY` | Worker Notificações | `BJx...` |
| `VAPID_PRIVATE_KEY` | Worker Notificações | `abc...` |
| `VAPID_SUBJECT` | Worker Notificações | `mailto:email@exemplo.com` |
| `CRON_SECRET` | GitHub Actions / Cloudflare Workers | `a1b2c3d4...` (32 bytes hex) |
| `TELEGRAM_TOKEN` | GitHub Actions / bot.py | `123456:ABC-DEF...` |
| `TELEGRAM_CHAT_ID` | GitHub Actions / bot.py | `-1001234567890` |

---

## 📞 CONTACTOS ÚTEIS

| Serviço | Link |
|---------|------|
| Supabase Dashboard | https://supabase.com/dashboard |
| Cloudflare Dashboard | https://dash.cloudflare.com |
| GitHub Actions | https://github.com/mantovunas/analista-desporto/actions |
| Telegram BotFather | https://t.me/BotFather |
| Football-Data.org | https://www.football-data.org/client/register |
| The Odds API | https://the-odds-api.com |
| OpenRouter | https://openrouter.ai/keys |
| API-Football | https://api-football.com |
| Google AI Studio | https://aistudio.google.com/apikey |

---

*Quick Reference v1.0 — Manter à mão durante desenvolvimento e deploy*