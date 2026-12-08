#!/usr/bin/env python3
"""
Fetch complete season fixtures from API-Football for all configured leagues.
Saves to historico/fixtures.csv

Rate limits: Free plan = 100 requests/day
We need ~1 request per league per season = ~27 requests total (well under 100).
Run every 2 days to catch schedule changes (postponements, TV changes, etc.).
"""

import os
import sys
import csv
import time
import requests
from datetime import datetime, date

AF_KEY = os.getenv("APIFOOTBALL_KEY")
if not AF_KEY:
    print("❌ APIFOOTBALL_KEY não definido", file=sys.stderr)
    sys.exit(1)

BASE = "https://v3.football.api-sports.io"
HEADERS = {"x-apisports-key": AF_KEY}

# Liga ID na API-Football -> (código interno, nome para CSV)
# Free plan = 100 requests/day. Each league uses ~1 request (with pagination).
# We can safely fetch 20-30 leagues.
LEAGUES = {
    # Top 5 European leagues + 2nd divisions
    39: ("PL", "Premier League"),
    40: ("CH", "Championship"),           # England 2nd division
    140: ("PD", "La Liga"),
    141: ("SD", "La Liga 2"),             # Spain 2nd division
    135: ("SA", "Serie A"),
    136: ("SB", "Serie B"),               # Italy 2nd division
    78: ("BL1", "Bundesliga"),
    79: ("BL2", "2. Bundesliga"),         # Germany 2nd division
    61: ("FL1", "Ligue 1"),
    62: ("FL2", "Ligue 2"),               # France 2nd division

    # Other major European leagues
    88: ("ED", "Eredivisie"),             # Netherlands
    89: ("ED2", "Eerste Divisie"),        # Netherlands 2nd division
    94: ("PPL", "Liga Portugal"),
    95: ("PPL2", "Liga Portugal 2"),      # Portugal 2nd division
    106: ("SPL", "Scottish Premiership"), # Scotland
    119: ("BSA", "Primeira Liga Brazil"), # Brazil Serie A
    128: ("ARG", "Liga Profesional Argentina"), # Argentina
    144: ("BEL", "Pro League Belgium"),   # Belgium
    179: ("TUR", "Süper Lig"),            # Turkey
    203: ("AUT", "Bundesliga Austria"),   # Austria
    207: ("SUI", "Super League Switzerland"), # Switzerland
    218: ("DEN", "Superliga Denmark"),    # Denmark
    239: ("GRE", "Super League Greece"),  # Greece
    # 253: ("POR", "Liga Portugal"),        # duplicate ID check (same as 94)

    # European competitions
    2: ("CL", "Champions League"),
    3: ("EL", "Europa League"),
    848: ("ECL", "Conference League"),

    # Other notable leagues
    301: ("MLS", "Major League Soccer"),  # USA
    345: ("J1", "J1 League Japan"),       # Japan
    169: ("MEX", "Liga MX"),              # Mexico
    204: ("ROS", "Russian Premier League"), # Russia

    # NOTE: Liga das Nações (UNL) não tem ID fixo por época na API-Football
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
    # API-Football names are usually clean, but let's ensure consistency
    return name.strip()

def write_fixtures_csv(fixtures_by_league, output_path):
    """Write fixtures to CSV format compatible with index.html"""
    rows = []

    for league_code, league_name, fixtures in fixtures_by_league:
        for fx in fixtures:
            fixture_data = fx.get("fixture", {})
            teams = fx.get("teams", {})
            league = fx.get("league", {})

            # Skip if no date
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
                # "Regular Season - 1" -> "1"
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

def main():
    season = current_season()
    print(f"📅 Época: {season}/{season+1}")
    print(f"🔑 API-Football key: {AF_KEY[:8]}...")

    all_fixtures_by_league = []
    total_requests = 0

    for league_id, (code, name) in LEAGUES.items():
        print(f"\n📊 A buscar {name} (ID={league_id})...")
        fixtures = fetch_fixtures(league_id, season)
        total_requests += 1  # 1 request per league (with pagination handled internally)

        if fixtures:
            print(f"   {len(fixtures)} jogos encontrados")
            all_fixtures_by_league.append((code, name, fixtures))
        else:
            print(f"   ⚠️ Sem jogos ou erro")

        time.sleep(0.5)  # rate limiting between leagues

    # Write CSV
    output_path = "historico/fixtures.csv"
    total = write_fixtures_csv(all_fixtures_by_league, output_path)

    print(f"\n📈 Total: {total} jogos de {len(all_fixtures_by_league)} ligas")
    print(f"📡 Requests usados: ~{total_requests}/100 (plano grátis)")

    # Also save a JSON version for potential future use
    import json
    json_path = "historico/fixtures.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({
            "season": season,
            "updated": datetime.utcnow().isoformat() + "Z",
            "leagues": {name: len(fx) for _, name, fx in all_fixtures_by_league}
        }, f, ensure_ascii=False, indent=2)
    print(f"📄 Metadados guardados em {json_path}")

if __name__ == "__main__":
    main()