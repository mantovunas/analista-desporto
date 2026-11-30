#!/bin/bash
# ============================================
# restore-n8n.sh - Restaura backup n8n
# ============================================

set -e

BACKUP_DIR="${HOME}/analista-desporto-backups/n8n"

echo "🔄 Restore n8n backup"

# Lista backups disponíveis
echo "📦 Backups disponíveis:"
ls -lh "${HOME}/analista-desporto-backups/n8n"/n8n-backup-*.tar.gz 2>/dev/null | nl || { echo "❌ Nenhum backup encontrado"; exit 1; }

echo ""
read -p "Número do backup a restaurar (ou caminho completo): " BACKUP_NUM

if [[ "${BACKUP_NUM}" =~ ^[0-9]+$ ]]; then
    BACKUP_FILE=$(ls -t "${HOME}/analista-desporto-backups/n8n"/n8n-backup-*.tar.gz | sed -n "${BACKUP_NUM}p")
else
    BACKUP_FILE="${BACKUP_NUM}"
fi

if [ ! -f "${BACKUP_FILE}" ]; then
    echo "❌ Backup não encontrado: ${BACKUP_FILE}"
    exit 1
fi

echo "📦 A restaurar: ${BACKUP_FILE}"

# Para n8n se estiver a correr
echo "🛑 A parar n8n..."
docker-compose down 2>/dev/null || true

# Remove dados atuais
echo "🗑️  A remover dados atuais..."
rm -rf n8n-data

# Extrai backup
echo "📦 A extrair backup..."
mkdir -p n8n-data
tar -xzf "${BACKUP_FILE}" -C .

echo "✅ Restore concluído!"
echo ""
echo "Para iniciar n8n:"
echo "  ./scripts/start-n8n.sh"