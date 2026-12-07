#!/usr/bin/env python3
# ============================================
# jogadores.py — Recolha automática de plantéis (7 Ligas Principais MVP)
# GitHub Actions (cron diário), max 5.000 pedidos/dia
# Escreve JSON estáticos em jogadores/ para o site ler sem chave
# ============================================

import os
import sys
import json
import time
import requests
from datetime import datetime
from pathlib import Path

# Configuração
BASE_URL = "https://sports.bzzoiro.com/api/v2"
PHOTO_BASE = "https://sports.bzzoiro.com/img/player"
DATA_DIR = Path("jogadores")

# Ficheiros de saída (JSON estáticos para o site)
LIGAS_FILE = DATA_DIR / "ligas.json"
EQUIPAS_FILE = DATA_DIR / "equipas.json"
JOGADORES_FILE = DATA_DIR / "jogadores.json"
ATUALIZADO_FILE = DATA_DIR / "atualizado.json"
USAGE_FILE = DATA_DIR / "usage.json"

# Limites
MAX_REQUESTS_PER_DAY = 5000
MAX_REQUESTS_PER_SECOND = 5
MIN_SLEEP_BETWEEN_REQUESTS = 1.0 / MAX_REQUESTS_PER_SECOND  # 0.2s

# Estado global
REQUEST_COUNT = 0
REQUEST_COUNT_TODAY = 0
LAST_RESET_DATE = None
RATELIMIT_HEADERS = {}  # guarda últimos headers de rate limit

# Todas as ligas disponíveis na API Bzzoiro com época atual
# (nome exato na API -> config fantasy)
TARGET_LEAGUES = {
    # Tier 1 - Top 5 (não estão todas na API)
    "Premier League":       {"short": "PL",  "fantasy_id": 39},
    "Ligue 1":              {"short": "FL",  "fantasy_id": 61},

    # Tier 2 - Outras ligas principais disponíveis
    "Championship":         {"short": "CH",  "fantasy_id": 40},
    "League One":           {"short": "L1",  "fantasy_id": 41},
    "League Two":           {"short": "L2",  "fantasy_id": 42},
    "Austrian Bundesliga":  {"short": "AB",  "fantasy_id": 79},
    "Brasileirão Serie A":  {"short": "BR",  "fantasy_id": 71},
    "Danish Superliga":     {"short": "DK",  "fantasy_id": 55},
    "Liga Profesional de Fútbol": {"short": "AR",  "fantasy_id": 128},
    "LigaPro":              {"short": "EC",  "fantasy_id": 59},
    "Pro League":           {"short": "BE",  "fantasy_id": 37},
    "Czech First League":   {"short": "CZ",  "fantasy_id": 33},
    "Veikkausliiga":        {"short": "FI",  "fantasy_id": 57},
    "Chinese Super League": {"short": "CN",  "fantasy_id": 87},
    "Liga de Primera":      {"short": "CL",  "fantasy_id": 82},
    "A-League Men":         {"short": "AU",  "fantasy_id": 83},

    # Tier 3 - Ligas que podem ser adicionadas futuramente se entrarem na API
    # "La Liga":              {"short": "LL",  "fantasy_id": 140},
    # "Serie A":              {"short": "SA",  "fantasy_id": 135},
    # "Bundesliga":           {"short": "BL",  "fantasy_id": 78},
    # "Liga Portugal":        {"short": "LP",  "fantasy_id": 94},
    # "Eredivisie":           {"short": "ED",  "fantasy_id": 88},
}

def load_token():
    """Carrega token do .env (local) ou variável de ambiente (GitHub Actions)"""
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

def load_usage():
    """Carrega contador de uso diário"""
    global REQUEST_COUNT_TODAY, LAST_RESET_DATE
    today = datetime.now().date().isoformat()

    if USAGE_FILE.exists():
        try:
            with open(USAGE_FILE) as f:
                data = json.load(f)
            if data.get("date") == today:
                REQUEST_COUNT_TODAY = data.get("count", 0)
                LAST_RESET_DATE = today
                return
        except Exception:
            pass

    REQUEST_COUNT_TODAY = 0
    LAST_RESET_DATE = today

def save_usage():
    """Guarda contador de uso diário"""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with open(USAGE_FILE, "w") as f:
        json.dump({
            "date": LAST_RESET_DATE or datetime.now().date().isoformat(),
            "count": REQUEST_COUNT_TODAY
        }, f)

def check_rate_limit():
    """Verifica se ainda podemos fazer pedidos hoje"""
    load_usage()
    if REQUEST_COUNT_TODAY >= MAX_REQUESTS_PER_DAY:
        print(f"⚠️ Limite diário atingido ({MAX_REQUESTS_PER_DAY} pedidos). A aguardar até amanhã...")
        return False
    return True

def make_request(method, url, headers, timeout=15):
    """Faz request com rate limiting, contador e guarda headers de rate limit"""
    global REQUEST_COUNT, REQUEST_COUNT_TODAY, RATELIMIT_HEADERS

    if not check_rate_limit():
        return None

    REQUEST_COUNT += 1
    REQUEST_COUNT_TODAY += 1

    if method == "GET":
        resp = requests.get(url, headers=headers, timeout=timeout)
    elif method == "HEAD":
        resp = requests.head(url, headers=headers, timeout=timeout)
    else:
        raise ValueError(f"Método não suportado: {method}")

    # Guarda headers de rate limit para relatório final
    for h in ("ratelimit-limit", "ratelimit-remaining", "ratelimit-reset", "retry-after", "x-ratelimit-limit", "x-ratelimit-remaining"):
        if h in resp.headers:
            RATELIMIT_HEADERS[h] = resp.headers[h]

    # Pausa para respeitar rate limit (10 pedidos/s = 0.1s, mas usamos 5/s = 0.2s por segurança)
    time.sleep(MIN_SLEEP_BETWEEN_REQUESTS)

    # Trata 429 Too Many Requests
    if resp.status_code == 429:
        retry_after = int(resp.headers.get("Retry-After", 60))
        print(f"⚠️ Rate limit 429. A aguardar {retry_after}s...")
        time.sleep(retry_after)
        # Tenta novamente
        if method == "GET":
            resp = requests.get(url, headers=headers, timeout=timeout)
        elif method == "HEAD":
            resp = requests.head(url, headers=headers, timeout=timeout)

    return resp

def atomic_write(path: Path, data):
    """Escrita atómica: ficheiro temporário + renomear"""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    tmp.replace(path)  # atómico no mesmo filesystem

def load_token():
    """Carrega token do .env (local) ou variável de ambiente (GitHub Actions)"""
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

def get_leagues(token):
    """Obtém todas as ligas disponíveis"""
    headers = {"Authorization": f"Token {token}"}
    resp = make_request("GET", f"{BASE_URL}/leagues/", headers)
    if not resp or resp.status_code != 200:
        return []
    data = resp.json()
    return data.get("results", [])

def get_teams_for_league(token, league_id):
    """Obtém equipas de uma liga"""
    headers = {"Authorization": f"Token {token}"}
    resp = make_request("GET", f"{BASE_URL}/teams/?league_id={league_id}", headers)
    if not resp or resp.status_code != 200:
        return []
    data = resp.json()
    return data.get("results", [])

def get_squad(token, team_id):
    """Obtém plantel de uma equipa"""
    headers = {"Authorization": f"Token {token}"}
    resp = make_request("GET", f"{BASE_URL}/teams/{team_id}/squad", headers)
    if not resp or resp.status_code != 200:
        return []
    data = resp.json()
    return data.get("players", [])

def check_photo(player_id):
    """Verifica se jogador tem foto (HEAD request)"""
    url = f"{PHOTO_BASE}/{player_id}/"
    try:
        resp = make_request("HEAD", url, headers={}, timeout=5)
        if resp:
            return resp.status_code == 200
    except Exception as e:
        print(f"  ⚠️ Erro a verificar foto do jogador {player_id}: {e}")
    return False

def process_league(token, league_data, all_leagues):
    """Processa uma liga: obtém equipas, plantéis, fotos"""
    league_name = league_data["name"]
    league_id = league_data["id"]
    country = league_data.get("country", "")
    season_id = league_data.get("current_season", {}).get("id")
    target_cfg = TARGET_LEAGUES[league_name]

    print(f"\n🏟️  A obter equipas da {league_name} ({country})...")
    teams = get_teams_for_league(token, league_id)
    if not teams:
        print(f"  ⚠️ Sem equipas encontradas para {league_name}")
        return None, None, None, 0, 0

    print(f"  ✅ {len(teams)} equipas")

    # Estrutura de ligas
    ligas_data = [{
        "id_bzzoiro": league_id,
        "nome": league_name,
        "pais": country,
        "epoca_atual": season_id,
        "fantasy_id": target_cfg["fantasy_id"],
        "fantasy_short": target_cfg["short"]
    }]

    # Estrutura de equipas
    equipas_data = []
    for t in teams:
        equipas_data.append({
            "id_bzzoiro": t.get("id"),
            "nome": t.get("name"),
            "nome_normalizado": t.get("name", "").lower().strip(),
            "liga_id": league_id,
            "short_name": t.get("short_name", "")
        })

    # Processar plantéis
    jogadores_data = []
    total_players = 0
    total_photos = 0

    print(f"⚽ A processar {len(teams)} equipas da {league_name}...")
    for i, team in enumerate(teams, 1):
        if not check_rate_limit():
            print(f"\n⏹️ Limite diário atingido ({MAX_REQUESTS_PER_DAY}). A parar.")
            return ligas_data, equipas_data, jogadores_data, total_players, total_photos

        team_id = team.get("id")
        team_name = team.get("name")
        print(f"  [{i}/{len(teams)}] {team_name}...")

        players = get_squad(token, team_id)
        if not players:
            print(f"    ⚠️ Sem plantel")
            continue

        for p in players:
            player_id = p.get("id")
            nome = p.get("name")
            posicao = p.get("position")  # D, M, A, G
            jersey = p.get("jersey_number")
            nationality = p.get("nationality")
            rating = p.get("rating")
            market_value = p.get("market_value_eur")

            # Mapear posição Bzzoiro -> Fantasy
            pos_map = {"G": "GR", "D": "DEF", "M": "MED", "A": "AVA"}
            pos_fantasy = pos_map.get(posicao, "MED")

            # Verifica foto
            tem_foto = check_photo(player_id)
            if tem_foto:
                total_photos += 1

            jogadores_data.append({
                "id_bzzoiro": player_id,
                "nome": nome,
                "posicao": pos_fantasy,
                "posicao_bz": posicao,
                "equipa": team_name,
                "equipa_id": team_id,
                "liga_id": league_id,
                "camisola": jersey,
                "idade": None,  # Bzzoiro não devolve idade directamente
                "nacionalidade": nationality,
                "rating": rating,
                "valor_mercado": market_value,
                "tem_foto": tem_foto,
                "data_verificacao": datetime.now().isoformat()
            })
            total_players += 1

        if total_players % 50 == 0:
            print(f"    → {total_players} jogadores até agora ({league_name})")

    return ligas_data, equipas_data, jogadores_data, total_players, total_photos

def main():
    token = load_token()
    if not token:
        print("❌ BZZOIRO_TOKEN não encontrado")
        sys.exit(1)

    print("🚀 Iniciando recolha de plantéis (7 Ligas Principais MVP)")
    print(f"📅 {datetime.now().isoformat()}")
    print(f"🎯 Ligas alvo: {', '.join(TARGET_LEAGUES.keys())}")

    # Obter todas as ligas disponíveis
    all_leagues = get_leagues(token)
    if not all_leagues:
        print("❌ Falha ao obter ligas")
        sys.exit(1)

    # Filtrar apenas as 7 ligas alvo
    target_leagues_data = []
    for l in all_leagues:
        if l.get("name") in TARGET_LEAGUES and l.get("current_season"):
            target_leagues_data.append(l)

    if not target_leagues_data:
        print("❌ Nenhuma das 7 ligas alvo encontrada ou sem época atual")
        sys.exit(1)

    print(f"✅ Encontradas {len(target_leagues_data)} das 7 ligas:")
    for l in target_leagues_data:
        print(f"   - {l['name']} ({l.get('country')}) - season: {l.get('current_season', {}).get('id')}")

    # Processar cada liga
    all_ligas = []
    all_equipas = []
    all_jogadores = []
    total_players_all = 0
    total_photos_all = 0
    total_teams_all = 0

    for league_data in target_leagues_data:
        ligas, equipas, jogadores, players_count, photos_count = process_league(
            token, league_data, all_leagues
        )

        if ligas:
            all_ligas.extend(ligas)
            all_equipas.extend(equipas)
            all_jogadores.extend(jogadores)
            total_players_all += players_count
            total_photos_all += photos_count
            total_teams_all += len(equipas)

        # Pequena pausa entre ligas
        time.sleep(1)

    if total_players_all == 0:
        print("❌ Nenhum jogador recolhido")
        sys.exit(1)

    # 5. Escrever ficheiros JSON (escrita atómica)
    print(f"\n💾 A escrever {len(all_jogadores)} jogadores em JSON...")

    atomic_write(LIGAS_FILE, all_ligas)
    print(f"  ✅ {LIGAS_FILE}")

    atomic_write(EQUIPAS_FILE, all_equipas)
    print(f"  ✅ {EQUIPAS_FILE}")

    atomic_write(JOGADORES_FILE, all_jogadores)
    print(f"  ✅ {JOGADORES_FILE}")

    # 6. Ficheiro de atualização
    ligas_nomes = [l["nome"] for l in all_ligas]
    atualizado_data = {
        "data_hora": datetime.now().isoformat(),
        "total_pedidos": REQUEST_COUNT_TODAY,
        "total_jogadores": total_players_all,
        "total_equipas": total_teams_all,
        "total_fotos": total_photos_all,
        "ligas": ligas_nomes,
        "ratelimit_headers": RATELIMIT_HEADERS
    }
    atomic_write(ATUALIZADO_FILE, atualizado_data)
    print(f"  ✅ {ATUALIZADO_FILE}")

    # 7. Guardar usage
    save_usage()

    # Relatório final
    print("\n" + "="*50)
    print("✅ RECOLHA CONCLUÍDA (7 Ligas Principais)")
    print("="*50)
    for l in all_ligas:
        print(f"🏆 {l['nome']} ({l['pais']}) - fantasy_id: {l['fantasy_id']}, short: {l['fantasy_short']}")
    print(f"🏟️  Total Equipas: {total_teams_all}")
    print(f"⚽ Total Jogadores: {total_players_all}")
    print(f"📸 Total Fotos: {total_photos_all}")
    print(f"🌐 Pedidos hoje: {REQUEST_COUNT_TODAY}")
    if RATELIMIT_HEADERS:
        print(f"📋 Rate limit headers: {RATELIMIT_HEADERS}")
    print(f"📁 Ficheiros criados em {DATA_DIR}/")

if __name__ == "__main__":
    main()