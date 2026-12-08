#!/usr/bin/env python3
"""
Final attempt - download missing logos with proper saving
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

# Football-Data.org crest IDs for all missing teams
FOOTBALL_DATA_CRESTS = {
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

def download_and_save(url, team_name, source_name):
    """Download and save logo, always save if HTTP 200"""
    try:
        headers = {'User-Agent': 'Mozilla/5.0'}
        resp = requests.get(url, headers=headers, timeout=15)
        print(f"    {source_name}: HTTP {resp.status_code}, {len(resp.content)} bytes")

        if resp.status_code == 200:
            filename = normalize_team(team_name) + ".png"
            filepath = ICON_DIR / filename
            with open(filepath, 'wb') as f:
                f.write(resp.content)
            print(f"    ✅ Saved: {filename} ({len(resp.content)} bytes)")
            return True
    except Exception as e:
        print(f"    {source_name} error: {e}")
    return False

def try_football_data(team_name, crest_id):
    url = f"https://crests.football-data.org/{crest_id}.png"
    print(f"    Football-Data.org ID {crest_id}...")
    return download_and_save(url, team_name, "Football-Data.org")

def try_thesportsdb(team_name, search_term=None):
    """Try TheSportsDB for logo"""
    search = search_term or team_name
    try:
        url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={search.replace(' ', '_')}"
        resp = requests.get(url, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            if data.get('teams') and len(data['teams']) > 0:
                badge = data['teams'][0].get('strBadge')
                if badge:
                    print(f"    TheSportsDB: found badge URL")
                    return download_and_save(badge, team_name, "TheSportsDB")
    except Exception as e:
        print(f"    TheSportsDB error: {e}")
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
            if try_football_data(team, crest_id):
                success += 1
                continue
        else:
            print(f"  No Football-Data.org ID found for {nt}")

        # Try TheSportsDB with exact name
        if try_thesportsdb(team):
            success += 1
            continue

        # Try TheSportsDB with variations
        variations = [
            team.replace("'", ""),
            team.replace("St ", "St. "),
            team.replace("St.", "St "),
            team.replace("FC ", ""),
            team.replace("AFC ", ""),
            team.replace("Real ", ""),
            team.replace("Athletic ", ""),
            team.replace("Deportivo ", ""),
            team.replace("Nott'm", "Nottingham"),
            team.replace("Sp ", "Sporting "),
            team.replace("Ath ", "Athletic "),
        ]
        found = False
        for var in variations:
            print(f"    TheSportsDB variant: {var}...")
            if try_thesportsdb(team, var):
                success += 1
                found = True
                break

        if not found:
            failed.append(team)

        time.sleep(0.3)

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