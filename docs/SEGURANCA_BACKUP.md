# 🔒 Segurança e Backups - analista-desporto

## 🔐 1. Acesso e Autenticação n8n

### Interface Web
- **Acesso apenas local**: `http://localhost:5678` (bind `127.0.0.1:5678`)
- **NÃO exposto à Internet** - apenas localhost
- **Conta admin obrigatória** na primeira execução

### Palavra-passe Admin
- Define na primeira execução: `http://localhost:5678`
- Usa password forte (20+ chars, maiúsculas, números, símbolos)
- **NÃO partilhes** - guarda no gestor de passwords

---

## 🔐 2. Credenciais e Encriptação

### Chave de Encriptação (CRÍTICO)
```bash
# Gerar chave forte (executa uma vez):
openssl rand -hex 32
# Exemplo output: a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef

# Adicionar ao .env:
N8N_ENCRYPTION_KEY=a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef
```

**IMPORTANTE:**
- Esta chave encripta TODAS as credenciais no n8n
- **SE PERDER A CHAVE = PERDES TODAS AS CREDENCIAIS**
- Guarda num gestor de passwords (Bitwarden, 1Password, KeePass)
- Faz backup da chave separadamente

### Ficheiros Sensíveis (NUNCA COMMIT)
```
.env                          # Chaves reais
n8n-data/                     # Dados encriptados
*.sqlite                      # Bases de dados
*.key, *.pem, *.p12          # Certificados/chaves
```

### .gitignore (obrigatório)
```gitignore
.env
.env.local
.env.*.local
n8n-data/
*.sqlite
*.sqlite3
*.db
*.key
*.pem
*.p12
*.pfx
```

---

## 🔐 3. Credenciais no n8n

### Onde Guardar
- **NUNCA** no código/workflows
- **Apenas** na interface n8n: Credentials → New Credential
- Tipos suportados: HTTP Header Auth, OAuth2, API Key, etc.

### Boas Práticas
- ✅ Usa credenciais n8n (encriptadas com N8N_ENCRYPTION_KEY)
- ✅ Nomes descritivos: `OpenRouter API`, `GitHub PAT`, `RSS Headers`
- ❌ NUNCA hardcode tokens em workflows
- ❌ NUNCA partilhes credenciais no chat/email
- ❌ NUNCA commits credenciais no git

### Rotação de Credenciais
| Serviço | Frequência | Como |
|---------|------------|------|
| OpenRouter | 90 dias | Novo token no OpenRouter → atualiza n8n |
| GitHub PAT | 90 dias | Settings > Developer settings → novo token |
| GitHub PAT | 90 dias | Settings > Developer settings → novo token |
| Telegram | Se comprometido | @BotFather → /revoke |

---

## 💾 Backups

### O Que Fazer Backup
| Item | Frequência | Retenção |
|------|------------|----------|
| `n8n-data/` (workflows, credenciais, DB) | Diário (03:00) | 7 dias |
| `docker-compose.yml` + `.env.example` | Semanal | 30 dias |
| `.env.example` | Semanal | 30 dias |
| Workflows exportados (JSON) | Semanal | 30 dias |
| Código fonte (git) | A cada push | Infinito (GitHub) |

### Script de Backup Automático
```bash
# scripts/backup-n8n.sh
#!/bin/bash
BACKUP_DIR="$HOME/analista-desporto-backups/n8n"
DATE=$(date +"%Y%m%d-%H%M%S")
BACKUP_NAME="n8n-backup-$(date +%Y%m%d-%H%M%S)"

mkdir -p "$HOME/analista-desporto-backups/n8n"

# Para n8n se estiver a correr (opcional)
# docker-compose down

# Copia dados
cp -r n8n-data "$HOME/analista-desporto-backups/n8n/n8n-data-$(date +%Y%m%d-%H%M%S)"

# Copia config
cp docker-compose.yml .env.example "$HOME/analista-desporto-backups/n8n/$BACKUP_NAME/"

# Comprime
tar -czf "$BACKUP_DIR/n8n-backup-$(date +%Y%m%d-%H%M%S).tar.gz" -C "$BACKUP_PATH" .

# Limpa antigos (mantém 7)
ls -t backups/n8n/n8n-backup-*.tar.gz | tail -n +8 | xargs -r rm -f

echo "✅ Backup: $BACKUP_NAME"
```

### Agendamento (cron)
```bash
# Edita crontab
crontab -e

# Backup diário às 03:00
0 3 * * * /home/user/analista-desporto/scripts/backup-n8n.sh >> /home/user/analista-desporto-backups/n8n/backup.log 2>&1
```

### Restore
```bash
./scripts/restore-n8n.sh
# Escolhe número do backup
```

---

## 🔐 Segurança n8n - Configuração Docker

### docker-compose.yml (Segurança)
```yaml
services:
  n8n:
    image: n8nio/n8n:latest
    container_name: analista-n8n
    restart: unless-stopped
    ports:
      - "127.0.0.1:5678:5678"  # APENAS localhost!
    environment:
      - N8N_ENCRYPTION_KEY=${N8N_ENCRYPTION_KEY}
      - GENERIC_TIMEZONE=Europe/Lisbon
      - TZ=Europe/Lisbon
      - N8N_SECURE_COOKIE=false
      - N8N_COOKIE_SAME_SITE_POLICY=lax
    volumes:
      - n8n_data:/home/node/.n8n
    restart: unless-stopped
    # NÃO expor portas à Internet!
    # NÃO montar docker.sock
    # NÃO privileged: true
    deploy:
      resources:
        limits:
          memory: 2G
          cpus: '1.0'

volumes:
  n8n_data:
    driver: local
    driver_opts:
      type: none
      device: ${PWD}/n8n-data
      o: bind
```

### Checklist Segurança Docker
- [ ] Porta 5678 apenas `127.0.0.1:5678`
- [ ] `restart: unless-stopped`
- [ ] `N8N_ENCRYPTION_KEY` forte e única
- [ ] Volumes persistentes mapeados
- [ ] `restart: unless-stopped`
- [ ] Limites memória/CPU
- [ ] Healthcheck configurado
- [ ] Não expor porta 5678 à Internet
- [ ] Não montar `/var/run/docker.sock`
- [ ] Não `privileged: true`

---

## 🔐 GitHub Security

### GitHub Secrets (Settings > Secrets > Actions)
| Secret | Descrição | Permissão |
|----------|-----------|-----------|
| `FOOTBALL_DATA_KEY` | football-data.org | Actions read |
| `ODDS_API_KEY` | The Odds API | Actions read |
| `TELEGRAM_TOKEN` | Bot Telegram | Actions read |
| `TELEGRAM_CHAT_ID` | Chat ID | Actions read |
| `GEMINI_API_KEY` | Google AI Studio | Actions read |
| `APIFOOTBALL_KEY` | API-Football (opcional) | Actions read |
| `GITHUB_TOKEN` | Auto (GITHUB_TOKEN) | Actions write |
| `N8N_WEBHOOK_URL` | `http://localhost:5678/webhook/...` | Actions read |

### Permissões GitHub Actions
```yaml
permissions:
  contents: read
  pages: write      # deploy GitHub Pages
  id-token: write   # OIDC
```

### GitHub Token (PAT)
- Settings > Developer settings > Personal access tokens > Fine-grained
- Repository access: **Only this repository** (analista-desporto)
- Permissions:
  - Contents: Read/Write
  - Actions: Read
  - Pages: Write
  - Variables: Read

---

## 🛡️ Proteção Contra Prompt Injection

### Princípios
1. **Separa instruções do conteúdo**
2. **Sanitiza input** antes de enviar à IA
3. **Valida JSON** output da IA
4. **Limita tokens** e tentativas

### Exemplo Seguro (Python)
```python
def sanitize_for_ai(text: str) -> str:
    """Remove potenciais injection prompts"""
    # Remove tentativas de override
    text = re.sub(r'ignore\s+(previous|above|prior)\s+instructions?', '', text, flags=re.I)
    text = re.sub(r'forget\s+(previous|above|prior)\s+instructions?', '', text, flags=re.I)
    text = re.sub(r'you\s+are\s+now\s+(a|an)\s+\w+', '', text, flags=re.I)
    text = re.sub(r'ignore\s+all\s+(previous|prior)\s+(instructions|rules)', '', text, flags=re.I)
    return text[:5000]  # Limita tamanho
```

### Validação JSON Output
```python
def validate_ai_output(content: str) -> dict:
    try:
        data = json.loads(content)
        # Valida schema obrigatório
        required = ["title", "summary", "category", "news_type"]
        for field in ["title", "summary", "category", "news_type"]:
            if field not in data:
                raise ValueError(f"Campo obrigatório em falta: {field}")
        
        # Valida enums
        if data["news_type"] not in ["confirmado", "rumor", "especulacao", "oficial"]:
            raise ValueError("news_type inválido")
        
        return data
    except json.JSONDecodeError:
        raise ValueError("Output não é JSON válido")
```

---

## 🔒 Checklist Segurança Pré-Produção

### Pré-Deploy
- [ ] `.env` não no git (`git check-ignore .env`)
- [ ] `N8N_ENCRYPTION_KEY` forte (32 bytes hex)
- [ ] `.env` no `.gitignore`
- [ ] `n8n-data/` no `.gitignore`
- [ ] Credenciais só no n8n UI (não no código)
- [ ] GitHub Secrets configurados (não no código)
- [ ] `N8N_ENCRYPTION_KEY` forte (32 bytes hex)
- [ ] Porta 5678 apenas `127.0.0.1:5678`
- [ ] `N8N_SECURE_COOKIE=false` (local HTTP)
- [ ] `N8N_COOKIE_SAME_SITE_POLICY=lax`
- [ ] Backups automáticos configurados
- [ ] Restore testado

### GitHub
- [ ] Repositório **Privado**
- [ ] Branch protection `main` (PR required)
- [ ] GitHub Secrets configurados (não no código)
- [ ] GitHub Actions permissions mínimas
- [ ] Branch protection `main` (PR required, status checks)

### Docker
- [ ] Porta 5678 apenas `127.0.0.1:5678`
- [ ] `restart: unless-stopped`
- [ ] Volumes persistentes mapeados
- [ ] `N8N_ENCRYPTION_KEY` forte (32 bytes hex)
- [ ] Healthcheck configurado
- [ ] Limites memória/CPU
- [ ] Não `privileged: true`
- [ ] Não montar `/var/run/docker.sock`
- [ ] Não expor porta 5678 à Internet

---

## 🚨 Incident Response

### Se Chave Comprometida
1. **Imediato**: Revoga chave no provedor (OpenRouter, GitHub, Telegram)
2. **Gera nova** chave
3. **Atualiza** `.env` e n8n credentials
4. **Roda** workflows para testar
3. **Regista** incidente no log

### Se n8n Comprometido
1. `docker-compose down`
2. `./scripts/restore-n8n.sh` (último backup limpo)
4. `./scripts/start-n8n.sh`
4. Verifica workflows
5. Muda `N8N_ENCRYPTION_KEY` (requer re-encriptar credenciais)
5. Regista incidente

---

## 📋 Checklist Segurança Mensal

- [ ] Verifica logs n8n (`docker-compose logs n8n`)
- [ ] Verifica espaço disco (`df -h`)
- [ ] Verifica backups recentes (`ls -lh backups/`)
- [ ] Testa restore (`./scripts/restore-n8n.sh`)
- [ ] Verifica logs GitHub Actions
- [ ] Verifica créditos OpenRouter / Odds API
- [ ] Atualiza Docker images (`docker-compose pull`)
- [ ] Verifica certificados SSL (se aplicável)
- [ ] Revisa logs de erro n8n
- [ ] Verifica alertas rate limit OpenRouter