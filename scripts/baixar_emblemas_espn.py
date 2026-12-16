#!/usr/bin/env python3
"""
Baixa emblemas em falta via ESPN API
Precisa saber a liga de cada equipa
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
PENDING_FILE = "emblemas_por_resolver.txt"

# Load pending teams
with open(PENDING_FILE, "r", encoding="utf-8") as f:
    pending_teams = [line.strip() for line in f if line.strip()]

print(f"Equipas por resolver: {len(pending_teams)}")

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

# Load existing icons
with open(INDEX_FILE, "r", encoding="utf-8") as f:
    existing_icons = set(f.replace('.png', '') for f in json.load(f))

# Load audit to get league info
team_league = {}
with open(AUDIT_FILE, "r", encoding="utf-8") as f:
    reader = csv.DictReader(f)
    for row in reader:
        if row["equipa_original"] in pending_teams:
            team_league[row["equipa_original"]] = row["liga"]

# ===== ESPN LEAGUE MAPPING =====
# Map league names to ESPN slugs
LEAGUE_TO_ESPN = {
    "Premier League": "eng.1",
    "Championship": "eng.2",
    "League One": "eng.3",
    "League Two": "eng.4",
    "Taça de Inglaterra": "eng.fa",
    "Taça da Liga Inglesa": "eng.league_cup",
    "La Liga": "esp.1",
    "Liga 2 Espanha": "esp.2",
    "Taça de Espanha": "esp.copa_del_rey",
    "Serie A": "ita.1",
    "Serie B": "ita.2",
    "Taça de Itália": "ita.coppa_italia",
    "Bundesliga": "ger.1",
    "2. Bundesliga": "ger.2",
    "Taça da Alemanha": "ger.dfb_pokal",
    "Ligue 1": "fra.1",
    "Ligue 2": "fra.2",
    "Taça de França": "fra.coupe_de_france",
    "Liga Portugal": "por.1",
    "Liga Portugal 2": "por.2",
    "Taça de Portugal": "por.taca_portugal",
    "Taça da Liga": "por.taca_liga",
    "Eredivisie": "ned.1",
    "Liga Turca": "tur.1",
    "Liga Belga": "bel.1",
    "Brasileirão": "bra.1",
    "Liga Escocesa": "sco.1",
    "Champions League": "uefa.champions",
    "Europa League": "uefa.europa",
    "Conference League": "uefa.europa.conf",
}

# ===== DOWNLOAD FUNCTIONS =====
def download_image(url, timeout=15):
    try:
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        resp = requests.get(url, timeout=timeout, headers=headers)
        if resp.status_code == 200 and resp.content:
            return resp.content
    except Exception as e:
        print(f"  Erro download: {e}")
    return None

def save_icon(team_name, image_data, target_fname):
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

        output_path = ICONS_DIR / (target_fname + ".png")
        img.save(output_path, "PNG", optimize=True)
        print(f"  ✓ Salvo: {output_path.name} ({img.size[0]}x{img.size[1]})")
        return True
    except Exception as e:
        print(f"  Erro ao salvar: {e}")
        return False

def search_espn_team(team_name, league_slug):
    """Search ESPN teams API for a specific league"""
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league_slug}/teams"
    try:
        resp = requests.get(url, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            if "sports" in data and data["sports"]:
                for sport in data["sports"]:
                    if "leagues" in sport:
                        for league in sport["leagues"]:
                            if "teams" in league:
                                for team_entry in league["teams"]:
                                    team = team_entry.get("team", {})
                                    espn_name = team.get("displayName", "")
                                    # Try to match
                                    if team_name.lower() in espn_name.lower() or espn_name.lower() in team_name.lower():
                                        logos = team.get("logos", [])
                                        if logos:
                                            return logos[0].get("href")
    except Exception as e:
        print(f"  ESPN erro ({league_slug}): {e}")
    return None

# ===== TRY ESPN FOR EACH TEAM =====
downloaded = 0
still_pending = []

for team in pending_teams:
    print(f"\n{'='*60}")
    print(f"Processando: {team}")

    league = team_league.get(team, "")
    espn_slug = LEAGUE_TO_ESPN.get(league, "")

    target_fname = iconFileName(team).replace('.png', '')

    # Skip if already exists
    if target_fname in existing_icons:
        print(f"  Já existe!")
        downloaded += 1
        continue

    logo_url = None

    # Try ESPN if we know the league
    if espn_slug:
        print(f"  Tentando ESPN ({league} -> {espn_slug})...")
        logo_url = search_espn_team(team, espn_slug)
        if logo_url:
            print(f"  Encontrado: {logo_url}")

    # If not found, try TheSportsDB again with variations
    if not logo_url:
        print(f"  Tentando TheSportsDB...")
        # Try variations of the name
        variations = [team]
        # Remove common suffixes
        variations.append(re.sub(r'\b(fc|cf|sc|cd|afc)\b\.?', '', team, flags=re.I).strip())
        variations.append(re.sub(r'\bunited\b|\bunidos\b', '', team, flags=re.I).strip())
        variations.append(re.sub(r'\bcity\b|\bcidade\b', '', team, flags=re.I).strip())
        variations.append(re.sub(r'\btown\b', '', team, flags=re.I).strip())
        variations.append(re.sub(r'\btower\b|\bboro\b', '', team, flags=re.I).strip())

        for var in variations:
            if var and var != team:
                url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={requests.utils.quote(var)}"
                try:
                    resp = requests.get(url, timeout=10)
                    if resp.status_code == 200:
                        data = resp.json()
                        if data.get("teams"):
                            for t in data["teams"]:
                                badge = t.get("strBadge") or t.get("strTeamBadge")
                                if badge:
                                    logo_url = badge
                                    print(f"  Encontrado via variação '{var}': {badge}")
                                    break
                except:
                    pass
            if logo_url:
                break

    if logo_url:
        img_data = download_image(logo_url)
        if img_data:
            if save_icon(team, img_data, target_fname):
                downloaded += 1
                existing_icons.add(target_fname)
                time.sleep(1)
                continue

    still_pending.append(team)
    print(f"  ⚠ Falhou")

    time.sleep(1)

# ===== SUMMARY =====
print(f"\n{'='*60}")
print("RESUMO")
print(f"{'='*60}")
print(f"Sucesso nesta fase: {downloaded}")
print(f"Ainda por resolver: {len(still_pending)}")

# Update _index.json
all_icons = sorted([f for f in os.listdir(ICONS_DIR) if f.endswith('.png')])
with open(INDEX_FILE, "w", encoding="utf-8") as f:
    json.dump(all_icons, f, ensure_ascii=False, separators=(',', ':'))
print(f"✓ _index.json atualizado com {len(all_icons)} emblemas")

# Save still pending
with open("emblemas_por_resolver.txt", "w", encoding="utf-8") as f:
    for team in still_pending:
        f.write(f"{team}\n")
print(f"✓ Lista 'emblemas_por_resolver.txt' atualizada com {len(still_pending)} equipas")