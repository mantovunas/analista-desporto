#!/usr/bin/env python3
"""
Fetch fixtures for OTHER leagues (weekly or bi-weekly).
These leagues have more stable schedules.
Run: Tue, Sat at 06:00 UTC (alternating with top script)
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

# OTHER LEAGUES - more stable schedules
# ~30 requests per run (2nd divisions + other European + Americas + Asia)
OTHER_LEAGUES = {
    # Other European 2nd divisions
    89: ("ED2", "Eerste Divisie"),
    142: ("SD2", "Primera Federación Spain"),
    137: ("SB2", "Serie C Italy"),
    80: ("BL3", "3. Liga Germany"),
    63: ("FL3", "National France"),

    # Other European leagues (1st divisions)
    106: ("SPL", "Scottish Premiership"),
    144: ("BEL", "Pro League Belgium"),
    179: ("TUR", "Süper Lig"),
    203: ("AUT", "Bundesliga Austria"),
    207: ("SUI", "Super League Switzerland"),
    218: ("DEN", "Superliga Denmark"),
    239: ("GRE", "Super League Greece"),
    204: ("ROS", "Russian Premier League"),
    205: ("CRO", "HNL Croatia"),
    206: ("CZE", "First League Czech Republic"),
    208: ("POL", "Ekstraklasa Poland"),
    210: ("ROU", "Liga I Romania"),
    211: ("SRB", "SuperLiga Serbia"),
    212: ("SVK", "Super Liga Slovakia"),
    213: ("SVN", "PrvaLiga Slovenia"),
    214: ("UKR", "Premier League Ukraine"),

    # Americas
    119: ("BSA", "Brasileirão"),
    128: ("ARG", "Liga Profesional Argentina"),
    301: ("MLS", "Major League Soccer"),
    169: ("MEX", "Liga MX"),

    # Asia
    345: ("J1", "J1 League Japan"),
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
    print(f"📅 Época: {season}/{season+1} (OTHER LEAGUES)")
    print(f"🔑 API-Football key: {AF_KEY[:8]}...")

    all_fixtures_by_league = []
    total_requests = 0

    for league_id, (code, name) in OTHER_LEAGUES.items():
        print(f"\n📊 A buscar {name} (ID={league_id})...")
        fixtures = fetch_fixtures(league_id, season)
        total_requests += 1

        if fixtures:
            print(f"   {len(fixtures)} jogos encontrados")
            all_fixtures_by_league.append((code, name, fixtures))
        else:
            print(f"   ⚠️ Sem jogos ou erro")

        time.sleep(0.5)  # rate limiting between leagues

    # Write CSV
    output_path = "historico/fixtures_other.csv"
    total = write_fixtures_csv(all_fixtures_by_league, output_path)

    print(f"\n📈 Total OTHER: {total} jogos de {len(all_fixtures_by_league)} ligas")
    print(f"📡 Requests usados: ~{total_requests}/100")

    # Save metadata
    import json
    json_path = "historico/fixtures_other.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({
            "season": season,
            "updated": datetime.utcnow().isoformat() + "Z",
            "type": "other",
            "leagues": {name: len(fx) for _, name, fx in all_fixtures_by_league}
        }, f, ensure_ascii=False, indent=2)
    print(f"📄 Metadados guardados em {json_path}")

if __name__ == "__main__":
    main()