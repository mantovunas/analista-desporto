#!/usr/bin/env python3
"""
Download competition logos using reliable CDN sources.
Uses Wikimedia with proper headers and fallback to other sources.
"""

import os
import requests
from PIL import Image
import io

# Competition logos mapping - using reliable sources
COMPETITION_LOGOS = {
    # UEFA Competitions - use Wikimedia with proper referrer
    "liga_dos_campeoes": "https://upload.wikimedia.org/wikipedia/en/b/b4/UEFA_Champions_League_logo.svg",
    "liga_europa": "https://upload.wikimedia.org/wikipedia/en/d/d3/UEFA_Europa_League_logo.svg",
    "liga_conferencia": "https://upload.wikimedia.org/wikipedia/en/f/fc/UEFA_Europa_Conference_League_logo.svg",
    "liga_das_nacoes": "https://upload.wikimedia.org/wikipedia/en/3/38/UEFA_Nations_League_logo.svg",

    # Top 5 Leagues
    "premier_league": "https://upload.wikimedia.org/wikipedia/en/f/f2/Premier_League_Logo.svg",
    "la_liga": "https://upload.wikimedia.org/wikipedia/en/1/17/LaLiga_logo.svg",
    "serie_a": "https://upload.wikimedia.org/wikipedia/en/b/b4/Serie_A_logo_2016-2021.svg",
    "bundesliga": "https://upload.wikimedia.org/wikipedia/commons/6/63/Bundesliga_logo.svg",
    "ligue_1": "https://upload.wikimedia.org/wikipedia/en/b/ba/Ligue_1_Uber_Eats_logo.svg",

    # Portugal
    "liga_portugal": "https://upload.wikimedia.org/wikipedia/en/5/5b/Primeira_Liga_logo.svg",
    "liga_portugal_2": "https://upload.wikimedia.org/wikipedia/en/5/5b/Primeira_Liga_logo.svg",

    # Other Major Leagues
    "eredivisie": "https://upload.wikimedia.org/wikipedia/en/0/04/Eredivisie_logo.svg",
    "championship": "https://upload.wikimedia.org/wikipedia/en/5/57/English_Football_League_Championship_logo.svg",
    "brasileirao": "https://upload.wikimedia.org/wikipedia/pt/4/4a/Campeonato_Brasileiro_de_Futebol_S%C3%A9rie_A_logo.svg",
    "liga_argentina": "https://upload.wikimedia.org/wikipedia/en/2/2e/Liga_Profesional_de_F%C3%BAtbol_logo.svg",
    "liga_turca": "https://upload.wikimedia.org/wikipedia/en/b/b9/S%C3%BCper_Lig_logo.svg",
    "liga_belga": "https://upload.wikimedia.org/wikipedia/en/9/9a/Belgian_Pro_League_logo.svg",
    "liga_escocesa": "https://upload.wikimedia.org/wikipedia/en/5/5a/Scottish_Professional_Football_League_logo.svg",
    "mls": "https://upload.wikimedia.org/wikipedia/en/d/d4/Major_League_Soccer_logo.svg",
    "2_bundesliga": "https://upload.wikimedia.org/wikipedia/commons/6/63/Bundesliga_logo.svg",
    "liga_3": "https://upload.wikimedia.org/wikipedia/de/8/8e/3._Liga_Logo.svg",

    # National Cups
    "taca_de_portugal": "https://upload.wikimedia.org/wikipedia/pt/4/4a/Ta%C3%A7a_de_Portugal_logo.svg",
    "taca_da_liga": "https://upload.wikimedia.org/wikipedia/pt/8/88/Ta%C3%A7a_da_Liga_logo.svg",
    "taca_de_inglaterra": "https://upload.wikimedia.org/wikipedia/en/5/5b/FA_Cup_logo.svg",
    "taca_da_liga_inglesa": "https://upload.wikimedia.org/wikipedia/en/d/d1/EFL_Cup_logo.svg",
    "taca_de_espanha": "https://upload.wikimedia.org/wikipedia/en/0/04/Copa_del_Rey_logo.svg",
    "taca_de_italia": "https://upload.wikimedia.org/wikipedia/en/8/86/Coppa_Italia_logo.svg",
    "taca_da_alemanha": "https://upload.wikimedia.org/wikipedia/en/f/fb/DFB-Pokal_Logo.svg",
    "taca_de_franca": "https://upload.wikimedia.org/wikipedia/en/7/7d/Coupe_de_France_logo.svg",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download SVG and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
        }
        response = requests.get(url, headers=headers, timeout=30)
        response.raise_for_status()

        # For SVG, we need to convert using PIL (requires cairosvg or similar)
        # Let's try to use the PNG thumbnail instead
        png_url = url.replace('.svg', '.png')
        if 'thumb' not in png_url:
            # Get the thumbnail URL
            png_url = url.replace('.svg', '/512px.png').replace('/wiki/', '/wikipedia/').replace('.svg', '.svg/512px.png')

        # Actually, let's try direct thumbnail
        png_url = url.replace('.svg', '/512px.png')
        if 'commons.wikimedia' in url:
            png_url = url.replace('commons.wikimedia.org/wiki/', 'commons.wikimedia.org/wiki/').replace('.svg', '.svg/512px.png')
        else:
            png_url = url.replace('.svg', '.svg/512px.png')

        print(f"  Trying PNG: {png_url}")
        response2 = requests.get(png_url, headers=headers, timeout=30)
        if response2.status_code == 200:
            img = Image.open(io.BytesIO(response2.content))
        else:
            # Try alternative thumbnail
            png_url = url.replace('.svg', '/256px.png')
            response2 = requests.get(png_url, headers=headers, timeout=30)
            if response2.status_code == 200:
                img = Image.open(io.BytesIO(response2.content))
            else:
                raise Exception(f"Failed to get PNG thumbnail: {response2.status_code}")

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