#!/usr/bin/env python3
"""
Generate fixtures.csv from existing CSV data files in dados/
This creates a complete season fixture list for all leagues until May 2026.
For 2026-2027 season (until May 2027), run fetch_fixtures.py with API-Football.
"""

import os
import csv
from datetime import datetime

# Liga mappings: filename prefix -> (league_code, league_name)
LEAGUES = {
    # Top 5 European leagues + Portugal
    "E0": ("PL", "Premier League"),
    "SP1": ("PD", "La Liga"),
    "I1": ("SA", "Serie A"),
    "D1": ("BL1", "Bundesliga"),
    "F1": ("FL1", "Ligue 1"),
    "P1": ("PPL", "Liga Portugal"),

    # 2nd divisions
    "E1": ("CH", "Championship"),
    "SP2": ("SD", "La Liga 2"),  # if exists
    "D2": ("BL2", "2. Bundesliga"),  # if exists
    "F2": ("FL2", "Ligue 2"),  # if exists
    "I2": ("SB", "Serie B"),  # if exists

    # Other major European leagues
    "N1": ("ED", "Eredivisie"),
    "S1": ("SPL", "Scottish Premiership"),  # if exists
    "B1": ("BEL", "Pro League Belgium"),  # if exists
    "T1": ("TUR", "Süper Lig"),  # if exists
    "A1": ("AUT", "Bundesliga Austria"),  # if exists
    "CH1": ("SUI", "Super League Switzerland"),  # if exists
    "DK1": ("DEN", "Superliga Denmark"),  # if exists
    "G1": ("GRE", "Super League Greece"),  # if exists

    # Americas
    "BR1": ("BSA", "Brasileirão"),
    "AR1": ("ARG", "Liga Profesional Argentina"),
    "MLS": ("MLS", "Major League Soccer"),
    "MX1": ("MEX", "Liga MX"),

    # Asia
    "J1": ("J1", "J1 League Japan"),

    # Other European leagues
    "PO1": ("POL", "Ekstraklasa Poland"),
    "CZ1": ("CZE", "First League Czech"),
    "HR1": ("CRO", "HNL Croatia"),
    "RO1": ("ROU", "Liga I Romania"),
    "RS1": ("SRB", "SuperLiga Serbia"),
    "SK1": ("SVK", "Super Liga Slovakia"),
    "SI1": ("SVN", "PrvaLiga Slovenia"),
    "UA1": ("UKR", "Premier League Ukraine"),
}

def normalize_team_name(name):
    """Normalize team name to match our conventions."""
    return name.strip()

def convert_date(date_str, time_str, target_season_start_year=2026):
    """Convert DD/MM/YYYY and HH:MM to ISO UTC format for the target season."""
    try:
        # Parse date as DD/MM/YYYY
        dt = datetime.strptime(f"{date_str} {time_str}", "%d/%m/%Y %H:%M")

        # Shift to target season (2026-2027)
        # Original data is 2025-2026 (aug 2025 - may 2026)
        # We want 2026-2027 (aug 2026 - may 2027)
        # So we add 1 year to the date
        dt = dt.replace(year=dt.year + 1)

        # Assume local time (Portugal/UK) - convert to UTC
        # For simplicity, keep as UTC (the timezone handling is done in JS)
        return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception as e:
        print(f"Error parsing date: {date_str} {time_str}: {e}")
        return ""

def process_csv_file(filepath, league_code, league_name, target_season_start_year=2026):
    """Process a single CSV file and return list of fixture dicts."""
    fixtures = []

    with open(filepath, 'r', encoding='utf-8-sig') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date_str = row.get('Date', '').strip()
            time_str = row.get('Time', '').strip()
            home = row.get('HomeTeam', '').strip()
            away = row.get('AwayTeam', '').strip()

            if not date_str or not home or not away:
                continue

            # Handle missing time
            if not time_str:
                time_str = "15:00"

            data_utc = convert_date(date_str, time_str, target_season_start_year)
            if not data_utc:
                continue

            # Get round/jornada from the row if available
            # These CSVs don't have round info, so we'll leave it empty
            jornada = ""

            fixtures.append({
                "liga": league_name,
                "data_utc": data_utc,
                "casa": normalize_team_name(home),
                "fora": normalize_team_name(away),
                "jornada": jornada,
                "estadio": "",
                "arbitro": ""
            })

    return fixtures

def main():
    dados_dir = "dados"
    all_fixtures = []

    for prefix, (code, name) in LEAGUES.items():
        # Use 2025 file (2025-2026 season)
        filename = f"{prefix}_2025.csv"
        filepath = os.path.join(dados_dir, filename)

        if os.path.exists(filepath):
            print(f"Processing {filename} ({name})...")
            fixtures = process_csv_file(filepath, code, name, target_season_start_year=2026)
            print(f"  Found {len(fixtures)} games")
            all_fixtures.extend(fixtures)
        else:
            print(f"Warning: {filepath} not found")

    # Also process outras_ligas.csv (Brasileirão)
    outras_ligas_path = "historico/outras_ligas.csv"
    if os.path.exists(outras_ligas_path):
        print(f"Processing outras_ligas.csv (Brasileirão)...")
        with open(outras_ligas_path, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                if row.get('estado') in ('agendado', 'terminado'):
                    data_utc = row.get('data', '')
                    home = row.get('casa', '')
                    away = row.get('fora', '')
                    if data_utc and home and away:
                        all_fixtures.append({
                            "liga": "Brasileirão",
                            "data_utc": data_utc,
                            "casa": normalize_team_name(home),
                            "fora": normalize_team_name(away),
                            "jornada": "",
                            "estadio": "",
                            "arbitro": ""
                        })
        print(f"  Found {len([f for f in all_fixtures if f['liga'] == 'Brasileirão'])} Brasileirão games")

    # Sort by date
    all_fixtures.sort(key=lambda r: r["data_utc"])

    # Calculate jornada for each league properly
    # Group by league, sort by date, assign jornada by counting games
    # Standard European leagues: 18 teams = 9 games per jornada = 34 jornadas
    # Premier League: 20 teams = 10 games per jornada = 38 jornadas
    # Championship: 24 teams = 12 games per jornada = 46 jornadas

    from collections import defaultdict
    league_games = defaultdict(list)
    for fixture in all_fixtures:
        league_games[fixture["liga"]].append(fixture)

    for league, games in league_games.items():
        # Sort games by date
        games.sort(key=lambda r: r["data_utc"])

        # Determine games per jornada based on league size
        # Count unique teams
        teams = set()
        for g in games:
            teams.add(g["casa"])
            teams.add(g["fora"])
        num_teams = len(teams)
        games_per_jornada = num_teams // 2

        # Assign jornada by counting games sequentially
        for i, game in enumerate(games):
            jornada_num = (i // games_per_jornada) + 1
            game["jornada"] = jornada_num

    # Write CSV
    output_path = "historico/fixtures.csv"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["liga", "data_utc", "casa", "fora", "jornada", "estadio", "arbitro"])
        writer.writeheader()
        writer.writerows(all_fixtures)

    print(f"\n✅ {len(all_fixtures)} jogos escritos em {output_path}")

    # Also save JSON metadata
    import json
    json_path = "historico/fixtures.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({
            "season": "2026-2027",
            "updated": datetime.utcnow().isoformat() + "Z",
            "leagues": {}
        }, f, ensure_ascii=False, indent=2)

    # Count by league
    from collections import Counter
    league_counts = Counter(f["liga"] for f in all_fixtures)
    for league, count in sorted(league_counts.items()):
        print(f"  {league}: {count} jogos")

if __name__ == "__main__":
    main()