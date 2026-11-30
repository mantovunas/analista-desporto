# 🤖 Configuração OpenRouter - IA para Notícias

## 🔑 Obter Chave API

1. Acede a: https://openrouter.ai/keys
2. Cria conta / faz login
3. Clica em "Create Key"
4. Copia a chave (começa com `sk-or-v1-...`)

## 🆓 Modelos Gratuitos Recomendados

| Modelo | Contexto | Velocidade | Qualidade | Uso Recomendado |
|--------|----------|------------|-----------|-----------------|
| `google/gemma-2-9b-it:free` | 8k | Rápida | Boa | **Padrão** - equilibrado |
| `meta-llama/llama-3.1-8b-instruct:free` | 8k | Rápida | Boa | Alternativa |
| `microsoft/phi-3-mini-128k-instruct:free` | 128k | Média | Boa | Textos longos |
| `qwen/qwen-2.5-7b-instruct:free` | 32k | Rápida | Boa | Multilíngue |

### Modelos a Evitar (Limitados/Instáveis)
- `meta-llama/llama-3-8b-instruct:free` - frequentemente indisponível
- Modelos `claude` - geralmente pagos

---

## ⚙️ Configuração no `.env`

```bash
# .env
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx
OPENROUTER_MODEL=google/gemma-2-9b-it:free
```

### Modelos Alternativos (testa e escolhe)
```bash
# Opção 1: Google Gemma (recomendado - equilibrado)
OPENROUTER_MODEL=google/gemma-2-9b-it:free

# Opção 2: Meta Llama 3.1 (bom para português)
OPENROUTER_MODEL=meta-llama/llama-3.1-8b-instruct:free

# Opção 3: Microsoft Phi-3 (contexto longo 128k)
OPENROUTER_MODEL=microsoft/phi-3-mini-128k-instruct:free

# Opção 4: Qwen 2.5 (multilíngue)
OPENROUTER_MODEL=qwen/qwen-2.5-7b-instruct:free
```

---

## 🔧 Configuração no n8n

### 1. Credencial OpenRouter
1. Abre n8n: http://localhost:5678
2. Credentials → New Credential
3. Tipo: **OpenRouter API**
3. Nome: `OpenRouter API`
4. API Key: `sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx`
5. Model: `google/gemma-2-9b-it:free` (ou o teu modelo)
6. Save

### 2. HTTP Request Node (se não usares credencial)
- Method: POST
- URL: `https://openrouter.ai/api/v1/chat/completions`
- Headers:
  - `Authorization: Bearer {{$credentials.openRouterApi}}`
  - `Content-Type: application/json`
  - `HTTP-Referer: https://github.com/mantovunas/analista-desporto`
  - `X-Title: Analista Desporto News Processor`
- Body (JSON):
```json
{
  "model": "{{$credentials.openRouterModel}}",
  "messages": [
    {"role": "system", "content": "..."},
    {"role": "user", "content": "..."}
  ],
  "max_tokens": 2000,
  "temperature": 0.3,
  "response_format": {"type": "json_object"}
}
```

---

## 🎯 Modelos Gratuitos Recomendados (Dez 2024)

| Modelo | ID OpenRouter | Contexto | Velocidade | PT-PT | Uso |
|--------|---------------|----------|------------|-------|-----|
| **Gemma 2 9B** | `google/gemma-2-9b-it:free` | 8k | ⚡⚡⚡ | ✅ Ótimo | **Padrão** |
| **Llama 3.1 8B** | `meta-llama/llama-3.1-8b-instruct:free` | 8k | ⚡⚡ | ✅ Bom | Alternativa |
| **Phi-3 Mini** | `microsoft/phi-3-mini-128k-instruct:free` | 128k | ⚡⚡ | ✅ Bom | Textos longos |
| **Qwen 2.5 7B** | `qwen/qwen-2.5-7b-instruct:free` | 32k | ⚡⚡ | ✅ Bom | Multilíngue |

### ❌ Modelos a Evitar
| Modelo | Motivo |
|--------|--------|
| `meta-llama/llama-3-8b-instruct:free` | Frequentemente indisponível |
| `anthropic/claude-*` | Quase sempre pagos |
| `openai/gpt-*` | Pagos |
| `google/gemini-*` | Via Google AI Studio, não OpenRouter |

---

## ⚙️ Configuração no `.env`

```bash
# .env
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx
OPENROUTER_MODEL=google/gemma-2-9b-it:free
```

### No n8n (HTTP Request Node)
```json
{
  "model": "{{$credentials.openRouterModel}}",
  "messages": [
    {"role": "system", "content": "..."},
    {"role": "user", "content": "..."}
  ],
  "max_tokens": 2000,
  "temperature": 0.3,
  "response_format": {"type": "json_object"}
}
```

---

## 🔄 Fallback & Rate Limits

### Rate Limits OpenRouter (Free Tier)
| Modelo | RPM | TPM | RPD |
|--------|-----|-----|-----|
| Gemma 2 9B | 20 | 10,000 | 500 |
| Llama 3.1 8B | 20 | 10,000 | 500 |
| Phi-3 Mini | 20 | 10,000 | 500 |

### Implementação de Retry (Python)
```python
import time
import requests

def call_openrouter(prompt, max_retries=3):
    for attempt in range(3):
        try:
            response = requests.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://github.com/mantovunas/analista-desporto",
                    "X-Title": "Analista Desporto News Processor"
                },
                json={
                    "model": "google/gemma-2-9b-it:free",
                    "messages": [...],
                    "max_tokens": 2000,
                    "temperature": 0.3,
                    "response_format": {"type": "json_object"}
                },
                timeout=60
            )
            
            if response.status_code == 429:
                wait = 2 ** (attempt + 1) * 5
                time.sleep(wait)
                continue
            
            return response.json()
            
        except Exception as e:
            if attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            raise
    
    return None
```

---

## 🔄 Troca de Modelo (Hot Swap)

No `.env`:
```bash
# Troca modelo sem reiniciar n8n (se usar variável)
OPENROUTER_MODEL=google/gemma-2-9b-it:free
```

No n8n HTTP Request Node:
```json
{
  "model": "{{$credentials.openRouterModel}}",
  ...
}
```

---

## 🧪 Testar Modelo

```bash
# Teste rápido
curl -X POST https://openrouter.ai/api/v1/chat/completions \
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "google/gemma-2-9b-it:free",
    "messages": [{"role": "user", "content": "Diz olá em português de Portugal"}],
    "max_tokens": 50
  }
```

---

## 📊 Monitorização de Custos

| Métrica | Free Tier | Alerta |
|---------|-----------|--------|
| Requests/min | 20 | ⚠️ > 15 |
| Tokens/min | 10,000 | ⚠️ > 8,000 |
| Requests/day | 500 | ⚠️ > 400 |

### Alerta no n8n (Function Node)
```javascript
// Após cada chamada IA
const usage = $json.usage;
if (usage.prompt_tokens > 8000) {
  $workflow.staticData.warnTokens = true;
}
```

---

## 🔗 Links Úteis

- [OpenRouter Models](https://openrouter.ai/models)
- [OpenRouter Docs](https://openrouter.ai/docs)
- [Free Models Filter](https://openrouter.ai/models?max_price=0)
- [Rate Limits Docs](https://openrouter.ai/docs/limits)
- [Prompt Engineering Guide](https://openrouter.ai/docs/prompt-engineering)

---

## ⚠️ Checklist Antes de Produção

- [ ] Chave API válida no `.env`
- [ ] Modelo gratuito selecionado
- [ ] Rate limits testados
- [ ] Fallback implementado
- [ ] Logs de erro configurados
- [ ] Alertas de rate limit
- [ ] Fallback para modelo alternativo
- [ ] Logs de erro guardados
- [ ] Timeout configurado (60s)
- [ ] Retry com backoff exponencial