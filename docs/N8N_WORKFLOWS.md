# 🔄 N8N Workflows - Documentação

## 📋 Visão Geral dos Workflows

| Workflow | Função | Trigger | Status |
|----------|--------|---------|--------|
| `news-collection` | Recolha RSS/API | Schedule (30 min) | 🟡 Preparado |
| `news-processing` | OpenRouter IA | Manual/Webhook | 🟡 Preparado |
| `news-validation.json` | Validação + Dedup | Webhook | 🟡 Preparado |
| `news-publish.json` | Gera JSON site | Webhook | 🟡 Preparado |
| `monitoring.json` | Logs/Alertas | Schedule (1h) | 🟡 Preparado |

---

## 📥 1. News Collection Workflow

### Trigger
- **Tipo**: Schedule Trigger
- **Frequência**: 30 minutos (configurável)
- **Timezone**: Europe/Lisbon

### Nós Principais

| Nó | Tipo | Função |
|----|------|--------|
| Schedule Trigger | Trigger | Dispara a cada 30 min |
| Get Sources | Function | Lista fontes RSS ativas |
| Split Items | SplitInBatches | Processa 1 fonte por vez |
| Fetch RSS | HTTP Request | Busca feed RSS |
| Parse RSS | Function | Parseia XML → JSON |
| Filter Football | Function | Filtra só notícias futebol |
| Deduplicate | Function | Remove duplicados |
| Add Metadata | Function | Adiciona metadados |
| Split Items | SplitInBatches | Processa 1 notícia por vez |
| **Process with AI** | **HTTP Request (OpenRouter)** | **IA processa notícia** |
| Validate JSON | Function | Valida JSON IA |
| Save to File | Write Binary File | Guarda JSON |

### Credenciais Necessárias
- **OpenRouter API** (HTTP Request node)
- **RSS Headers** (HTTP Header Auth)

---

## 🤖 2. News Processing (OpenRouter IA)

### Input
```json
{
  "title": "Título da notícia",
  "summary": "Resumo original",
  "source": "Record",
  "url": "https://...",
  "published_at": "2024-01-15T10:30:00Z",
  "leagues": ["Liga Portugal"],
  "country": "PT"
}
```

### Prompt Sistema (resumido)
```text
És um editor de desporto especializado em futebol, a escrever em português de Portugal.
REGRAS:
1. NUNCA inventes factos, declarações, resultados, transferências
2. NUNCA apresentes rumores como factos
5. Distingue SEMPRE: factos confirmados vs rumores vs especulação
7. Identifica SEMPRE a fonte original
8. Quando existirem fontes contraditórias, assinala a divergência

FORMATO SAÍDA (JSON):
{
  "title": "Título em PT-PT",
  "subtitle": "Subtítulo curto",
  "summary": "Resumo 2-3 frases",
  "content": "Artigo completo ou vazio",
  "category": "categoria",
  "league": "liga",
  "clubs": ["clube1", "clube2"],
  "players": ["jogador1"],
  "tags": ["tag1", "tag2"],
  "reliability": "alta|media|baixa",
  "news_type": "confirmado|rumor|especulacao|oficial",
  "reliability_score": 0.0-1.0,
  "source_credibility": "alta|media|baixa",
  "image_url": "",
  "related_news_ids": []
}
```

### Categorias Válidas
- `ultimas_noticias`, `portugal`, `transferencias`, `internacional`
- `champions_league`, `europa_league`, `premier_league`, `la_liga`
- `serie_a`, `bundesliga`, `selecoes`, `futebol_feminino`, `transferencias`

### News Types Válidos
- `confirmado` - facto verificado
- `rumor` - não confirmado
- `especulacao` - análise/opinião
- `oficial` - comunicado oficial

---

## ✅ Validação + Deduplicação (Workflow 3)

### Deduplicação
```javascript
// Agrupa por título similar + janela temporal 24h
// Similaridade título ≥ 0.85
// Mesma URL = duplicado
// Título similar + mesma janela 24h = duplicado
```

### Validação JSON
```javascript
// Campos obrigatórios: title, url, source
// Categoria válida: ultimas_noticias, portugal, transferencias, ...
// News type: confirmado|rumor|especulacao|oficial
// Reliability: alta|media|baixa
// Reliability_score: 0-1
// URLs válidas (http/https)
```

### Agrupamento Duplicados
```javascript
// Agrupa duplicatas → funde fontes
// Mantém notícia mais completa
// Funde fontes/URLs
// Adiciona merged_from, merged_at
```

---

## 📤 Publicação (Workflow 4)

### Output
```json
{
  "updated_at": "2024-01-15T10:30:00Z",
  "total": 150,
  "news": [...]
}
```

### Outputs Gerados
- `site/data/news.json` - Todas as notícias
- `site/data/news_{category}.json` - Por categoria
- `site/data/news_league_{league}.json` - Por liga
- `site/data/news_club_{club}.json` - Por clube
- `site/data/news_final.json` - Ficheiro final para site

---

## 📊 Monitoring (Workflow 5)

### Métricas
- Execuções bem-sucedidas/falhas
- Notícias processadas/hora
- Tokens OpenRouter usados
- Erros por tipo
- Tempo execução

### Alertas
- Rate limit OpenRouter > 80%
- Falhas > 10% em 1h
- n8n offline > 5 min
- Disco > 80%

---

## 📁 Estrutura Ficheiros n8n

```
n8n/
├── workflows/
│   ├── news-collection.json      # Recolha RSS/API
│   ├── news-processing.json      # OpenRouter IA
│   ├── news-validation.json      # Validação + Dedup
│   ├── news-publish.json         # Gera JSON site
│   └── monitoring.json           # Logs/Alertas
├── credentials/
│   ├── openRouterApi.json        # (criar no n8n UI)
│   └── rssHeaders.json           # HTTP Header Auth
└── README.md
```

---

## 🔧 Importar Workflows no n8n

1. Abre n8n: http://localhost:5678
2. Workflows → Import
2. Seleciona ficheiro `.json`
3. Configura credenciais:
   - **OpenRouter API**: Settings → Credentials → New → OpenRouter API
   - **RSS Headers**: HTTP Header Auth (User-Agent)
4. Ativa workflows (toggle ON)
5. Testa com "Execute Workflow"

---

## 🔧 Variáveis de Ambiente (Workflows)

| Variável | Valor | Onde |
|----------|-------|------|
| `OPENROUTER_API_KEY` | `sk-or-v1-...` | Credential n8n |
| `OPENROUTER_MODEL` | `google/gemma-2-9b-it:free` | Credential / Env |
| `N8N_WEBHOOK_URL` | `http://localhost:5678/webhook/news` | GitHub Secret |

---

## 🧪 Testes

### Teste Manual
1. Workflow → Execute Workflow
2. Verifica logs cada nó
3. Verifica output JSON válido
4. Verifica ficheiro `site/data/news.json` gerado

### Teste com Dados Reais
1. Workflow → Execute Workflow
2. Verifica logs nó "Process with AI"
3. Verifica output JSON válido
4. Verifica ficheiro `site/data/news.json` gerado

---

## 📝 Exportar/Importar Workflows

### Exportar
```bash
# No n8n UI: Workflows → ... → Export
# Ou via CLI:
n8n export:workflow --id=workflow-id --output=workflow.json
```

### Importar
```bash
# No n8n UI: Workflows → Import
# Ou via CLI:
n8n import:workflow --input=workflow.json
```

---

## 🔧 Credenciais Necessárias

| Credencial | Tipo | Campos |
|------------|------|--------|
| OpenRouter API | HTTP Header Auth | API Key, Model |
| RSS Headers | HTTP Header Auth | User-Agent |
| GitHub | GitHub OAuth / PAT | Token |

---

## 🧪 Checklist Testes

- [ ] Schedule trigger dispara
- [ ] RSS feeds parseados corretamente
- [ ] Filtro futebol funciona
- [ ] Deduplicação funciona
- [ ] OpenRouter responde JSON válido
- [ ] JSON schema válido
- [ ] Deduplicação funciona
- [ ] Ficheiro JSON gerado em `site/data/news.json`
- [ ] HTML do site carrega notícias
- [ ] Mobile responsivo
- [ ] Dark mode funciona