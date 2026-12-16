#!/usr/bin/env python3
"""
Regenera icons/clubs/_index.json: lista os .png e, quando existe a versão .webp (mais leve),
também o .webp. O site prefere automaticamente o .webp.
Correr SEMPRE depois de acrescentar/alterar emblemas:   python scripts/regenerar_index.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"
INDEX_FILE = ICONS_DIR / "_index.json"


def main():
    nomes = []
    for f in sorted(ICONS_DIR.glob("*.png")):
        nomes.append(f.name)
        w = f.with_suffix(".webp")
        if w.exists():
            nomes.append(w.name)
    with open(INDEX_FILE, "w", encoding="utf-8") as fh:
        json.dump(nomes, fh, ensure_ascii=False)
    print(f"✅ _index.json regenerado: {len(nomes)} entradas")


if __name__ == "__main__":
    main()
