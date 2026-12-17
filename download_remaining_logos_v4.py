#!/usr/bin/env python3
"""
Download remaining competition logos using Wikipedia API.
"""

import os
import requests
from PIL import Image
import io

# Remaining logos using Wikipedia API
REMAINING_LOGOS = {
    "liga_das_nacoes": "File:UEFA Nations League logo.svg",
    "liga_portugal_2": "File:Primeira Liga logo.svg",
    "liga_argentina": "File:Liga Profesional de Fútbol logo.svg",
    "liga_belga": "File:Belgian Pro League logo.svg",
    "liga_escocesa": "File:Scottish Professional Football League logo.svg",
    "taca_da_liga": "File:Taça da Liga logo.svg",
    "taca_de_inglaterra": "File:FA Cup logo.svg",
    "taca_da_liga_inglesa": "File:EFL Cup logo.svg",
    "taca_de_espanha": "File:Copa del Rey logo.svg",
    "taca_de_italia": "File:Coppa Italia logo.svg",
    "taca_da_alemanha": "File:DFB-Pokal Logo.svg",
    "taca_de_franca": "File:Coupe de France logo.svg",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def get_thumbnail_url(filename, size=256):
    """Get thumbnail URL from Wikipedia API"""
    api_url = "https://en.wikipedia.org/w/api.php"
    params = {
        'action': 'query',
        'titles': filename,
        'prop': 'imageinfo',
        'iiprop': 'url',
        'iiurlwidth': size,
        'format': 'json'
    }
    response = requests.get(api_url, params=params, timeout=30)
    data = response.json()
    pages = data.get('query', {}).get('pages', {})
    for page in pages.values():
        if 'imageinfo' in page:
            return page['imageinfo'][0].get('thumburl')
    return None

def download_and_convert(name, filename):
    """Download thumbnail from Wikipedia and convert to WebP"""
    try:
        print(f"Downloading {name}...")
        thumb_url = get_thumbnail_url(filename, 256)

        if not thumb_url:
            raise Exception("No thumbnail URL found")

        print(f"  Thumbnail: {thumb_url}")

        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
        }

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
    print("Downloading remaining competition logos from Wikipedia...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, filename in REMAINING_LOGOS.items():
        if download_and_convert(name, filename):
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