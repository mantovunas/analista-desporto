#!/usr/bin/env python3
"""
Baixa emblemas em falta para icons/clubs/
Usa: ESPN API -> TheSportsDB -> football-logos.cc
"""

import csv
import json
import re
import time
import requests
from pathlib import Path
from PIL import Image
from io import BytesIO
import unicodedata

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"
AUDIT_CSV = ROOT / "auditoria_emblemas.csv"

# Headers para requests
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
}

def normaliza_equipa(nome):
    if not nome:
        return ""
    s = str(nome).strip()
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def icon_file_name(team_name):
    if not team_name:
        return ""
    s = str(team_name).strip()
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"[/\\:*?\"<>|]", "", s)
    s = re.sub(r"[._-]", " ", s)
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s + ".png"

def carregar_aliases():
    index_html = ROOT / "index.html"
    content = index_html.read_text(encoding="utf-8")
    aliases = {}
    match = re.search(r'const ICON_ALIASES\s*=\s*({[\s\S]*?^});', content, re.MULTILINE)
    if match:
        aliases_str = match.group(1)
        for line in aliases_str.split("\n"):
            line = line.strip().rstrip(",")
            if ":" in line and not line.startswith("//"):
                parts = line.split(":", 1)
                if len(parts) == 2:
                    key = parts[0].strip().strip('"').strip("'")
                    value = parts[1].strip().strip('"').strip("'").rstrip(",")
                    if key and value:
                        aliases[key] = value
    match2 = re.search(r'Object\.assign\(ICON_ALIASES,\s*({[\s\S]*?^}\));', content, re.MULTILINE)
    if match2:
        aliases_str = match2.group(1)
        for line in aliases_str.split("\n"):
            line = line.strip().rstrip(",")
            if ":" in line and not line.startswith("//"):
                parts = line.split(":", 1)
                if len(parts) == 2:
                    key = parts[0].strip().strip('"').strip("'")
                    value = parts[1].strip().strip('"').strip("'").rstrip(",")
                    if key and value:
                        aliases[key] = value
    return aliases

ICON_ALIASES = carregar_aliases()

def club_icon_url_legacy(team_name):
    normalized = icon_file_name(team_name).replace(".png", "")
    actual_file = ICON_ALIASES.get(normalized)
    if not actual_file:
        python_variations = [
            normalized,
            re.sub(r"\b(fc|cf|sc|cd|afc|ac|rc|rcd|ca|sl|cp|and)\b", "", normalized).strip(),
            re.sub(r"\b(united|unidos)\b", "", normalized).strip(),
            re.sub(r"\b(city|cidade)\b", "", normalized).strip(),
            re.sub(r"\btown\b", "", normalized).strip(),
            re.sub(r"\bhotspur\b", "", normalized).strip(),
            re.sub(r"\bwanderers\b", "", normalized).strip(),
            re.sub(r"\balbion\b", "", normalized).strip(),
            re.sub(r"\b(athletic|atletico)\b", "", normalized).strip(),
            re.sub(r"\breal\b", "", normalized).strip(),
            re.sub(r"\batletico\s+madrid\b", "atletico madrid", normalized).strip(),
            re.sub(r"\bparis\s+saint\s+germain\b", "paris saint germain", normalized).strip(),
            re.sub(r"\bpsg\b", "paris saint germain", normalized).strip(),
            re.sub(r"\btottenham\s+hotspur\b", "tottenham hotspur", normalized).strip(),
            re.sub(r"\btottenham\b", "tottenham hotspur", normalized).strip(),
            re.sub(r"\bmanchester\s+united\b", "manchester united", normalized).strip(),
            re.sub(r"\bmanchester\s+city\b", "manchester city", normalized).strip(),
            re.sub(r"\bman\s+united\b", "manchester united", normalized).strip(),
            re.sub(r"\bman\s+city\b", "manchester city", normalized).strip(),
            re.sub(r"\bwest\s+ham\b", "west ham united", normalized).strip(),
            re.sub(r"\bwolverhampton\b", "wolverhampton wanderers", normalized).strip(),
            re.sub(r"\bwolves\b", "wolverhampton wanderers", normalized).strip(),
            re.sub(r"\bnewcastle\b", "newcastle united", normalized).strip(),
            re.sub(r"\barsenal\b", "arsenal", normalized).strip(),
        ]
        for var in python_variations:
            var = re.sub(r"\s+", " ", var).strip()
            if var in ICON_ALIASES:
                actual_file = ICON_ALIASES[var]
                break
    if actual_file:
        return f"icons/clubs/{actual_file}.png"
    else:
        return f"icons/clubs/{normalized}.png"

def expected_filename(team_name):
    """Retorna o nome de ficheiro que o site espera"""
    url = club_icon_url_legacy(team_name)
    filename = url.replace("icons/clubs/", "").replace("%20", " ").replace("%26", "&")
    return filename

def redimensionar_imagem(img_data, max_size=500, min_size=200):
    """Redimensiona imagem mantendo aspect ratio, lado maior entre 200-500px"""
    img = Image.open(BytesIO(img_data))

    # Converte para RGBA se não for
    if img.mode != 'RGBA':
        img = img.convert('RGBA')

    # Remove transparência se for todo transparente (imagem vazia)
    # Verifica se tem conteúdo não transparente
    bbox = img.getbbox()
    if not bbox:
        return None

    # Redimensiona
    w, h = img.size
    max_dim = max(w, h)
    if max_dim > max_size:
        ratio = max_size / max_dim
        new_w = int(w * ratio)
        new_h = int(h * ratio)
        img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    elif max_dim < min_size:
        ratio = min_size / max_dim
        new_w = int(w * ratio)
        new_h = int(h * ratio)
        img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)

    # Salva em bytes
    output = BytesIO()
    img.save(output, format='PNG', optimize=True)
    return output.getvalue()

def baixar_espn(team_name, league_slug):
    """Tenta baixar da ESPN"""
    try:
        url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league_slug}/teams"
        resp = requests.get(url, headers=HEADERS, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        teams = data.get('sports', [{}])[0].get('leagues', [{}])[0].get('teams', [])
        for t in teams:
            team = t.get('team', {})
            name = team.get('displayName', '') or team.get('name', '') or team.get('shortDisplayName', '')
            if normaliza_equipa(name) == normaliza_equipa(team_name) or normaliza_equipa(name) in normaliza_equipa(team_name) or normaliza_equipa(team_name) in normaliza_equipa(name):
                logos = team.get('logos', [])
                if logos:
                    return logos[0].get('href')
    except Exception as e:
        print(f"  ESPN erro para {team_name}: {e}")
    return None

def baixar_thesportsdb(team_name):
    """Tenta baixar do TheSportsDB"""
    try:
        url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={requests.utils.quote(team_name)}"
        resp = requests.get(url, headers=HEADERS, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        teams = data.get('teams', [])
        for t in teams:
            # Verifica se é o clube certo (nome + país/liga)
            name = t.get('strTeam', '')
            if normaliza_equipa(name) == normaliza_equipa(team_name) or normaliza_equipa(name) in normaliza_equipa(team_name) or normaliza_equipa(team_name) in normaliza_equipa(name):
                badge = t.get('strBadge') or t.get('strTeamBadge')
                if badge:
                    return badge
    except Exception as e:
        print(f"  TheSportsDB erro para {team_name}: {e}")
    return None

def processar_equipa(team_name, league_slug=None):
    """Processa uma equipa: baixa emblema se em falta"""
    filename = expected_filename(team_name)
    filepath = ICONS_DIR / filename

    if filepath.exists():
        print(f"  ✅ Já existe: {filename}")
        return True

    print(f"  🔍 Baixando: {team_name} -> {filename}")

    # 1. Tenta ESPN
    if league_slug:
        logo_url = baixar_espn(team_name, league_slug)
        if logo_url:
            print(f"    ✓ ESPN: {logo_url}")
            try:
                resp = requests.get(logo_url, headers=HEADERS, timeout=10)
                if resp.status_code == 200:
                    img_data = redimensionar_imagem(resp.content)
                    if img_data:
                        filepath.write_bytes(img_data)
                        print(f"    ✅ Salvo ({len(img_data)} bytes)")
                        return True
            except Exception as e:
                print(f"    ✗ Erro ao baixar/salvar: {e}")

    # 2. Tenta TheSportsDB
    logo_url = baixar_thesportsdb(team_name)
    if logo_url:
        print(f"    ✓ TheSportsDB: {logo_url}")
        try:
            resp = requests.get(logo_url, headers=HEADERS, timeout=10)
            if resp.status_code == 200:
                img_data = redimensionar_imagem(resp.content)
                if img_data:
                    filepath.write_bytes(img_data)
                    print(f"    ✅ Salvo ({len(img_data)} bytes)")
                    return True
        except Exception as e:
            print(f"    ✗ Erro ao baixar/salvar: {e}")

    # 3. football-logos.cc (placeholder - implementar se necessário)
    print(f"    ⚠️  Não encontrado em fontes automáticas")
    return False

def main():
    print("📥 Iniciando download de emblemas em falta...")

    # Carrega auditoria
    em_falta = []
    with open(AUDIT_CSV, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row['estado'] == 'em_falta':
                em_falta.append(row)

    print(f"📋 {len(em_falta)} equipas em falta")

    # Mapeamento de liga para slug ESPN
    LEAGUE_TO_ESPN = {
        "Premier League": "eng.1",
        "Championship": "eng.2",
        "La Liga": "esp.1",
        "Serie A": "ita.1",
        "Bundesliga": "ger.1",
        "2. Bundesliga": "ger.2",
        "Ligue 1": "fra.1",
        "Liga Portugal": "por.1",
        "Eredivisie": "ned.1",
        "Süper Lig": "tur.1",
        "Jupiler Pro League": "bel.1",
        "Brasileirão": "bra.1",
        "Champions League": "uefa.champions",
        "Europa League": "uefa.europa",
        "Conference League": "uefa.europa.conf",
    }

    sucessos = 0
    falhas = []

    for i, row in enumerate(em_falta):
        team = row['equipa']
        liga = row['liga']
        league_slug = LEAGUE_TO_ESPN.get(liga)

        print(f"\n[{i+1}/{len(em_falta)}] {team} ({liga})")

        if processar_equipa(team, league_slug):
            sucessos += 1
        else:
            falhas.append(row)

        # Pausa entre pedidos
        time.sleep(1)

    print(f"\n📊 Resultado: {sucessos} sucessos, {len(falhas)} falhas")

    # Salva lista de falhas para revisão manual
    if falhas:
        with open(ROOT / "emblemas_falha_download.txt", "w", encoding="utf-8") as f:
            for row in falhas:
                f.write(f"[{row['liga']}] {row['equipa']} -> esperado: {row['ficheiro_esperado']}\n")
        print(f"📝 Falhas salvas em emblemas_falha_download.txt")

if __name__ == "__main__":
    main()