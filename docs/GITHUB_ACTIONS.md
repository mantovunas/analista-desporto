# 🚀 GitHub Actions - analista-desporto

## 📋 Visão Geral

| Workflow | Trigger | Função |
|----------|---------|--------|
| `daily.yml` | Schedule (9h Lisboa) + Manual | Bot diário (bot.py) |
| `news-collection.yml` | Schedule (30 min) + Manual | Trigger n8n local |
| `deploy-site.yml` | Push main + Manual | Deploy GitHub Pages |
| `dna.yml` | Push + Manual | Team DNA build |
| `aovivo.yml` | Schedule + Manual | Jogos ao vivo |
| `placar.yml` | Schedule (10 min) | Placar tempo real |

---

## ⚙️ Configuração Secrets (Settings > Secrets > Actions)

| Secret | Descrição | Obrigatório |
|--------|-----------|-------------|
| `FOOTBALL_DATA_KEY` | football-data.org API | ✅ Bot atual |
| `ODDS_API_KEY` | The Odds API | ✅ Bot atual |
| `TELEGRAM_TOKEN` | Bot Telegram | ✅ Bot atual |
| `TELEGRAM_CHAT_ID` | Chat ID destino | ✅ Bot atual |
| `GEMINI_API_KEY` | Google AI Studio | ⚠️ Opcional |
| `APIFOOTBALL_KEY` | API-Football (lesões) | ⚠️ Opcional |
| `GEMINI_API_KEY` | Google AI Studio | ⚠️ Opcional |
| `GITHUB_TOKEN` | Auto (GITHUB_TOKEN) | ✅ Auto |
| `N8N_WEBHOOK_URL` | `http://host.docker.internal:5678/webhook/news` | ⚠️ FASE 2+ |

### Como Adicionar
1. GitHub → Settings > Secrets and variables > Actions
2. New repository secret
3. Name + Value
4. Save

---

## 📋 Workflows Detalhados

### 1. daily.yml (Bot Atual)
```yaml
# Trigger: Schedule (9h Lisboa) + Manual
# Runs: bot.py → Telegram
# Permissions: contents: write
```

### 2. news-collection.yml (FASE 2+)
```yaml
# Trigger: Schedule (30 min) + Manual
# Trigger n8n local via webhook
# Permissions: contents: read
```

### 3. deploy-site.yml
```yaml
# Trigger: Push main + Manual
# Deploy GitHub Pages
# Permissions: pages: write, id-token: write
```

### 4. dna.yml
```yaml
# Trigger: Push + Manual
# Build Team DNA (Three.js)
```

---

## 🔧 Configuração Secrets no GitHub

### Como Adicionar
1. GitHub → Settings > Secrets and variables > Actions
2. New repository secret
3. Name + Value
4. Save

### Secrets Obrigatórios (Bot Atual)
| Secret | Valor Exemplo | Onde Obter |
|--------|---------------|------------|
| `FOOTBALL_DATA_KEY` | `abc123...` | football-data.org/client/register |
| `ODDS_API_KEY` | `abc123...` | the-odds-api.com |
| `TELEGRAM_TOKEN` | `123456:ABC-DEF...` | @BotFather |
| `TELEGRAM_CHAT_ID` | `-1001234567890` | @userinfobot |

### Para FASE 2+ (Notícias)
| Secret | Valor | Onde Obter |
|--------|-------|------------|
| `OPENROUTER_API_KEY` | `sk-or-v1-...` | openrouter.ai/keys |
| `N8N_WEBHOOK_URL` | `http://host.docker.internal:5678/webhook/news` | Local n8n |

---

## 🔧 GitHub Actions Permissions

### daily.yml (Bot Atual)
```yaml
permissions:
  contents: write  # Para commit/push histórico
```

### deploy-site.yml
```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

### news-collection.yml
```yaml
permissions:
  contents: read
```

---

## 🔒 Segurança

### Boas Práticas
- ✅ Repositório **Privado**
- ✅ Branch protection `main` (PR required)
- ✅ Secrets apenas em GitHub Secrets
- ❌ NUNCA chaves no código
- ❌ NUNCA `.env` no git
- ✅ Branch protection `main` (PR required, status checks)

### Branch Protection (Settings > Branches)
```yaml
Branch: main
✅ Require pull request reviews
✅ Require status checks to pass
✅ Require branches up to date
✅ Include administrators
```

---

## 🔧 Workflows Personalizados

### Trigger Manual (workflow_dispatch)
```yaml
on:
  workflow_dispatch:
    inputs:
      modo:
        description: "analise, resultados, simulacao, onze, testeapi"
        default: "analise"
        required: false
```

### Trigger Agendado (Cron)
```yaml
on:
  schedule:
    - cron: "17 9 * * *"  # 9h17 Lisboa (inverno)
    - cron: "47 10 * * *"  # 10h47 Lisboa
    - cron: "17 12 * * *"  # 12h17 Lisboa
    - cron: "17 15 * * *"  # 15h17 Lisboa
```

> **Nota**: Cron em UTC. Lisboa inverno = UTC+0, verão = UTC+1

---

## 🔧 Variáveis de Ambiente (GitHub Actions)

### No Workflow
```yaml
env:
  MODO: ${{ github.event.inputs.modo }}
  FOOTBALL_DATA_KEY: ${{ secrets.FOOTBALL_DATA_KEY }}
  ODDS_API_KEY: ${{ secrets.ODDS_API_KEY }}
  TELEGRAM_TOKEN: ${{ secrets.TELEGRAM_TOKEN }}
  TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}
  GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
  APIFOOTBALL_KEY: ${{ secrets.APIFOOTBALL_KEY }}
  GRUPO_ANONIMO: ${{ vars.GRUPO_ANONIMO }}
```

### Variables (Settings > Variables)
| Variable | Valor |
|----------|-------|
| `GRUPO_ANONIMO` | Chat ID grupo anónimo |

---

## 🔒 Segurança

### Boas Práticas
- ✅ Repositório **Privado**
- ✅ Branch protection `main`
- ✅ Secrets apenas em GitHub Secrets
- ❌ NUNCA chaves no código
- ❌ NUNCA `.env` no git
- ✅ Branch protection `main` (PR required)

### Branch Protection (Settings > Branches)
```yaml
Branch: main
✅ Require pull request reviews
✅ Require status checks to pass
✅ Require branches up to date
✅ Include administrators
```

---

## 🔧 Trigger n8n Local via GitHub Actions

### news-collection.yml
```yaml
name: News Collection Trigger

on:
  schedule:
    - cron: "*/30 * * * *"  # 30 min
  workflow_dispatch:  # Manual

jobs:
  trigger-n8n:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger n8n local
        env:
          N8N_WEBHOOK_URL: ${{ secrets.N8N_WEBHOOK_URL }}
        run: |
          if [ -z "$N8N_WEBHOOK_URL" ]; then
            echo "N8N_WEBHOOK_URL não configurado"
            exit 0
          fi
          curl -X POST "$N8N_WEBHOOK_URL" \
            -H "Content-Type: application/json" \
            -d '{"trigger": "github-actions", "source": "github-actions-schedule"}'
```

### Segredo Necessário
```
N8N_WEBHOOK_URL = http://host.docker.internal:5678/webhook/news
```

> **Nota**: `host.docker.internal` funciona no Docker Desktop Windows/Mac para aceder ao localhost do host.

---

## 🔄 Deploy GitHub Pages

### deploy-site.yml
```yaml
name: Deploy Site to GitHub Pages

on:
  push:
    branches: [main]
    paths:
      - 'index.html'
      - 'config.js'
      - 'sw.js'
      - 'manifest.webmanifest'
      - 'dna/**'
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v4
      - uses: actions/upload-pages-artifact@v3
        with:
          path: .
          name: github-pages
      - uses: actions/deploy-pages@v4
```

---

## 🔧 Variáveis de Ambiente (Settings > Variables)

| Variable | Valor |
|----------|-------|
| `GRUPO_ANONIMO` | Chat ID grupo anónimo |

---

## 🔧 Checklist Deploy

- [ ] Repositório privado
- [ ] Branch protection `main`
- [ ] Secrets configurados
- [ ] Variables configuradas
- [ ] Workflows a funcionar
- [ ] GitHub Pages ativado (Settings > Pages)
- [ ] Custom domain (se aplicável)

---

## 🔄 Trigger n8n Local

### Opção 1: GitHub Actions (Recomendado)
- Schedule no GitHub Actions
- Webhook para n8n local via `host.docker.internal:5678`

### Opção 2: Cron Local (Alternativa)
```bash
# No PC (cron do Windows/Linux)
*/30 * * * * curl -X POST http://localhost:5678/webhook/news \
  -H "Content-Type: application/json" \
  -d '{"trigger": "cron", "source": "local-schedule"}'
```

---

## 📋 Checklist GitHub Actions

- [ ] Repositório privado
- [ ] Branch protection `main`
- [ ] Secrets configurados
- [ ] Variables configuradas
- [ ] Workflows a funcionar
- [ ] GitHub Pages ativo
- [ ] Custom domain (se aplicável)
- [ ] Branch protection `main`
- [ ] Permissions mínimas
- [ ] Secrets não no código
- [ ] Variables configuradas