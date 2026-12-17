#!/usr/bin/env python3
"""
Fix incorrect competition logos using more reliable sources.
"""

import os
import requests
from PIL import Image
import io

# Incorrect logos - use official/reliable sources
INCORRECT_LOGOS = {
    "liga_dos_campeoes": "https://upload.wikimedia.org/wikipedia/en/thumb/b/b4/UEFA_Champions_League_logo.svg/512px-UEFA_Champions_League_logo.svg.png",
    "liga_conferencia": "https://upload.wikimedia.org/wikipedia/en/thumb/f/fc/UEFA_Europa_Conference_League_logo.svg/512px-UEFA_Europa_Conference_League_logo.svg.png",
    "2_bundesliga": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Bundesliga_logo.svg/512px-Bundesliga_logo.svg.png",
    "brasileirao": "https://upload.wikimedia.org/wikipedia/pt/thumb/4/4a/Campeonato_Brasileiro_de_Futebol_S%C3%A9rie_A_logo.svg/512px-Campeonato_Brasileiro_de_Futebol_S%C3%A9rie_A_logo.svg.png",
    "liga_3": "https://upload.wikimedia.org/wikipedia/de/thumb/8/8e/3._Liga_Logo.svg/512px-3._Liga_Logo.svg.png",
    "liga_turca": "https://upload.wikimedia.org/wikipedia/en/thumb/b/b9/S%C3%BCper_Lig_logo.svg/512px-S%C3%BCper_Lig_logo.svg.png",
    "mls": "https://upload.wikimedia.org/wikipedia/en/thumb/d/d4/Major_League_Soccer_logo.svg/512px-Major_League_Soccer_logo.svg.png",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_and_convert(name, url):
    """Download image and convert to WebP"""
    try:
        print(f"Fixing {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
        }

        response = requests.get(url, headers=headers, timeout=30)

        if response.status_code != 200:
            # Try alternative thumbnail URL
            alt_url = url.replace('512px', '256px')
            print(f"  Trying alternative: {alt_url}")
            response = requests.get(alt_url, headers=headers, timeout=30)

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
    print("Fixing incorrect competition logos...")
    print("=" * 50)

    success = 0
    failed = 0

    for name, url in INCORRECT_LOGOS.items():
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