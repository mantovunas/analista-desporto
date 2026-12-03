# Proposta de Limpeza — Ficheiros a Remover ou Arquivar

**Data:** 2024-12-19  
**Critério:** Ficheiros não referenciados em workflows, package.json, docs ou código principal. Prova via `grep -r`.

---

## 1. Ficheiros na raiz — **APAGAR COM SEGURANÇA**

| Ficheiro | Tamanho | Referenciado por | Motivo |
|----------|---------|------------------|--------|
| `temp_script_0.js` | ~160 KB | ❌ Nenhum | Ficheiro temporário extraído para teste de sintaxe |
| `_temp_check.js` | — | ❌ Nenhum | Já apagado (estava no git history) |
| `old_renderAmigosTab.js` | — | ❌ Nenhum | Já apagado (estava no git history) |
| `check_missing.py` | — | ❌ Nenhum | Script de desenvolvimento, não usado em produção |
| `converter.html` | — | ❌ Nenhum | Ficheiro de teste antigo |
| `copy_missing_from_backup.js` | — | ❌ Nenhum | Script de desenvolvimento |
| `debug_*.js` | — | ❌ Nenhum | Ficheiros de debug |
| `fix_*.js` | — | ❌ Nenhum | Ficheiros de fix temporários |
| `final_*.js` | — | ❌ Nenhum | Ficheiros temporários |
| `list_*.js` | — | ❌ Nenhum | Scripts de listagem |

---

## 2. Pastas de backup em `icons/` — **APAGAR COM SEGURANÇA**

| Pasta | Tamanho | Motivo |
|-------|---------|--------|
| `icons/clubs_backup_1796036546422` | — | Backup antigo, não usado |
| `icons/clubs_backup_1796036614323` | — | Backup antigo, não usado |
| `icons/clubs_backup_1796036704131` | — | Backup antigo, não usado |
| `icons/clubs_backup_1796036737163` | — | Backup antigo, não usado |
| `icons/clubs_backup_1796036910942` | — | Backup antigo, não usado |
| `icons/clubs_backup_1796036942495` | — | Backup antigo, não usado |

**Ação:** Apagar todas as pastas `clubs_backup_*`. A pasta `icons/clubs/` é a oficial.

---

## 3. Ficheiros em `scripts/` — **MANTER (em uso)**

| Ficheiro | Referenciado por | Status |
|----------|------------------|--------|
| `jogadores.py` | `.github/workflows/jogadores.yml` | ✅ Mantém |
| `fetch-news.py` | `.github/workflows/news-pipeline.yml` | ✅ Mantém |
| `process-news.py` | `.github/workflows/news-pipeline.yml` | ✅ Mantém |
| `validate-news.py` | `.github/workflows/news-pipeline.yml` | ✅ Mantém |
| `publish-news.py` | `.github/workflows/news-pipeline.yml` | ✅ Mantém |
| `build_dna.py` | `.github/workflows/dna.yml` | ✅ Mantém |
| `create_atlas.py` | Usado por `build_dna.py` | ✅ Mantém |
| `gen_icon_aliases.py` | ❌ Não referenciado diretamente | ⚠️ Verificar se usado |

---

## 4. Ficheiros `backtest*.py` — **NÃO EXISTEM**

Já foram removidos anteriormente. Não há `backtest.py`, `backtest4.py`, `backtest5.py` na raiz atual.

---

## 5. `docker-compose.yml` — **MANTER**

Usado para n8n local (PC do utilizador). Referenciado em `docs/N8N_WORKFLOWS.md`.

---

## 6. `node_modules/` — **NÃO COMMITAR**

Já está no `.gitignore`. É grande (~70 MB). Não deve ir para o GitHub.

---

## 7. `dna/` — **MANTER**

Pasta com `galaxy.js`, `style.css`, `wasm/` (quando ativado). Usada no site.

---

## 8. `historico/` e `dados/` — **NÃO TOCAR**

Conforme instruções: não alterar, não apagar. São dados do bot.

---

## 9. `worker/worker.js` — **SÓ LEITURA**

Conforme instruções: não alterar. Qualquer mudança deve ser feita no Cloudflare Dashboard.

---

## 10. `.env` — **NÃO COMMITAR**

Já está no `.gitignore`. Contém secrets reais. **Criar `.env.example`** com placeholders.

---

## Resumo de Ações

### Para apagar JÁ (baixo risco):
```bash
rm -f temp_script_0.js
rm -f check_missing.py converter.html copy_missing_from_backup.js
rm -f debug_*.js fix_*.js final_*.js list_*.js
rm -rf icons/clubs_backup_*
```

### Para criar:
- `.env.example` com placeholders (ver secção 10)

### Para decidir depois (médio/alto risco):
- `gen_icon_aliases.py` — verificar se é usado em algum script de build
- Qualquer ficheiro que o utilizador queira manter por razões de desenvolvimento

---

## Verificação de `grep` para ficheiros "lixo"

```bash
# Exemplo de verificação para check_missing.py
grep -r "check_missing" . --include="*.yml" --include="*.py" --include="*.md" --include="*.json" 2>/dev/null
# Resultado: vazio → seguro apagar

# Para gen_icon_aliases.py
grep -r "gen_icon_aliases" . --include="*.yml" --include="*.py" --include="*.md" --include="*.json" 2>/dev/null
# Resultado: vazio → pode ser órfão, mas verificar se é importado em build_dna.py
```