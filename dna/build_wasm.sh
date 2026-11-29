#!/usr/bin/env bash
# build_wasm.sh — Compila o crate Rust dna-wasm para WebAssembly
# Requer: Rust toolchain (rustup) + wasm-pack
#   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
#   cargo install wasm-pack
# Uso: ./build_wasm.sh

set -euo pipefail

cd "$(dirname "$0")"

echo "🔧 A compilar dna-wasm para WebAssembly..."

# Verifica se wasm-pack está instalado
if ! command -v wasm-pack &> /dev/null; then
    echo "❌ wasm-pack não encontrado. Instala com: cargo install wasm-pack"
    exit 1
fi

# Verifica se target wasm32 está instalado
if ! rustup target list --installed | grep -q "wasm32-unknown-unknown"; then
    echo "📦 A instalar target wasm32-unknown-unknown..."
    rustup target add wasm32-unknown-unknown
fi

# Build release
wasm-pack build --target web --out-dir wasm --release

# Opcional: otimiza com wasm-opt (se disponível)
if command -v wasm-opt &> /dev/null; then
    echo "⚡ A otimizar com wasm-opt..."
    wasm-opt -Oz wasm/dna_wasm_bg.wasm -o wasm/dna_wasm_bg.wasm
fi

echo "✅ Build concluído! Ficheiros em dna/wasm/:"
ls -la wasm/

echo ""
echo "Para testar localmente:"
echo "  npx serve ."
echo "  Abre http://localhost:3000 -> separador 'Team DNA'"