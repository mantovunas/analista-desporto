#!/usr/bin/env python3
"""
Fix emblem issues:
1. Remove problematic duplicates (different clubs with same image)
2. Keep best named file for safe duplicates
3. Download missing icons
4. Update _index.json
"""

import os
import json
import hashlib
import requests
import time
from pathlib import Path
from PIL import Image
import io
import re
import unicodedata

ICONS_DIR = Path("icons/clubs")
INDEX_FILE = ICONS_DIR / "_index.json"

# ===== PROBLEMATIC DUPLICATES (different clubs!) =====
# These have same image but are DIFFERENT clubs - need to fix
problematic = {
    "dundee.png": "dundee_united.png",           # Dundee FC vs Dundee United FC
    "o grandolense.png": "aljustrelense.png",    # Different Portuguese clubs
    "vitoria.png": "ec_vitoria.png",             # Vitória SC (Portugal) vs EC Vitória (Brazil)
}

# For these, we need to download the CORRECT image for the second club
# The first file name is what the site expects, second is the wrong one sharing the image

# ===== SAFE DUPLICATES (same club, different naming) =====
# Keep the more descriptive/official name, remove the shorter one
safe_duplicates_remove = [
    "atlético madrid.png",      # keep "atletico madrid.png"
    "az.png",                   # keep "az alkmaar.png"
    "bayer leverkusen.png",     # keep "bayer 04 leverkusen.png"
    "bayern munich.png",        # keep "bayern munchen.png"
    "bodoglimt.png",            # keep "bodøglimt.png" (official)
    "cagliari.png",             # keep "cagliari calcio.png"
    "como.png",                 # keep "como 1907.png"
    "coventry.png",             # keep "coventry city.png"
    "dortmund.png",             # keep "borussia_dortmund.png"
    "espanol.png",              # keep "espanyol barcelona.png"
    "estoril.png",              # keep "estoril praia.png"
    "estrela.png",              # keep "estrela da amadora.png"
    "fc_barcelona.png",         # duplicate of espanol.png
    "hull.png",                 # keep "hull city.png"
    "inter.png",                # keep "inter milan.png"
    "ipswich.png",              # keep "ipswich town.png"
    "leeds.png",                # keep "leeds united.png"
    "lille_osc.png",            # keep "lille.png"
    "manchester_city_fc.png",   # keep "man city.png"
    "manchester_united_fc.png", # keep "man united.png"
    "nijmegen.png",             # keep "nec.png"
    "olympique marseille.png",  # keep "marseille.png"
    "paris_saint-germain_fc.png", # keep "paris sg.png"
    "queens park rangers.png",  # keep "qpr.png"
    "racing lens.png",          # keep "lens.png"
    "rayo vallecano madrid.png", # keep "rayo vallecano.png"
    "real betis balompie.png",  # keep "real betis.png"
    "real sociedade futbol.png", # keep "real sociedade.png" (but check sizes)
    "sint truidense.png",       # keep "sint truiden.png"
    "sporting braga.png",       # keep "braga.png"
    "sporting portugal.png",    # keep "sporting.png"
    "strasbourg alsace.png",    # keep "strasbourg.png"
    "telstar 1963.png",         # keep "telstar.png"
    "union saint gilloise.png", # keep "union st gilloise.png"
    "west ham united fc.png",   # keep "west ham.png"
    "wolverhampton wanderers.png", # keep "wolves.png"
    "pec zwolle.png",           # keep "zwolle.png"
]

# Special cases: files that need to be renamed (not deleted)
renames = {
    "vitoria_guimaraes.png": "vitoria guimaraes.png",  # normalize name
}

# ===== MISSING ICONS TO DOWNLOAD =====
missing_teams = {
    "atletico cp": "atletico.png",
    "leicester city": "leicester city.png",
    "west ham united": "west ham united.png",
}

# Also need to fix Dundee United, O Grandolense, Aljustrelense, Vitória SC
fix_teams = {
    "dundee united": "dundee united.png",
    "o grandolense": "o grandolense.png",
    "aljustrelense": "aljustrelense.png",
    "vitoria sc": "vitoria guimaraes.png",  # Vitória SC = Vitória de Guimarães
}

def normalizaEquipa(equipa):
    if not equipa:
        return ''
    s = str(equipa).strip()
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.lower()
    s = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and)\b\.?', ' ', s)
    s = re.sub(r'[^a-z0-9 ]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def download_image(url, timeout=15):
    try:
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        resp = requests.get(url, timeout=timeout, headers=headers)
        if resp.status_code == 200 and resp.content:
            return resp.content
    except Exception as e:
        print(f"  Erro download: {e}")
    return None

def save_icon(image_data, target_fname):
    try:
        img = Image.open(io.BytesIO(image_data))
        if img.mode != 'RGBA':
            img = img.convert('RGBA')
        max_dim = 500
        if max(img.size) > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        min_dim = 200
        if max(img.size) < min_dim:
            scale = min_dim / max(img.size)
            new_size = (int(img.width * scale), int(img.height * scale))
            img = img.resize(new_size, Image.Resampling.LANCZOS)
        output_path = ICONS_DIR / target_fname
        img.save(output_path, "PNG", optimize=True)
        print(f"  ✓ Salvo: {target_fname} ({img.size[0]}x{img.size[1]})")
        return True
    except Exception as e:
        print(f"  Erro ao salvar: {e}")
    return False

def search_thesportsdb(team_name):
    url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={requests.utils.quote(team_name)}"
    try:
        resp = requests.get(url, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            if data.get("teams"):
                for t in data["teams"]:
                    badge = t.get("strBadge") or t.get("strTeamBadge")
                    if badge:
                        return badge
    except Exception as e:
        print(f"  TheSportsDB erro: {e}")
    return None

def main():
    print("=" * 60)
    print("FIX EMBLEMAS")
    print("=" * 60)

    # 1. Remove safe duplicates (keep the better named one)
    print("\n1. Removendo duplicatas seguras...")
    for fname in safe_duplicates_remove:
        fpath = ICONS_DIR / fname
        if fpath.exists():
            fpath.unlink()
            print(f"  Removido: {fname}")

    # 2. Handle problematic duplicates - need to re-download correct images
    print("\n2. Corrigindo duplicatas problemáticas (clubes diferentes)...")

    # For Dundee United - need new image
    # The dundee.png currently has Dundee United's image (wrong)
    # We need to download correct Dundee FC image
    fix_downloads = {
        "dundee united.png": "Dundee United",
        "o grandolense.png": "O Grandolense",
        "aljustrelense.png": "Aljustrelense",
        "vitoria guimaraes.png": "Vitória SC",  # This is correct for Vitória SC
    }

    # The file vitoria.png currently has EC Vitória (Brazil) image
    # We need to rename vitoria_guimaraes.png -> vitoria guimaraes.png (already correct)
    # And vitoria.png should be for EC Vitória (Brazil) if needed, but the alias maps to Vitória SC
    # Actually the alias says: "vitoria guimaraes" -> "Vitória SC"
    # And "vitoria" -> "vitoria" (self)
    # The file vitoria.png has EC Vitória image, but alias maps "vitoria" to "vitoria"
    # So if someone searches "Vitória" they get vitoria.png which is EC Vitória (wrong for Vitória SC)

    # Let's check: what does the site expect for Vitória SC?
    # iconFileName("Vitória SC") -> "vitoria.png"
    # But alias says "vitoria guimaraes" -> "Vitória SC"
    # And iconFileName("Vitória de Guimarães") -> "vitoria guimaraes.png"

    # So we need:
    # - vitoria guimaraes.png = Vitória SC logo (CORRECT - already exists)
    # - vitoria.png = should be Vitória SC logo too (alias maps to it)
    # - ec vitoria.png = EC Vitória (Brazil) logo

    # Currently vitoria.png == ec_vitoria.png (both EC Vitória)
    # We need to make vitoria.png = Vitória SC logo

    print("\n3. Baixando/atualizando imagens necessárias...")

    # Download correct images for problematic ones
    for fname, team_name in fix_downloads.items():
        fpath = ICONS_DIR / fname
        # Skip if already exists and we're not fixing vitoria.png
        if fname == "vitoria guimaraes.png" and fpath.exists():
            print(f"  {fname}: já existe (Vitória SC)")
            continue

        print(f"  Baixando: {team_name} -> {fname}")
        badge_url = search_thesportsdb(team_name)
        if badge_url:
            img_data = download_image(badge_url)
            if img_data:
                save_icon(img_data, fname.replace('.png', ''))
        time.sleep(1)

    # 4. Fix vitoria.png - it should be Vitória SC, not EC Vitória
    print("\n4. Corrigindo vitoria.png (deve ser Vitória SC, não EC Vitória)...")
    vitoria_sc_path = ICONS_DIR / "vitoria guimaraes.png"
    vitoria_path = ICONS_DIR / "vitoria.png"
    if vitoria_sc_path.exists() and not vitoria_path.exists():
        # Copy vitoria guimaraes.png to vitoria.png
        import shutil
        shutil.copy2(vitoria_sc_path, vitoria_path)
        print(f"  Copiado: vitoria guimaraes.png -> vitoria.png")

    # 5. Download missing teams
    print("\n5. Baixando equipas em falta...")
    for team_name, fname in missing_teams.items():
        fpath = ICONS_DIR / fname
        if fpath.exists():
            print(f"  {fname}: já existe")
            continue
        print(f"  Baixando: {team_name} -> {fname}")
        badge_url = search_thesportsdb(team_name)
        if badge_url:
            img_data = download_image(badge_url)
            if img_data:
                save_icon(img_data, fname.replace('.png', ''))
        time.sleep(1)

    # 6. Fix teams that need correct images
    print("\n6. Corrigindo equipas com imagem errada...")
    for team_name, fname in fix_teams.items():
        fpath = ICONS_DIR / fname
        # Always re-download to ensure correct
        print(f"  Baixando: {team_name} -> {fname}")
        badge_url = search_thesportsdb(team_name)
        if badge_url:
            img_data = download_image(badge_url)
            if img_data:
                save_icon(img_data, fname.replace('.png', ''))
        time.sleep(1)

    # 7. Apply renames
    print("\n7. Renomeando ficheiros...")
    for old, new in renames.items():
        old_path = ICONS_DIR / old
        new_path = ICONS_DIR / new
        if old_path.exists() and not new_path.exists():
            old_path.rename(new_path)
            print(f"  Renomeado: {old} -> {new}")

    # 8. Regenerate _index.json
    print("\n8. Atualizando _index.json...")
    all_icons = sorted([f.name for f in ICONS_DIR.glob("*.png")])
    with open(INDEX_FILE, "w", encoding="utf-8") as f:
        json.dump(all_icons, f, ensure_ascii=False, separators=(',', ':'))
    print(f"  _index.json atualizado com {len(all_icons)} emblemas")

    # 9. Verify all fixture teams have icons
    print("\n9. Verificando equipas dos fixtures...")
    import csv
    all_teams = set()
    for fname in ['historico/fixtures.csv', 'historico/fixtures_extra.csv', 'historico/simulacao.csv']:
        if os.path.exists(fname):
            with open(fname, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    for col in ['casa', 'fora', 'equipa']:
                        if col in row and row[col]:
                            all_teams.add(row[col].strip())

    def iconFileName(teamName):
        if not teamName:
            return ''
        s = str(teamName).strip()
        s = unicodedata.normalize('NFD', s)
        s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
        s = s.lower()
        s = re.sub(r'[/\\:*?"<>|]', '', s)
        s = re.sub(r'[._-]', ' ', s)
        s = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?', ' ', s)
        s = re.sub(r'\s+', ' ', s).strip()
        return s + '.png'

    existing = set(all_icons)
    missing_final = []
    for team in sorted(all_teams):
        fname = iconFileName(team)
        if fname not in existing:
            missing_final.append((team, fname))

    print(f"  Equipas nos fixtures: {len(all_teams)}")
    print(f"  Emblemas em icons/clubs/: {len(existing)}")
    print(f"  Em falta: {len(missing_final)}")
    for team, fname in missing_final:
        print(f"    {team} -> {fname}")

    print("\n" + "=" * 60)
    print("CONCLUÍDO!")
    print("=" * 60)

if __name__ == "__main__":
    main()