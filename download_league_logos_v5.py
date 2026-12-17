#!/usr/bin/env python3
"""
Download competition logos using TheSportsDB API (already used in project).
"""

import os
import requests
from PIL import Image
import io

# Competition IDs from TheSportsDB
COMPETITION_IDS = {
    # UEFA Competitions
    "liga_dos_campeoes": 4595,  # Champions League
    "liga_europa": 4481,  # Europa League
    "liga_conferencia": 4619,  # Europa Conference League
    "liga_das_nacoes": 4664,  # Nations League

    # Top 5 Leagues
    "premier_league": 4328,  # Premier League
    "la_liga": 4335,  # La Liga
    "serie_a": 4332,  # Serie A
    "bundesliga": 4331,  # Bundesliga
    "ligue_1": 4334,  # Ligue 1

    # Portugal
    "liga_portugal": 4344,  # Primeira Liga
    "liga_portugal_2": 4345,  # Liga Portugal 2

    # Other Major Leagues
    "eredivisie": 4337,  # Eredivisie
    "championship": 4329,  # Championship
    "brasileirao": 4397,  # Brasileirão
    "liga_argentina": 4353,  # Liga Profesional Argentina
    "liga_turca": 4346,  # Süper Lig
    "liga_belga": 4341,  # Belgian Pro League
    "liga_escocesa": 4343,  # Scottish Premiership
    "mls": 4347,  # MLS
    "2_bundesliga": 4330,  # 2. Bundesliga
    "liga_3": 4405,  # 3. Liga

    # National Cups
    "taca_de_portugal": 4510,  # Taça de Portugal
    "taca_da_liga": 4509,  # Taça da Liga
    "taca_de_inglaterra": 4480,  # FA Cup
    "taca_da_liga_inglesa": 4482,  # League Cup
    "taca_de_espanha": 4557,  # Copa del Rey
    "taca_de_italia": 4517,  # Coppa Italia
    "taca_da_alemanha": 4472,  # DFB-Pokal
    "taca_de_franca": 4531,  # Coupe de France
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, league_id):
    """Download badge from TheSportsDB and convert to WebP"""
    try:
        print(f"Downloading {name} (ID: {league_id})...")
        url = f"https://www.thesportsdb.com/api/v1/json/123/lookupleague.php?id={league_id}"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        response = requests.get(url, headers=headers, timeout=30)
        response.raise_for_status()

        data = response.json()
        leagues = data.get('leagues', [])
        if not leagues:
            print(f"  ✗ No league data found")
            return False

        league = leagues[0]
        badge_url = league.get('strBadge') or league.get('strLogo') or league.get('strTrophy')

        if not badge_url:
            print(f"  ✗ No badge/logo/trophy URL found")
            return False

        print(f"  Found badge: {badge_url}")

        # Download the badge
        response2 = requests.get(badge_url, headers=headers, timeout=30)
        response2.raise_for_status()

        # Open with PIL
        img = Image.open(io.BytesIO(response2.content))

        # Convert to RGBA if not already
        if img.mode != 'RGBA':
            img = img.convert('RGBA')

        # Resize to standard size (256x256) maintaining aspect ratio
        img.thumbnail((256, 256), Image.Resampling.LANCZOS)

        # Create square canvas with transparency
        canvas = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
        x = (256 - img.width) // 2
        y = (256 - img.height) // 2
        canvas.paste(img, (x, y), img if img.mode == 'RGBA' else None)

        # Save as WebP
        output_path = os.path.join(OUTPUT_DIR, f"{name}.webp")
        canvas.save(output_path, 'WEBP', quality=85, method=6)
        print(f"  ✓ Saved to {output_path}")
        return True

    except Exception as e:
        print(f"  ✗ Failed: {e}")
        return False

def main():
    print("Downloading competition logos from TheSportsDB...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, league_id in COMPETITION_IDS.items():
        if download_and_convert(name, league_id):
            success += 1
        else:
            failed += 1

    print("=" * 50)
    print(f"Completed: {success} successful, {failed} failed")

    # List created files
    print("\nCreated files:")
    for f in sorted(os.listdir(OUTPUT_DIR)):
        if f.endswith('.webp'):
            path = os.path.join(OUTPUT_DIR, f)
            size = os.path.getsize(path)
            print(f"  {f} ({size:,} bytes)")

if __name__ == "__main__":
    main()