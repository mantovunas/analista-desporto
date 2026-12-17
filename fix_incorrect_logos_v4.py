#!/usr/bin/env python3
"""
Fix incorrect competition logos using Wikipedia API to get correct file URLs.
"""

import os
import requests
import io
from PIL import Image
import cairosvg

# Incorrect logos - use Wikipedia file page titles
INCORRECT_LOGOS = {
    "liga_dos_campeoes": "File:UEFA Champions League logo.svg",
    "liga_conferencia": "File:UEFA Europa Conference League logo.svg",
    "2_bundesliga": "File:Bundesliga logo.svg",
    "brasileirao": "File:Campeonato Brasileiro de Futebol Série A logo.svg",
    "liga_3": "File:3. Liga Logo.svg",
    "liga_turca": "File:Süper Lig logo.svg",
    "mls": "File:Major League Soccer logo.svg",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def get_file_url(filename):
    """Get direct file URL from Wikipedia API"""
    api_url = "https://en.wikipedia.org/w/api.php"
    params = {
        'action': 'query',
        'titles': filename,
        'prop': 'imageinfo',
        'iiprop': 'url',
        'format': 'json'
    }
    response = requests.get(api_url, params=params, timeout=30)
    data = response.json()
    pages = data.get('query', {}).get('pages', {})
    for page in pages.values():
        if 'imageinfo' in page:
            return page['imageinfo'][0]['url']
    return None

def download_svg_and_convert(name, filename):
    """Get SVG URL from Wikipedia and convert to WebP using cairosvg"""
    try:
        print(f"Fixing {name}...")

        # Get direct file URL
        file_url = get_file_url(filename)
        if not file_url:
            raise Exception("No file URL found")

        print(f"  File URL: {file_url}")

        # Download SVG
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
        }
        response = requests.get(file_url, headers=headers, timeout=30)

        if response.status_code != 200:
            raise Exception(f"Failed to download SVG: {response.status_code}")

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
        print(f"  ✓ Saved to {output_path}")
        return True

    except Exception as e:
        print(f"  ✗ Failed: {e}")
        return False

def main():
    print("Fixing incorrect competition logos using Wikipedia API...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, filename in INCORRECT_LOGOS.items():
        if download_svg_and_convert(name, filename):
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