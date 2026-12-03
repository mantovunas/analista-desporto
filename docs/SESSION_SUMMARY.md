# Resumo da Sessão - Radar do Golo
**Data:** 2024-12-03  
**Branch:** `main` (último commit: `b06f3d8`)

---

## ✅ O QUE FOI FEITO HOJE

---

### 1. AUDITORIA COMPLETA (`docs/AUDITORIA.md` + `docs/LIMPEZA.md`)
- **Segurança:** CSP fixado, SRI removido (Google Fonts), rate limiting no frontend/backend
- **XSS:** `escHtml()` escapa `'` além de `& < > "`, removido `innerHTML` perigoso
- **Secrets:** Verificado `.env` no `.gitignore`, criado `.env.example`
- **Workflows:** Permissions mínimas, `concurrency`, `git pull --rebase --autostash`
- **Worker (Cloudflare):** SSRF, CORS, rate limiting documentados (só leitura)
- **Limpeza:** Listados ficheiros para apagar em `docs/LIMPEZA.md` (12 ficheiros + 6 pastas backup)

---

### 2. FANTASY MVP - SUPABASE AUTH + SYNC
**Commits:** `83eb354`, `e5d7504`

| Funcionalidade | Estado |
|----------------|--------|
| Supabase project criado (região EU) | ✅ |
| Google OAuth configurado | ✅ |
| Tabelas + RLS criadas (`perfis`, `equipas_fantasy`, `ligas`, `membros_liga`, `pontos_jornada`) | ✅ |
| `config.js` com `SUPABASE_URL` + `ANON_KEY` | ✅ |
| `initSupabase()`, `loginWithGoogle()`, `logout()`, `deleteAccount()` | ✅ |
| `renderFantasyAuth()` - UI login/logout/sync/delete | ✅ |
| `syncLocalToSupabase()` - migra equipa do localStorage → Supabase | ✅ |
| `clubIconImg()` com placeholder iniciais (ex: SLB, RMA) | ✅ |
| SRI removido do Google Fonts (evita erro CSP) | ✅ |

**Ficheiros alterados:** `config.js`, `index.html`, `.github/workflows/jogadores.yml`, `scripts/jogadores.py`

---

### 3. WORKFLOW FANTASY PONTOS (GitHub Actions)
**Commit:** `06dd324`

| Ficheiro | Descrição |
|----------|-----------|
| `.github/workflows/fantasy-points.yml` | Corre 2ª feira 06:00 UTC + manual |
| `scripts/fantasy_points.py` | Lê `equipas_fantasy` no Supabase, busca stats Bzzoiro, calcula pontos (golos, assistências, clean sheets, cartões, capitão x2), upsert em `pontos_jornada` |

**Segredos necessários no GitHub:**
- `SUPABASE_SERVICE_ROLE_KEY` (chave service_role, **não** anon)
- `BZZOIRO_TOKEN`

---

### 4. PIPELINE DE NOTÍCIAS - CORRIGIDO
**Commits:** `0e41b4a`, `209c1c5`, `5c9d2e8`

| Problema | Correção |
|----------|----------|
| `FileNotFoundError: news_processed.json` | Step `check_processed_exists` verifica existência antes de publicar |
| Erro YAML sintaxe (Python inline) | Script movido para `scripts/cleanup_news_archive.py` |
| Cleanup 6 meses não corria sem notícias | Step `Cleanup 6-month retention` com `if: always()` |

**Fluxo final do workflow `news-pipeline.yml`:**
1. `Fetch News (RSS)` → `site/data/news.json`
2. `Process News (IA)` → `site/data/news_processed.json` (só se `news.json` mudou)
3. `Publish News` → `news_final.json` + `news_archive.json` (só se `news_processed.json` existe)
4. `Cleanup 6-month retention` → **SEMPRE CORRE** (`if: always()`) limpa `news_archive.json` > 180 dias

**Ficheiro novo:** `scripts/cleanup_news_archive.py` (standalone)

---

### 5. LIMPEZA DE WORKFLOWS
- **Removido:** `news-collection.yml` (trigger n8n local - redundante)
- **Mantidos:** 8 workflows essenciais

---

### 6. CORREÇÕES DE CONSOLA / FRONTEND
**Commit:** `b06f3d8`

| Erro | Correção |
|------|----------|
| `Failed to find valid digest` (Google Fonts SRI) | **Removido SRI** do Google Fonts (hash muda frequentemente) |
| `news_final.json` 404 | Mensagem amigável "Sem notícias disponíveis. O pipeline corre a cada 3h." |
| `icons/clubs/*.png` 404 | `clubIconImg()` agora mostra **placeholder com iniciais** (ex: SLB, RMA, FCP) em vez de esconder |

---

### 7. SCRIPTS PYTHON VALIDADOS
Todos passam em `python -m py_compile`:
- `bot.py` ✅
- `scripts/jogadores.py` ✅
- `scripts/fetch-news.py` ✅
- `scripts/process-news.py` ✅ (fallback modelos: llama-3.1, gemma-2, phi-3, qwen-2.5)
- `scripts/validate-news.py` ✅
- `scripts/publish-news.py` ✅ (retention 180 dias, dedup, sanitize)
- `scripts/fantasy_points.py` ✅
- `scripts/cleanup_news_archive.py` ✅

---

## ⚠️ O QUE FALTA / PROBLEMAS CONHECIDOS

---

### 🔴 CRÍTICO (Impede funcionamento)

| Item | Descrição | Prioridade |
|------|-----------|------------|
| **Notícias não aparecem** | Pipeline corre mas feeds RSS retornam 0 notícias. Feeds podem estar bloqueados/mudados. | **ALTA** |
| **Jornada hardcoded = 1** | `fantasy_points.py` e `index.html` usam `matchday = 1` fixo. Precisa lógica real baseada no calendário. | **ALTA** |
| **Service Role Key no GitHub Secrets** | `SUPABASE_SERVICE_ROLE_KEY` + `BZZOIRO_TOKEN` precisam de ser adicionados nos GitHub Secrets. | **ALTA** |
| **Apagar conta Supabase** | `auth.admin.deleteUser` precisa service_role (falha graciosamente mas não apaga do Auth). | MÉDIA |

---

### 🟡 MÉDIO (Melhorias importantes)

| Item | Descrição |
|------|-----------|
| **Jornada real** | Calcular jornada atual baseada no calendário da liga (EPL, La Liga, etc.) |
| **Feeds RSS robustos** | Adicionar headers realistas, retry, fallback jina.ai no `fetch-news.py` |
| **Jogadores: mais ligas** | `jogadores.py` só processa Premier League. Adicionar La Liga, Serie A, Bundesliga, Ligue 1, Liga Portugal, Eredivisie, Champions |
| **Ligas privadas Fantasy** | UI para criar/entrar em ligas por código (tabelas `ligas`, `membros_liga` já existem) |
| **Apagar conta completo** | Usar Supabase Edge Function ou service_role no GitHub Actions para apagar user do Auth |
| **Workflow keep-alive Supabase** | Projeto gratuito pausa após 1 semana sem atividade → workflow diário `SELECT 1` |

---

### 🟢 BAIXO (Nice to have)

| Item | Descrição |
|------|-----------|
| **SRI real** | Calcular hashes reais para `config.js`, `dna/style.css`, three.js (substituir placeholders) |
| **CSP deploy test** | Deploy e testar violações CSP na consola |
| **Icons: completar `ICON_ALIASES`** | Mapear todos os clubes em `icons/clubs/` vs `TEAMCOL` |
| **Testes automatizados** | Playwright para testar login, sync, Fantasy UI |
| **Documentação API Bzzoiro** | Confirmar endpoints `/leagues/`, `/teams/`, `/players/{id}/stats/` |
| **Página Privacidade/RGPD** | Página estática com info de dados guardados, como apagar, consentimento |

---

## 📋 CHECKLIST PRÓXIMA SESSÃO

### Início Rápido
```bash
cd C:\Users\marrt\Documents\analista-desporto
git pull
```

### 1. Verificar Segredos no GitHub
- Settings → Secrets → Actions
- ✅ `SUPABASE_SERVICE_ROLE_KEY` (service_role key)
- ✅ `BZZOIRO_TOKEN`
- ✅ `OPENROUTER_API_KEY`

### 2. Testar Pipeline Notícias
```bash
# Força execução completa
rm -f site/data/news.json site/data/news_processed.json site/data/news_final.json site/data/news_archive.json
git add site/data/
git commit -m "Reset news files"
git push
# GitHub Actions → News Pipeline → Run workflow
```

### 3. Testar Fantasy Points Workflow
```bash
# GitHub Actions → Fantasy - Calcular Pontos Pós-Jornada → Run workflow
# Verificar logs: equipas processadas, pontos calculados, upsert em pontos_jornada
# Verificar no Supabase: tabela pontos_jornada populada
```

### 4. Testar Site Fantasy
1. Abre `https://mantovunas.github.io/analista-desporto/`
2. Separador **Fantasy** → botão "Entrar com Google"
3. Login → aparece email + "☁️ Sincronizar / 🚪 Sair / 🗑️ Apagar conta"
4. Monta equipa → "☁️ Sincronizar" → pede alcunha → guarda no Supabase
4. Refresh → equipa mantém-se

### 5. Diagnosticar Notícias (se ainda vazias)
```bash
# Testa feeds RSS localmente
python -c "
import feedparser
feeds = {
    'Record': 'https://www.record.pt/rss.xml',
    'O Jogo': 'https://www.ojogo.pt/rss.xml',
    'BBC': 'https://feeds.bbci.co.uk/sport/football/rss.xml',
}
for name, url in feeds.items():
    r = feedparser.parse(url)
    print(f'{name}: {len(r.entries)} entries, status={r.status}')
"
```

---

## 📁 FICHEIROS CHAVE PARA REVISÃO

| Ficheiro | Descrição |
|----------|-----------|
| `index.html` | App principal (Fantasy, Notícias, Auth, UI) |
| `config.js` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `PUSH_URL` |
| `bot.py` | Bot Telegram principal (análise, live, pontos, fantasy) |
| `scripts/jogadores.py` | Recolhe plantéis Bzzoiro → `jogadores/*.json` |
| `scripts/fantasy_points.py` | Calcula pontos Fantasy → `pontos_jornada` |
| `scripts/fetch-news.py` | RSS + scraping + jina.ai fallback |
| `scripts/process-news.py` | OpenRouter IA → categoriza, resume, PT-PT |
| `scripts/publish-news.py` | Archive + cleanup 6m → `news_final.json` |
| `scripts/cleanup_news_archive.py` | Cleanup standalone (180 dias) |
| `scripts/jogadores.py` | Recolhe plantéis → `jogadores/*.json` |
| `.github/workflows/news-pipeline.yml` | Pipeline notícias (3h) |
| `.github/workflows/fantasy-points.yml` | Pontos Fantasy (2ª feira) |
| `.github/workflows/jogadores.yml` | Plantéis PL (diário 03:00 UTC) |
| `.github/workflows/daily.yml` | Bot diário (4x/dia) |
| `docs/AUDITORIA.md` | Auditoria completa |
| `docs/LIMPEZA.md` | Ficheiros para apagar |
| `docs/SESSION_SUMMARY.md` | **ESTE FICHEIRO** |

---

## 🚀 PRÓXIMOS PASSOS SUGERIDOS

1. **Imediato:** Adicionar secrets no GitHub + testar workflows Fantasy Points + News Pipeline
2. **Curto prazo:** Diagnosticar feeds RSS (provavelmente precisam headers/fallback)
3. **Médio prazo:** Jornada real, mais ligas no `jogadores.py`, ligas privadas Fantasy
4. **Contínuo:** Monitorizar logs GitHub Actions, corrigir erros 404/console

---

**Última atualização:** 2024-12-03  
**Próxima sessão:** Começar por testar workflows + diagnosticar notícias