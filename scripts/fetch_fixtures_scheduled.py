#!/usr/bin/env python3
"""
Fetch fixtures from API-Football with scheduled group rotation.

Groups (rotating every 2 days to stay under free plan 100 req/day):
- Group 1: Top 5 European leagues (Premier League, La Liga, Serie A, Bundesliga, Ligue 1)
- Group 2: 2nd divisions (Championship, La Liga 2, Serie B, 2. Bundesliga, Ligue 2)
- Group 3: Other major European leagues (Eredivisie, Liga Portugal, Scottish, Belgium, Turkey, Austria, Switzerland, Denmark, Greece, Portugal 2)
- Group 4: International leagues + European competitions (Brazil, Argentina, MLS, Japan, Mexico, Russia, CL, EL, ECL)

Schedule:
- Mon/Wed/Fri/Sun: Groups 1 + 2
- Tue/Thu/Sat: Groups 3 + 4

This keeps daily requests ~30-40, well under 100/day free limit.
"""

import os
import sys
import csv
import time
import json
import requests
from datetime import date, datetime

AF_KEY = os.getenv("APIFOOTBALL_KEY")
FIXTURES_GROUP = os.getenv("FIXTURES_GROUP", "auto")  # "1", "2", "3", "4", "all", "auto"

if not AF_KEY:
    print("❌ APIFOOTBALL_KEY não definido", file=sys.stderr)
    sys.exit(1)

BASE = "https://v3.football.api-sports.io"
HEADERS = {"x-apisports-key": AF_KEY}

# Grupos de ligas (API-Football ID -> (código interno, nome))
GROUPS = {
    1: {
        "name": "Top 5 European Leagues",
        "leagues": {
            39: ("PL", "Premier League"),
            140: ("PD", "La Liga"),
            135: ("SA", "Serie A"),
            78: ("BL1", "Bundesliga"),
            61: ("FL1", "Ligue 1"),
        }
    },
    2: {
        "name": "2nd Divisions (Top 5 Countries)",
        "leagues": {
            40: ("CH", "Championship"),
            141: ("SD", "La Liga 2"),
            136: ("SB", "Serie B"),
            79: ("BL2", "2. Bundesliga"),
            62: ("FL2", "Ligue 2"),
        }
    },
    3: {
        "name": "Other Major European Leagues",
        "leagues": {
            88: ("ED", "Eredivisie"),
            94: ("PPL", "Liga Portugal"),
            106: ("SPL", "Scottish Premiership"),
            144: ("BEL", "Pro League Belgium"),
            179: ("TUR", "Süper Lig"),
            203: ("AUT", "Bundesliga Austria"),
            207: ("SUI", "Super League Switzerland"),
            218: ("DEN", "Superliga Denmark"),
            239: ("GRE", "Super League Greece"),
            95: ("PPL2", "Liga Portugal 2"),
        }
    },
    4: {
        "name": "International Leagues + European Competitions",
        "leagues": {
            119: ("BSA", "Primeira Liga Brazil"),
            128: ("ARG", "Liga Profesional Argentina"),
            301: ("MLS", "Major League Soccer"),
            345: ("J1", "J1 League Japan"),
            169: ("MEX", "Liga MX"),
            204: ("ROS", "Russian Premier League"),
            2: ("CL", "Champions League"),
            3: ("EL", "Europa League"),
            848: ("ECL", "Conference League"),
        }
    }
}

# Época atual (começa em agosto)
def current_season():
    today = date.today()
    return today.year if today.month >= 8 else today.year - 1

def fetch_fixtures(league_id, season):
    """Fetch all fixtures for a league/season. Returns list of dicts."""
    params = {"league": league_id, "season": season}
    all_fixtures = []
    page = 1

    while True:
        params["page"] = page
        try:
            r = requests.get(f"{BASE}/fixtures", headers=HEADERS, params=params, timeout=30)
            data = r.json()

            if r.status_code != 200 or data.get("errors"):
                err = str(data.get("errors"))[:200]
                print(f"⚠️ API-Football fixtures (league={league_id}, season={season}, page={page}): {r.status_code} {err}", file=sys.stderr)
                if "Free plans" in err:
                    print("   Plano grátis pode não ter acesso a esta época/liga", file=sys.stderr)
                break

            response = data.get("response", [])
            if not response:
                break

            all_fixtures.extend(response)
            paging = data.get("paging", {})
            current_page = paging.get("current", 1)
            total_pages = paging.get("total", 1)

            if current_page >= total_pages:
                break
            page += 1
            time.sleep(0.2)  # be nice to API

        except Exception as e:
            print(f"❌ Erro a buscar fixtures (league={league_id}, page={page}): {e}", file=sys.stderr)
            break

    return all_fixtures

def normalize_team_name(name):
    """Normalize team name to match our TEAMCOL/ICON_ALIASES conventions."""
    return name.strip()

def write_fixtures_csv(fixtures_by_league, output_path):
    """Write fixtures to CSV format compatible with index.html"""
    rows = []

    for league_code, league_name, fixtures in fixtures_by_league:
        for fx in fixtures:
            fixture_data = fx.get("fixture", {})
            teams = fx.get("teams", {})
            league = fx.get("league", {})

            if not fixture_data.get("date"):
                continue

            home = teams.get("home", {}).get("name", "")
            away = teams.get("away", {}).get("name", "")

            if not home or not away:
                continue

            # Get round/jornada
            round_str = league.get("round", "")
            jornada = ""
            if "Regular Season" in round_str:
                try:
                    jornada = round_str.split("-")[-1].strip()
                except:
                    pass
            elif round_str.isdigit():
                jornada = round_str

            rows.append({
                "liga": league_name,
                "data_utc": fixture_data["date"],
                "casa": normalize_team_name(home),
                "fora": normalize_team_name(away),
                "jornada": jornada,
                "estadio": fixture_data.get("venue", {}).get("name", ""),
                "arbitro": fixture_data.get("referee", "") or ""
            })

    # Sort by date
    rows.sort(key=lambda r: r["data_utc"])

    # Write CSV
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["liga", "data_utc", "casa", "fora", "jornada", "estadio", "arbitro"])
        writer.writeheader()
        writer.writerows(rows)

    print(f"✅ {len(rows)} jogos escritos em {output_path}")
    return len(rows)

def determine_groups_to_fetch():
    """Determine which groups to fetch based on FIXTURES_GROUP env var or day of week."""
    if FIXTURES_GROUP == "all":
        return [1, 2, 3, 4]
    if FIXTURES_GROUP in ("1", "2", "3", "4"):
        return [int(FIXTURES_GROUP)]

    # Auto mode: based on day of week (0=Mon, 6=Sun)
    dow = date.today().weekday()
    # Mon(0), Wed(2), Fri(4), Sun(6) -> Groups 1+2
    # Tue(1), Thu(3), Sat(5) -> Groups 3+4
    if dow in (0, 2, 4, 6):
        return [1, 2]
    else:
        return [3, 4]

def main():
    groups_to_fetch = determine_groups_to_fetch()
    season = current_season()

    print(f"📅 Época: {season}/{season+1}")
    print(f"🔑 API-Football key: {AF_KEY[:8]}...")
    print(f"📦 Grupos a buscar: {groups_to_fetch}")
    print(f"📆 Dia da semana: {date.today().strftime('%A')} (weekday={date.today().weekday()})")

    all_fixtures_by_league = []
    total_requests = 0

    for group_num in groups_to_fetch:
        group = GROUPS[group_num]
        print(f"\n📊 Grupo {group_num}: {group['name']}")

        for league_id, (code, name) in group["leagues"].items():
            print(f"   📊 A buscar {name} (ID={league_id})...")
            fixtures = fetch_fixtures(league_id, season)
            total_requests += 1

            if fixtures:
                print(f"      {len(fixtures)} jogos encontrados")
                all_fixtures_by_league.append((code, name, fixtures))
            else:
                print(f"      ⚠️ Sem jogos ou erro")

            time.sleep(0.5)  # rate limiting between leagues

    if not all_fixtures_by_league:
        print("⚠️ Nenhuma liga devolveu jogos — fixtures.csv NÃO é alterado.")
        return

    # Write CSV
    output_path = "historico/fixtures.csv"
    total = write_fixtures_csv(all_fixtures_by_league, output_path)

    print(f"\n📈 Total: {total} jogos de {len(all_fixtures_by_league)} ligas")
    print(f"📡 Requests usados: ~{total_requests}/100 (plano grátis)")

    # Also save a JSON version for potential future use
    json_path = "historico/fixtures.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({
            "season": season,
            "updated": datetime.utcnow().isoformat() + "Z",
            "groups_fetched": groups_to_fetch,
            "leagues": {name: len(fx) for _, name, fx in all_fixtures_by_league}
        }, f, ensure_ascii=False, indent=2)
    print(f"📄 Metadados guardados em {json_path}")

if __name__ == "__main__":
    main()