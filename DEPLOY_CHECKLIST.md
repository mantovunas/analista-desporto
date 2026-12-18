# Checklist de Deploy — Radar do Golo

**Use este checklist passo a passo quando autorizado a fazer deploy em produção.**

---

## 📋 FASE 1: PREPARAÇÃO (Uma vez)

### 1.1 Secrets GitHub Actions
Aceda a: `https://github.com/mantovunas/analista-desporto/settings/secrets/actions`

Adicione/verifique cada secret:

| Secret | Status | Valor |
|--------|--------|-------|
| `CLOUDFLARE_API_TOKEN` | ☐ | Cloudflare Dashboard > My Profile > API Tokens |
| `CLOUDFLARE_ACCOUNT_ID` | ☐ | Cloudflare Dashboard > Overview (lado direito) |
| `CLOUDFLARE_ZONE_ID` | ☐ | Cloudflare Dashboard > Selecionar domínio > Overview |
| `SUPABASE_SERVICE_ROLE_KEY` | ☐ | Supabase Dashboard > Settings > API > service_role |
| `SUPABASE_ACCESS_TOKEN` | ☐ | Supabase Dashboard > Access Tokens > Generate |
| `CRON_SECRET` | ☐ | `openssl rand -hex 32` |
| `SUPABASE_PROJECT_REF` | ☐ | Supabase Dashboard > Settings > General > Reference ID |
| `SUPABASE_PROJECT_REF` | ☐ | (fantasy) Mesma que acima |
| `FOOTBALL_DATA_KEY` | ☐ | football-data.org/client/register |
| `ODDS_API_KEY` | ☐ | the-odds-api.com |
| `TELEGRAM_TOKEN` | ☐ | @BotFather |
| `TELEGRAM_CHAT_ID` | ☐ | @userinfobot ou @RawDataBot |
| `GEMINI_API_KEY` | ☐ | aistudio.google.com/apikey |
| `APIFOOTBALL_KEY` | ☐ | api-football.com |
| `OPENROUTER_API_KEY` | ☐ | openrouter.ai/keys |
| `GITHUB_TOKEN` | ☐ | GitHub Settings > Developer settings > Personal access tokens |

---

## 📋 FASE 2: SUPABASE (Uma vez)

### 2.1 Aplicar Migrações
1. Aceda a: https://supabase.com/dashboard/project/<project-ref>/sql
2. Copie e cole o conteúdo de `migrations/005_live_analytics.sql`
3. Clique em **Run**
4. Execute: `ALTER TABLE fg_perfis ADD COLUMN IF NOT EXISTS role text DEFAULT 'read_only';`

### 2.2 Verificar RLS
- Table Editor > `fg_perfis` > RLS enabled ✅
- Policies em `live_presences`, `live_analytics_snapshots`, `live_analytics_config` ativas ✅

---

## 📋 FASE 3: SUPABASE EDGE FUNCTIONS

### 3.1 Instalar Supabase CLI
```bash
npm install -g supabase
supabase login
```

### 3.2 Link do Projeto
```bash
supabase link --project-ref <SEU_PROJECT_REF>
```

### 3.3 Deploy Edge Functions (11 funções)
```bash
# Live Analytics (3)
supabase functions deploy live-analytics --project-ref <ref>
supabase functions deploy live-analytics-cleanup --project-ref <ref>
supabase functions deploy live-analytics-snapshots --project-ref <ref>

# Auth
supabase functions deploy delete-user --project-ref <ref>

# Admin CRUD (8 funções)
supabase functions deploy admin-users --project-ref <ref>
supabase functions deploy admin-matches --project-ref <ref>
supabase functions deploy admin-teams --project-ref <ref>
supabase functions deploy admin-news --project-ref <ref>
supabase functions deploy admin-fantasy --project-ref <ref>
supabase functions deploy admin-features --project-ref <ref>
supabase functions deploy admin-audit --project-ref <ref>
supabase functions deploy admin-analytics --project-ref <ref>
supabase functions deploy admin-monitoring --project-ref <ref>
```

> **Nota:** Se falhar "Function already exists", use `--force` ou delete primeiro no Dashboard.

---

## 📋 FASE 4: CLOUDFLARE PAGES

### 4.1 Configurar Projeto
1. Aceda: https://dash.cloudflare.com/pages
2. **Create a project** > Connect to Git > `mantovunas/analista-desporto`
3. Configuração:
   - **Build command**: `node scripts/montar-site.mjs`
   - **Build output directory**: `./dist`
   - **Root directory**: `/`
   - **Environment variables** (Production e Preview):
     - `VITE_SUPABASE_URL` = `https://zpxnygxrunamgubnmhwi.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`

### 4.2 Domínio Personalizado (quando tiver domínio)
1. Pages > Custom domains > Add custom domain
2. `analistadesporto.com` + `www.analistadesporto.com`
3. DNS: A `@` → `76.76.21.21` (Cloudflare Pages IP) + CNAME `www` → `analista-desporto.pages.dev`
4. SSL/TLS: Full (Strict) + Always Use HTTPS + Automatic HTTPS Rewrites

---

## 📋 FASE 5: CLOUDFLARE WORKERS

### 5.1 Worker Notificações (`radar-golo`)
1. Workers & Pages > Create Worker > `radar-golo`
2. Cole o código de `worker/worker.js`
3. **Settings > Variables**:
   - `ENVIRONMENT` = `production`
   - `SITE` = `https://analistadesporto.com`
   - `SITE_URL` = `https://analistadesporto.com/analista-desporto/`
   - `MAX_SUBS` = `300`
   - `MAX_IDS` = `40`
4. **Settings > KV Namespaces** > Add binding:
   - Variable name: `RG`
   - KV Namespace: `RG` (criar se não existir)
5. **Settings > Triggers** > Cron Triggers: `* * * * *`
6. **Settings > Secrets**:
   - `VAPID_PUBLIC_KEY` (gerado no 1º deploy)
   - `VAPID_PRIVATE_KEY` (gerado automaticamente)
   - `VAPID_SUBJECT` = `mailto:seu-email@exemplo.com`
6. **Triggers** > Routes:
   - `radar-golo.mantovunascomercial.workers.dev/*` (zone: mantovunascomercial.workers.dev)
   - `notifications.analistadesporto.com/*` (zone: analistadesporto.com) — quando tiver domínio

### 5.2 Worker Fantasy (`radar-golo-fantasy`)
1. Create Worker > `radar-golo-fantasy`
2. Cole o código de `workers/fantasy-leagues.js`
3. **Settings > Variables**:
   - `ENVIRONMENT` = `production`
   - `ALLOWED_ORIGIN` = `https://analistadesporto.com`
   - `SUPABASE_URL` = `https://zpxnygxrunamgubnmhwi.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = (secret)
6. **Settings > KV Namespaces**:
   - Variable: `FANTASY_KV` > KV Namespace: `FANTASY_KV`
7. **Settings > Secrets**:
   - `SUPABASE_SERVICE_ROLE_KEY` = (secret)
   - `SUPABASE_URL` = `https://zpxnygxrunamgubnmhwi.supabase.co`
8. **Routes**:
   - `radar-golo-fantasy.mantovunascomercial.workers.dev/*`
   - `fantasy.analistadesporto.com/*` (quando tiver domínio)

---

## 📋 FASE 6: GITHUB ACTIONS SECRETS (Final)

Vá a: `Settings > Secrets and variables > Actions` > **New repository secret**

| Secret | Valor |
|--------|-------|
| `CLOUDFLARE_API_TOKEN` | (Token com permissão Pages:Edit, Workers:Edit, Zone:Read) |
| `CLOUDFLARE_ACCOUNT_ID` | (do Overview do Cloudflare) |
| `CLOUDFLARE_ZONE_ID` | (do domínio analistadesporto.com) |
| `SUPABASE_SERVICE_ROLE_KEY` | (service_role key) |
| `SUPABASE_ACCESS_TOKEN` | (Personal Access Token do Supabase) |
| `CRON_SECRET` | `openssl rand -hex 32` |
| `SUPABASE_PROJECT_REF` | (ex: `zpxnygxrunamgubnmhwi`) |
| `FOOTBALL_DATA_KEY` | ... |
| `ODDS_API_KEY` | ... |
| `TELEGRAM_TOKEN` | ... |
| `TELEGRAM_CHAT_ID` | `-100...` |
| `GEMINI_API_KEY` | ... |
| `APIFOOTBALL_KEY` | ... |
| `OPENROUTER_API_KEY` | ... |
| `GITHUB_TOKEN` | `github_pat_...` |
| `SUPABASE_PROJECT_REF` | (mesmo que acima) |

---

## 📋 FASE 6: VALIDAÇÃO PÓS-DEPLOY

### 6.1 Frontend Público
- [ ] `https://analistadesporto.com` carrega sem erros
- [ ] Service Worker registado (DevTools > Application > Service Workers)
- [ ] PWA instalável (ícone + manifest)
- [ ] CSP headers presentes (DevTools > Network > index.html > Headers)

### 6.2 Admin Dashboard
- [ ] `https://analistadesporto.com/admin.html` carrega
- [ ] Login com Google/Email funciona
- [ ] Sidebar navegação (13 secções)
- [ ] Live Analytics: métricas em tempo real
- [ ] Admin CRUD: Users, Matches, Teams, News (criar/editar/eliminar)
- [ ] Fantasy: Catálogo, Rondas, Ligas, Classificações
- [ ] Health Checks: Supabase, Workers, ESPN, SportsDB, GitHub
- [ ] Logs/Auditoria: dados aparecem

### 6.3 Live Analytics
- [ ] Abrir `https://analistadesporto.com` em 3 abas/incógnito
- [ ] Admin > Live Analytics: contagem = 3 visitantes
- [ ] Fechar aba → contagem desce
- [ ] Gráficos carregam (Visitantes, Tipos, Dispositivos, Países)
- [ ] Tabelas: Páginas visitadas, Jogos acompanhados

### 6.4 Automação
- [ ] GitHub Actions > `analista-futebol` > Run workflow > `analise` > Success
- [ ] `analista-placar` > Run workflow > Success
- [ ] `fantasy-sync` > Run workflow > Success
- [ ] `fantasy-pontos` > Run workflow > Success
- [ ] `live-analytics-cleanup` > Run workflow > Success
- [ ] `live-analytics-snapshots` > Run workflow > Success

### 6.5 Telegram
- [ ] Bot envia mensagem de teste
- [ ] Alertas de deploy chegam ao chat
- [ ] Alertas de erro chegam ao chat

---

## 🚨 ROLLBACK RÁPIDO (se algo correr mal)

### Frontend (Cloudflare Pages)
```bash
# Dashboard > Pages > analista-desporto > Deployments > Rollback
# Ou CLI:
wrangler pages deployment rollback <deployment-id> --project-name=analista-desporto
```

### Edge Functions
```bash
# Via Dashboard: Edge Functions > [função] > Deployments > Rollback
# Ou redeploy versão anterior:
git checkout <commit-anterior> -- supabase/functions/<funcao>
supabase functions deploy <funcao> --project-ref <ref>
```

### Cloudflare Workers
```bash
# Dashboard > Workers > [worker] > Deployments > Rollback
```

---

## 📞 CONTACTOS DE EMERGÊNCIA

| Serviço | Link | Tempo Resposta |
|-----------|--------|----------------|
| Supabase Support | https://supabase.com/dashboard/support | ~1h |
| Cloudflare Support | https://dash.cloudflare.com/support | ~2h |
| GitHub Support | https://github.com/support | ~4h |
| Telegram BotFather | @BotFather | Imediato |

---

## ✅ ASSINATURA

**Deploy autorizado por:** ________________  
**Data:** ________________  
**Versão:** ________________  

**Checklist assinado por:** ________________  
**Data/Hora deploy:** ________________  
**Versão deployed:** ________________  

---

*Checklist versão 1.0 — Dezembro 2026*  
*Manter este ficheiro atualizado a cada release.*