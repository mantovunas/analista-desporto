#!/bin/bash
# ============================================
# start-n8n.sh - Inicia n8n local
# ============================================

set -e

echo "🚀 Iniciando n8n local..."

# Verifica se Docker está a correr
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker não está a correr. Inicia o Docker Desktop primeiro."
    exit 1
fi

# Verifica se .env existe
if [ ! -f .env ]; then
    echo "❌ Ficheiro .env não encontrado!"
    echo "   Copia .env.example para .env e preenche as tuas chaves:"
    echo "   cp .env.example .env"
    exit 1
fi

# Carrega variáveis do .env
set -a
source .env
set +a

# Verifica variáveis críticas
if [ -z "$N8N_ENCRYPTION_KEY" ]; then
    echo "⚠️  N8N_ENCRYPTION_KEY não definida no .env!"
    echo "   Gerar com: openssl rand -hex 32"
    echo "   Adiciona ao .env: N8N_ENCRYPTION_KEY=..."
    exit 1
fi

# Cria diretórios necessários
mkdir -p n8n-data

echo "📦 A iniciar n8n..."
docker-compose up -d

echo "⏳ A aguardar n8n ficar pronto..."
sleep 10

# Verifica se está a correr
if docker-compose ps | grep -q "Up"; then
    echo "✅ n8n está a correr!"
    echo "🌐 Acede em: http://localhost:5678"
    echo ""
    echo "📋 Próximos passos:"
    echo "  1. Abre http://localhost:5678 no browser"
    echo "  2. Cria conta de administrador"
    echo "  3. Configura timezone: Europe/Lisbon"
    echo "  4. Importa workflows (se tiveres exports)"
else
    echo "❌ n8n não iniciou corretamente"
    docker-compose logs n8n
    exit 1
fi