#!/usr/bin/env python3
# ============================================
# fantasy_points.py - Calcula pontos Fantasy pós-jornada
# Corre no GitHub Actions (service role), escreve em Supabase
# ============================================

import os
import sys
import json
import time
import requests
from datetime import datetime, timedelta
from supabase import create_client, Client

# Configuração
BASE_URL = "https://sports.bzzoiro.com/api/v2"
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://zpxnygxrunamgubnmhwi.supabase.co")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
BZZOIRO_TOKEN = os.getenv("BZZOIRO_TOKEN")

# Limites
MAX_REQUESTS_PER_SECOND = 5
MIN_SLEEP = 1.0 / MAX_REQUESTS_PER_SECOND
REQUEST_COUNT = 0

# Mapeamento posição Bzzoiro -> Fantasy
POS_MAP = {"G": "GR", "D": "DEF", "M": "MED", "A": "AVA"}

# Pontuação Fantasy
FANTASY_POINTS = {
    "appearance_1_59": 1,
    "appearance_60_plus": 2,
    "goal_GR": 6, "goal_DEF": 6, "goal_MED": 5, "goal_AVA": 4,
    "assist": 3,
    "clean_sheet_GR": 4, "clean_sheet_DEF": 4, "clean_sheet_MED": 1,
    "saves_3": 1,
    "yellow_card": -1,
    "red_card": -3,
    "own_goal": -2,
    "penalty_missed": -2,
    "captain_multiplier": 2
}

# IDs das ligas no Bzzoiro
LEAGUE_IDS = {
    "Premier League": 39,
    "La Liga": 140,
    "Serie A": 135,
    "Bundesliga": 78,
    "Ligue 1": 61,
    "Liga Portugal": 94,
    "Eredivisie": 88,
    "Championship": 40,
    "Champions League": 2
}

def log(msg):
    print(f"[{datetime.now().isoformat()}] {msg}", flush=True)

def make_request(method, url, headers, timeout=15):
    global REQUEST_COUNT
    REQUEST_COUNT += 1
    time.sleep(MIN_SLEEP)
    if method == "GET":
        resp = requests.get(url, headers=headers, timeout=timeout)
    elif method == "HEAD":
        resp = requests.head(url, headers=headers, timeout=timeout)
    else:
        raise ValueError(f"Método não suportado: {method}")

    if resp.status_code == 429:
        retry_after = int(resp.headers.get("Retry-After", 60))
        log(f"⚠️ Rate limit 429. A aguardar {retry_after}s...")
        time.sleep(retry_after)
        if method == "GET":
            resp = requests.get(url, headers=headers, timeout=timeout)
        elif method == "HEAD":
            resp = requests.head(url, headers=headers, timeout=timeout)
    return resp

def get_current_matchday():
    """Estima a jornada atual baseada na data (aproximação)."""
    # TODO: implementar lógica real baseada no calendário da liga
    # Por agora retorna 1 como placeholder
    return 1

def get_fantasy_teams(supabase: Client, matchday: int):
    """Busca todas as equipas fantasy para uma jornada."""
    resp = supabase.table("equipas_fantasy").select("*").eq("jornada", matchday).execute()
    return resp.data or []

def get_player_stats(player_id: int, matchday: int):
    """Busca estatísticas do jogador para uma jornada via Bzzoiro."""
    headers = {"Authorization": f"Token {BZZOIRO_TOKEN}"}
    url = f"{BASE_URL}/players/{player_id}/stats/"
    resp = make_request("GET", url, headers)
    if not resp or resp.status_code != 200:
        return []
    data = resp.json()
    return data.get("results", [])

def calculate_matchday_points(stat, position):
    """Calcula pontos fantasy para um jogador numa jornada."""
    if not stat or not stat.get("minutes_played") or stat["minutes_played"] == 0:
        return 0

    pts = 0
    pos = POS_MAP.get(position, "MED")
    mins = stat["minutes_played"]

    # Aparição
    if mins >= 60:
        pts += FANTASY_POINTS["appearance_60_plus"]
    elif mins > 0:
        pts += FANTASY_POINTS["appearance_1_59"]

    # Golos
    goals = stat.get("goals", 0)
    if goals > 0:
        goal_key = f"goal_{pos}"
        pts += goals * FANTASY_POINTS.get(goal_key, 0)

    # Assistências
    assists = stat.get("goal_assist", 0)
    pts += assists * FANTASY_POINTS["assist"]

    # Clean sheet (só se jogou 60+ min)
    if mins >= 60 and stat.get("goals_conceded", 0) == 0:
        if pos in ("GR", "DEF"):
            pts += FANTASY_POINTS["clean_sheet_GR"]
        elif pos == "MED":
            pts += FANTASY_POINTS["clean_sheet_MED"]

    # Defesas (3 defesas = 1pt para GR)
    if pos == "GR":
        saves = stat.get("saves", 0)
        pts += (saves // 3) * FANTASY_POINTS["saves_3"]

    # Cartões
    pts += stat.get("yellow_card", 0) * FANTASY_POINTS["yellow_card"]
    pts += stat.get("red_card", 0) * FANTASY_POINTS["red_card"]

    # Auto-golo
    pts += stat.get("own_goal", 0) * FANTASY_POINTS["own_goal"]

    # Penálti falhado
    pts += stat.get("penalty_missed", 0) * FANTASY_POINTS["penalty_missed"]

    return pts

def main():
    # Validação de variáveis
    if not SUPABASE_SERVICE_KEY:
        log("❌ SUPABASE_SERVICE_ROLE_KEY não definido")
        sys.exit(1)
    if not BZZOIRO_TOKEN:
        log("❌ BZZOIRO_TOKEN não definido")
        sys.exit(1)

    # Cliente Supabase com service role (pode escrever em tudo)
    supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)

    # Jornada atual
    matchday = get_current_matchday()
    log(f"📅 Jornada a processar: {matchday}")

    # Busca equipas fantasy
    teams = get_fantasy_teams(supabase, matchday)
    log(f"🏆 {len(teams)} equipas fantasy encontradas para jornada {matchday}")

    if not teams:
        log("ℹ️ Nenhuma equipa para processar")
        return

    # Processa cada equipa
    updated_count = 0
    for team in teams:
        user_id = team["utilizador"]
        jornada = team["jornada"]
        players = team["jogadores"]  # lista de dicts com id, name, position, etc.
        captain_id = team.get("capitao")

        log(f"⚽ Processando equipa user={user_id} jornada={jornada} ({len(players)} jogadores)")

        total_points = 0
        player_points = {}

        for p in players:
            player_id = p["id"]
            position = p.get("position", "M")  # D, M, A, G
            is_captain = (captain_id == p["id"])

            stats = get_player_stats(player_id, matchday)
            if not stats:
                log(f"  ⚠️ Sem stats para jogador {p.get('name', player_id)}")
                continue

            # Procura stat relevante para esta jornada (simplificado: primeira stat com minutos > 0)
            match_stat = None
            for s in stats:
                if s.get("minutes_played", 0) > 0:
                    match_stat = s
                    break

            if not match_stat:
                continue

            pts = calculate_matchday_points(match_stat, position)

            if is_captain:
                pts *= FANTASY_POINTS["captain_multiplier"]

            player_points[player_id] = {
                "player_id": player_id,
                "player_name": p.get("name", ""),
                "position": POS_MAP.get(position, "MED"),
                "is_captain": is_captain,
                "points": pts,
                "minutes": match_stat.get("minutes_played", 0),
                "goals": match_stat.get("goals", 0),
                "assists": match_stat.get("goal_assist", 0),
                "yellow_cards": match_stat.get("yellow_card", 0),
                "red_cards": match_stat.get("red_card", 0),
                "clean_sheet": match_stat.get("minutes_played", 0) >= 60 and match_stat.get("goals_conceded", 0) == 0
            }
            total_points += pts

        # Upsert na tabela pontos_jornada
        pontos_data = {
            "utilizador": user_id,
            "jornada": jornada,
            "pontos": round(total_points, 1),
            "detalhe": player_points,
            "calculado_em": datetime.utcnow().isoformat()
        }

        try:
            resp = supabase.table("pontos_jornada").upsert(pontos_data, on_conflict="utilizador,jornada").execute()
            if resp.data:
                log(f"  ✅ Pontos guardados: {total_points:.1f}")
                updated_count += 1
            else:
                log(f"  ⚠️ Falha a guardar pontos para user={user_id}")
        except Exception as e:
            log(f"  ❌ Erro a guardar pontos: {e}")

    log(f"\n✅ Concluído: {updated_count}/{len(teams)} equipas atualizadas")
    log(f"📊 Total pedidos Bzzoiro: {REQUEST_COUNT}")

if __name__ == "__main__":
    main()