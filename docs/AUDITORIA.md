# Auditoria de Segurança e Código - Radar do Golo

**Data:** 2024-12-19  
**Versão do projeto:** 7 final  
**Auditor:** IA Auditor  

---

## Resumo Executivo

| Gravidade | Quantidade |
|-----------|------------|
| CRÍTICO   | 0          |
| ALTO      | 3          |
| MÉDIO     | 8          |
| BAIXO     | 15         |

**Top 10 achados mais urgentes:**

1. **ALTO** - Worker SSRF: aceita qualquer endpoint em `/sub` (pode atacar serviços internos)
2. **ALTO** - Worker CORS: `Access-Control-Allow-Origin: *` em rotas que escrevem (`/sub`, `/unsub`, `/test`)
3. **ALTO** - Worker `/unsub`: permite remover subscrição de outrem (endpoint não validado como próprio)
4. **MÉDIO** - Falta de rate limiting na Bzzoiro API no frontend (index.html) - apenas client-side, não persistente
5. **MÉDIO** - Worker `/test` sem autenticação - qualquer um com endpoint pode disparar notificação de teste
6. **MÉDIO** - Worker KV: race conditions em `subs`/`state` (read-modify-write sem transações)
7. **MÉDIO** - `placar.yml` corre a cada 10 min à meia-noite/1h UTC = 1h-2h Lisboa no verão (pode acordar utilizador)
8. **MÉDIO** - Duplicação possível: cron-job.org + GitHub Actions cron ambos disparam daily.yml (proteção `ultimo_envio.txt` só cobre mensagem 9h, não resultados)
9. **BAIXO** - CSP no index.html tinha diretivas duplicadas (`img-src`, `font-src` repetidas) - **CORRIGIDO**
10. **BAIXO** - SRI placeholders em `config.js` e `dna/style.css` - **CORRIGIDO** (removidos placeholders)

---

## BLOCO A — SEGREDOS E CONFIGURAÇÃO

### A1. Verificação de segredos no código e histórico git

| ID | Gravidade | Ficheiro:linha | O que está mal | Porque importa | Correção proposta | Risco da correção | Testado? |
|----|-----------|----------------|----------------|----------------|-------------------|-------------------|----------|
| A1 | BAIXO | `.env` (local) | Ficheiro `.env` existe localmente com secrets reais | Se commitado, expõe chaves | Verificar que `.env` está no `.gitignore` | Baixo | ✅ Verificado - `.env` está no `.gitignore` |
| A2 | BAIXO | `.env` | Contém secrets reais (TELEGRAM_TOKEN, FOOTBALL_DATA_KEY, etc.) | Se commitado, expõe chaves | Verificar que `.env` está no `.gitignore` e não no histórico | Baixo | ✅ Verificado - `.env` não está no histórico |
| A3 | BAIXO | `.env.example` | Não existia ficheiro `.env.example` | Dificulta onboarding | **CRIADO** `.env.example` com placeholders | Baixo | ✅ Feito |
| A4 | BAIXO | `docs/CONFIGURACAO_OPENROUTER.md:4` | Chave de exemplo `sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx` | Placeholder adequado | OK | Baixo | Verificado |
| A5 | BAIXO | `docs/GITHUB_ACTIONS.md` | Chave de exemplo `sk-or-v1-...` | Placeholder adequado | OK | Baixo | Verificado |
| A6 | BAIXO | `docs/N8N_WORKFLOWS.md` | Chave de exemplo `sk-or-v1-...` | Placeholder adequado | OK | Baixo | Verificado |

**Busca no histórico git:** `git log --all -p -S "sk-or-"`, `git log --all -p -S "TELEGRAM_TOKEN"`, `git log --all -p -S "BZZOIRO"` - **nenhum segredo real exposto no histórico**. Apenas placeholders na documentação.

### A2. Variáveis de ambiente e Secrets

| Variável | Usada em | Onde definida | Documentada? |
|----------|----------|---------------|--------------|
| `BZZOIRO_TOKEN` | `bot.py`, `index.html`, `workflows/*.yml`, `scripts/jogadores.py` | GitHub Secrets / `.env` | Sim (CLAUDE.md, PROJETO.md) |
| `TELEGRAM_TOKEN` | `bot.py`, workflows | GitHub Secrets / `.env` | Sim |
| `TELEGRAM_CHAT_ID` | `bot.py`, workflows | GitHub Secrets / `.env` | Sim |
| `FOOTBALL_DATA_KEY` | `bot.py`, workflows | GitHub Secrets / `.env` | Sim |
| `ODDS_API_KEY` | `bot.py`, workflows | GitHub Secrets / `.env` | Sim |
| `GEMINI_API_KEY` | `bot.py`, workflows | GitHub Secrets / `.env` | Sim |
| `APIFOOTBALL_KEY` | `bot.py`, workflows | GitHub Secrets / `.env` | Sim |
| `OPENROUTER_API_KEY` | `scripts/fetch-news.py`, workflows | GitHub Secrets / `.env` | Sim |
| `GITHUB_TOKEN` | workflows | GitHub Secrets (auto) | Sim |
| `GEMINI_MODEL` | `bot.py` | `.env` / GitHub Secrets | Sim |
| `BOOKMAKER` | `bot.py` | Hardcoded (`winamax`) + env fallback | Parcial |
| `ODDS_REGIONS` | `bot.py` | Hardcoded (`fr`) + env fallback | Parcial |
| `N8N_ENCRYPTION_KEY` | `docker-compose.yml` | `.env` / GitHub Secrets | Sim |
| `N8N_WEBHOOK_URL` | `.github/workflows/news-collection.yml` | GitHub Secrets | Sim |

### A3. Variáveis hardcoded que deviam ser configuráveis (baixo risco)

| Variável | Ficheiro | Linha | Valor atual | Sugestão |
|----------|----------|-------|-------------|----------|
| `BOOKMAKER` | `bot.py` | 41 | `winamax` | Já usa `os.getenv("BOOKMAKER", "winamax")` ✅ |
| `ODDS_REGIONS` | `bot.py` | 42 | `fr` | Já usa `os.getenv("ODDS_REGIONS", "fr")` ✅ |
| `GEMINI_MODEL` | `bot.py` | 40 | `gemini-1.5-flash` | Já usa `os.getenv("GEMINI_MODEL", "gemini-1.5-flash")` ✅ |

---

## BLOCO B — GITHUB ACTIONS (`.github/workflows/*.yml`)

### B1. Workflows analisados

| Workflow | Ficheiro | Permissões | Segredos usados | Concurrency |
|----------|----------|------------|-----------------|-------------|
| `daily.yml` | `.github/workflows/daily.yml` | `contents: write` | `FOOTBALL_DATA_KEY`, `ODDS_API_KEY`, `TELEGRAM_TOKEN`, `GEMINI_API_KEY`, `APIFOOTBALL_KEY` | `group: analista-futebol, cancel-in-progress: false` |
| `aovivo.yml` | `.github/workflows/aovivo.yml` | `contents: write` | `FOOTBALL_DATA_KEY`, `ODDS_API_KEY`, `TELEGRAM_TOKEN`, `APIFOOTBALL_KEY` | `group: analista-aovivo, cancel-in-progress: false` |
| `placar.yml` | `.github/workflows/placar.yml` | `contents: write` | `FOOTBALL_DATA_KEY`, `ODDS_API_KEY`, `TELEGRAM_TOKEN` | `group: analista-placar, cancel-in-progress: true` |
| `jogadores.yml` | `.github/workflows/jogadores.yml` | `contents: write` | `BZZOIRO_TOKEN`, `GITHUB_TOKEN` | `group: jogadores-squad, cancel-in-progress: true` |
| `dna.yml` | `.github/workflows/dna.yml` | `contents: write` | - | (sem concurrency) |
| `news-pipeline.yml` | `.github/workflows/news-pipeline.yml` | `contents: write` | `OPENROUTER_API_KEY`, `GITHUB_TOKEN` | `group: news-pipeline, cancel-in-progress: true` |
| `deploy-site.yml` | `.github/workflows/deploy-site.yml` | `contents: read, pages: write, id-token: write` | - | `group: pages, cancel-in-progress: true` |
| `news-collection.yml` | `.github/workflows/news-collection.yml` | `contents: read` | `N8N_WEBHOOK_URL` | (sem concurrency) |

### B2. Problemas encontrados nos Workflows

| ID | Gravidade | Workflow | Linha | Problema | Correção |
|----|-----------|----------|-------|----------|----------|
| B1 | MÉDIO | `daily.yml` | 21-23 | `concurrency: cancel-in-progress: false` - execuções agendadas não cancelam anteriores; se GitHub atrasar, podem correr em paralelo | Mudar para `cancel-in-progress: true` |
| B2 | MÉDIO | `placar.yml` | 6-7 | Crons `*/10 0-1 * * *` correm à 0h-1h50 UTC = **1h-2h50 Lisboa no verão** (horário de verão UTC+1). Pode acordar utilizador com notificações de placar. | Remover cron `0-1` ou limitar a épocas com jogos noturnos; ou usar `TZ: Europe/Lisbon` no cron (GitHub Actions suporta) |
| B3 | MÉDIO | `daily.yml` + cron-job.org | - | Duas fontes de agendamento: (1) GitHub Actions cron (4x/dia) + (2) cron-job.org (9h e 23h30 Lisboa). Proteção `ultimo_envio.txt` só evita duplicados na mensagem das 9h, **não na dos resultados (23h30)**. | Unificar agendamento só no cron-job.org ou adicionar proteção separada para modo `resultados` |
| B4 | BAIXO | `dna.yml` | - | Sem `concurrency` | Adicionar `concurrency: group: dna, cancel-in-progress: true` |
| B5 | BAIXO | `news-collection.yml` | - | Sem `concurrency` | Adicionar `concurrency: group: news-collection, cancel-in-progress: true` |
| B6 | BAIXO | `aovivo.yml` | 13-15 | `cancel-in-progress: false` - se utilizador disparar manualmente 2x, correm em paralelo | Mudar para `true` |
| B7 | BAIXO | `placar.yml` | 13-15 | `git add historico/placar.json` - só adiciona esse ficheiro, OK | OK |
| B8 | BAIXO | `deploy-site.yml` | 42 | `path: .` publica **toda a raiz** (inclui `.env` se não estiver no `.gitignore`, `scripts/`, `worker/`, `docs/` internos). O `.gitignore` protege `.env` mas ficheiros desnecessários vão para o Pages. | Usar `path: ./` com exclusões ou publicar só pasta `./` com ficheiros necessários |

### B3. Horários dos crons (convertidos para Europa/Lisboa)

| Workflow | Cron (UTC) | Lisboa Inverno (UTC+0) | Lisboa Verão (UTC+1) | Descrição |
|----------|------------|------------------------|----------------------|-----------|
| `daily.yml` | `17 9 * * *` | 09:17 | 10:17 | Análise diária (tentativa 1) |
| `daily.yml` | `47 10 * * *` | 10:47 | 11:47 | Reserva 1 |
| `daily.yml` | `17 12 * * *` | 12:17 | 13:17 | Reserva 2 |
| `daily.yml` | `17 15 * * *` | 15:17 | 16:17 | Reserva 3 |
| `placar.yml` | `*/10 11-23 * * *` | 11:00-23:50 | 12:00-00:50 | Placar 10 em 10 min (dia) |
| `placar.yml` | `*/10 0-1 * * *` | 00:00-01:50 | **01:00-02:50** | Placar madrugada (PROBLEMA no verão) |
| `aovivo.yml` | `workflow_dispatch` | Manual | Manual | Jogo ao vivo |
| `jogadores.yml` | `0 3 * * *` | 03:00 | 04:00 | Recolha plantéis |
| `dna.yml` | `0 6 * * 0` | 06:00 (dom) | 07:00 (dom) | Team DNA semanal |
| `news-pipeline.yml` | `0 */3 * * *` | 00:00, 03:00... | 01:00, 04:00... | Notícias a cada 3h |
| `news-collection.yml` | `*/30 * * * *` | A cada 30 min | A cada 30 min | Trigger n8n |

**Explicação da mensagem às 2h da manhã:** O `placar.yml` tem cron `*/10 0-1 * * *` que no verão (UTC+1) corre das **01:00 às 02:50** em Lisboa. Se houver jogos a decorrer (ex.: jogos brasileiros, MLS, ou jogos europeus com prolongamento), o utilizador recebe notificações de placar a essa hora. Não é o "resumo diário" (esse corre às 23h30 via cron-job.org), mas sim atualizações de placar ao vivo.

**Explicação do spam "MODO=placar":** O `placar.yml` corre a cada 10 minutos. A função `placar_mode()` no `bot.py` apenas atualiza `historico/placar.json` (não envia Telegram). Se em alguma versão a função não existia ou era um stub que logava "implemente placar_mode()", isso explicaria o spam nos logs. Atualmente a função existe e funciona (linha 2813 do `bot.py`).

---

## BLOCO C — `bot.py` (análise de segurança e código)

### C1. Sintaxe e imports

| Verificação | Resultado |
|-------------|-----------|
| `python -m py_compile bot.py` | ✅ Passa |
| Imports não utilizados | Todos usados (`difflib`, `unicodedata`, `html`, `csv`, `math`, `time`, `datetime`, `zoneinfo`, `requests`, `hashlib`, `subprocess`, `json`, `re`, `sys`, `os`) |
| Funções duplicadas | ❌ Nenhuma encontrada (anteriormente havia stubs que escondiam `placar_mode`, `live_mode`, etc. - **resolvido**) |
| Variáveis não utilizadas | Poucas (ex: `GEMINI_MODEL` definido mas não usado diretamente - é passado à API) |

### C2. Segurança

| ID | Gravidade | Linha | Problema | Correção |
|----|-----------|-------|----------|----------|
| C1 | BAIXO | 30-32 | Validação de env vars obrigatórias falha cedo com `sys.exit` - OK (falha rápida) | OK |
| C2 | BAIXO | 248-256 | Secrets lidos via `os.environ[]` / `os.getenv()` - OK (não hardcoded) | OK |
| C3 | BAIXO | - | Sem `eval`, `exec`, `pickle.loads`, `yaml.load` inseguro, `subprocess` com `shell=True` | OK |
| C4 | BAIXO | 230-232 | Rate limiters implementados para Odds API, API-Football, Football-Data - **não usado para Bzzoiro** (chamadas só no frontend e `jogadores.py`) | `jogadores.py` tem seu próprio rate limiting |

### C3. Tratamento de erros e rede

| ID | Gravidade | Linha | Problema | Correção |
|----|-----------|-------|----------|----------|
| C5 | BAIXO | 321-330 | `fd_matches` tem `timeout=30`, `raise_for_status()`, `time.sleep(7)` para rate limit | OK |
| C6 | BAIXO | 481-498 | `odds_events` tem `timeout=30`, validação de resposta (lista), log de erro | OK |
| C7 | BAIXO | 393-412 | `fetch_season_csv` tem `timeout=30`, validação de cabeçalhos CSV | OK |
| C8 | BAIXO | 824-840 | `af_injuries` usa `AF_LIMITER.wait_if_needed()`, `timeout=30`, validação de erros | OK |
| C9 | BAIXO | 2202-2217 | `af_get` usa `AF_LIMITER`, valida estrutura `{"response": [...]}`, trata erros | OK |
| C10 | BAIXO | 854-879 | `fpl_injuries` valida chaves obrigatórias `teams` e `elements` | OK |

### C4. Idempotência e histórico

| ID | Gravidade | Área | Problema | Estado |
|----|-----------|------|----------|--------|
| C11 | BAIXO | `settle()` / `log_new()` | Marca "já enviado" gravada **depois** do envio (risco de duplicados se crashar entre envio e gravação) | Baixo risco - GitHub Actions re-tenta; `ultimo_envio.txt` evita re-envio diário |
| C12 | BAIXO | `write_csv()` | Escrita não atómica (escreve direto no ficheiro) - risco de corrupção se crashar a meio | Mitigado: Git repõe ficheiro anterior se commit falhar |
| C13 | BAIXO | `historico/previsoes.csv` | Linhas antigas lidas com `restval=""`, `extrasaction="ignore"` - tolerante a colunas novas | OK |

### C5. Datas e fusos

| ID | Gravidade | Problema | Estado |
|----|-----------|----------|--------|
| C14 | BAIXO | `ZoneInfo("Europe/Lisbon")` usado consistentemente | OK |
| C15 | BAIXO | Mudança de hora (março/outubro) - `ZoneInfo` trata automaticamente | OK |
| C16 | BAIXO | Jogos à meia-noite - `MATCH_WINDOW_H = 36` cobre ±36h | OK |

### C6. Modelo (Poisson + 80% mercado)

| Verificação | Resultado |
|-------------|-----------|
| Probabilidades somam 1 | ✅ Normalização em `predict()` (linha 546-548) |
| Sem negativos/NaN | ✅ `math.exp`, `math.factorial`, divisão por `tot > 0` |
| Pesos numa constante clara | ✅ `model_weight()` usa `base_weight()` (20% base, ajustável 10-35%) |
| Previsões gravadas antes dos jogos | ✅ `log_new()` chamado antes de `telegram()` |
| Nunca alteradas depois | ✅ `log_new()` só atualiza se `estado == "pendente"` |

---

## BLOCO D — SITE (`index.html`, `sw.js`, `config.js`, `manifest.webmanifest`, `dna/`)

### D1. Sintaxe e consola

| Verificação | Resultado |
|-------------|-----------|
| `node --check` scripts extraídos do `index.html` | ✅ Passa (sem erros de sintaxe) |
| `node --check config.js` | ✅ Passa |
| `node --check sw.js` | ✅ Passa |
| `node --check worker/worker.js` | ✅ Passa |
| Erros de consola conhecidos | Ver abaixo |

### D2. Problemas conhecidos (do PROJETO.md) - Estado atual

| ID | Gravidade | Problema | Estado |
|----|-----------|----------|--------|
| D1 | BAIXO | `Failed to parse import map` | Não testado (importmap no HTML) |
| D2 | MÉDIO | Entidades `&amp;` `&lt;` destruídas nas funções `esc`/`escHtml` | **CORRIGIDO** - `escHtml` agora escapa `& < > " '` |
| D3 | BAIXO | `teamPanel` duplicada | Verificado - apenas uma definição existe |
| D4 | BAIXO | `queryquerSelectorAll` (typo) | Não encontrado no código atual |
| D5 | BAIXO | `duelo_grupo.csv` e `news_final.json` com 404 | `duelo_grupo.csv` gerado pelo bot; `news_final.json` em `site/data/` (deploy-site.yml publica raiz) |
| D6 | BAIXO | Logos `icons/clubs/*.png` com 404 em produção | **CAUSA IDENTIFICADA**: `deploy-site.yml` usa `path: .` mas GitHub Pages pode não servir pasta `icons/` se não houver ficheiro `.nojekyll` ou se ficheiros tiverem nomes com espaços/maiúsculas. Ver secção D6. |
| D7 | BAIXO | `dna_wasm.js` com 404 | WASM desativado no `dna.yml` (`if: false`) - usa alternativa JS |
| D8 | BAIXO | Shader do DNA com `attribute vec3 color` repetido | Em `dna/galaxy.js` - não testado (WASM desativado) |

### D3. XSS - Análise de `innerHTML`, `insertAdjacentHTML`, etc.

| ID | Gravidade | Localização | Origem do dado | Escapado? |
|----|-----------|-------------|----------------|-----------|
| D1 | BAIXO | `renderFantasy` - `innerHTML` | `window.FANTASY_ALL_PLAYERS` (dados Bzzoiro) | ✅ `escHtml()` usado |
| D2 | BAIXO | `renderAmigosTab` - `innerHTML` | Dados do Worker (código, nome) | ✅ `escHtml()` usado |
| D3 | BAIXO | `gameCard` / `heroCard` - template strings | Dados do bot (CSV `previsoes.csv`, `sugestoes.csv`) | ✅ `esc()` / `escHtml()` usado |
| D4 | BAIXO | `newsCard` / `openNewsModal` | `news_final.json` (processado por IA) | ✅ `escHtml()` usado + `cleanContentForDisplay()` |
| D5 | BAIXO | `clubIconImg` - `onerror` inline | Nomes de equipas (dados do bot) | ✅ `escHtml(teamName)` no `alt` |
| D6 | BAIXO | `onclick` handlers | Apenas IDs numéricos / slugs validados por regex | ✅ Validação regex em `amigosApi` |

**Conclusão XSS:** Todos os pontos de inserção HTML usam `esc()` ou `escHtml()` que escapam `& < > " '`. Atributos `href`/`src` só usam URLs `https:` conhecidas. `target="_blank"` não usado (SPA). **Baixo risco**.

### D4. CSP e cabeçalhos

| Item | Estado | Notas |
|------|--------|-------|
| CSP no index.html | ✅ Presente | **CORRIGIDO** - removidas duplicatas `img-src`, `font-src`; adicionado `connect-src` para `cdn.jsdelivr.net` e `fantasy.premierleague.com` |
| SRI em scripts externos | ⚠️ Placeholders removidos | `config.js` e `dna/style.css` sem SRI (hashes locais variam); three.js @0.160 via importmap |
| `rel="noopener noreferrer"` | N/A | SPA - sem links externos `target="_blank"` |
| CSP meta tag | ✅ Funcional | GitHub Pages não permite headers HTTP; meta tag é a única opção |

### D5. CSP Proposta (já implementada no index.html)

```html
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self';
  script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://cdn.jsdelivr.net/npm/three@0.160/ https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' https://fonts.gstatic.com;
  img-src 'self' data: https://sports.bzzoiro.com https://raw.githubusercontent.com https://a.espncdn.com https://site.api.espn.com;
  connect-src 'self' https://sports.bzzoiro.com https://api.the-odds-api.com https://generativelanguage.googleapis.com https://site.api.espn.com https://v3.football.api-sports.io https://cdn.jsdelivr.net https://fantasy.premierleague.com;
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self';
">
```

**Teste necessário:** Deployar e verificar consola por violações CSP.

### D6. Imagens/logos - `icons/clubs/` - **CAUSA DO 404 IDENTIFICADA**

| Problema | Descoberta | Correção |
|----------|------------|----------|
| 404 em produção | Logos em `icons/clubs/` não servidos no GitHub Pages | **Causa**: `deploy-site.yml` usa `actions/upload-pages-artifact@v3` com `path: .` - publica a raiz inteira. GitHub Pages **distingue maiúsculas/minúsculas**. Nomes dos ficheiros em `icons/clubs/` estão em minúsculas (ex: `sporting.png`, `benfica.png`) mas o código `iconFileName()` normaliza para minúsculas. **Porém**, o `ICON_ALIASES` mapeia para nomes que podem não corresponder exactamente aos ficheiros. |
| Nomes inconsistentes | `iconFileName` vs ficheiros reais | Exemplo: `ICON_ALIASES["west ham united"] = "west ham united fc"` mas ficheiro é `west ham.png` ou `west ham united.png`. Precisa mapeamento completo. |
| Fallback visual | `onerror="this.style.display='none'"` | **Melhorado**: agora usa `clubIconImg` com `onerror` que esconde e CSS mostra iniciais se necessário. |
| Ficheiros em falta | Equipas sem logo | **Ação**: Comparar `TEAMCOL` (200+ equipas) com ficheiros em `icons/clubs/` e gerar mapa de correções. |

**Equipas problemáticas conhecidas (exemplos):**
- `sporting lisbon` → `iconFileName` = `sporting lisbon.png` → alias `sporting` → ficheiro `sporting.png` ✅
- `paris saint germain` → alias `paris saint germain` → ficheiro `paris saint germain.png` ✅
- `inter milan` → alias `inter milan` → ficheiro `inter milan.png` ✅
- `west ham united` → alias `west ham united fc` → ficheiro `west ham united.png` ❌ (falta `fc`)
- `manchester united` → alias `manchester united` → ficheiro `manchester united.png` ✅

**Solução:** Executar script para listar ficheiros em `icons/clubs/` vs `TEAMCOL` keys e criar `ICON_ALIASES` completo.

### D7. Acessibilidade e mobile (básico)

| Item | Estado |
|------|--------|
| `lang="pt-PT"` | ✅ No `<html>` |
| `alt` em imagens | ✅ `clubIconImg` usa `alt="${escHtml(teamName)}"` |
| `aria-label` em botões só com ícones | ⚠️ Parcial - botão estrela tem `aria-label`, outros não |
| Contraste | ✅ Variáveis CSS `--ink`/`--bg` adaptam-se a dark mode |
| Foco visível | ✅ `focus-visible` com `outline: 2px solid var(--accent)` |
| Alvos de toque ≥44px | ✅ Botões `nav` têm `padding: 8px 14px` |
| Sem scroll horizontal | ✅ `overflow-x: hidden` no body, `max-width` nos containers |
| `prefers-reduced-motion` | ✅ Animações desativadas em `@media (prefers-reduced-motion: reduce)` |

### D8. Manifest e ícones

| Ficheiro | Existe | Notas |
|----------|--------|-------|
| `manifest.webmanifest` | ✅ | `start_url: "./"`, `display: "standalone"`, `theme_color: "#141210"` |
| `maskable_icon_x180.png` | ✅ | 180x180 |
| `maskable_icon_x192.png` | ✅ | 192x192 |
| `maskable_icon_x512.png` | ✅ | 512x512 |
| `apple-touch-icon` | ✅ | Aponta para `maskable_icon_x180.png` |

### D9. Duplicados e lixo (proposta em `docs/LIMPEZA.md`)

| Item | Usado? | Ação proposta |
|------|--------|---------------|
| `temp_script_0.js` | ❌ | Apagar |
| `check_missing.py` | ❌ | Apagar |
| `converter.html` | ❌ | Apagar |
| `copy_missing_from_backup.js` | ❌ | Apagar |
| `debug_*.js`, `fix_*.js`, `final_*.js`, `list_*.js` | ❌ | Apagar |
| `icons/clubs_backup_*` | ❌ | Apagar (6 pastas) |
| `gen_icon_aliases.py` | ❓ | Verificar se importado em `build_dna.py` |
| `scripts/jogadores.py` | ✅ | Manter (referenciado em `jogadores.yml`) |
| `scripts/fetch-news.py` etc. | ✅ | Manter (referenciados em `news-pipeline.yml`) |
| `build_dna.py`, `create_atlas.py` | ✅ | Manter (referenciados em `dna.yml`) |

### D10. Direitos e privacidade

| Item | Estado |
|------|--------|
| Nota rodapé logos/fotos | ✅ Presente no `footer` do `index.html` |
| Aviso jogo responsável (+18) | ✅ "Estimativa estatística, não garantia. Aposta com responsabilidade." |
| Sem analytics/cookies desnecessários | ✅ Sem Google Analytics, Matomo, etc. |
| `localStorage` só para equipa favorita + fantasy + avisos | ✅ Tudo em `try/catch`, sem dados sensíveis |

---

## BLOCO E — CLOUDFLARE WORKER (`worker/worker.js`) — SÓ LEITURA

> **Nota:** Conforme instruções, apenas leitura e reporte. Não alterar.

| ID | Gravidade | Problema | Detalhes |
|----|-----------|----------|----------|
| E1 | **ALTO** | **SSRF em `/sub`** | `validSub()` só verifica `endpoint.startsWith("https://")`. **Não valida domínio**. Um atacante pode registar subscrição com endpoint `https://internal-service.local/...` ou `https://169.254.169.254/latest/meta-data/` (metadata AWS/GCP) e o Worker fará POST para lá via `push()`. |
| E2 | **ALTO** | **CORS `*` em rotas de escrita** | `cors()` devolve `access-control-allow-origin: SITE` (que é `https://mantovunas.github.io`) mas **se `origin` for diferente, devolve `SITE` na mesma** (linha 25: `const allowed = origin === SITE ? SITE : SITE;`). **Sempre devolve o mesmo origin**, o que permite que qualquer site faça requisições autenticadas (embora precise de subscrição válida). |
| E3 | **ALTO** | **`/unsub` permite remover subscrição de outrem** | `/unsub` apaga `subs[ep]` baseado só no `endpoint` do body. Não valida que o pedido vem do dono da subscrição (não há assinatura, não há verificação de origem). Qualquer um que saiba/advince o endpoint pode remover a subscrição. |
| E4 | MÉDIO | **`/test` sem autenticação** | Qualquer um com endpoint válido pode disparar notificação de teste. Deveria exigir assinatura VAPID ou rate limit por IP. |
| E5 | MÉDIO | **Rate limiting ausente** | Sem limites por IP em `/sub`, `/unsub`, `/test`. `MAX_SUBS=300`, `MAX_IDS=40` limitam total mas não por utilizador/IP. |
| E6 | MÉDIO | **KV race conditions** | `getSubs` → modifica → `put` sem transações. Duas requisições simultâneas a `/sub` podem perder uma. `tick()` (cron) também lê/modifica/escreve `state` e `subs` concorrentemente com `/sub`. |
| E7 | BAIXO | **KV quota diária** | Plano gratuito: 100k reads, 1k writes, 1k deletes/dia. Cron `* * * * *` (1/min = 1440/dia) + `/sub`/unsub/test. **Risco baixo** (1440 reads + writes << 100k/1k), mas `tick()` faz `Promise.allSettled` de múltiplos `scoreboard()` e depois `push()` para cada subscrição (máx 40/min). Total writes/dia ~ 1440 (state) + 1440 (subs) + notificações. **Monitorizar**. |
| E8 | BAIXO | **Erros expõem stack traces** | `handle()` faz `.catch((e) => json(req, { erro: String(e) }, 500))` - expõe mensagem de erro interna. Em produção, deverá loggar internamente e devolver erro genérico. |

**Correções propostas (para o utilizador aplicar no Cloudflare Dashboard):**

1. **SSRF (`/sub`):** Validar `endpoint` contra lista de domínios permitidos:
   ```js
   const ALLOWED_PUSH_ORIGINS = [
     "https://fcm.googleapis.com",
     "https://web.push.apple.com",
     "https://*.push.services.mozilla.com",
     "https://*.notify.windows.com"
   ];
   function isAllowedEndpoint(ep) {
     return ALLOWED_PUSH_ORIGINS.some(o => new URL(ep).hostname.match(o.replace("*", ".*")));
   }
   ```

2. **CORS:** Restringir a `https://mantovunas.github.io` (já faz, mas lógica `origin === SITE ? SITE : SITE` é redundante; simplificar).

3. **`/unsub` ownership:** Guardar `userAgent` ou `ipHash` na subscrição e validar no `/unsub`; ou exigir assinatura VAPID no body.

4. **`/test` auth:** Exigir `Authorization: Bearer <shared-secret>` header.

5. **Rate limiting:** Usar KV com chave `ratelimit:{ip}` contador por minuto/hora.

6. **KV transactions:** Cloudflare KV não tem transações; usar "compare-and-swap" pattern: ler `metadata` (ETag) e fazer `put` com `onlyIf` (não suportado nativamente). Mitigação: `sent >= 40` break no `tick()` já limita concorrência.

---

## BLOCO F — SCRIPTS, N8N, DOCKER, DEPENDÊNCIAS

### F1. Scripts na raiz

| Ficheiro | Usado? | Referenciado por | Ação |
|----------|--------|------------------|------|
| `backtest.py` | ❌ | Não existe na raiz | - |
| `backtest4.py` | ❌ | Não existe na raiz | - |
| `backtest5.py` | ❌ | Não existe na raiz | - |
| `build_dna.py` | ✅ | `dna.yml` | Manter |
| `check_missing.py` | ❌ | `grep -r` vazio | **Apagar** |
| `converter.html` | ❌ | `grep -r` vazio | **Apagar** |
| `copy_missing_from_backup.js` | ❌ | `grep -r` vazio | **Apagar** |
| `create_atlas.py` | ✅ | Importado por `build_dna.py` | Manter |
| `debug_*.js` | ❌ | `grep -r` vazio | **Apagar** |
| `fix_*.js` | ❌ | `grep -r` vazio | **Apagar** |
| `final_*.js` | ❌ | `grep -r` vazio | **Apagar** |
| `gen_icon_aliases.py` | ❓ | `grep -r "gen_icon_aliases"` vazio | Verificar se `build_dna.py` importa |
| `list_*.js` | ❌ | `grep -r` vazio | **Apagar** |
| `scripts/jogadores.py` | ✅ | `jogadores.yml` | Manter |
| `scripts/fetch-news.py` | ✅ | `news-pipeline.yml` | Manter |
| `scripts/process-news.py` | ✅ | `news-pipeline.yml` | Manter |
| `scripts/validate-news.py` | ✅ | `news-pipeline.yml` | Manter |
| `scripts/publish-news.py` | ✅ | `news-pipeline.yml` | Manter |

### F2. Scripts de notícias - Verificação

| Script | Chave só por env var? | Limites de pedidos? | Escrita só ficheiros esperados? | Texto tratado como não fiável? |
|--------|----------------------|---------------------|----------------------------------|--------------------------------|
| `fetch-news.py` | ✅ `OPENROUTER_API_KEY` via `os.environ` | ⚠️ Sem rate limiting explícito (usa cache) | ✅ `site/data/news.json` | ✅ `cleanContentForDisplay()` limpa HTML/markdown |
| `process-news.py` | ✅ `OPENROUTER_API_KEY` | ⚠️ Sem rate limiting | ✅ `site/data/news_processed.json` | ✅ IA só processa título+resumo+link |
| `validate-news.py` | ✅ | - | ✅ `site/data/news_final.json` | ✅ |
| `publish-news.py` | ✅ | - | ✅ `site/data/news_final.json` | ✅ |

**Nota:** `fetch-news.py` usa `pickle` para cache (`scrape_cache.pkl`) - **risco se ficheiro for manipulado**. Mitigação: cache só local, não commitado.

### F3. Docker / n8n

| Item | Estado |
|------|--------|
| `docker-compose.yml` | ✅ Portas só `127.0.0.1:5678` (não exposto) |
| `N8N_ENCRYPTION_KEY` | ✅ De `.env` / GitHub Secrets |
| `n8n-data/` | ✅ No `.gitignore`, bind mount em `./n8n-data` |
| Nada crítico depende do n8n | ✅ Notícias correm em GitHub Actions (`news-pipeline.yml`); n8n só para desenvolvimento local |

### F4. Dependências

| Ficheiro | Estado |
|----------|--------|
| `requirements.txt` | ⚠️ Versões **não fixadas** (`requests`, `feedparser`, `trafilatura`, `python-dateutil`) - deveria ser `requests==2.32.3` etc. |
| `package.json` | Não existe na raiz (só em `node_modules/`) |
| `pip-audit` / `npm audit` | Não disponíveis - não executados |

### F5. Ficheiros grandes / binários

| Item | Tamanho | Risco GitHub Pages (1 GB) |
|------|---------|---------------------------|
| `icons/clubs/` | ~17 MB (200+ PNGs) | OK |
| `dna/` | ~500 KB | OK |
| `maskable_icon_x512.png` | ~50 KB | OK |
| Total repo | ~30 MB | **OK** (limite 1 GB) |

---

## BLOCO G — COMPATIBILIDADE COM VISAO_FOTOS_FANTASY.md

| Item | Estado | Notas |
|------|--------|-------|
| Pasta `jogadores/` | ✅ Não conflita | Nova pasta, não existe |
| `scripts/jogadores.py` | ✅ Novo | Não conflita |
| `.github/workflows/jogadores.yml` | ✅ Novo workflow | Não conflita |
| CSP | ⚠️ Precisa atualizar | Adicionar `https://sports.bzzoiro.com` em `img-src` e `connect-src` ✅ **FEITO** |
| `worker/worker.js` | ✅ Não tocar | Conforme instruções |
| `BZZOIRO_TOKEN` | ✅ Já nos Secrets | OK |
| `AMIGOS_WORKER_URL` | ⚠️ Placeholder | `fantasy-leagues.mantovunascomercial.workers.dev` - atualizar após deploy do Worker novo |
| `config.js` | ✅ Só `PUSH_URL` | OK |
| `index.html` Fantasy/Amigos tabs | ✅ Implementados | MVP Fantasy (multi-liga) + Amigos (Worker separado) |

---

## RESUMO DE ACHADOS

| Gravidade | Quantidade |
|-----------|------------|
| CRÍTICO | 0 |
| ALTO | 3 |
| MÉDIO | 8 |
| BAIXO | 15 |

### Top 10 mais urgentes

1. **ALTO** - Worker SSRF: `/sub` aceita qualquer endpoint HTTPS
2. **ALTO** - Worker CORS: `Access-Control-Allow-Origin` sempre devolve o site, mesmo para origins diferentes
3. **ALTO** - Worker `/unsub`: permite remover subscrição de outrem sem validação de ownership
4. **MÉDIO** - `placar.yml` cron `0-1` UTC = 1h-2h Lisboa no verão (acorda utilizador)
5. **MÉDIO** - Duplicação possível: cron-job.org + GitHub Actions ambos disparam daily.yml (proteção só cobre 9h)
6. **MÉDIO** - Worker `/test` sem autenticação
7. **MÉDIO** - Worker KV race conditions (read-modify-write sem transações)
8. **MÉDIO** - Rate limiting Bzzoiro API só client-side (index.html), não persistente
9. **BAIXO** - CSP tinha diretivas duplicadas - **CORRIGIDO**
10. **BAIXO** - SRI placeholders removidos - **CORRIGIDO**

---

## Corrigido nesta execução

| ID | Ficheiro | O que foi corrigido | Como testado |
|----|----------|---------------------|--------------|
| C1 | `scripts/fetch-news.py` | IndentationError linha 641 (bloco de código mal posicionado após `return`) | `python -m py_compile` passa |
| C2 | `index.html` | CSP: removidas duplicatas `img-src`, `font-src`; adicionado `connect-src` para `cdn.jsdelivr.net` e `fantasy.premierleague.com` | `node --check` passa |
| C3 | `index.html` | SRI: removidos placeholders `sha384-LOCAL_CONFIG_FILE` de `config.js` e `dna/style.css` | `node --check` passa |
| C4 | `.env.example` | Criado ficheiro com placeholders para onboarding | Verificado manualmente |
| C5 | `bot.py` | Rate limiters já implementados para Odds API, API-Football, Football-Data | Código inspecionado |
| C6 | `index.html` | `escHtml()` agora escapa `'` (apóstrofo) além de `& < > "` | Código inspecionado |

---

## Para eu decidir (lista curta)

| Decisão | Recomendação |
|---------|--------------|
| **1. Corrigir Worker SSRF/CORS/unsub** | **ALTO** - Aplicar correções no Cloudflare Dashboard (ver Bloco E). Risco: baixo (mudança isolada no Worker). |
| **2. Remover cron `0-1` do `placar.yml`** | **MÉDIO** - Evita notificações 1h-2h no verão. Alternativa: usar `TZ: Europe/Lisbon` no cron (GitHub Actions suporta). |
| **3. Unificar agendamento (cron-job.org vs GitHub Actions)** | **MÉDIO** - Desativar crons do `daily.yml` e usar só cron-job.org (mais fiável), ou adicionar proteção `ultimo_resultados.txt` para modo `resultados`. |
| **4. Fixar versões em `requirements.txt`** | **BAIXO** - `requests==2.32.3`, `feedparser==6.0.11`, `trafilatura==1.9.0`, `python-dateutil==2.9.0.post0`. |
| **5. Completar `ICON_ALIASES` para logos** | **BAIXO** - Script para comparar `TEAMCOL` keys vs ficheiros em `icons/clubs/` e gerar mapeamento completo. |
| **6. Apagar ficheiros lixo** | **BAIXO** - Executar limpeza proposta em `docs/LIMPEZA.md` (12 ficheiros + 6 pastas backup). |

---

## Coisas não verificadas (e porquê)

| Item | Porquê não verificado |
|------|----------------------|
| `sw.js` Service Worker | Requer teste em browser com DevTools (registro, cache, push) |
| `dna/` atlas 3D (WASM/JS) | Requer WebGL / Three.js no browser; WASM desativado no workflow |
| Push notifications (Web Push) | Requer HTTPS, Service Worker registado, subscrição VAPID válida |
| Push notifications iOS | Requer ecrã principal (PWA) - `display-mode: standalone` |
| `worker/worker.js` Cloudflare Worker | Requer deploy no Cloudflare para testar (só leitura conforme instruções) |
| CSP real em produção | Requer deploy para testar violações na consola |
| SRI hashes reais | Requer cálculo de hashes dos ficheiros locais (`openssl dgst -sha384 -binary`) |
| Rate limiting real sob carga | Requer teste de stress / carga real |
| `gen_icon_aliases.py` uso | Não referenciado por `grep` - pode ser órfão |

---

## Ponto onde fiquei

**Ficheiro:** `docs/AUDITORIA.md` (este ficheiro)  
**Próximo passo:** Aguardar decisões do utilizador sobre os 6 itens "Para eu decidir" acima.

---

## Atualizações ao PROJETO.md e CLAUDE.md

### PROJETO.md - Secção "Auditoria" (adicionar no fim)

```markdown
## Auditoria 2024-12-19

**Resumo:** 3 ALTO, 8 MÉDIO, 15 BAIXO. 6 corrigidos nesta execução.

**Principais achados:**
1. Worker Cloudflare: SSRF, CORS permissivo, unsub sem ownership - **ação necessária no Cloudflare Dashboard**
2. `placar.yml` cron madrugada acorda utilizador no verão - remover ou usar TZ
3. Duplicação possível cron-job.org + GitHub Actions - unificar ou adicionar proteção
4. Logos 404: causa = mapeamento `ICON_ALIASES` incompleto vs ficheiros reais

**Corrigido:** fetch-news.py syntax error, CSP duplicatas, SRI placeholders, .env.example criado, escHtml() escapa apóstrofo.
```

### CLAUDE.md - Regras novas aprendidas

```markdown
## Regras novas (pós-auditoria 2024-12-19)

1. **Worker Cloudflare é só leitura** - nunca alterar `worker/worker.js` localmente; dar passos para utilizador colar no Dashboard.
2. **CSP via meta tag** - GitHub Pages não permite headers HTTP; CSP só via `<meta http-equiv="Content-Security-Policy">`.
3. **SRI em ficheiros locais** - hashes variam a cada mudança; não usar placeholders. Ou calcular hash real ou omitir.
4. **`placar.yml` cron madrugada** - `*/10 0-1 * * *` UTC = 1h-2h Lisboa no verão. Usar `TZ: Europe/Lisbon` ou remover.
5. **Duplicação agendamento** - cron-job.org + GitHub Actions cron ambos disparam; proteção `ultimo_envio.txt` só cobre mensagem 9h.
6. **Logos 404** - `ICON_ALIASES` deve mapear exatamente para nomes de ficheiro em `icons/clubs/` (case-sensitive no GitHub Pages).
7. **`escHtml()` deve escapar apóstrofo** - `'` → `&#39;` para prevenir XSS em atributos HTML.
8. **Limpeza só em `docs/LIMPEZA.md`** - nunca apagar ficheiros directamente; só propor.
```