#!/usr/bin/env python3
"""
Download competition logos using reliable CDN sources that allow hotlinking.
Uses sport-logos and other CDN sources.
"""

import os
import requests
from PIL import Image
import io

# Competition logos mapping - using reliable CDN sources
COMPETITION_LOGOS = {
    # UEFA Competitions - use UEFA's own CDN
    "liga_dos_campeoes": "https://uefaassets.uefa.com/img/logo/champions-league/logo.png",
    "liga_europa": "https://uefaassets.uefa.com/img/logo/europa-league/logo.png",
    "liga_conferencia": "https://uefaassets.uefa.com/img/logo/europa-conference-league/logo.png",
    "liga_das_nacoes": "https://uefaassets.uefa.com/img/logo/nations-league/logo.png",

    # Top 5 Leagues - use football-data.co.uk or similar
    "premier_league": "https://assets.espn.com/logos/leagues/500/eng.1.png",
    "la_liga": "https://assets.espn.com/logos/leagues/500/esp.1.png",
    "serie_a": "https://assets.espn.com/logos/leagues/500/ita.1.png",
    "bundesliga": "https://assets.espn.com/logos/leagues/500/ger.1.png",
    "ligue_1": "https://assets.espn.com/logos/leagues/500/fra.1.png",

    # Portugal
    "liga_portugal": "https://assets.espn.com/logos/leagues/500/por.1.png",
    "liga_portugal_2": "https://assets.espn.com/logos/leagues/500/por.2.png",

    # Other Major Leagues
    "eredivisie": "https://assets.espn.com/logos/leagues/500/ned.1.png",
    "championship": "https://assets.espn.com/logos/leagues/500/eng.2.png",
    "brasileirao": "https://assets.espn.com/logos/leagues/500/bra.1.png",
    "liga_argentina": "https://assets.espn.com/logos/leagues/500/arg.1.png",
    "liga_turca": "https://assets.espn.com/logos/leagues/500/tur.1.png",
    "liga_belga": "https://assets.espn.com/logos/leagues/500/bel.1.png",
    "liga_escocesa": "https://assets.espn.com/logos/leagues/500/sco.1.png",
    "mls": "https://assets.espn.com/logos/leagues/500/usa.1.png",
    "2_bundesliga": "https://assets.espn.com/logos/leagues/500/ger.2.png",
    "liga_3": "https://assets.espn.com/logos/leagues/500/ger.3.png",

    # National Cups
    "taca_de_portugal": "https://assets.espn.com/logos/leagues/500/por.taca.portugal.png",
    "taca_da_liga": "https://assets.espn.com/logos/leagues/500/por.taca.liga.png",
    "taca_de_inglaterra": "https://assets.espn.com/logos/leagues/500/eng.fa.png",
    "taca_da_liga_inglesa": "https://assets.espn.com/logos/leagues/500/eng.league_cup.png",
    "taca_de_espanha": "https://assets.espn.com/logos/leagues/500/esp.copa_del_rey.png",
    "taca_de_italia": "https://assets.espn.com/logos/leagues/500/ita.coppa_italia.png",
    "taca_da_alemanha": "https://assets.espn.com/logos/leagues/500/ger.dfb_pokal.png",
    "taca_de_franca": "https://assets.espn.com/logos/leagues/500/fra.coupe_de_france.png",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download image and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.espn.com/',
        }
        response = requests.get(url, headers=headers, timeout=30)
        response.raise_for_status()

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
    print("Downloading competition logos...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, url in COMPETITION_LOGOS.items():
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