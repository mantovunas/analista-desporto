# 🗄️ Base de Dados - analista-desporto

## 📋 Visão Geral

O projeto utiliza **ficheiros JSON/CSV estáticos** como base de dados (sem servidor de BD).
Dados servidos via `raw.githubusercontent.com` para GitHub Pages.

---

## 📁 Estrutura de Dados

### 1. Dados Históricos (`historico/`)

| Ficheiro | Descrição | Atualização |
|----------|-----------|-------------|
| `sugestoes.csv` | Sugestões enviadas (estado, odd, lucro) | Diário (bot) |
| `previsoes.csv` | Previsões por jogo (probabilidades, xG) | Diário (bot) |
| `simulacao.csv` | Monte Carlo época | Segundas-feiras |
| `equipas.csv` | Mapeamento liga → equipas | Manual/Automático |
| `team_dna.json` | Dados táticos Team DNA | Semanal |
| `outras_ligas.csv` | Resultados ligas extra | Diário |
| `palpite_grupo.json` | Duelo Bot vs Grupo | Diário |
| `ultimo_envio.txt` | Timestamp último envio | Diário |

---

## 📰 Dados Notícias (`site/data/`)

### Ficheiros Principais

| Ficheiro | Conteúdo | Atualização |
|----------|----------|-------------|
| `news.json` | Todas as notícias processadas | 15-30 min (n8n) |
| `news_final.json` | Validadas + deduplicadas | 15-30 min (n8n) |
| `news_final.json` | Ficheiro final para site | 15-30 min (n8n) |

### Por Categoria
```
site/data/
├── news.json                 # Todas
├── news_final.json           # Validadas
├── news_portugal.json
├── news_transferencias.json
├── news_internacional.json
├── news_champions_league.json
├── news_europa_league.json
├── news_premier_league.json
├── news_la_liga.json
├── news_serie_a.json
├── news_bundesliga.json
├── news_ligue_1.json
├── news_selecoes.json
├── news_futebol_feminino.json
└── news_transferencias.json
```

### Por Liga
```
news_league_premier_league.json
news_league_la_liga.json
news_league_serie_a.json
news_league_bundesliga.json
news_league_ligue_1.json
news_league_champions_league.json
news_league_europa_league.json
news_league_liga_portugal.json
news_league_championship.json
news_league_eredivisie.json
...
```

### Por Clube
```
news_club_benfica.json
news_club_porto.json
news_club_sporting.json
news_club_real_madrid.json
news_club_barcelona.json
news_club_manchester_city.json
...
```

---

## 📊 Esquema JSON Notícia

```json
{
  "id": "uuid-v4",
  "title": "Título em PT-PT",
  "subtitle": "Subtítulo curto",
  "summary": "Resumo 2-3 frases em PT-PT",
  "content": "Artigo completo ou string vazia",
  "category": "ultimas_noticias|portugal|transferencias|...",
  "league": "Liga Portugal|Premier League|Champions League|...",
  "clubs": ["Benfica", "Porto"],
  "players": ["Ronaldo", "Messi"],
  "tags": ["transferencia", "mercado", "benfica"],
  "reliability": "alta|media|baixa",
  "news_type": "confirmado|rumor|especulacao|oficial",
  "reliability_score": 0.85,
  "source_credibility": "alta|media|baixa",
  "image_url": "https://...",
  "related_news_ids": ["uuid1", "uuid2"],
  "source": "Record",
  "source_country": "PT",
  "url": "https://...",
  "published_at": "2024-01-15T10:30:00Z",
  "fetched_at": "2024-01-15T10:35:00Z",
  "processed_at": "2024-01-15T10:36:00Z",
  "processed_by": "openrouter",
  "category": "transferencias",
  "league": "Liga Portugal",
  "clubs": ["Benfica", "Porto"],
  "players": ["João Neves"],
  "tags": ["transferencia", "mercado", "benfica"],
  "reliability": "alta",
  "news_type": "rumor",
  "reliability_score": 0.75,
  "source_credibility": "alta",
  "image_url": "",
  "related_news_ids": ["uuid-1", "uuid-2"],
  "source": "Record",
  "source_country": "PT",
  "url": "https://record.pt/...",
  "published_at": "2024-01-15T10:30:00Z",
  "fetched_at": "2024-01-15T10:35:00Z",
  "processed_at": "2024-01-15T10:36:00Z",
  "processed_by": "openrouter",
  "category": "transferencias",
  "league": "Liga Portugal",
  "clubs": ["Benfica", "Porto"],
  "players": ["João Neves"],
  "tags": ["transferencia", "mercado", "benfica"],
  "reliability": "alta",
  "news_type": "rumor",
  "reliability_score": 0.75,
  "source_credibility": "alta",
  "image_url": "",
  "related_news_ids": ["uuid-1", "uuid-2"]
}
```

---

## 📁 Dados Históricos (CSV)

### `historico/sugestoes.csv`
```csv
id,enviado_em,liga,casa,fora,fd_casa,fd_fora,inicio_utc,sugestao,selecao,odd,prob_modelo,prob_mercado,prob_final,vantagem,confianca,casa_apostas,estado,golos_casa,golos_fora,lucro
```

### `historico/previsoes.csv`
```csv
id,enviado_em,liga,casa,fora,fd_casa,fd_fora,inicio_utc,pH,pD,pA,pO25,pBTTS,mH,mD,mA,fH,fD,fA,nb,xg_casa,xg_fora,confianca,estado,golos_casa,golos_fora,m0H,m0D,m0A,baixas_casa,baixas_fora,spread
```

### `historico/simulacao.csv`
```csv
data,liga,equipa,p_titulo,p_champions,p_descida,pts_esperados
```

### `historico/equipas.csv`
```csv
liga,equipa
Liga Portugal,Benfica
Liga Portugal,Porto
...
Premier League,Arsenal
Premier League,Manchester City
```

---

## 🔄 Fluxo de Dados

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐     ┌─────────────┐
│  Fontes RSS  │────▶│  fetch-news  │────▶│  process-    │────▶│  validate-  │
│  (RSS/API)   │     │  .py         │     │  news.py     │     │  news.py    │
└─────────────┘     └──────────────┘     └──────────────┘     └─────────────┘
                                                                      │
                                                                      ▼
┌─────────────┐     ┌──────────────┐     ┌──────────────┐     ┌─────────────┐
│  GitHub      │◀───│  deploy-     │◀───│  publish-    │◀───│  GitHub     │
│  Pages       │    │  site.yml    │    │  news.py     │     │  Actions    │
└─────────────┘     └──────────────┘     └──────────────┘     └─────────────┘
```

---

## 📊 Estatísticas Estimadas

| Métrica | Valor |
|---------|-------|
| Notícias/dia | 100-300 |
| Fontes ativas | ~30 |
| Tamanho JSON/dia | ~500 KB |
| Histórico CSV/ano | ~5 MB |
| Backups n8n/dia | 1 (03:00) |
| Retenção backups | 7 dias |

---

## 🔄 Migração Futura (Opcional)

Se necessário migrar para BD real:

```sql
-- PostgreSQL schema sugerido
CREATE TABLE news (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(500) NOT NULL,
    subtitle VARCHAR(500),
    summary TEXT,
    content TEXT,
    category VARCHAR(50),
    league VARCHAR(100),
    clubs TEXT[],
    players TEXT[],
    tags TEXT[],
    reliability VARCHAR(20),
    news_type VARCHAR(20),
    reliability_score DECIMAL(3,2),
    source_credibility VARCHAR(20),
    image_url TEXT,
    related_news_ids UUID[],
    source VARCHAR(200),
    source_country VARCHAR(10),
    url TEXT UNIQUE,
    published_at TIMESTAMPTZ,
    fetched_at TIMESTAMPTZ,
    processed_at TIMESTAMPTZ DEFAULT NOW(),
    processed_by VARCHAR(50),
    category VARCHAR(50),
    league VARCHAR(100),
    clubs TEXT[],
    players TEXT[],
    tags TEXT[],
    reliability VARCHAR(20),
    news_type VARCHAR(20),
    reliability_score DECIMAL(3,2),
    source_credibility VARCHAR(20),
    image_url TEXT,
    related_news_ids UUID[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_news_published ON news(published_at DESC);
CREATE INDEX idx_news_category ON news(category);
CREATE INDEX idx_news_league ON news(league);
CREATE INDEX idx_news_clubs ON news USING GIN(clubs);
CREATE INDEX idx_news_url ON news(url) UNIQUE;
```