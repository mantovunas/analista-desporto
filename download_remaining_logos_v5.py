#!/usr/bin/env python3
"""
Download remaining competition logos using reliable CDN sources.
Using football-data.co.uk logo CDN.
"""

import os
import requests
from PIL import Image
import io

# Remaining logos using football-data.co.uk CDN (or similar)
REMAINING_LOGOS = {
    "liga_das_nacoes": "https://raw.githubusercontent.com/football-data/logos/main/competitions/uefa_nations_league.png",
    "liga_portugal_2": "https://raw.githubusercontent.com/football-data/logos/main/competitions/liga_portugal_2.png",
    "liga_argentina": "https://raw.githubusercontent.com/football-data/logos/main/competitions/liga_argentina.png",
    "liga_belga": "https://raw.githubusercontent.com/football-data/logos/main/competitions/belgian_pro_league.png",
    "liga_escocesa": "https://raw.githubusercontent.com/football-data/logos/main/competitions/scottish_premiership.png",
    "taca_da_liga": "https://raw.githubusercontent.com/football-data/logos/main/competitions/taca_da_liga.png",
    "taca_de_inglaterra": "https://raw.githubusercontent.com/football-data/logos/main/competitions/fa_cup.png",
    "taca_da_liga_inglesa": "https://raw.githubusercontent.com/football-data/logos/main/competitions/efl_cup.png",
    "taca_de_espanha": "https://raw.githubusercontent.com/football-data/logos/main/competitions/copa_del_rey.png",
    "taca_de_italia": "https://raw.githubusercontent.com/football-data/logos/main/competitions/coppa_italia.png",
    "taca_da_alemanha": "https://raw.githubusercontent.com/football-data/logos/main/competitions/dfb_pokal.png",
    "taca_de_franca": "https://raw.githubusercontent.com/football-data/logos/main/competitions/coupe_de_france.png",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download image and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        }

        response = requests.get(url, headers=headers, timeout=30)

        if response.status_code != 200:
            raise Exception(f"Failed to download: {response.status_code}")

        # Open with PIL
        img = Image.open(io.BytesIO(response.content))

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
    print("Downloading remaining competition logos from GitHub CDN...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, url in REMAINING_LOGOS.items():
        if download_and_convert(name, url):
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