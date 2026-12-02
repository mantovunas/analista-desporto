#!/usr/bin/env python3
# ============================================
# Fase 1 — Teste com uma equipa (Benfica)
# Busca plantel, verifica fotos, escreve jogadores/jogadores.json
# ============================================

import os
import sys
import json
import time
import requests
from datetime import datetime
from pathlib import Path

# Carrega token do .env
def load_token():
    token = os.environ.get("BZZOIRO_TOKEN")
    if not token:
        env_path = Path(".env")
        if env_path.exists():
            with open(env_path) as f:
                for line in f:
                    if line.startswith("BZZOIRO_TOKEN="):
                        token = line.strip().split("=", 1)[1]
                        break
    return token

BENFICA_TEAM_ID = 37
BASE_URL = "https://sports.bzzoiro.com/api/v2"
PHOTO_BASE = "https://sports.bzzoiro.com/img/player"
OUTPUT_DIR = Path("jogadores")
OUTPUT_FILE = OUTPUT_DIR / "jogadores.json"

REQUEST_COUNT = 0

def make_request(method, url, headers, timeout=10):
    """Faz request e incrementa contador"""
    global REQUEST_COUNT
    REQUEST_COUNT += 1
    if method == "GET":
        return requests.get(url, headers=headers, timeout=timeout)
    elif method == "HEAD":
        return requests.head(url, headers=headers, timeout=timeout)
    else:
        raise ValueError(f"Método não suportado: {method}")

def check_photo(player_id):
    """Verifica se jogador tem foto (HEAD request)"""
    url = f"{PHOTO_BASE}/{player_id}/"
    try:
        resp = make_request("HEAD", url, headers={}, timeout=5)
        return resp.status_code == 200
    except Exception as e:
        print(f"  ⚠️ Erro a verificar foto do jogador {player_id}: {e}")
        return False

def main():
    token = load_token()
    if not token:
        print("❌ BZZOIRO_TOKEN não encontrado no .env nem nas variáveis de ambiente")
        sys.exit(1)

    headers = {"Authorization": f"Token {token}"}

    print("🔍 Fase 1 — Teste com Benfica")
    print(f"📡 A buscar plantel do Benfica (team_id={BENFICA_TEAM_ID})...")

    # 1. Buscar plantel
    squad_url = f"{BASE_URL}/teams/{BENFICA_TEAM_ID}/squad"
    resp = make_request("GET", squad_url, headers=headers)
    if resp.status_code != 200:
        print(f"❌ Erro ao buscar plantel: {resp.status_code} - {resp.text}")
        sys.exit(1)

    data = resp.json()
    players = data.get("players", [])
    print(f"✅ Plantel obtido: {len(players)} jogadores")

    # 2. Verificar fotos e construir lista
    jogadores = []
    for p in players:
        player_id = p.get("id")
        nome = p.get("name")
        posicao = p.get("position")  # D, M, A, G
        equipa = "Benfica"
        competencia = "Liga Portugal Betclic"

        print(f"  📸 A verificar foto de {nome} (ID: {player_id})...")
        tem_foto = check_photo(player_id)

        jogadores.append({
            "id_bzzoiro": player_id,
            "nome": nome,
            "posicao": posicao,
            "equipa": equipa,
            "competicao": competencia,
            "tem_foto": tem_foto,
            "data_verificacao": datetime.now().isoformat()
        })

        # Pausa curta para não exceder rate limit (≤5 por segundo)
        time.sleep(0.2)

    # 3. Escrever ficheiro
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(jogadores, f, ensure_ascii=False, indent=2)

    # 4. Resumo
    com_foto = sum(1 for j in jogadores if j["tem_foto"])
    sem_foto = len(jogadores) - com_foto

    print("\n" + "="*50)
    print("✅ FASE 1 CONCLUÍDA")
    print("="*50)
    print(f"📁 Ficheiro: {OUTPUT_FILE}")
    print(f"👥 Jogadores processados: {len(jogadores)}")
    print(f"✅ Com foto: {com_foto}")
    print(f"❌ Sem foto: {sem_foto}")
    print(f"🌐 Total de pedidos HTTP: {REQUEST_COUNT}")
    print(f"   - 1 GET /teams/37/squad")
    print(f"   - {len(players)} HEAD /img/player/{{id}}/")
    print(f"\n💾 Ficheiro guardado em: {OUTPUT_FILE.absolute()}")

if __name__ == "__main__":
    main()