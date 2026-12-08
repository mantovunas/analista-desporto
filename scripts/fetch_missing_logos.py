#!/usr/bin/env python3
"""
Fetch missing team logos from seeklogo.com
"""

import os
import re
import csv
import unicodedata
import time
import requests
from pathlib import Path
from urllib.parse import quote_plus

ICON_DIR = Path("C:/Users/marrt/Documents/analista-desporto/icons/clubs")
FIXTURES_CSV = Path("C:/Users/marrt/Documents/analista-desporto/historico/fixtures.csv")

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

def search_seeklogo(team_name):
    """Search seeklogo.com for a team logo"""
    # Clean team name for search
    search_name = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?', '', team_name, flags=re.IGNORECASE)
    search_name = re.sub(r'\s+', ' ', search_name).strip()

    # Try variations
    variations = [
        search_name,
        search_name + " logo",
        search_name + " football club logo",
        team_name + " logo",
    ]

    for var in variations:
        try:
            url = f"https://seeklogo.com/search?q={quote_plus(var)}"
            headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
            resp = requests.get(url, headers=headers, timeout=10)

            if resp.status_code == 200:
                # Look for first logo link
                logo_pattern = r'href="(/brand/[^"]+\.png)"'
                matches = re.findall(logo_pattern, resp.text)
                if matches:
                    logo_url = "https://seeklogo.com" + matches[0]
                    return logo_url
        except Exception as e:
            print(f"  Error searching for {var}: {e}")
            continue

    return None

def download_logo(team_name, logo_url):
    """Download and save logo as PNG"""
    try:
        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        resp = requests.get(logo_url, headers=headers, timeout=15)

        if resp.status_code == 200:
            # Save with normalized filename
            filename = normalize_team(team_name) + ".png"
            filepath = ICON_DIR / filename
            with open(filepath, 'wb') as f:
                f.write(resp.content)
            print(f"  ✅ Saved: {filename}")
            return True
    except Exception as e:
        print(f"  ❌ Error downloading {team_name}: {e}")
    return False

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

    print("\n📥 Fetching missing logos from seeklogo.com...")
    success = 0

    for team in missing:
        print(f"\n🔍 {team}...")
        logo_url = search_seeklogo(team)
        if logo_url:
            print(f"  Found: {logo_url}")
            if download_logo(team, logo_url):
                success += 1
        else:
            print(f"  ❌ Not found on seeklogo.com")
        time.sleep(1)  # Be nice to the server

    print(f"\n✅ Successfully downloaded: {success}/{len(missing)} logos")

if __name__ == "__main__":
    main()