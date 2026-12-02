#!/usr/bin/env python3
# ============================================
# jogadores.py — Recolha automática de plantéis de todas as equipas
# Fase 2: GitHub Actions (cron diário + manual), max 5.000 pedidos/dia
# ============================================

import os
import sys
import json
import time
import requests
from datetime import datetime, timedelta
from pathlib import Path

# Configuração
BASE_URL = "https://sports.bzzoiro.com/api/v2"
PHOTO_BASE = "https://sports.bzzoiro.com/img/player"
DATA_DIR = Path("jogadores")
OUTPUT_FILE = DATA_DIR / "jogadores.json"
PROGRESS_FILE = DATA_DIR / "progresso.json"
RESUMO_FILE = DATA_DIR / "resumo.json"
CREDITOS_FILE = DATA_DIR / "CREDITOS.md"

# Limites
MAX_REQUESTS_PER_DAY = 5000
MAX_REQUESTS_PER_SECOND = 5
MIN_SLEEP_BETWEEN_REQUESTS = 1.0 / MAX_REQUESTS_PER_SECOND  # 0.2s

# Estado global
REQUEST_COUNT = 0
REQUEST_COUNT_TODAY = 0
LAST_RESET_DATE = None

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
    usage_file = DATA_DIR / "usage.json"
    today = datetime.now().date().isoformat()

    if usage_file.exists():
        try:
            with open(usage_file) as f:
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
    usage_file = DATA_DIR / "usage.json"
    with open(usage_file, "w") as f:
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
    """Faz request com rate limiting e contador"""
    global REQUEST_COUNT, REQUEST_COUNT_TODAY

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

    # Pausa para respeitar rate limit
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

def load_progress():
    """Carrega progresso da recolha"""
    if PROGRESS_FILE.exists():
        try:
            with open(PROGRESS_FILE) as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "ultima_liga_id": None,
        "ultima_equipa_index": 0,
        "jogadores_processados": 0,
        "updated_at": None
    }

def save_progress(progress):
    """Guarda progresso"""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    progress["updated_at"] = datetime.now().isoformat()
    with open(PROGRESS_FILE, "w") as f:
        json.dump(progress, f, ensure_ascii=False, indent=2)

def load_jogadores():
    """Carrega ficheiro de jogadores existente"""
    if OUTPUT_FILE.exists():
        try:
            with open(OUTPUT_FILE) as f:
                return json.load(f)
        except Exception:
            pass
    return []

def save_jogadores(jogadores):
    """Guarda ficheiro de jogadores"""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(jogadores, f, ensure_ascii=False, indent=2)

def load_resumo():
    """Carrega resumo"""
    if RESUMO_FILE.exists():
        try:
            with open(RESUMO_FILE) as f:
                return json.load(f)
        except Exception:
            pass
    return {"total_pedidos": 0, "total_jogadores": 0, "ligas_processadas": 0, "erros": []}

def save_resumo(resumo):
    """Guarda resumo"""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    resumo["updated_at"] = datetime.now().isoformat()
    with open(RESUMO_FILE, "w", encoding="utf-8") as f:
        json.dump(resumo, f, ensure_ascii=False, indent=2)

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

def process_team(token, team, league_name, country, existing_jogadores_map):
    """Processa uma equipa: busca plantel, verifica fotos, actualiza dados"""
    team_id = team.get("id")
    team_name = team.get("name")

    print(f"  ⚽ {team_name} (ID: {team_id})...")

    players = get_squad(token, team_id)
    if not players:
        print(f"    ⚠️ Sem plantel ou erro")
        return 0, 0

    count_new = 0
    count_updated = 0

    for p in players:
        player_id = p.get("id")
        nome = p.get("name")
        posicao = p.get("position")  # D, M, A, G

        # Verifica foto
        tem_foto = False
        try:
            resp = make_request("HEAD", f"{PHOTO_BASE}/{player_id}/", headers={}, timeout=5)
            if resp:
                tem_foto = (resp.status_code == 200)
        except Exception:
            pass

        # Chave única
        key = str(player_id)

        if key in existing_jogadores_map:
            # Actualiza
            existing_jogadores_map[key].update({
                "nome": nome,
                "posicao": posicao,
                "equipa": team_name,
                "competicao": league_name,
                "pais": country,
                "tem_foto": tem_foto,
                "data_verificacao": datetime.now().isoformat()
            })
            count_updated += 1
        else:
            # Novo
            existing_jogadores_map[key] = {
                "id_bzzoiro": player_id,
                "nome": nome,
                "posicao": posicao,
                "equipa": team_name,
                "competicao": league_name,
                "pais": country,
                "tem_foto": tem_foto,
                "data_verificacao": datetime.now().isoformat()
            }
            count_new += 1

    return count_new, count_updated

def main():
    token = load_token()
    if not token:
        print("❌ BZZOIRO_TOKEN não encontrado")
        sys.exit(1)

    print("🚀 Iniciando recolha de plantéis")
    print(f"📅 {datetime.now().isoformat()}")

    # Carregar estado
    progress = load_progress()
    jogadores = load_jogadores()
    resumo = load_resumo()

    # Mapa para lookup rápido
    jogadores_map = {str(j["id_bzzoiro"]): j for j in jogadores}

    # Obter ligas
    leagues = get_leagues(token)
    if not leagues:
        print("❌ Falha ao obter ligas")
        sys.exit(1)

    # Filtrar ligas europeias principais (ordem do VISAO_FOTOS_FANTASY.md)
    priority_leagues = [
        "Premier League", "Liga Portugal", "La Liga", "Serie A",
        "Bundesliga", "Ligue 1", "Eredivisie"
    ]

    target_leagues = []
    for pl in priority_leagues:
        for l in leagues:
            if l.get("name") == pl and l.get("current_season"):
                target_leagues.append(l)
                break

    print(f"🎯 Ligas alvo: {len(target_leagues)}")
    for l in target_leagues:
        print(f"   - {l['name']} ({l['country']}) - season: {l['current_season']['id']}")

    total_new = 0
    total_updated = 0
    ligas_processadas = 0
    erros = []

    for league in target_leagues:
        league_id = league.get("id")
        league_name = league.get("name")
        country = league.get("country")

        # Verifica se já processou esta liga
        if progress["ultima_liga_id"] and league_id <= progress["ultima_liga_id"]:
            if league_id == progress["ultima_liga_id"]:
                print(f"\n⏭️  Retomando liga: {league_name} (índice equipa: {progress['ultima_equipa_index']})")
            else:
                print(f"\n⏭️  Liga já processada: {league_name}")
                continue

        print(f"\n🏆 Liga: {league_name} ({country})")

        teams = get_teams_for_league(token, league_id)
        if not teams:
            print(f"  ⚠️ Sem equipas encontradas")
            erros.append(f"{league_name}: sem equipas")
            continue

        print(f"  🏟️  {len(teams)} equipas")

        start_index = progress["ultima_equipa_index"] if league_id == progress["ultima_liga_id"] else 0
        progress["ultima_liga_id"] = league_id

        for i, team in enumerate(teams[start_index:], start=start_index):
            if not check_rate_limit():
                print(f"\n⏹️ Limite diário atingido. Progresso guardado.")
                save_progress(progress)
                save_jogadores(list(jogadores_map.values()))
                save_resumo(resumo)
                return

            progress["ultima_equipa_index"] = i

            try:
                new_count, updated_count = process_team(
                    token, team, league_name, country, jogadores_map
                )
                total_new += new_count
                total_updated += updated_count

                if new_count > 0 or updated_count > 0:
                    print(f"    ✅ {team['name']}: {new_count} novos, {updated_count} actualizados")

            except Exception as e:
                print(f"    ❌ Erro em {team['name']}: {e}")
                erros.append(f"{league_name}/{team['name']}: {e}")

        ligas_processadas += 1
        progress["ultima_equipa_index"] = 0
        save_progress(progress)
        save_jogadores(list(jogadores_map.values()))

        # Actualiza resumo
        resumo["total_pedidos"] = REQUEST_COUNT_TODAY
        resumo["total_jogadores"] = len(jogadores_map)
        resumo["ligas_processadas"] = ligas_processadas
        resumo["erros"] = erros
        save_resumo(resumo)

    # Finalização
    print("\n" + "="*50)
    print("✅ RECOLHA CONCLUÍDA")
    print("="*50)
    print(f"📊 Total jogadores: {len(jogadores_map)}")
    print(f"➕ Novos: {total_new}")
    print(f"🔄 Actualizados: {total_updated}")
    print(f"🏆 Ligas processadas: {ligas_processadas}")
    print(f"🌐 Pedidos hoje: {REQUEST_COUNT_TODAY}")
    print(f"❌ Erros: {len(erros)}")

    # Limpa progresso se completou tudo
    if ligas_processadas == len(target_leagues):
        progress = {"ultima_liga_id": None, "ultima_equipa_index": 0, "jogadores_processados": len(jogadores_map), "updated_at": datetime.now().isoformat()}
        save_progress(progress)
        print("🔄 Progresso reiniciado para próxima execução (ciclo completo)")

    save_jogadores(list(jogadores_map.values()))
    save_resumo(resumo)
    save_usage()

if __name__ == "__main__":
    main()