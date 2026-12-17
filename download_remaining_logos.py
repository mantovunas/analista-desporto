#!/usr/bin/env python3
"""
Download remaining competition logos using alternative sources.
"""

import os
import requests
from PIL import Image
import io

# Remaining logos with alternative URLs
REMAINING_LOGOS = {
    "liga_das_nacoes": "https://upload.wikimedia.org/wikipedia/en/3/38/UEFA_Nations_League_logo.svg",
    "liga_portugal_2": "https://upload.wikimedia.org/wikipedia/en/5/5b/Primeira_Liga_logo.svg",  # Same as Liga Portugal
    "liga_argentina": "https://upload.wikimedia.org/wikipedia/en/2/2e/Liga_Profesional_de_F%C3%BAtbol_logo.svg",
    "liga_belga": "https://upload.wikimedia.org/wikipedia/en/9/9a/Belgian_Pro_League_logo.svg",
    "liga_escocesa": "https://upload.wikimedia.org/wikipedia/en/5/5a/Scottish_Professional_Football_League_logo.svg",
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
    """Download SVG and convert to WebP using thumbnail"""
    try:
        print(f"Downloading {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
        }

        # Try the direct thumbnail URL
        # Wikimedia thumbnail format: https://upload.wikimedia.org/wikipedia/en/thumb/3/38/UEFA_Nations_League_logo.svg/512px-UEFA_Nations_League_logo.svg.png
        import re
        match = re.match(r'https://upload\.wikimedia\.org/wikipedia/([a-z]{2})/([0-9a-f])/([0-9a-f]{2})/(.+?)\.svg', url)
        if match:
            lang, d1, d2, filename = match.groups()
            thumb_url = f"https://upload.wikimedia.org/wikipedia/{lang}/thumb/{d1}/{d2}/{filename}.svg/512px-{filename}.svg.png"
        else:
            # Fallback
            thumb_url = url.replace('.svg', '.svg/512px.png')

        print(f"  Trying thumbnail: {thumb_url}")
        response = requests.get(thumb_url, headers=headers, timeout=30)

        if response.status_code != 200:
            # Try 256px
            thumb_url = thumb_url.replace('512px', '256px')
            print(f"  Trying 256px: {thumb_url}")
            response = requests.get(thumb_url, headers=headers, timeout=30)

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