#!/usr/bin/env python3
"""
Download remaining competition logos using proper Wikimedia thumbnail URLs.
"""

import os
import requests
from PIL import Image
import io

# Remaining logos with proper Wikimedia thumbnail URLs
REMAINING_LOGOS = {
    "liga_das_nacoes": "https://upload.wikimedia.org/wikipedia/en/thumb/3/38/UEFA_Nations_League_logo.svg/256px-UEFA_Nations_League_logo.svg.png",
    "liga_portugal_2": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5b/Primeira_Liga_logo.svg/256px-Primeira_Liga_logo.svg.png",
    "liga_argentina": "https://upload.wikimedia.org/wikipedia/en/thumb/2/2e/Liga_Profesional_de_F%C3%BAtbol_logo.svg/256px-Liga_Profesional_de_F%C3%BAtbol_logo.svg.png",
    "liga_belga": "https://upload.wikimedia.org/wikipedia/en/thumb/9/9a/Belgian_Pro_League_logo.svg/256px-Belgian_Pro_League_logo.svg.png",
    "liga_escocesa": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5a/Scottish_Professional_Football_League_logo.svg/256px-Scottish_Professional_Football_League_logo.svg.png",
    "taca_da_liga": "https://upload.wikimedia.org/wikipedia/pt/thumb/8/88/Ta%C3%A7a_da_Liga_logo.svg/256px-Ta%C3%A7a_da_Liga_logo.svg.png",
    "taca_de_inglaterra": "https://upload.wikimedia.org/wikipedia/en/thumb/5/5b/FA_Cup_logo.svg/256px-FA_Cup_logo.svg.png",
    "taca_da_liga_inglesa": "https://upload.wikimedia.org/wikipedia/en/thumb/d/d1/EFL_Cup_logo.svg/256px-EFL_Cup_logo.svg.png",
    "taca_de_espanha": "https://upload.wikimedia.org/wikipedia/en/thumb/0/04/Copa_del_Rey_logo.svg/256px-Copa_del_Rey_logo.svg.png",
    "taca_de_italia": "https://upload.wikimedia.org/wikipedia/en/thumb/8/86/Coppa_Italia_logo.svg/256px-Coppa_Italia_logo.svg.png",
    "taca_da_alemanha": "https://upload.wikimedia.org/wikipedia/en/thumb/f/fb/DFB-Pokal_Logo.svg/256px-DFB-Pokal_Logo.svg.png",
    "taca_de_franca": "https://upload.wikimedia.org/wikipedia/en/thumb/7/7d/Coupe_de_France_logo.svg/256px-Coupe_de_France_logo.svg.png",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download PNG thumbnail and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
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
    print("Downloading remaining competition logos...")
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