# 🔧 Manutenção e Continuidade - analista-desporto

## 📅 Tarefas Periódicas

### Diário (Automático)
- [ ] n8n backup automático (03:00)
- [ ] Bot diário executa (9h Lisboa)
- [ ] GitHub Actions deploy site
- [ ] Verifica logs n8n (`docker-compose logs n8n`)

### Semanal
- [ ] Verifica espaço disco (`df -h`)
- [ ] Verifica logs n8n (`docker-compose logs n8n`)
- [ ] Verifica logs GitHub Actions
- [ ] Verifica créditos OpenRouter / Odds API
- [ ] Verifica backups n8n (`ls -lh backups/`)
- [ ] Testa restore (`./scripts/restore-n8n.sh`)

### Mensal
- [ ] Atualiza Docker images (`docker-compose pull`)
- [ ] Verifica certificados SSL (se aplicável)
- [ ] Revisa logs de erro n8n
- [ ] Verifica alertas rate limit OpenRouter
- [ ] Atualiza dependências Python (`pip install -U -r requirements.txt`)
- [ ] Verifica backups n8n completos

### Trimestral
- [ ] Atualiza Docker Desktop / WSL2
- [ ] Rotação chaves API (OpenRouter, GitHub PAT, Telegram)
- [ ] Testa restore completo (`./scripts/restore-n8n.sh`)
- [ ] Revisa logs de erro n8n
- [ ] Atualiza Docker Desktop / WSL2
- [ ] Verifica alertas rate limit OpenRouter

---

## 🔄 Reinício Automático

### Docker Compose
```yaml
restart: unless-stopped
```

### Systemd (se usar systemd)
```ini
# /etc/systemd/system/n8n.service
[Unit]
Description=n8n
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/home/user/analista-desporto
ExecStart=/usr/bin/docker-compose up -d
ExecStop=/usr/bin/docker-compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable n8n
sudo systemctl start n8n
```

---

## 💾 Backups

### Backup Automático (Diário 03:00)
```bash
# scripts/backup-n8n.sh
# Adicionar ao crontab:
# 0 3 * * * /home/user/analista-desporto/scripts/backup-n8n.sh >> /home/user/analista-desporto-backups/n8n/backup.log 2>&1
```

### Verificação Backup
```bash
# Lista backups
ls -lh ~/analista-desporto-backups/n8n/

# Testa restore (mensal)
./scripts/restore-n8n.sh
```

### Retenção
- **Diários**: 7 dias
- **Semanais**: 4 semanas
- **Mensais**: 3 meses
- **Offsite**: GitHub (código) + Cloud (opcional)

---

## 🔄 Atualizações

### Docker Images
```bash
# 1. Backup primeiro
./scripts/backup-n8n.sh

# 2. Atualiza imagens
docker-compose pull

# 3. Reinicia
docker-compose up -d

# 3. Verifica
docker-compose logs -f n8n
```

### Rollback
```bash
# 1. Para n8n
docker-compose down

# 2. Restaura backup
./scripts/restore-n8n.sh

# 3. Inicia
./scripts/start-n8n.sh
```

### Python Dependencies
```bash
# Atualiza
pip install -U -r requirements.txt

# Testa
python bot.py --test
```

### Rollback Python
```bash
# Volta versão anterior
git checkout HEAD~1 -- requirements.txt
pip install -r requirements.txt
```

---

## 📋 Tarefas de Manutenção

### Checklist Semanal
- [ ] `df -h` (espaço disco > 20% livre)
- [ ] `docker-compose logs n8n --tail=100` (sem erros)
- [ ] `docker-compose ps` (todos Up)
- [ ] `ls -lh ~/analista-desporto-backups/n8n/` (backup recente)
- [ ] GitHub Actions > Actions (sem falhas)
- [ ] Créditos OpenRouter > 100
- [ ] Créditos Odds API > 50
- [ ] Logs n8n sem erros críticos

### Mensal
- [ ] `docker-compose pull` + `docker-compose up -d`
- [ ] `pip install -U -r requirements.txt`
- [ ] `./scripts/restore-n8n.sh` (testa restore)
- [ ] Rotação chaves API (OpenRouter, GitHub PAT, Telegram)
- [ ] Verifica alertas rate limit OpenRouter
- [ ] Verifica alertas rate limit Odds API
- [ ] Verifica backups offsite (GitHub + opcional cloud)

### Trimestral
- [ ] Atualiza Docker Desktop / WSL2
- [ ] Rotação chaves API (OpenRouter, GitHub PAT, Telegram)
- [ ] Testa restore completo
- [ ] Revisa logs de erro n8n
- [ ] Atualiza Docker Desktop / WSL2
- [ ] Verifica alertas rate limit OpenRouter

---

## 🔄 Recuperação de Desastres

### Cenário 1: n8n não inicia
```bash
1. docker-compose logs n8n
2. docker-compose down
3. ./scripts/restore-n8n.sh  # Escolhe backup
4. ./scripts/start-n8n.sh
```

### Cenário 2: Dados Corrompidos
```bash
1. docker-compose down
2. rm -rf n8n-data
3. ./scripts/restore-n8n.sh  # Escolhe backup bom
4. ./scripts/start-n8n.sh
```

### Cenário 3: PC Novo / Migração
```bash
1. git clone repo
2. cp .env.example .env  # Preenche chaves
3. ./scripts/restore-n8n.sh  # Último backup
4. ./scripts/start-n8n.sh
```

### Cenário 4: Chave Encriptação Perdida
```bash
# PERDE TODAS CREDENCIAIS N8N!
1. Gera nova: openssl rand -hex 32
2. Atualiza .env: N8N_ENCRYPTION_KEY=nova_chave
3. Reconfigura TODAS credenciais no n8n UI
5. Re-importa workflows
```

---

## 📋 Checklist Manutenção

### Diário (Automático)
- [ ] Backup n8n (03:00)
- [ ] Bot diário (9h Lisboa)
- [ ] Deploy site (push main)

### Semanal
- [ ] `df -h` > 20% livre
- [ ] `docker-compose logs n8n` sem erros
- [ ] `docker-compose ps` todos Up
- [ ] Backups recentes existem
- [ ] GitHub Actions sem falhas
- [ ] Créditos OpenRouter > 100
- [ ] Créditos Odds API > 50

### Mensal
- [ ] `docker-compose pull` + `up -d`
- [ ] `pip install -U -r requirements.txt`
- [ ] Testa restore completo
- [ ] Rotação chaves API
- [ ] Verifica alertas rate limit

### Trimestral
- [ ] Atualiza Docker Desktop / WSL2
- [ ] Rotação chaves API
- [ ] Testa restore completo
- [ ] Revisa logs erro n8n
- [ ] Atualiza Docker Desktop / WSL2

---

## 📋 Registo de Alterações

| Data | Alteração | Responsável |
|------|-----------|-------------|
| 2024-01-15 | Criação inicial | - |
| | | |
| | | |

---

## 📞 Contactos de Emergência

| Serviço | Contacto |
|---------|----------|
| Docker Desktop | https://docs.docker.com/desktop/troubleshoot/ |
| n8n Community | https://community.n8n.io/ |
| GitHub Actions | https://github.com/actions/runner/issues |
| Docker Desktop | https://docs.docker.com/desktop/troubleshoot/ |
| WSL2 | https://learn.microsoft.com/windows/wsl/troubleshooting |

---

## 📋 Checklist Pós-Desastre

- [ ] Identifica causa raiz
- [ ] Documenta incidente
- [ ] Atualiza procedimentos se necessário
- [ ] Testa restore completo
- [ ] Atualiza documentação
- [ ] Comunica stakeholders (se aplicável)