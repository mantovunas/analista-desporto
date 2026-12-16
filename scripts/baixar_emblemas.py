#!/usr/bin/env python3
"""
Baixa emblemas em falta para icons/clubs/
Fontes: ESPN, TheSportsDB, football-logos.cc
"""

import csv
import json
import os
import re
import time
import requests
from pathlib import Path
from PIL import Image
import io
import unicodedata

# ===== CONFIG =====
ICONS_DIR = Path("icons/clubs")
INDEX_FILE = ICONS_DIR / "_index.json"
AUDIT_FILE = "auditoria_emblemas.csv"

# Load audit results
missing_teams = []
duvidoso_teams = []

with open(AUDIT_FILE, "r", encoding="utf-8") as f:
    reader = csv.DictReader(f)
    for row in reader:
        if row["estado"] == "em_falta":
            missing_teams.append(row["equipa_original"])
        elif row["estado"] == "duvidoso":
            duvidoso_teams.append(row["equipa_original"])

print(f"Equipas em falta: {len(missing_teams)}")
print(f"Equipas duvidosas: {len(duvidoso_teams)}")

# ===== NORMALIZATION =====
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

# ===== EXISTING ICONS =====
with open(INDEX_FILE, "r", encoding="utf-8") as f:
    existing_icons = set(f.replace('.png', '') for f in json.load(f))

# Load ICON_ALIASES
with open("index.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
aliases = {}
pairs = re.findall(r'\"([^\"]+)\"\s*:\s*\"([^\"]+)\"', content)
for k, v in pairs:
    if not v.startswith('#'):
        aliases[k] = v

# ===== TARGET FILENAMES =====
# For each missing team, determine the filename it should have
targets = {}
for team in missing_teams + duvidoso_teams:
    norm = normalizaEquipa(team)
    fname = iconFileName(team).replace('.png', '')

    # Check alias
    if norm in aliases and aliases[norm] in existing_icons:
        continue  # Already handled

    # Use the expected filename
    targets[team] = fname

print(f"\nTotal alvos para download: {len(targets)}")

# ===== DOWNLOAD FUNCTIONS =====
def download_image(url, timeout=15):
    """Download image from URL"""
    try:
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        resp = requests.get(url, timeout=timeout, headers=headers)
        if resp.status_code == 200 and resp.content:
            return resp.content
    except Exception as e:
        print(f"  Erro download: {e}")
    return None

def save_icon(team_name, image_data, target_fname):
    """Save and resize icon to 200-500px max dimension"""
    try:
        img = Image.open(io.BytesIO(image_data))

        # Convert to RGBA if needed
        if img.mode != 'RGBA':
            img = img.convert('RGBA')

        # Resize if larger than 500px on longest side
        max_dim = 500
        if max(img.size) > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

        # Ensure minimum 200px on longest side (upscale if tiny)
        min_dim = 200
        if max(img.size) < min_dim:
            scale = min_dim / max(img.size)
            new_size = (int(img.width * scale), int(img.height * scale))
            img = img.resize(new_size, Image.Resampling.LANCZOS)

        # Save
        output_path = ICONS_DIR / (target_fname + ".png")
        img.save(output_path, "PNG", optimize=True)
        print(f"  ✓ Salvo: {output_path.name} ({img.size[0]}x{img.size[1]})")
        return True
    except Exception as e:
        print(f"  Erro ao salvar: {e}")
        return False

def search_espn(team_name):
    """Search ESPN for team logo"""
    # ESPN teams API - we need to find the right league first
    # This is complex without knowing the league, so we'll try a generic search
    pass

def search_thesportsdb(team_name):
    """Search TheSportsDB for team badge"""
    url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={requests.utils.quote(team_name)}"
    try:
        resp = requests.get(url, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            if data.get("teams"):
                for team in data["teams"]:
                    # Check if it's the right team (name match)
                    if team.get("strTeam", "").lower() == team_name.lower():
                        badge = team.get("strBadge") or team.get("strTeamBadge")
                        if badge:
                            return badge
    except Exception as e:
        print(f"  TheSportsDB erro: {e}")
    return None

def search_football_logos_cc(team_name):
    """Search football-logos.cc - this would need scraping, skip for now"""
    return None

# ===== MAIN DOWNLOAD LOOP =====
downloaded = 0
failed = []

for team, target_fname in targets.items():
    print(f"\n{'='*60}")
    print(f"Processando: {team}")
    print(f"Ficheiro alvo: {target_fname}.png")

    # Skip if already exists
    if target_fname in existing_icons:
        print(f"  Já existe!")
        continue

    # Try TheSportsDB first (free, good quality)
    print(f"  Tentando TheSportsDB...")
    badge_url = search_thesportsdb(team)
    if badge_url:
        print(f"  Encontrado: {badge_url}")
        img_data = download_image(badge_url)
        if img_data:
            if save_icon(team, img_data, target_fname):
                downloaded += 1
                existing_icons.add(target_fname)
                continue

    # Try football-logos.cc (would need scraping)
    print(f"  TheSportsDB não funcionou, tentando ESPN...")
    # ESPN search is more complex - would need league-specific API calls

    # For now, mark as failed
    failed.append(team)
    print(f"  ⚠ Falhou - adicionar manualmente")

    # Rate limiting
    time.sleep(1)

# ===== SUMMARY =====
print(f"\n{'='*60}")
print("RESUMO DO DOWNLOAD")
print(f"{'='*60}")
print(f"Sucesso: {downloaded}")
print(f"Falhou: {len(failed)}")

if failed:
    print("\nEquipas por resolver (manual):")
    for team in failed:
        print(f"  {team}")

# Regenerate _index.json
if downloaded > 0:
    all_icons = sorted([f for f in os.listdir(ICONS_DIR) if f.endswith('.png')])
    with open(INDEX_FILE, "w", encoding="utf-8") as f:
        json.dump(all_icons, f, ensure_ascii=False, separators=(',', ':'))
    print(f"\n✓ _index.json atualizado com {len(all_icons)} emblemas")

# Save failed list
with open("emblemas_por_resolver.txt", "w", encoding="utf-8") as f:
    for team in failed:
        f.write(f"{team}\n")
    print(f"✓ Lista 'emblemas_por_resolver.txt' criada com {len(failed)} equipas")