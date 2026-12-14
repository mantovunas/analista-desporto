#!/usr/bin/env python3
"""
Regenera icons/clubs/_index.json com a lista de todos os PNGs
"""

import json
from pathlib import Path

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"
INDEX_FILE = ICONS_DIR / "_index.json"

def main():
    pngs = []
    for f in ICONS_DIR.glob("*.png"):
        pngs.append(f.name)

    pngs.sort()

    with open(INDEX_FILE, "w", encoding="utf-8") as f:
        json.dump(pngs, f, ensure_ascii=False, indent=2)

    print(f"✅ _index.json regenerado com {len(pngs)} ficheiros")
    print(f"   Salvo em: {INDEX_FILE}")

if __name__ == "__main__":
    main()