#!/usr/bin/env python3
"""
Fetch remaining missing team logos - improved fuzzy matching with actual download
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

# Extended crest IDs from Football-Data.org
FOOTBALL_DATA_CRESTS = {
    # Missing ones
    "atletico madrid": 560, "real madrid": 571, "barcelona": 561, "valencia": 574,
    "sevilla": 573, "villarreal": 575, "alaves": 558, "getafe": 565, "girona": 566,
    "mallorca": 568, "osasuna": 569, "rayo vallecano": 570, "real sociedad": 572,
    "espanyol": 564, "leganes": 576, "las palmas": 567,

    "inter": 113, "juventus": 114, "milan": 117, "roma": 121, "sassuolo": 122,
    "torino": 123, "udinese": 124, "verona": 125, "cagliari": 107, "empoli": 109,
    "genoa": 111, "parma": 120, "lecce": 116, "como": 1287, "venezia": 126,
    "napoli": 119, "lazio": 115, "fiorentina": 110,

    "bayern": 5, "frankfurt": 8, "freiburg": 9, "gladbach": 10, "leipzig": 1720,
    "stuttgart": 15, "wolfsburg": 17, "augsburg": 18, "bochum": 19, "darmstadt": 20,
    "heidenheim": 21, "st pauli": 1855, "hamburg": 11,

    "psg": 524, "lyon": 522, "monaco": 548, "lens": 520, "reims": 529,
    "montpellier": 523, "toulouse": 533, "strasbourg": 530, "nantes": 544,
    "metz": 542, "le havre": 517, "angers": 513, "auxerre": 514,

    "ajax": 883, "psv": 884, "feyenoord": 885, "az": 886, "twente": 887,
    "utrecht": 888, "groningen": 890, "heerenveen": 891, "sparta": 892,
    "zwolle": 893, "heracles": 894, "excelsior": 895, "nec": 896,
    "fortuna": 897, "go ahead": 898, "almere": 899, "vitesse": 889,
    "for sittard": 1856, "sittard": 1856,

    "porto": 501, "sporting": 502, "braga": 503, "guimaraes": 504,
    "famalicao": 505, "vitoria": 506, "rio ave": 507, "estoril": 508,
    "gil vicente": 509, "moreirense": 510, "portimonense": 511, "chaves": 512,
    "avs": 513, "casa pia": 514, "academico viseu": 515,
    "sporting lisbon": 502, "sp lisbon": 502, "sp braga": 503,
    "vitoria guimaraes": 504, "guimaraes": 504,
    "benfica": 500,

    "celtic": 141, "rangers": 142, "aberdeen": 143, "hearts": 144, "hibs": 145,
    "dundee": 146, "dundee utd": 147, "kilmarnock": 148, "livingston": 149,
    "st mirren": 150, "ross county": 151, "motherwell": 152,

    "west brom": 86, "west bromwich": 86,
    "sheff wed": 82, "sheffield wednesday": 82,
    "athletic bilbao": 559, "athletic": 559,
    "espanyol": 564, "espanol": 564,
    "real sociedad": 572, "sociedad": 572,
    "real betis": 562, "betis": 562,
    "athletic madrid": 560, "atletico": 560, "atletico madrid": 560,
    "paris sg": 524, "paris saint germain": 524,
    "nottm forest": 351, "nottingham forest": 351,
    "sporting lisbon": 502, "sp lisbon": 502, "sporting": 502,
    "sporting braga": 503, "sp braga": 503, "braga": 503,
    "vitoria guimaraes": 504, "guimaraes": 504,
    "udinese": 124, "napoli": 119, "parma": 120, "sassuolo": 122,
    "sheff wed": 82, "sheffield weds": 82, "sheffield wednesday": 82,
    "real sociedad": 572, "sociedad": 572,
    "rayo vallecano": 570, "vallecano": 570,
    "west brom": 86, "west bromwich": 86,
}

def normalize_team(name):
    n = name.strip().lower()
    n = unicodedata.normalize("NFD", n).encode("ascii", "ignore").decode("ascii")
    n = re.sub(r'[/\\:*?"<>|]', '', n)
    n = re.sub(r'[._-]', ' ', n)
    n = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?', ' ', n)
    n = re.sub(r'\s+', ' ', n).strip()
    return n

def get_all_teams():
    teams = set()
    with open(FIXTURES_CSV, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row['casa']: teams.add(row['casa'].strip())
            if row['fora']: teams.add(row['fora'].strip())
    return sorted(teams)

def get_existing_icons():
    existing = set()
    for f in ICON_DIR.glob("*.png"):
        existing.add(normalize_team(f.stem))
    return existing

def download_from_football_data(team_name, crest_id):
    """Download and save crest from Football-Data.org"""
    url = f"https://crests.football-data.org/{crest_id}.png"
    try:
        headers = {'User-Agent': 'Mozilla/5.0'}
        resp = requests.get(url, headers=headers, timeout=10)
        if resp.status_code == 200 and len(resp.content) > 1000:
            filename = normalize_team(team_name) + ".png"
            filepath = ICON_DIR / filename
            with open(filepath, 'wb') as f:
                f.write(resp.content)
            return True
        elif resp.status_code == 200:
            print(f"    Response too small ({len(resp.content)} bytes)")
    except Exception as e:
        print(f"    Error: {e}")
    return False

def download_from_thesportsdb(team_name):
    """Try TheSportsDB for logo"""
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
    except Exception as e:
        print(f"    TheSportsDB error: {e}")
    return False

def try_all_sources(team_name, crest_id=None):
    """Try all sources for a team"""
    # 1. Football-Data.org with given crest_id
    if crest_id:
        print(f"    Football-Data.org ID {crest_id}...")
        if download_from_football_data(team_name, crest_id):
            return True

    # 2. TheSportsDB with exact name
    print(f"    TheSportsDB (exact)...")
    if download_from_thesportsdb(team_name):
        return True

    # 3. TheSportsDB with variations
    variations = [
        team_name.replace("'", ""),
        team_name.replace("St ", "St. "),
        team_name.replace("St.", "St "),
        team_name.replace("FC ", ""),
        team_name.replace("AFC ", ""),
        team_name.replace("Real ", ""),
        team_name.replace("Athletic ", ""),
        team_name.replace("Deportivo ", ""),
    ]
    for var in variations:
        print(f"    TheSportsDB variant: {var}...")
        if download_from_thesportsdb(var):
            print(f"    ✅ Success with variant: {var}")
            return True

    return False

def main():
    print("🔍 Final attempt for remaining missing team logos...")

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

    print("\n📥 Final fetch attempt...")
    success = 0
    failed = []

    for team in missing:
        nt = normalize_team(team)
        print(f"\n🔍 {team} (normalized: {nt})...")

        # Get crest ID from mapping
        crest_id = FOOTBALL_DATA_CRESTS.get(nt)
        if crest_id:
            print(f"  Known Football-Data.org ID: {crest_id}")
        else:
            print(f"  No Football-Data.org ID found for {nt}")

        if try_all_sources(team, crest_id):
            success += 1
            continue

        failed.append(team)
        time.sleep(0.2)

    print(f"\n✅ Successfully downloaded: {success}/{len(missing)} logos")
    if failed:
        print(f"❌ Still missing ({len(failed)}):")
        for f in failed:
            print(f"  - {f}")

        with open("missing_logos_final.txt", "w") as f:
            for team in failed:
                f.write(f"{team}\n")

if __name__ == "__main__":
    main()