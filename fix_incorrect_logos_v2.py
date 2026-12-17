#!/usr/bin/env python3
"""
Fix incorrect competition logos using direct Wikimedia file URLs.
"""

import os
import requests
from PIL import Image
import io

# Incorrect logos - use direct file URLs from Wikimedia
INCORRECT_LOGOS = {
    "liga_dos_campeoes": "https://upload.wikimedia.org/wikipedia/en/b/b4/UEFA_Champions_League_logo.svg",
    "liga_conferencia": "https://upload.wikimedia.org/wikipedia/en/f/fc/UEFA_Europa_Conference_League_logo.svg",
    "2_bundesliga": "https://upload.wikimedia.org/wikipedia/commons/6/63/Bundesliga_logo.svg",
    "brasileirao": "https://upload.wikimedia.org/wikipedia/pt/4/4a/Campeonato_Brasileiro_de_Futebol_S%C3%A9rie_A_logo.svg",
    "liga_3": "https://upload.wikimedia.org/wikipedia/de/8/8e/3._Liga_Logo.svg",
    "liga_turca": "https://upload.wikimedia.org/wikipedia/en/b/b9/S%C3%BCper_Lig_logo.svg",
    "mls": "https://upload.wikimedia.org/wikipedia/en/d/d4/Major_League_Soccer_logo.svg",
}

OUTPUT_DIR = "icons/leagues"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def download_svg_and_convert(name, url):
    """Download SVG and convert to WebP using cairosvg if available, otherwise use thumbnail"""
    try:
        print(f"Fixing {name}...")
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.wikipedia.org/',
        }

        # Try to use cairosvg if available
        try:
            import cairosvg
            response = requests.get(url, headers=headers, timeout=30)
            if response.status_code == 200:
                png_data = cairosvg.svg2png(bytestring=response.content, output_width=256, output_height=256)
                img = Image.open(io.BytesIO(png_data))
                if img.mode != 'RGBA':
                    img = img.convert('RGBA')

                canvas = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
                x = (256 - img.width) // 2
                y = (256 - img.height) // 2
                canvas.paste(img, (x, y), img)

                output_path = os.path.join(OUTPUT_DIR, f"{name}.webp")
                canvas.save(output_path, 'WEBP', quality=85, method=6)
                print(f"  ✓ Saved to {output_path} (via cairosvg)")
                return True
        except ImportError:
            pass

        # Fallback: use Wikimedia thumbnail API
        import re
        match = re.match(r'https://upload\.wikimedia\.org/wikipedia/([a-z]{2})/([0-9a-f])/([0-9a-f]{2})/(.+?)\.svg', url)
        if match:
            lang, d1, d2, filename = match.groups()
            thumb_url = f"https://upload.wikimedia.org/wikipedia/{lang}/thumb/{d1}/{d2}/{filename}.svg/256px-{filename}.svg.png"
        else:
            thumb_url = url.replace('.svg', '/256px.png')

        print(f"  Trying thumbnail: {thumb_url}")
        response = requests.get(thumb_url, headers=headers, timeout=30)

        if response.status_code != 200:
            raise Exception(f"Failed to download thumbnail: {response.status_code}")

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
        if download_svg_and_convert(name, url):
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