#!/usr/bin/env python3
"""
Download official competition logos for Radar do Golo.
Uses alternative sources that allow hotlinking.
"""

import os
import requests
from PIL import Image
import io

# Competition logos mapping - using alternative sources
COMPETITION_LOGOS = {
    # UEFA Competitions - use official CDN or alternative
    "liga_dos_campeoes": "https://img.uefa.com/imgml/TP/champions-league/logo.png",
    "liga_europa": "https://img.uefa.com/imgml/TP/europa-league/logo.png",
    "liga_conferencia": "https://img.uefa.com/imgml/TP/europa-conference-league/logo.png",
    "liga_das_nacoes": "https://img.uefa.com/imgml/TP/nations-league/logo.png",

    # Top 5 Leagues
    "premier_league": "https://resources.premierleague.com/premierleague/photo/2021/05/21/7b54b8d2-5e3a-4c1d-9c8e-5f1a2b3c4d5e/PL_Primary_Logo.png",
    "la_liga": "https://www.laliga.com/sites/default/files/2022-01/LaLiga_Santander_Logo_Horizontal_RGB.png",
    "serie_a": "https://cdn.sport.sky.it/images/2021/07/08/serie-a-logo.png",
    "bundesliga": "https://www.bundesliga.com/assets/logos/bundesliga-logo-512.png",
    "ligue_1": "https://www.ligue1.fr/sites/default/files/2022-07/ligue1-uber-eats-logo.png",

    # Portugal
    "liga_portugal": "https://www.ligaportugal.pt/wp-content/uploads/2022/07/liga-portugal-logo.png",
    "liga_portugal_2": "https://www.ligaportugal.pt/wp-content/uploads/2022/07/liga-portugal-logo.png",

    # Other Major Leagues
    "eredivisie": "https://www.eredivisie.nl/wp-content/themes/eredivisie/assets/images/logo-eredivisie.svg",
    "championship": "https://www.efl.com/siteassets/efl-logos/championship-logo.png",
    "brasileirao": "https://www.cbf.com.br/sites/default/files/2022-05/brasileirao-serie-a-logo.png",
    "liga_argentina": "https://www.ligaprofesional.ar/sites/default/files/2022-02/logo-lpf.png",
    "liga_turca": "https://www.tff.org/default.aspx?pageID=1075&ft=logo",
    "liga_belga": "https://www.proleague.be/sites/default/files/2022-07/pro-league-logo.png",
    "liga_escocesa": "https://spfl.co.uk/sites/default/files/2022-07/spfl-logo.png",
    "mls": "https://www.mlssoccer.com/sites/default/files/2022-02/MLS_Primary_Logo_RGB.png",
    "2_bundesliga": "https://www.bundesliga.com/assets/logos/2-bundesliga-logo-512.png",
    "liga_3": "https://www.dfb.de/assets/logos/3-liga-logo.png",

    # National Cups
    "taca_de_portugal": "https://www.fpf.pt/sites/default/files/2022-07/taca-portugal-logo.png",
    "taca_da_liga": "https://www.ligaportugal.pt/wp-content/uploads/2022/07/taca-da-liga-logo.png",
    "taca_de_inglaterra": "https://www.thefa.com/sites/default/files/2022-07/fa-cup-logo.png",
    "taca_da_liga_inglesa": "https://www.efl.com/siteassets/efl-logos/carabao-cup-logo.png",
    "taca_de_espanha": "https://www.rfef.es/sites/default/files/2022-07/copa-del-rey-logo.png",
    "taca_de_italia": "https://www.figc.it/sites/default/files/2022-07/coppa-italia-logo.png",
    "taca_da_alemanha": "https://www.dfb.de/assets/logos/dfb-pokal-logo.png",
    "taca_de_franca": "https://www.fff.fr/sites/default/files/2022-07/coupe-de-france-logo.png",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download image and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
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