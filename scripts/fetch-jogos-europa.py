#!/usr/bin/env python3
"""
Fetch jogos para 5 competições europeias/portuguesas:
- UEFA Champions League
- UEFA Europa League
- UEFA Conference League
- Liga Portugal 2
- Liga 3

Fontes (por ordem de prioridade):
1. football-data.org (só Champions, grátis, 36 jogos)
2. TheSportsDB (chave pública 123, rate limit 30/min)
3. API-Football (opcional, precisa key, 100/dia)
4. ESPN (não oficial, sem limite conhecido)

Estratégia:
- Cache persistente em site/data/jogos_<comp>.json
- Fallback entre fontes
- Nunca apaga cache em falha total
- Marca desatualizado se > 6h sem dados novos
- Respeita rate limits
"""

import os
import sys
import json
import time
import requests
from datetime import datetime, date, timezone, timedelta
from typing import Dict, List, Any, Optional
from pathlib import Path

# ─── Config ──────────────────────────────────────────────────────
COMPETITIONS = {
    "champions": {
        "nome_pt": "Liga dos Campeões",
        "nome_curto": "Champions",
        "thesportsdb_id": 4480,
        "apifootball_id": 2,
        "footballdata_code": "CL",
        "espn_slug": "uefa.champions",
        "cache_file": "site/data/jogos_champions.json",
    },
    "europa": {
        "nome_pt": "Liga Europa",
        "nome_curto": "Europa League",
        "thesportsdb_id": 4481,
        "apifootball_id": 3,
        "footballdata_code": None,
        "espn_slug": "uefa.europa",
        "cache_file": "site/data/jogos_europa.json",
    },
    "conference": {
        "nome_pt": "Liga Conferência",
        "nome_curto": "Conference League",
        "thesportsdb_id": 5071,
        "apifootball_id": 848,
        "footballdata_code": None,
        "espn_slug": "uefa.europa.conf",
        "cache_file": "site/data/jogos_conference.json",
    },
    "liga2": {
        "nome_pt": "Liga Portugal 2",
        "nome_curto": "Liga Portugal 2",
        "thesportsdb_id": 4662,
        "apifootball_id": 384,
        "footballdata_code": None,
        "espn_slug": None,  # não existe
        "cache_file": "site/data/jogos_liga2.json",
    },
    "liga3": {
        "nome_pt": "Liga 3",
        "nome_curto": "Liga 3",
        "thesportsdb_id": 5216,
        "apifootball_id": 5662,
        "footballdata_code": None,
        "espn_slug": None,  # não existe
        "cache_file": "site/data/jogos_liga3.json",
    },
}

THESPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/123"
APIFOOTBALL_BASE = "https://v3.football.api-sports.io"
FOOTBALLDATA_BASE = "https://api.football-data.org/v4"
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"

AF_KEY = os.getenv("APIFOOTBALL_KEY")
FD_KEY = os.getenv("FOOTBALL_DATA_KEY")

CACHE_DIR = Path("site/data")
CACHE_DIR.mkdir(parents=True, exist_ok=True)

MAX_CACHE_AGE_HOURS = 48  # marca desatualizado se mais velho (2 dias)
REQUEST_DELAY = 0.5  # segundos entre pedidos
MAX_RETRIES = 3

# ─── Helpers ─────────────────────────────────────────────────────
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def http_get(url: str, headers: Dict = None, params: Dict = None, timeout: int = 30) -> requests.Response:
    try:
        return requests.get(url, headers=headers, params=params, timeout=timeout)
    except Exception as e:
        class MockResp:
            status_code = 0
            text = str(e)
            def json(self): return {"error": str(e)}
        return MockResp()

def safe_json(resp: requests.Response) -> Dict:
    try:
        return resp.json()
    except Exception:
        return {"raw_text": resp.text[:500]}

def load_cache(cache_file: str) -> Dict:
    """Carrega cache existente"""
    path = Path(cache_file)
    if path.exists():
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"atualizado_em": None, "competicao": "", "epoca": "", "fonte": "", "jogos": [], "desatualizado": False}

def save_cache_atomic(cache_file: str, data: Dict) -> bool:
    """Escrita atómica (temp + replace)"""
    path = Path(cache_file)
    tmp_path = path.with_suffix(".tmp")
    try:
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        tmp_path.replace(path)
        return True
    except Exception as e:
        print(f"❌ Erro a gravar cache {cache_file}: {e}", file=sys.stderr)
        if tmp_path.exists():
            tmp_path.unlink()
        return False

def is_cache_fresh(cache: Dict, max_hours: int = MAX_CACHE_AGE_HOURS) -> bool:
    """Verifica se cache tem menos de max_hours"""
    atualizado = cache.get("atualizado_em")
    if not atualizado:
        return False
    try:
        dt = datetime.fromisoformat(atualizado.replace("Z", "+00:00"))
        age = datetime.now(timezone.utc) - dt
        return age < timedelta(hours=max_hours)
    except Exception:
        return False

def current_season() -> int:
    today = date.today()
    return today.year if today.month >= 8 else today.year - 1

def season_str() -> str:
    s = current_season()
    return f"{s}-{s+1}"

# ─── Normalização de nomes ───────────────────────────────────────
TEAM_ALIASES = {
    # Portugal
    "Benfica B": "Benfica B",
    "Sporting CP B": "Sporting CP B",
    "FC Porto B": "FC Porto B",
    "Braga B": "Braga B",
    "Vitória SC B": "Vitória SC B",
    "Gil Vicente B": "Gil Vicente B",
    "Famalicão B": "Famalicão B",
    "Estoril Praia B": "Estoril Praia B",
    "Casa Pia B": "Casa Pia B",
    "Rio Ave B": "Rio Ave B",
    "Arouca B": "Arouca B",
    "Chaves B": "Chaves B",
    "Vizela B": "Vizela B",
    # Adicionar mais conforme necessário
}

def normalize_team(name: str) -> str:
    """Normaliza nome da equipa para padrão do projeto"""
    name = name.strip()
    return TEAM_ALIASES.get(name, name)

def parse_utc_date(date_str: str) -> Optional[str]:
    """Converte várias formas de data para ISO UTC"""
    if not date_str:
        return None
    # TheSportsDB: "2026-12-08" + "19:45:00" (strTime)
    # API-Football: "2026-12-08T19:45:00+00:00"
    # football-data: "2026-12-08T19:45:00Z"
    # ESPN: "2026-12-08T19:45:00Z"
    try:
        # Tenta parsing direto
        dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        pass
    return None

# ─── TheSportsDB ─────────────────────────────────────────────────
def fetch_thesportsdb(comp: Dict, season: str) -> List[Dict]:
    """Busca jogos via TheSportsDB (eventsseason + eventsround fallback) - época completa"""
    league_id = comp["thesportsdb_id"]
    all_games = []

    # 1. eventsseason - dá a época toda (limitado a ~15 no free)
    url = f"{THESPORTSDB_BASE}/eventsseason.php"
    params = {"id": league_id, "s": season}
    resp = http_get(url, params=params)
    time.sleep(REQUEST_DELAY)

    if resp.status_code == 200:
        data = safe_json(resp)
        events = data.get("events") or []
        for e in events:
            game = parse_thesportsdb_event(e)
            if game:
                all_games.append(game)
        print(f"  TheSportsDB eventsseason: {len(all_games)} jogos")

    # Se eventsseason deu rate limit ou poucos jogos, tentar eventsround para mais jornadas
    if resp.status_code == 429 or len(all_games) < 50:
        print(f"  TheSportsDB: a tentar eventsround para época completa...")
        for round_num in range(1, 50):  # até 49 jornadas (época completa)
            url = f"{THESPORTSDB_BASE}/eventsround.php"
            params = {"id": league_id, "r": str(round_num), "s": season}
            resp = http_get(url, params=params)
            time.sleep(REQUEST_DELAY)

            if resp.status_code == 429:
                print(f"    eventsround r={round_num}: 429 rate limit")
                break

            if resp.status_code == 200:
                data = safe_json(resp)
                events = data.get("events") or []
                if not events:
                    continue
                round_games = 0
                for e in events:
                    game = parse_thesportsdb_event(e)
                    if game:
                        all_games.append(game)
                        round_games += 1
                print(f"    eventsround r={round_num}: {round_games} jogos")
                if round_games == 0:
                    # Jornada vazia, continua (pode haver jornadas vazias no meio)
                    continue
            else:
                break

    # Deduplicar por id
    seen = set()
    unique = []
    for g in all_games:
        gid = g.get("id")
        if gid and gid not in seen:
            seen.add(gid)
            unique.append(g)
    return unique

def parse_thesportsdb_event(e: Dict) -> Optional[Dict]:
    """Converte evento TheSportsDB para formato padrão"""
    try:
        # Datas
        date_event = e.get("dateEvent", "")
        str_time = e.get("strTime", "00:00:00")
        utc_str = f"{date_event}T{str_time}"
        inicio_utc = parse_utc_date(utc_str)
        if not inicio_utc:
            return None

        # Equipas
        casa = normalize_team(e.get("strHomeTeam", ""))
        fora = normalize_team(e.get("strAwayTeam", ""))
        if not casa or not fora:
            return None

        # Resultado
        estado = e.get("strStatus", "").lower()
        if "finished" in estado or "ft" in estado:
            estado_norm = "terminado"
        elif "postponed" in estado or "cancelled" in estado:
            estado_norm = "adiado"
        elif "live" in estado or "in play" in estado or "ht" in estado:
            estado_norm = "em_direto"
        else:
            estado_norm = "agendado"

        golos_casa = int(e.get("intHomeScore", 0)) if e.get("intHomeScore") else None
        golos_fora = int(e.get("intAwayScore", 0)) if e.get("intAwayScore") else None

        # Se agendado, não deve ter golos
        if estado_norm == "agendado":
            golos_casa = None
            golos_fora = None

        # Ronda
        ronda = e.get("intRound") or e.get("strRound")
        try:
            ronda = int(ronda) if ronda else None
        except Exception:
            ronda = None

        # Logos
        logo_casa = e.get("strHomeTeamBadge") or ""
        logo_fora = e.get("strAwayTeamBadge") or ""

        return {
            "id": f"tsdb_{e.get('idEvent', '')}",
            "inicio_utc": inicio_utc,
            "estado": estado_norm,
            "casa": casa,
            "fora": fora,
            "golos_casa": golos_casa,
            "golos_fora": golos_fora,
            "ronda": ronda,
            "logo_casa": logo_casa,
            "logo_fora": logo_fora,
        }
    except Exception as ex:
        print(f"    ⚠️ Erro a parsear evento TheSportsDB: {ex}", file=sys.stderr)
        return None

# ─── API-Football ────────────────────────────────────────────────
def fetch_apifootball(comp: Dict, season: int) -> List[Dict]:
    if not AF_KEY:
        return []

    league_id = comp.get("apifootball_id")
    if not league_id:
        return []

    headers = {"x-apisports-key": AF_KEY}
    # Época completa: agosto a maio do ano seguinte
    season_start = date(season, 8, 1).isoformat()
    season_end = date(season + 1, 5, 31).isoformat()

    url = f"{APIFOOTBALL_BASE}/fixtures"
    params = {"league": league_id, "season": season, "from": season_start, "to": season_end}

    all_games = []
    page = 1

    while True:
        params["page"] = page
        resp = http_get(url, headers=headers, params=params)
        time.sleep(REQUEST_DELAY)

        if resp.status_code != 200:
            break

        data = safe_json(resp)
        if data.get("errors"):
            print(f"    API-Football erro: {data['errors']}")
            break

        fixtures = data.get("response", [])
        if not fixtures:
            break

        for fx in fixtures:
            game = parse_apifootball_fixture(fx)
            if game:
                all_games.append(game)

        paging = data.get("paging", {})
        if page >= paging.get("total", 1):
            break
        page += 1

    print(f"  API-Football: {len(all_games)} jogos (época {season}-{season+1})")
    return all_games

def parse_apifootball_fixture(fx: Dict) -> Optional[Dict]:
    try:
        fixture = fx.get("fixture", {})
        teams = fx.get("teams", {})
        goals = fx.get("goals", {})
        score = fx.get("score", {})
        league = fx.get("league", {})

        date_str = fixture.get("date")
        inicio_utc = parse_utc_date(date_str)
        if not inicio_utc:
            return None

        casa = normalize_team(teams.get("home", {}).get("name", ""))
        fora = normalize_team(teams.get("away", {}).get("name", ""))
        if not casa or not fora:
            return None

        status = fixture.get("status", {})
        estado_short = status.get("short", "").lower()
        if estado_short in ("ft", "aet", "pen"):
            estado_norm = "terminado"
        elif estado_short in ("pst", "can", "awd"):
            estado_norm = "adiado"
        elif estado_short in ("ht", "1h", "2h", "et", "bt", "live"):
            estado_norm = "em_direto"
        else:
            estado_norm = "agendado"

        golos_casa = goals.get("home")
        golos_fora = goals.get("away")
        if estado_norm == "agendado":
            golos_casa = None
            golos_fora = None

        ronda = league.get("round")
        try:
            ronda = int(ronda.split("-")[-1]) if ronda and "-" in ronda else int(ronda) if ronda and ronda.isdigit() else None
        except Exception:
            ronda = None

        logo_casa = teams.get("home", {}).get("logo", "")
        logo_fora = teams.get("away", {}).get("logo", "")

        return {
            "id": f"af_{fixture.get('id', '')}",
            "inicio_utc": inicio_utc,
            "estado": estado_norm,
            "casa": casa,
            "fora": fora,
            "golos_casa": golos_casa,
            "golos_fora": golos_fora,
            "ronda": ronda,
            "logo_casa": logo_casa,
            "logo_fora": logo_fora,
        }
    except Exception as ex:
        print(f"    ⚠️ Erro a parsear fixture API-Football: {ex}", file=sys.stderr)
        return None

# ─── football-data.org ───────────────────────────────────────────
def fetch_footballdata(comp: Dict) -> List[Dict]:
    if not FD_KEY:
        return []

    code = comp.get("footballdata_code")
    if not code:
        return []

    headers = {"X-Auth-Token": FD_KEY}
    # Época completa: agosto a maio
    season = current_season()
    season_start = date(season, 8, 1).isoformat()
    season_end = date(season + 1, 5, 31).isoformat()

    url = f"{FOOTBALLDATA_BASE}/competitions/{code}/matches"
    params = {"dateFrom": season_start, "dateTo": season_end}

    resp = http_get(url, headers=headers, params=params)
    time.sleep(REQUEST_DELAY)

    if resp.status_code != 200:
        return []

    data = safe_json(resp)
    matches = data.get("matches", [])

    all_games = []
    for m in matches:
        game = parse_footballdata_match(m)
        if game:
            all_games.append(game)

    print(f"  football-data.org: {len(all_games)} jogos (época {season}-{season+1})")
    return all_games

def parse_footballdata_match(m: Dict) -> Optional[Dict]:
    try:
        utc_date = m.get("utcDate")
        inicio_utc = parse_utc_date(utc_date)
        if not inicio_utc:
            return None

        casa = normalize_team(m.get("homeTeam", {}).get("name", ""))
        fora = normalize_team(m.get("awayTeam", {}).get("name", ""))
        if not casa or not fora:
            return None

        status = m.get("status", "").lower()
        if status == "finished":
            estado_norm = "terminado"
        elif status == "postponed":
            estado_norm = "adiado"
        elif status in ("in_play", "paused", "half_time"):
            estado_norm = "em_direto"
        else:
            estado_norm = "agendado"

        score = m.get("score", {}).get("fullTime", {})
        golos_casa = score.get("home")
        golos_fora = score.get("away")
        if estado_norm == "agendado":
            golos_casa = None
            golos_fora = None

        ronda = m.get("matchday")

        logo_casa = m.get("homeTeam", {}).get("crest", "")
        logo_fora = m.get("awayTeam", {}).get("crest", "")

        return {
            "id": f"fd_{m.get('id', '')}",
            "inicio_utc": inicio_utc,
            "estado": estado_norm,
            "casa": casa,
            "fora": fora,
            "golos_casa": golos_casa,
            "golos_fora": golos_fora,
            "ronda": ronda,
            "logo_casa": logo_casa,
            "logo_fora": logo_fora,
        }
    except Exception as ex:
        print(f"    ⚠️ Erro a parsear match football-data: {ex}", file=sys.stderr)
        return None

# ─── ESPN ────────────────────────────────────────────────────────
def fetch_espn(comp: Dict) -> List[Dict]:
    slug = comp.get("espn_slug")
    if not slug:
        return []

    url = f"{ESPN_BASE}/{slug}/scoreboard"
    resp = http_get(url)
    time.sleep(REQUEST_DELAY)

    if resp.status_code != 200:
        return []

    data = safe_json(resp)
    events = data.get("events", [])

    all_games = []
    for e in events:
        game = parse_espn_event(e)
        if game:
            all_games.append(game)

    print(f"  ESPN ({slug}): {len(all_games)} jogos")
    return all_games

def parse_espn_event(e: Dict) -> Optional[Dict]:
    try:
        competitions = e.get("competitions", [{}])[0]
        competitors = competitions.get("competitors", [])
        home = next((c for c in competitors if c.get("homeAway") == "home"), {})
        away = next((c for c in competitors if c.get("homeAway") == "away"), {})
        status = competitions.get("status", {})
        state = status.get("type", {})

        date_str = e.get("date")
        inicio_utc = parse_utc_date(date_str)
        if not inicio_utc:
            return None

        casa = normalize_team(home.get("team", {}).get("displayName", ""))
        fora = normalize_team(away.get("team", {}).get("displayName", ""))
        if not casa or not fora:
            return None

        state_name = state.get("name", "").lower()
        if "final" in state_name or "completed" in state_name:
            estado_norm = "terminado"
        elif "postponed" in state_name or "cancelled" in state_name:
            estado_norm = "adiado"
        elif "in progress" in state_name or "half" in state_name or "live" in state_name:
            estado_norm = "em_direto"
        else:
            estado_norm = "agendado"

        golos_casa = int(home.get("score", 0)) if home.get("score") else None
        golos_fora = int(away.get("score", 0)) if away.get("score") else None
        if estado_norm == "agendado":
            golos_casa = None
            golos_fora = None

        # ESPN não dá jornada
        ronda = None

        logo_casa = home.get("team", {}).get("logo", "")
        logo_fora = away.get("team", {}).get("logo", "")

        return {
            "id": f"espn_{e.get('id', '')}",
            "inicio_utc": inicio_utc,
            "estado": estado_norm,
            "casa": casa,
            "fora": fora,
            "golos_casa": golos_casa,
            "golos_fora": golos_fora,
            "ronda": ronda,
            "logo_casa": logo_casa,
            "logo_fora": logo_fora,
        }
    except Exception as ex:
        print(f"    ⚠️ Erro a parsear evento ESPN: {ex}", file=sys.stderr)
        return None

# ─── Validação ───────────────────────────────────────────────────
def validate_games(games: List[Dict]) -> List[Dict]:
    """Valida e limpa lista de jogos"""
    valid = []
    seen = set()

    for g in games:
        # Campos obrigatórios
        if not all(k in g for k in ("id", "inicio_utc", "estado", "casa", "fora")):
            continue

        # Datas válidas
        try:
            datetime.fromisoformat(g["inicio_utc"].replace("Z", "+00:00"))
        except Exception:
            continue

        # Estado coerente
        estado = g["estado"]
        if estado not in ("agendado", "em_direto", "terminado", "adiado", "cancelado"):
            continue

        # Terminados devem ter golos
        if estado == "terminado" and (g.get("golos_casa") is None or g.get("golos_fora") is None):
            continue

        # Agendados não devem ter golos
        if estado == "agendado":
            g["golos_casa"] = None
            g["golos_fora"] = None

        # Duplicados (mesmo jogo, fontes diferentes)
        key = (g["casa"].lower(), g["fora"].lower(), g["inicio_utc"][:10])
        if key in seen:
            continue
        seen.add(key)

        valid.append(g)

    # Ordenar por data
    valid.sort(key=lambda x: x["inicio_utc"])
    return valid

# ─── Merge de fontes ─────────────────────────────────────────────
def merge_sources(primary: List[Dict], *fallbacks: List[Dict]) -> List[Dict]:
    """Merge inteligente: primary primeiro, depois fallbacks preenchem falhas"""
    # Por simplicidade: usa primary se tiver jogos, senão primeiro fallback com jogos
    if primary:
        return primary
    for fb in fallbacks:
        if fb:
            return fb
    return []

# ─── Main por competição ─────────────────────────────────────────
def fetch_competition(comp_key: str) -> Dict:
    comp = COMPETITIONS[comp_key]
    print(f"\n📊 {comp['nome_pt']} ({comp_key})")

    cache = load_cache(comp["cache_file"])
    season = current_season()
    season_s = season_str()

    # Se cache fresco, usa
    if is_cache_fresh(cache) and cache.get("jogos"):
        print(f"  ✅ Cache fresco ({len(cache['jogos'])} jogos)")
        return cache

    all_games = []
    fonte_usada = ""

    # 1. football-data.org (só Champions)
    if comp_key == "champions":
        games = fetch_footballdata(comp)
        if games:
            all_games = games
            fonte_usada = "football-data.org"

    # 2. TheSportsDB
    if not all_games or comp_key in ("europa", "conference", "liga2", "liga3"):
        games = fetch_thesportsdb(comp, season_s)
        if games:
            if not all_games:
                all_games = games
                fonte_usada = "TheSportsDB"
            # Para Liga 2/3, TheSportsDB é principal
            elif comp_key in ("liga2", "liga3"):
                all_games = games
                fonte_usada = "TheSportsDB"

    # 3. API-Football
    if not all_games or comp_key in ("liga2", "liga3"):
        games = fetch_apifootball(comp, season)
        if games:
            if not all_games:
                all_games = games
                fonte_usada = "API-Football"
            elif comp_key in ("liga2", "liga3") and fonte_usada == "TheSportsDB":
                # Merge: API-Football pode ter mais dados
                pass

    # 4. ESPN (UEFA competitions)
    if comp_key in ("champions", "europa", "conference"):
        games = fetch_espn(comp)
        if games and not all_games:
            all_games = games
            fonte_usada = "ESPN"

    # Validação
    all_games = validate_games(all_games)

    # Se falhou tudo, mantém cache antigo
    if not all_games:
        if cache.get("jogos"):
            print(f"  ⚠️ Falha total — a manter cache antigo ({len(cache['jogos'])} jogos)")
            cache["desatualizado"] = True
            cache["fonte"] = cache.get("fonte", "") + " (cache antigo)"
            return cache
        else:
            print(f"  ❌ Falha total e sem cache!")
            return {
                "atualizado_em": now_iso(),
                "competicao": comp["nome_pt"],
                "epoca": season_s,
                "fonte": "ERRO",
                "jogos": [],
                "desatualizado": True,
            }

    print(f"  ✅ {len(all_games)} jogos válidos (fonte: {fonte_usada})")

    return {
        "atualizado_em": now_iso(),
        "competicao": comp["nome_pt"],
        "epoca": season_s,
        "fonte": fonte_usada,
        "jogos": all_games,
        "desatualizado": False,
    }

def main():
    print("🚀 A buscar jogos para 5 competições...")
    print(f"📅 Época: {current_season()}/{current_season()+1}")

    results = {}
    for comp_key in COMPETITIONS:
        try:
            results[comp_key] = fetch_competition(comp_key)
        except Exception as e:
            print(f"  ❌ Erro em {comp_key}: {e}", file=sys.stderr)
            # Cache antigo ou erro
            comp = COMPETITIONS[comp_key]
            cache = load_cache(comp["cache_file"])
            if cache.get("jogos"):
                cache["desatualizado"] = True
                results[comp_key] = cache
            else:
                results[comp_key] = {
                    "atualizado_em": now_iso(),
                    "competicao": comp["nome_pt"],
                    "epoca": season_str(),
                    "fonte": "ERRO",
                    "jogos": [],
                    "desatualizado": True,
                }

    # Gravar caches individuais
    for comp_key, data in results.items():
        comp = COMPETITIONS[comp_key]
        if save_cache_atomic(comp["cache_file"], data):
            print(f"  💾 Cache gravado: {comp['cache_file']} ({len(data['jogos'])} jogos)")
        else:
            print(f"  ❌ Falha a gravar cache: {comp['cache_file']}")

    # Também gravar ficheiro consolidado
    consolidated = {
        "atualizado_em": now_iso(),
        "epoca": season_str(),
        "competicoes": {k: v for k, v in results.items()},
    }
    consolidated_path = CACHE_DIR / "jogos_competicoes.json"
    if save_cache_atomic(str(consolidated_path), consolidated):
        print(f"💾 Consolidado gravado: {consolidated_path}")

    # Summary
    print("\n📈 Resumo:")
    for comp_key, data in results.items():
        comp = COMPETITIONS[comp_key]
        status = "⚠️ desatualizado" if data.get("desatualizado") else "✅"
        print(f"  {comp['nome_pt']}: {len(data['jogos'])} jogos ({data['fonte']}) {status}")

if __name__ == "__main__":
    main()