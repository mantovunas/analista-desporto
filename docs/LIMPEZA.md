# Limpeza de Ficheiros Obsoletos

## `scripts/cleanup_news_archive.py` - PROPOSTA DE ELIMINAÇÃO

### Motivo
A funcionalidade de limpeza do archive (retenção de 60 dias, máximo 300 notícias) foi **integrada directamente no `publish-news.py`**. O script `cleanup_news_archive.py` deixou de ser necessário e é agora redundante.

### O que fazia o `cleanup_news_archive.py`
- Lia `site/data/news_archive.json`
- Removia notícias com mais de 180 dias (6 meses)
- Reescrevia o ficheiro

### O que faz agora o `publish-news.py` (função `filter_by_retention` + `limit_archive_size`)
- Retenção: **60 dias** (configurável via `--retention-days`)
- Limite máximo: **300 notícias** no archive (configurável via `MAX_ARCHIVE_ITEMS`)
- Executa **automaticamente a cada publicação** (não precisa de step separado no workflow)
- Mantém o archive consistente sem passo extra

### Ficheiros a remover
```
scripts/cleanup_news_archive.py
```

### Workflow actualizado
- Removido step "Cleanup 6-month retention (always runs on archive)"
- A limpeza acontece dentro do step "Publish News"

### Como aplicar
```bash
git rm scripts/cleanup_news_archive.py
git commit -m "🗑️ Remove cleanup_news_archive.py (integrado no publish-news.py)"
```