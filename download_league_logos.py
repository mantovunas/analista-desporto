#!/usr/bin/env python3
"""
Download official competition logos for Radar do Golo.
Saves as WebP format in icons/leagues/
"""

import os
import requests
from PIL import Image
import io

# Competition logos mapping - official sources
COMPETITION_LOGOS = {
    # UEFA Competitions
    "liga_dos_campeoes": "https://upload.wikimedia.org/wikipedia/en/thumb/b/b4/UEFA_Champions_League_logo.svg/512px-UEFA_Champions_League_logo.svg.png",
    "liga_europa": "https://upload.wikimedia.org/wikipedia/en/thumb/d/d3/UEFA_Europa_League_logo.svg/512px-UEFA_Europa_League_logo.svg.png",
    "liga_conferencia": "https://upload.wikimedia.org/wikipedia/en/thumb/f/fc/UEFA_Europa_Conference_League_logo.svg/512px-UEFA_Europa_Conference_League_logo.svg.png",
    "liga_das_nacoes": "https://upload.wikimedia.org/wikipedia/en/thumb/3/38/UEFA_Nations_League_logo.svg/512px-UEFA_Nations_League_logo.svg.png",

    # Top 5 Leagues
    "premier_league": "https://upload.wikimedia.org/wikipedia/en/thumb/f/f2/Premier_League_Logo.svg/512px-Premier_League_Logo.svg.png",
    "la_liga": "https://upload.wikimedia.org/wikipedia/en/thumb/1/17/LaLiga_logo.svg/512px-LaLiga_logo.svg.png",
    "serie_a": "https://upload.wikimedia.org/wikipedia/en/thumb/b/b4/Serie_A_logo_2016-2021.svg/512px-Serie_A_logo_2016-2021.svg.png",
    "bundesliga": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Bundesliga_logo.svg/512px-Bundesliga_logo.svg.png",
    "ligue_1": "https://upload.wikimedia.org/wikipedia/en/thumb/b/ba/Ligue_1_Uber_Eats_logo.svg/512px-Ligue_1_Uber_Eats_logo.svg.png",

    # Portugal
    "liga_portugal": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5b/Primeira_Liga_logo.svg/512px-Primeira_Liga_logo.svg.png",
    "liga_portugal_2": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5b/Primeira_Liga_logo.svg/512px-Primeira_Liga_logo.svg.png",  # Same logo for Liga 2

    # Other Major Leagues
    "eredivisie": "https://upload.wikimedia.org/wikipedia/en/thumb/0/04/Eredivisie_logo.svg/512px-Eredivisie_logo.svg.png",
    "championship": "https://upload.wikimedia.org/wikipedia/en/thumb/5/57/English_Football_League_Championship_logo.svg/512px-English_Football_League_Championship_logo.svg.png",
    "brasileirao": "https://upload.wikimedia.org/wikipedia/pt/thumb/4/4a/Campeonato_Brasileiro_de_Futebol_S%C3%A9rie_A_logo.svg/512px-Campeonato_Brasileiro_de_Futebol_S%C3%A9rie_A_logo.svg.png",
    "liga_argentina": "https://upload.wikimedia.org/wikipedia/en/thumb/2/2e/Liga_Profesional_de_F%C3%BAtbol_logo.svg/512px-Liga_Profesional_de_F%C3%BAtbol_logo.svg.png",
    "liga_turca": "https://upload.wikimedia.org/wikipedia/en/thumb/b/b9/S%C3%BCper_Lig_logo.svg/512px-S%C3%BCper_Lig_logo.svg.png",
    "liga_belga": "https://upload.wikimedia.org/wikipedia/en/thumb/9/9a/Belgian_Pro_League_logo.svg/512px-Belgian_Pro_League_logo.svg.png",
    "liga_escocesa": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5a/Scottish_Professional_Football_League_logo.svg/512px-Scottish_Professional_Football_League_logo.svg.png",
    "mls": "https://upload.wikimedia.org/wikipedia/en/thumb/d/d4/Major_League_Soccer_logo.svg/512px-Major_League_Soccer_logo.svg.png",
    "2_bundesliga": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Bundesliga_logo.svg/512px-Bundesliga_logo.svg.png",  # Same as Bundesliga
    "liga_3": "https://upload.wikimedia.org/wikipedia/de/thumb/8/8e/3._Liga_Logo.svg/512px-3._Liga_Logo.svg.png",

    # National Cups
    "taca_de_portugal": "https://upload.wikimedia.org/wikipedia/pt/thumb/4/4a/Ta%C3%A7a_de_Portugal_logo.svg/512px-Ta%C3%A7a_de_Portugal_logo.svg.png",
    "taca_da_liga": "https://upload.wikimedia.org/wikipedia/pt/thumb/8/88/Ta%C3%A7a_da_Liga_logo.svg/512px-Ta%C3%A7a_da_Liga_logo.svg.png",
    "taca_de_inglaterra": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5b/FA_Cup_logo.svg/512px-FA_Cup_logo.svg.png",
    "taca_da_liga_inglesa": "https://upload.wikimedia.org/wikipedia/en/thumb/d/d1/EFL_Cup_logo.svg/512px-EFL_Cup_logo.svg.png",
    "taca_de_espanha": "https://upload.wikimedia.org/wikipedia/en/thumb/0/04/Copa_del_Rey_logo.svg/512px-Copa_del_Rey_logo.svg.png",
    "taca_de_italia": "https://upload.wikimedia.org/wikipedia/en/thumb/8/86/Coppa_Italia_logo.svg/512px-Coppa_Italia_logo.svg.png",
    "taca_da_alemanha": "https://upload.wikimedia.org/wikipedia/en/thumb/f/fb/DFB-Pokal_Logo.svg/512px-DFB-Pokal_Logo.svg.png",
    "taca_de_franca": "https://upload.wikimedia.org/wikipedia/en/thumb/7/7d/Coupe_de_France_logo.svg/512px-Coupe_de_France_logo.svg.png",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download image and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        response = requests.get(url, timeout=30)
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