#!/usr/bin/env python3
"""
Retry downloading failed competition logos from TheSportsDB.
"""

import os
import time
import requests
from PIL import Image
import io

# Competition IDs for failed ones
COMPETITION_IDS = {
    "liga_das_nacoes": 4664,
    "liga_portugal_2": 4345,
    "eredivisie": 4337,
    "championship": 4329,
    "brasileirao": 4397,
    "liga_argentina": 4353,
    "liga_turca": 4346,
    "liga_belga": 4341,
    "liga_escocesa": 4343,
    "mls": 4347,
    "2_bundesliga": 4330,
    "liga_3": 4405,
    "taca_de_portugal": 4510,
    "taca_da_liga": 4509,
    "taca_de_inglaterra": 4480,
    "taca_da_liga_inglesa": 4482,
    "taca_de_espanha": 4557,
    "taca_de_italia": 4517,
    "taca_da_alemanha": 4472,
    "taca_de_franca": 4531,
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
    print("Retrying failed competition logos from TheSportsDB...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, league_id in COMPETITION_IDS.items():
        if download_and_convert(name, league_id):
            success += 1
        else:
            failed += 1
        time.sleep(2)  # Rate limiting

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