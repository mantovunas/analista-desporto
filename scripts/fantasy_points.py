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

# Configuração de ligas: ID Bzzoiro + max jornadas + data típica de início
LEAGUE_CONFIG = {
    "Premier League":      {"id": 39,  "max_matchday": 38, "season_start_month": 8, "season_start_day": 10},
    "La Liga":             {"id": 140, "max_matchday": 38, "season_start_month": 8, "season_start_day": 10},
    "Serie A":             {"id": 135, "max_matchday": 38, "season_start_month": 8, "season_start_day": 15},
    "Bundesliga":          {"id": 78,  "max_matchday": 34, "season_start_month": 8, "season_start_day": 15},
    "Ligue 1":             {"id": 61,  "max_matchday": 34, "season_start_month": 8, "season_start_day": 10},
    "Liga Portugal":       {"id": 94,  "max_matchday": 34, "season_start_month": 8, "season_start_day": 10},
    "Eredivisie":          {"id": 88,  "max_matchday": 34, "season_start_month": 8, "season_start_day": 10},
    "Championship":        {"id": 40,  "max_matchday": 46, "season_start_month": 8, "season_start_day": 10},
    "Champions League":    {"id": 2,   "max_matchday": 6,  "season_start_month": 9, "season_start_day": 15},  # Fase grupos
}

# IDs das ligas no Bzzoiro (para compatibilidade)
LEAGUE_IDS = {name: cfg["id"] for name, cfg in LEAGUE_CONFIG.items()}


def get_current_matchday_for_league(league_name: str) -> int:
    """Calcula jornada atual para uma liga específica."""
    from datetime import datetime, date

    if league_name not in LEAGUE_CONFIG:
        logger.warning(f"Liga desconhecida: {league_name}, usando Premier League como default")
        league_name = "Premier League"

    config = LEAGUE_CONFIG[league_name]
    today = datetime.now().date()
    year = today.year

    # Se estamos antes de julho, a época ainda é a anterior
    if today.month < 7:
        season_start_year = year - 1
    else:
        season_start_year = year

    # Data de início da época para esta liga
    season_start = date(season_start_year, config["season_start_month"], config["season_start_day"])

    # Se ainda não começou a época, retorna 1
    if today < season_start:
        return 1

    # Calcula dias decorridos
    days_elapsed = (today - season_start).days

    # Estima jornada (aprox. 1 jornada por semana = 7 dias)
    estimated_matchday = (days_elapsed // 7) + 1

    # Limita ao máximo da liga
    max_matchday = config["max_matchday"]
    estimated_matchday = min(estimated_matchday, max_matchday)

    return max(1, estimated_matchday)


def get_current_matchday():
    """Retorna jornada atual para Premier League (default)."""
    return get_current_matchday_for_league("Premier League")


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
    """Calcula a jornada atual estimada baseada na data e calendário típico das ligas europeias.

    A maioria das ligas europeias começa em meados de agosto e tem 38 jornadas (exceto Bundesliga 34).
    Estima jornada atual baseada em semanas decorridas desde início da época.
    """
    from datetime import datetime, date

    today = datetime.now().date()
    year = today.year

    # Se estamos antes de julho, a época ainda é a anterior
    if today.month < 7:
        season_start_year = year - 1
    else:
        season_start_year = year

    # Data típica de início da época (segunda semana de agosto)
    season_start = date(season_start_year, 8, 10)

    # Se ainda não começou a época, retorna 1
    if today < season_start:
        return 1

    # Calcula dias decorridos desde início da época
    days_elapsed = (today - season_start).days

    # Estima jornada (aprox. 1 jornada por semana = 7 dias)
    # Adiciona 1 porque jornada 1 é na semana 0
    estimated_matchday = (days_elapsed // 7) + 1

    # Limites por liga (máximo de jornadas)
    # Premier League, La Liga, Serie A, Ligue 1, Liga Portugal, Eredivisie: 38
    # Bundesliga: 34
    # Championship: 46
    # Champions League: fase de grupos 6, depois knockout

    # Para Premier League (default): max 38
    max_matchday = 38

    # Limita ao máximo
    estimated_matchday = min(estimated_matchday, max_matchday)

    # Não pode ser menor que 1
    return max(1, estimated_matchday)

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

    # Busca TODAS as equipas fantasy (todas as jornadas)
    # Vamos agrupar por liga para calcular jornada correta por liga
    all_teams = get_all_fantasy_teams(supabase)
    log(f"🏆 {len(all_teams)} equipas fantasy encontradas no total")

    if not all_teams:
        log("ℹ️ Nenhuma equipa para processar")
        return

    # Agrupa equipas por liga
    teams_by_league = {}
    for team in all_teams:
        league = team.get("liga", "Premier League")
        if league not in teams_by_league:
            teams_by_league[league] = []
        teams_by_league[league].append(team)

    updated_count = 0

    # Processa cada liga separadamente
    for league, teams in teams_by_league.items():
        matchday = get_current_matchday_for_league(league)
        log(f"📅 Liga: {league} | Jornada estimada: {matchday} | {len(teams)} equipas")

        # Filtra equipas desta liga que estão na jornada correta
        league_teams = [t for t in teams if t.get("jornada") == matchday]

        if not league_teams:
            log(f"  ℹ️ Nenhuma equipa para jornada {matchday} nesta liga")
            continue

        # Processa cada equipa desta liga
        for team in league_teams:
            user_id = team["utilizador"]
            jogadores = team.get("jogadores", [])
            captain_id = team.get("capitao")

            log(f"⚽ Processando equipa user={user_id} jornada={matchday} ({len(jogadores)} jogadores)")

            total_points = 0
            player_points = {}

            for p in jogadores:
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
                "utilizador": team["utilizador"],
                "jornada": matchday,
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
                    log(f"  ⚠️ Falha a guardar pontos para user={team['utilizador']}")
            except Exception as e:
                log(f"  ❌ Erro a guardar pontos: {e}")

    log(f"\n✅ Concluído: {updated_count} equipas atualizadas")
    log(f"📊 Total pedidos Bzzoiro: {REQUEST_COUNT}")


def get_all_fantasy_teams(supabase: Client):
    """Busca todas as equipas fantasy (todas as jornadas)."""
    resp = supabase.table("equipas_fantasy").select("*").execute()
    return resp.data or []


if __name__ == "__main__":
    main()