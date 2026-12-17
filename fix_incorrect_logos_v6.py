#!/usr/bin/env python3
"""
Fix incorrect competition logos using reliable sources that work.
"""

import os
import requests
from PIL import Image
import io
import cairosvg

# Use reliable sources - try multiple approaches
INCORRECT_LOGOS = {
    "liga_dos_campeoes": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/uefa_champions_league.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/uefa_champions_league.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/uefa_champions_league.svg",
    ],
    "liga_conferencia": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/uefa_europa_conference_league.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/uefa_europa_conference_league.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/uefa_europa_conference_league.svg",
    ],
    "2_bundesliga": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/2_bundesliga.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/2_bundesliga.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/2_bundesliga.svg",
    ],
    "brasileirao": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/brasileirao_serie_a.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/brasileirao_serie_a.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/brasileirao_serie_a.svg",
    ],
    "liga_3": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/3_liga.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/3_liga.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/3_liga.svg",
    ],
    "liga_turca": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/super_lig.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/super_lig.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/super_lig.svg",
    ],
    "mls": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/mls.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/mls.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/mls.svg",
    ],
}

# Missing logos
MISSING_LOGOS = {
    "liga_das_nacoes": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/uefa_nations_league.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/uefa_nations_league.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/uefa_nations_league.svg",
    ],
    "liga_portugal_2": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/liga_portugal_2.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/liga_portugal_2.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/liga_portugal_2.svg",
    ],
    "liga_argentina": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/liga_argentina.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/liga_argentina.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/liga_argentina.svg",
    ],
    "liga_belga": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/belgian_pro_league.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/belgian_pro_league.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/belgian_pro_league.svg",
    ],
    "liga_escocesa": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/scottish_premiership.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/scottish_premiership.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/scottish_premiership.svg",
    ],
    "taca_da_liga": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/taca_da_liga.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/taca_da_liga.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/taca_da_liga.svg",
    ],
    "taca_de_inglaterra": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/fa_cup.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/fa_cup.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/fa_cup.svg",
    ],
    "taca_da_liga_inglesa": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/efl_cup.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/efl_cup.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/efl_cup.svg",
    ],
    "taca_de_espanha": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/copa_del_rey.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/copa_del_rey.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/copa_del_rey.svg",
    ],
    "taca_de_italia": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/coppa_italia.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/coppa_italia.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/coppa_italia.svg",
    ],
    "taca_da_alemanha": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/dfb_pokal.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/dfb_pokal.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/dfb_pokal.svg",
    ],
    "taca_de_franca": [
        "https://raw.githubusercontent.com/football-data/logos/master/competitions/coupe_de_france.svg",
        "https://raw.githubusercontent.com/sport-logos/sport-logos/main/football/coupe_de_france.svg",
        "https://cdn.jsdelivr.net/gh/sport-logos/sport-logos/football/coupe_de_france.svg",
    ],
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def try_download_and_convert(name, urls):
    """Try multiple URLs until one works"""
    for url in urls:
        try:
            print(f"  Trying: {url}")
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            }

            response = requests.get(url, headers=headers, timeout=15)

            if response.status_code != 200:
                continue

            # Convert SVG to PNG using cairosvg
            png_data = cairosvg.svg2png(bytestring=response.content, output_width=256, output_height=256)
            img = Image.open(io.BytesIO(png_data))

            if img.mode != 'RGBA':
                img = img.convert('RGBA')

            # Create square canvas with transparency
            canvas = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
            x = (256 - img.width) // 2
            y = (256 - img.height) // 2
            canvas.paste(img, (x, y), img)

            # Save as WebP
            output_path = os.path.join(OUTPUT_DIR, f"{name}.webp")
            canvas.save(output_path, 'WEBP', quality=85, method=6)
            print(f"  ✓ Saved to {output_path} (from {url})")
            return True

        except Exception as e:
            print(f"  ✗ Failed: {e}")
            continue

    return False

def main():
    print("Fixing incorrect and downloading missing competition logos...")
    print("=" * 50)

    success = 0
    failed = 0

    # Fix incorrect logos
    print("\n--- Fixing incorrect logos ---")
    for name, urls in INCORRECT_LOGOS.items():
        print(f"\n{name}:")
        if try_download_and_convert(name, urls):
            success += 1
        else:
            failed += 1

    # Download missing logos
    print("\n--- Downloading missing logos ---")
    for name, urls in MISSING_LOGOS.items():
        print(f"\n{name}:")
        if try_download_and_convert(name, urls):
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