#!/bin/bash
# ============================================
# backup-n8n.sh - Backup n8n (dados, workflows, credenciais)
# ============================================

set -e

BACKUP_DIR="${HOME}/analista-desporto-backups/n8n"
DATE=$(date +"%Y%m%d-%H%M%S")
BACKUP_NAME="n8n-backup-${DATE}"

echo "📦 A criar backup n8n..."

# Cria diretório de backup
mkdir -p "${BACKUP_DIR}"

BACKUP_NAME="n8n-backup-$(date +%Y%m%d-%H%M%S)"
BACKUP_PATH="${HOME}/analista-desporto-backups/n8n/${BACKUP_NAME}"

mkdir -p "${BACKUP_PATH}"

echo "📦 A criar backup: ${BACKUP_NAME}"

# Para n8n se estiver a correr (opcional - comentar se não quiser parar)
# docker-compose down

# Copia dados n8n (workflows, credenciais, database)
echo "📦 A copiar dados n8n..."
cp -r n8n-data "${BACKUP_PATH}/n8n-data"

# Copia docker-compose.yml e .env (sem segredos)
cp docker-compose.yml "${BACKUP_PATH}/"
cp .env.example "${BACKUP_PATH}/.env.example"

# Cria arquivo de info
cat > "${BACKUP_PATH}/BACKUP_INFO.txt" << EOF
Backup n8n - analista-desporto
Data: $(date)
Host: $(hostname)
Docker image: $(docker-compose images n8n --format "{{.Repository}}:{{.Tag}}")
Git commit: $(git rev-parse HEAD 2>/dev/null || echo "N/A")
EOF

# Comprime
echo "🗜️  A comprimir..."
tar -czf "${BACKUP_PATH}.tar.gz" -C "${BACKUP_PATH}" .
rm -rf "${BACKUP_PATH}"

# Limpa backups antigos (mantém últimos 7)
echo "🧹 A limpar backups antigos (mantém últimos 7)..."
ls -t "${HOME}/analista-desporto-backups/n8n"/n8n-backup-*.tar.gz 2>/dev/null | tail -n +8 | xargs -r rm -f

echo "✅ Backup concluído: ${BACKUP_PATH}.tar.gz"
ls -lh "${BACKUP_PATH}.tar.gz"