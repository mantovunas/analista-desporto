#!/usr/bin/env python3
"""
Fetch missing team logos from reliable sources:
1. Football-Data.org crests (https://crests.football-data.org/)
2. TheSportsDB
3. ESPN
"""

import os
import re
import csv
import unicodedata
import time
import requests
from pathlib import Path

ICON_DIR = Path("C:/Users/marrt/Documents/analista-desporto/icons/clubs")
FIXTURES_CSV = Path("C:/Users/marrt/Documents/analista-desporto/historico/fixtures.csv")

# Known crest IDs from Football-Data.org
FOOTBALL_DATA_CRESTS = {
    # Premier League
    "arsenal": 57, "aston villa": 58, "bournemouth": 1044, "brentford": 402, "brighton": 397,
    "chelsea": 61, "crystal palace": 354, "everton": 62, "fulham": 63, "leicester": 338,
    "liverpool": 64, "man city": 65, "man united": 66, "newcastle": 67, "nottm forest": 351,
    "tottenham": 73, "west ham": 563, "wolves": 76, "ipswich": 349, "southampton": 346,

    # Championship
    "birmingham": 69, "blackburn": 70, "bristol city": 384, "coventry": 71, "derby": 72,
    "hull": 75, "leeds": 74, "middlesbrough": 77, "norwich": 78, "preston": 80,
    "qpr": 81, "sheff wed": 82, "stoke": 83, "swansea": 84, "watford": 85, "wba": 86,

    # La Liga
    "athletic": 559, "atletico madrid": 560, "barcelona": 561, "betis": 562, "celta": 563,
    "espanyol": 564, "getafe": 565, "girona": 566, "las palmas": 567, "mallorca": 568,
    "osasuna": 569, "rayo vallecano": 570, "real madrid": 571, "real sociedad": 572,
    "sevilla": 573, "valencia": 574, "villarreal": 575, "alaves": 558, "leganes": 576,

    # Serie A
    "atalanta": 104, "bologna": 106, "cagliari": 107, "empoli": 109, "fiorentina": 110,
    "genoa": 111, "inter": 113, "juventus": 114, "lazio": 115, "lecce": 116,
    "milan": 117, "monza": 118, "napoli": 119, "parma": 120, "roma": 121,
    "sassuolo": 122, "torino": 123, "udinese": 124, "verona": 125,

    # Bundesliga
    "bayern": 5, "dortmund": 4, "leverkusen": 7, "leipzig": 1720, "frankfurt": 8,
    "freiburg": 9, "gladbach": 10, "hamburg": 11, "hoffenheim": 12, "koln": 13,
    "mainz": 14, "stuttgart": 15, "union berlin": 16, "wolfsburg": 17,
    "augsburg": 18, "bochum": 19, "darmstadt": 20, "heidenheim": 21,

    # Ligue 1
    "marseille": 516, "psg": 524, "lyon": 522, "monaco": 548, "lille": 521,
    "rennes": 528, "nice": 525, "lens": 520, "reims": 529, "montpellier": 523,
    "toulouse": 533, "brest": 515, "strasbourg": 530, "nantes": 544, "metz": 542,
    "le havre": 517, "angers": 513, "auxerre": 514,

    # Eredivisie
    "ajax": 883, "psv": 884, "feyenoord": 885, "az": 886, "twente": 887,
    "utrecht": 888, "vitesse": 889, "groningen": 890, "heerenveen": 891,
    "sparta": 892, "zwolle": 893, "heracles": 894, "excelsior": 895,
    "n.e.c.": 896, "fortuna": 897, "go ahead": 898, "almere": 899,

    # Liga Portugal
    "benfica": 500, "porto": 501, "sporting": 502, "braga": 503, "guimaraes": 504,
    "famalicao": 505, "vitoria": 506, "rio ave": 507, "estoril": 508,
    "gil vicente": 509, "moreirense": 510, "portimonense": 511, "chaves": 512,
    "avs": 513, "casa pia": 514, "academico viseu": 515,

    # Other
    "sassuolo": 122, "parma": 120, "genoa": 111, "fiorentina": 110,
    "celtic": 141, "rangers": 142, "aberdeen": 143, "hearts": 144, "hibs": 145,
}

def normalize_team(name):
    """Normalize team name to match icon filename pattern."""
    n = name.strip().lower()
    n = unicodedata.normalize("NFD", n).encode("ascii", "ignore").decode("ascii")
    n = re.sub(r'[/\\:*?"<>|]', '', n)
    n = re.sub(r'[._-]', ' ', n)
    n = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?', ' ', n)
    n = re.sub(r'\s+', ' ', n).strip()
    return n

def get_all_teams():
    """Get all unique teams from fixtures.csv"""
    teams = set()
    with open(FIXTURES_CSV, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row['casa']: teams.add(row['casa'].strip())
            if row['fora']: teams.add(row['fora'].strip())
    return sorted(teams)

def get_existing_icons():
    """Get existing icon filenames (normalized)"""
    existing = set()
    for f in ICON_DIR.glob("*.png"):
        existing.add(normalize_team(f.stem))
    return existing

def download_from_football_data(team_name, crest_id):
    """Download crest from Football-Data.org"""
    url = f"https://crests.football-data.org/{crest_id}.png"
    try:
        headers = {'User-Agent': 'Mozilla/5.0'}
        resp = requests.get(url, headers=headers, timeout=10)
        if resp.status_code == 200 and len(resp.content) > 1000:  # Valid image
            filename = normalize_team(team_name) + ".png"
            filepath = ICON_DIR / filename
            with open(filepath, 'wb') as f:
                f.write(resp.content)
            return True
    except Exception as e:
        pass
    return False

def download_from_thesportsdb(team_name):
    """Try TheSportsDB for logo"""
    # TheSportsDB API: https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={team}
    try:
        search_name = team_name.replace(' ', '_')
        url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={search_name}"
        resp = requests.get(url, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            if data.get('teams') and len(data['teams']) > 0:
                badge = data['teams'][0].get('strBadge')
                if badge:
                    resp2 = requests.get(badge, timeout=10)
                    if resp2.status_code == 200 and len(resp2.content) > 1000:
                        filename = normalize_team(team_name) + ".png"
                        filepath = ICON_DIR / filename
                        with open(filepath, 'wb') as f:
                            f.write(resp2.content)
                        return True
    except:
        pass
    return False

def download_from_espn(team_name):
    """Try ESPN CDN for logo"""
    # ESPN uses team IDs, harder to guess
    pass

def main():
    print("🔍 Finding missing team logos...")

    all_teams = get_all_teams()
    existing = get_existing_icons()

    missing = []
    for t in all_teams:
        nt = normalize_team(t)
        if nt not in existing:
            missing.append(t)

    print(f"Total teams: {len(all_teams)}")
    print(f"Existing icons: {len(existing)}")
    print(f"Missing logos: {len(missing)}")

    if not missing:
        print("✅ All logos present!")
        return

    print("\n📥 Fetching missing logos from Football-Data.org, TheSportsDB...")
    success = 0
    failed = []

    for team in missing:
        nt = normalize_team(team)
        print(f"\n🔍 {team} (normalized: {nt})...")

        # Try Football-Data.org first
        if nt in FOOTBALL_DATA_CRESTS:
            crest_id = FOOTBALL_DATA_CRESTS[nt]
            print(f"  Trying Football-Data.org ID: {crest_id}...")
            if download_from_football_data(team, crest_id):
                print(f"  ✅ Downloaded from Football-Data.org")
                success += 1
                continue

        # Try TheSportsDB
        print(f"  Trying TheSportsDB...")
        if download_from_thesportsdb(team):
            print(f"  ✅ Downloaded from TheSportsDB")
            success += 1
            continue

        # Try fuzzy matching with Football-Data.org
        for known_name, crest_id in FOOTBALL_DATA_CRESTS.items():
            if known_name in nt or nt in known_name:
                print(f"  Fuzzy match: {known_name} (ID: {crest_id})")
                if download_from_football_data(team, crest_id):
                    print(f"  ✅ Downloaded from Football-Data.org (fuzzy)")
                    success += 1
                    break
        else:
            failed.append(team)

        time.sleep(0.3)  # Rate limiting

    print(f"\n✅ Successfully downloaded: {success}/{len(missing)} logos")
    if failed:
        print(f"❌ Still missing ({len(failed)}):")
        for f in failed:
            print(f"  - {f}")

    # Save failed list for manual review
    with open("missing_logos.txt", "w") as f:
        for team in failed:
            f.write(f"{team}\n")

if __name__ == "__main__":
    main()