#!/bin/bash
# ============================================
# stop-n8n.sh - Para n8n local
# ============================================

set -e

echo "🛑 A parar n8n..."

docker-compose down

echo "✅ n8n parado."