#!/usr/bin/env python3
"""
Fix incorrect competition logos using a reliable GitHub repository with official logos.
"""

import os
import requests
from PIL import Image
import io

# Use official logos from football-data/logos repository
# This repo has official competition logos
INCORRECT_LOGOS = {
    "liga_dos_campeoes": "https://raw.githubusercontent.com/football-data/logos/main/competitions/uefa_champions_league.svg",
    "liga_conferencia": "https://raw.githubusercontent.com/football-data/logos/main/competitions/uefa_europa_conference_league.svg",
    "2_bundesliga": "https://raw.githubusercontent.com/football-data/logos/main/competitions/2_bundesliga.svg",
    "brasileirao": "https://raw.githubusercontent.com/football-data/logos/main/competitions/brasileirao_serie_a.svg",
    "liga_3": "https://raw.githubusercontent.com/football-data/logos/main/competitions/3_liga.svg",
    "liga_turca": "https://raw.githubusercontent.com/football-data/logos/main/competitions/super_lig.svg",
    "mls": "https://raw.githubusercontent.com/football-data/logos/main/competitions/mls.svg",
}

# Missing logos
MISSING_LOGOS = {
    "liga_das_nacoes": "https://raw.githubusercontent.com/football-data/logos/main/competitions/uefa_nations_league.svg",
    "liga_portugal_2": "https://raw.githubusercontent.com/football-data/logos/main/competitions/liga_portugal_2.svg",
    "liga_argentina": "https://raw.githubusercontent.com/football-data/logos/main/competitions/liga_argentina.svg",
    "liga_belga": "https://raw.githubusercontent.com/football-data/logos/main/competitions/belgian_pro_league.svg",
    "liga_escocesa": "https://raw.githubusercontent.com/football-data/logos/main/competitions/scottish_premiership.svg",
    "taca_da_liga": "https://raw.githubusercontent.com/football-data/logos/main/competitions/taca_da_liga.svg",
    "taca_de_inglaterra": "https://raw.githubusercontent.com/football-data/logos/main/competitions/fa_cup.svg",
    "taca_da_liga_inglesa": "https://raw.githubusercontent.com/football-data/logos/main/competitions/efl_cup.svg",
    "taca_de_espanha": "https://raw.githubusercontent.com/football-data/logos/main/competitions/copa_del_rey.svg",
    "taca_de_italia": "https://raw.githubusercontent.com/football-data/logos/main/competitions/coppa_italia.svg",
    "taca_da_alemanha": "https://raw.githubusercontent.com/football-data/logos/main/competitions/dfb_pokal.svg",
    "taca_de_franca": "https://raw.githubusercontent.com/football-data/logos/main/competitions/coupe_de_france.svg",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_svg_and_convert(name, url):
    """Download SVG from GitHub and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        }

        response = requests.get(url, headers=headers, timeout=30)

        if response.status_code != 200:
            raise Exception(f"Failed to download: {response.status_code}")

        # Convert SVG to PNG using cairosvg
        import cairosvg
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
        print(f"  ✓ Saved to {output_path}")
        return True

    except Exception as e:
        print(f"  ✗ Failed: {e}")
        return False

def main():
    print("Fixing incorrect and downloading missing competition logos...")
    print("=" * 50)

    success = 0
    failed = 0

    # Fix incorrect logos
    print("\n--- Fixing incorrect logos ---")
    for name, url in INCORRECT_LOGOS.items():
        if download_svg_and_convert(name, url):
            success += 1
        else:
            failed += 1

    # Download missing logos
    print("\n--- Downloading missing logos ---")
    for name, url in MISSING_LOGOS.items():
        if download_svg_and_convert(name, url):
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