# 📦 Instalação Local - Windows 11 + Docker Desktop + WSL2 + Docker Compose

## 📋 Pré-requisitos

### 1. Windows 11 + WSL2
```powershell
# No PowerShell (Admin):
wsl --install
# Reinicia o PC
```

### 2. Docker Desktop
1. Baixa em: https://www.docker.com/products/docker-desktop/
2. Instala (escolhe "Use WSL 2 instead of Hyper-V")
3. Nas Settings > Resources > Advanced:
   - CPUs: 2+
   - Memory: 4GB+
   - Disk: 20GB+
4. Settings > Resources > WSL Integration:
   - ✅ Enable integration with my default WSL distro
   - ✅ Enable integration with additional distros

### 3. Verificar instalação
```powershell
# No PowerShell
docker --version
docker-compose --version
wsl --version
wsl -l -v
```

---

## 🐳 Docker Compose - n8n

### 1. Estrutura de pastas
```
analista-desporto/
├── docker-compose.yml
├── .env                    # (criar a partir de .env.example)
├── .env.example
├── .gitignore
├── scripts/
│   ├── start-n8n.sh
│   ├── stop-n8n.sh
│   ├── backup-n8n.sh
│   └── restore-n8n.sh
├── n8n/
│   └── workflows/
│       ├── news-collection.json
│       ├── news-processing.json
│       ├── news-validation.json
│       ├── news-publish.json
│       └── monitoring.json
└── n8n-data/               # Criado automaticamente (persistência)
```

### 2. Configuração

```bash
# 1. Copia template de variáveis
cp .env.example .env

# 2. Edita .env com as tuas chaves reais
# IMPORTANTE: Gera N8N_ENCRYPTION_KEY:
# openssl rand -hex 32
```

### 3. Inicia n8n
```bash
# Torna scripts executáveis
chmod +x scripts/*.sh

# Inicia
./scripts/start-n8n.sh

# Verifica logs
docker-compose logs -f n8n
```

### 4. Acede ao n8n
- Abre: http://localhost:5678
- Cria conta admin
- Configura timezone: Europe/Lisbon

---

## 🛠️ Scripts Disponíveis

| Script | Função |
|--------|--------|
| `./scripts/start-n8n.sh` | Inicia n8n (verifica Docker, .env, cria pastas) |
| `./scripts/stop-n8n.sh` | Para n8n |
| `./scripts/backup-n8n.sh` | Backup completo (workflows, credenciais, DB) |
| `./scripts/restore-n8n.sh` | Restaura backup |

---

## 🔧 Comandos Úteis

```bash
# Ver logs
docker-compose logs -f n8n

# Reinicia
docker-compose restart n8n

# Para completamente
docker-compose down

# Remove tudo (CUIDADO: apaga dados!)
docker-compose down -v

# Ver status
docker-compose ps

# Atualiza imagem
docker-compose pull
docker-compose up -d

# Backup manual
./scripts/backup-n8n.sh

# Restore
./scripts/restore-n8n.sh
```

---

## 🔐 Segurança

### Portas
- **Apenas localhost**: `127.0.0.1:5678` (não exposto à Internet)
- Não mapear porta 5678 para 0.0.0.0

### Credenciais
- Guardadas encriptadas em `n8n-data/`
- Chave de encriptação: `N8N_ENCRYPTION_KEY` (32 bytes hex)
- Nunca partilhes `.env` ou `n8n-data/`

### Backup
```bash
# Automático (cron)
0 3 * * * /path/to/scripts/backup-n8n.sh

# Manual
./scripts/backup-n8n.sh
```

---

## 🔄 Atualização

```bash
# 1. Backup primeiro
./scripts/backup-n8n.sh

# 2. Atualiza imagem
docker-compose pull
docker-compose up -d

# 3. Verifica
docker-compose logs -f n8n
```

---

## 🔄 Rollback

```bash
# 1. Para n8n
./scripts/stop-n8n.sh

# 2. Restaura backup
./scripts/restore-n8n.sh

# 3. Inicia
./scripts/start-n8n.sh
```

---

## 🆘 Troubleshooting

| Problema | Solução |
|----------|---------|
| Docker não inicia | Verifica WSL2: `wsl --update` |
| Porta 5678 ocupada | `netstat -ano | findstr :5678` → `taskkill /PID <PID> /F` |
| n8n não inicia | `docker-compose logs n8n` |
| Permissão negada | `chmod +x scripts/*.sh` |
| WSL2 não inicia | `wsl --update` + reinicia PC |
| Sem espaço em disco | `docker system prune -a` |

---

## 📁 Estrutura de Dados Persistida

```
n8n-data/
├── database.sqlite          # SQLite DB (workflows, execuções)
├── credentials/             # Credenciais encriptadas
├── workflows/               # Workflows exportados
├── executions/              # Histórico execuções
├── .n8n/                    # Config n8n
│   ├── config
│   ├── config.json
│   └── encryptionKey        # Chave encriptação
└── backups/                 # Backups automáticos
```

---

## 🚀 Próximos Passos

1. ✅ `cp .env.example .env` e preenche chaves
2. ✅ `./scripts/start-n8n.sh`
3. ✅ Acede a `http://localhost:5678`
4. ✅ Cria conta admin
5. ✅ Configura timezone: Europe/Lisbon
5. Importa workflows (quando existirem)

---

## 🆘 Suporte

- Logs: `docker-compose logs -f n8n`
- Health check: `curl http://localhost:5678/healthz`
- Docs n8n: https://docs.n8n.io/
- Comunidade: https://community.n8n.io/