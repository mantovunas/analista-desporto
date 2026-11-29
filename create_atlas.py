#!/usr/bin/env python3
"""
create_atlas.py v6 — Search API primeiro para encontrar ficheiro correcto,
depois baixa miniatura. Cria texture atlas 4096x4096.
"""

import os
import json
import requests
import time
from pathlib import Path
from PIL import Image
import io
import re

# Config
ATLAS_SIZE = 4096
SPRITE_SIZE = 128
SPRITES_PER_ROW = ATLAS_SIZE // SPRITE_SIZE
MAX_SPRITES = SPRITES_PER_ROW * SPRITES_PER_ROW
OUTPUT_DIR = Path("dna")
ATLAS_PNG = OUTPUT_DIR / "atlas.png"
ATLAS_JSON = OUTPUT_DIR / "atlas.json"
CACHE_DIR = Path("dna/_logo_cache")

OUTPUT_DIR.mkdir(exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)

# ===== MAPEAMENTO MÍNIMO: nome normalizado -> termo de busca =====
# Usa nome comum do clube para search API
CLUB_SEARCH = {
    # Portugal
    "benfica": "Benfica logo",
    "porto": "FC Porto logo",
    "sporting": "Sporting CP logo",
    "braga": "SC Braga logo",
    "guimaraes": "Vitoria Guimaraes logo",
    "vitoria sc": "Vitoria Guimaraes logo",
    "famalicao": "Famalicao logo",
    "boavista": "Boavista FC logo",
    "estoril": "Estoril Praia logo",
    "casa pia": "Casa Pia AC logo",
    "rio ave": "Rio Ave FC logo",
    "gil vicente": "Gil Vicente FC logo",
    "moreirense": "Moreirense FC logo",
    "farense": "SC Farense logo",
    "nacional": "CD Nacional logo",
    "santa clara": "CD Santa Clara logo",
    "avs": "AVS Futebol SAD logo",
    "alverca": "Alverca logo",
    "arouca": "Arouca logo",
    "estrela": "Estrela Amadora logo",
    "sp braga": "SC Braga logo",
    "sp lisbon": "Sporting CP logo",
    "tondela": "Tondela logo",

    # Inglaterra - Premier League
    "arsenal": "Arsenal FC logo",
    "chelsea": "Chelsea FC logo",
    "liverpool": "Liverpool FC logo",
    "manchester city": "Manchester City FC logo",
    "manchester united": "Manchester United FC logo",
    "tottenham": "Tottenham Hotspur FC logo",
    "newcastle": "Newcastle United FC logo",
    "brighton": "Brighton Hove Albion logo",
    "aston villa": "Aston Villa logo",
    "west ham": "West Ham United logo",
    "crystal palace": "Crystal Palace FC logo",
    "fulham": "Fulham FC logo",
    "wolves": "Wolverhampton Wanderers logo",
    "everton": "Everton FC logo",
    "brentford": "Brentford FC logo",
    "nottingham forest": "Nottingham Forest logo",
    "bournemouth": "AFC Bournemouth logo",
    "luton": "Luton Town logo",
    "burnley": "Burnley FC logo",
    "sheffield united": "Sheffield United logo",
    "man city": "Manchester City FC logo",
    "man united": "Manchester United FC logo",
    "nottm forest": "Nottingham Forest logo",

    # Championship
    "leeds": "Leeds United logo",
    "leicester": "Leicester City logo",
    "southampton": "Southampton FC logo",
    "ipswich": "Ipswich Town logo",
    "middlesbrough": "Middlesbrough logo",
    "sunderland": "Sunderland AFC logo",
    "norwich": "Norwich City logo",
    "west brom": "West Bromwich Albion logo",
    "coventry": "Coventry City logo",
    "hull": "Hull City logo",
    "preston": "Preston North End logo",
    "stoke": "Stoke City logo",
    "swansea": "Swansea City logo",
    "watford": "Watford logo",
    "birmingham": "Birmingham City logo",
    "blackburn": "Blackburn Rovers logo",
    "cardiff": "Cardiff City logo",
    "millwall": "Millwall logo",
    "plymouth": "Plymouth Argyle logo",
    "qpr": "Queens Park Rangers logo",
    "sheffield wed": "Sheffield Wednesday logo",
    "sheffield weds": "Sheffield Wednesday logo",
    "bristol city": "Bristol City logo",
    "charlton": "Charlton Athletic logo",
    "derby": "Derby County logo",
    "oxford": "Oxford United logo",
    "portsmouth": "Portsmouth FC logo",
    "wrexham": "Wrexham AFC logo",

    # Espanha - La Liga
    "real madrid": "Real Madrid logo",
    "barcelona": "Barcelona logo",
    "atletico madrid": "Atletico Madrid logo",
    "athletic bilbao": "Athletic Bilbao logo",
    "sevilla": "Sevilla FC logo",
    "valencia": "Valencia CF logo",
    "villarreal": "Villarreal logo",
    "real sociedad": "Real Sociedad logo",
    "betis": "Real Betis logo",
    "osasuna": "Osasuna logo",
    "getafe": "Getafe logo",
    "celta": "Celta Vigo logo",
    "mallorca": "Mallorca logo",
    "alaves": "Alaves logo",
    "las palmas": "Las Palmas logo",
    "girona": "Girona FC logo",
    "rayo vallecano": "Rayo Vallecano logo",
    "espanyol": "Espanyol logo",
    "ath bilbao": "Athletic Bilbao logo",
    "ath madrid": "Atletico Madrid logo",
    "espanol": "Espanyol logo",
    "elche": "Elche CF logo",
    "leganes": "Leganes logo",
    "levante": "Levante UD logo",
    "valladolid": "Real Valladolid logo",
    "vallecano": "Rayo Vallecano logo",
    "oviedo": "Real Oviedo logo",
    "sociedad": "Real Sociedad logo",

    # Itália - Serie A
    "inter": "Inter Milan logo",
    "milan": "AC Milan logo",
    "juventus": "Juventus FC logo",
    "napoli": "Napoli logo",
    "roma": "AS Roma logo",
    "lazio": "Lazio logo",
    "atalanta": "Atalanta logo",
    "fiorentina": "Fiorentina logo",
    "bologna": "Bologna FC logo",
    "torino": "Torino FC logo",
    "monza": "Monza logo",
    "genoa": "Genoa logo",
    "sassuolo": "Sassuolo logo",
    "udinese": "Udinese logo",
    "lecce": "Lecce logo",
    "cagliari": "Cagliari logo",
    "empoli": "Empoli logo",
    "verona": "Hellas Verona logo",
    "como": "Como 1907 logo",
    "cremonese": "Cremonese logo",
    "parma": "Parma Calcio logo",
    "pisa": "Pisa SC logo",
    "venezia": "Venezia FC logo",

    # Alemanha - Bundesliga
    "bayern munich": "Bayern Munich logo",
    "bayern de munique": "Bayern Munich logo",
    "dortmund": "Borussia Dortmund logo",
    "borussia dortmund": "Borussia Dortmund logo",
    "leverkusen": "Bayer Leverkusen logo",
    "leipzig": "RB Leipzig logo",
    "stuttgart": "VfB Stuttgart logo",
    "frankfurt": "Eintracht Frankfurt logo",
    "ein frankfurt": "Eintracht Frankfurt logo",
    "wolfsburg": "VfL Wolfsburg logo",
    "mainz": "Mainz 05 logo",
    "hoffenheim": "Hoffenheim logo",
    "augsburg": "Augsburg logo",
    "koln": "FC Koln logo",
    "monchengladbach": "Borussia Monchengladbach logo",
    "bremen": "Werder Bremen logo",
    "heidenheim": "Heidenheim logo",
    "union berlin": "Union Berlin logo",
    "bochum": "VfL Bochum logo",
    "freiburg": "SC Freiburg logo",
    "holstein kiel": "Holstein Kiel logo",
    "mgladbach": "Borussia Monchengladbach logo",
    "rb leipzig": "RB Leipzig logo",
    "st pauli": "FC St Pauli logo",
    "werder bremen": "Werder Bremen logo",
    "hamburg": "Hamburger SV logo",

    # França - Ligue 1
    "psg": "Paris Saint-Germain logo",
    "paris saint germain": "Paris Saint-Germain logo",
    "marseille": "Olympique Marseille logo",
    "lyon": "Olympique Lyon logo",
    "monaco": "AS Monaco logo",
    "lille": "Lille OSC logo",
    "rennes": "Stade Rennes logo",
    "lens": "RC Lens logo",
    "nice": "OGC Nice logo",
    "reims": "Stade Reims logo",
    "montpellier": "Montpellier logo",
    "toulouse": "Toulouse FC logo",
    "strasbourg": "Strasbourg logo",
    "brest": "Stade Brest logo",
    "nantes": "FC Nantes logo",
    "angers": "Angers SCO logo",
    "auxerre": "AJ Auxerre logo",
    "le havre": "Le Havre AC logo",
    "lorient": "FC Lorient logo",
    "metz": "FC Metz logo",
    "st etienne": "AS Saint-Etienne logo",
    "paris sg": "Paris Saint-Germain logo",
    "paris": "Paris FC logo",

    # Holanda
    "ajax": "Ajax Amsterdam logo",
    "psv": "PSV Eindhoven logo",
    "feyenoord": "Feyenoord logo",
    "az alkmaar": "AZ Alkmaar logo",
    "twente": "FC Twente logo",
    "utrecht": "FC Utrecht logo",
    "almere city": "Almere City FC logo",
    "excelsior": "Excelsior Rotterdam logo",
    "for sittard": "Fortuna Sittard logo",
    "go ahead eagles": "Go Ahead Eagles logo",
    "groningen": "FC Groningen logo",
    "heerenveen": "SC Heerenveen logo",
    "heracles": "Heracles Almelo logo",
    "nac breda": "NAC Breda logo",
    "nijmegen": "NEC Nijmegen logo",
    "psv eindhoven": "PSV Eindhoven logo",
    "sparta rotterdam": "Sparta Rotterdam logo",
    "telstar": "Telstar logo",
    "volendam": "FC Volendam logo",
    "waalwijk": "RKC Waalwijk logo",
    "willem ii": "Willem II logo",
    "zwolle": "PEC Zwolle logo",

    # Bélgica
    "anderlecht": "Anderlecht logo",
    "club brugge": "Club Brugge logo",
    "antwerp": "Royal Antwerp logo",
    "genk": "KRC Genk logo",
    "gent": "Gent logo",
    "standard liege": "Standard Liege logo",
}

# ===== API WIKIMEDIA COM RETRY =====
LAST_REQUEST = 0

def api_request(params, max_retries=3):
    """Request à API com retry e validação"""
    global LAST_REQUEST
    for attempt in range(3):
        elapsed = time.time() - LAST_REQUEST
        if elapsed < 0.5:
            time.sleep(0.5 - (time.time() - LAST_REQUEST))

        try:
            resp = requests.get(
                "https://commons.wikimedia.org/w/api.php",
                params=params,
                headers={"User-Agent": "AnalistaDesportoBot/1.0"},
                timeout=20
            )

            if resp.status_code == 429:
                wait = 2 ** (attempt + 1)
                print(f"  Rate limited (429), aguarda {2**(attempt+1)}s...")
                time.sleep(wait)
                continue

            if resp.status_code != 200:
                time.sleep(1)
                continue

            if "json" not in resp.headers.get("Content-Type", "").lower():
                if attempt < 2:
                    time.sleep(1)
                    continue
                return None

            return resp.json()

        except requests.exceptions.JSONDecodeError:
            if attempt < 2:
                time.sleep(1)
                continue
            return None
        except Exception as e:
            if attempt < 2:
                time.sleep(1)
                continue
            return None
    return None

def search_file(search_term):
    """Procura ficheiro no Wikimedia Commons"""
    data = api_request({
        "action": "query",
        "list": "search",
        "srsearch": f"{search_term} filetype:svg",
        "srnamespace": 6,
        "srlimit": 5,
        "format": "json",
    })
    if not data:
        return None

    results = data.get("query", {}).get("search", [])
    for r in results:
        title = r.get("title", "")
        if title.startswith("File:") and title.endswith(".svg"):
            # Remove "File:" prefix
            return title[5:]
    return None

def get_thumb_url(file_title, width=256):
    """Obtém URL da miniatura via API"""
    data = api_request({
        "action": "query",
        "titles": f"File:{file_title}",
        "prop": "imageinfo",
        "iiprop": "url",
        "iiurlwidth": 256,
        "format": "json",
    })
    if not data:
        return None

    pages = data.get("query", {}).get("pages", {})
    for page in pages.values():
        if "missing" not in page and "imageinfo" in page:
            ii = page["imageinfo"][0]
            return ii.get("thumburl") or ii.get("url")
    return None

def norm(s):
    s = s.lower().strip()
    s = re.sub(r'[^\w\s-]', '', s)
    s = re.sub(r'\s+', ' ', s)
    return s

def get_club_logo(club_name):
    """Obtém logo: search -> thumburl -> download"""
    key = norm(club_name)
    if key not in CLUB_SEARCH:
        return None
    search_term = CLUB_SEARCH[key]

    # Cache local
    cache_key = norm(search_term)
    cache_path = CACHE_DIR / f"{cache_key}.png"
    if cache_path.exists():
        try:
            return Image.open(cache_path).convert("RGBA")
        except:
            pass

    print(f"  Search: {search_term}...", end=" ")

    # 1. Procura ficheiro SVG
    file_title = search_file(search_term)
    if not file_title:
        print(f"  Search: sem resultados para '{search_term}'")
        return None

    print(f"  Found: {file_title}...", end=" ")

    # 2. Obtém URL da miniatura
    thumb_url = get_thumb_url(file_title, width=256)
    if not thumb_url:
        print(f"  Sem thumburl")
        return None

    # 3. Baixa a miniatura
    cache_path = CACHE_DIR / f"{norm(file_title)}.png"
    try:
        resp = requests.get(thumb_url, timeout=15, headers={"User-Agent": "AnalistaDesportoBot/1.0"})
        if resp.status_code == 200:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_bytes(resp.content)
            img = Image.open(io.BytesIO(resp.content)).convert("RGBA")
            img.thumbnail((128, 128), Image.Resampling.LANCZOS)
            img.save(cache_path)
            print("✓")
            return img
    except Exception as e:
        print(f"  Erro download: {e}")
    return None

def norm(s):
    s = s.lower().strip()
    s = re.sub(r'[^\w\s-]', '', s)
    s = re.sub(r'\s+', ' ', s)
    return s

def process_all_teams(dna_json_path):
    with open(dna_json_path, 'r', encoding='utf-8') as f:
        dna = json.load(f)

    teams_seen = {}
    for t in dna['teams']:
        key = (t['name'], t['league'])
        if key not in teams_seen:
            teams_seen[key] = t

    teams = list(teams_seen.values())
    print(f"Total equipas únicas: {len(teams)}")

    logos = {}
    failed = []

    for i, t in enumerate(teams):
        name = t['name']
        league = t['league']
        print(f"[{i+1}/{len(teams)}] {name} ({league})...", end=" ")

        img = get_club_logo(name)
        if img:
            logos[(name, league)] = img
            print("✓")
        else:
            failed.append((name, league))
            print("✗")
        time.sleep(0.5)

    print(f"\nSucesso: {len(logos)} | Falharam: {len(failed)}")
    if failed:
        print("Falharam (primeiras 20):", failed[:20])

    return logos

def create_atlas(logos):
    ATLAS_SIZE = 4096
    SPRITE_SIZE = 128
    SPRITES_PER_ROW = ATLAS_SIZE // SPRITE_SIZE
    MAX_SPRITES = SPRITES_PER_ROW * SPRITES_PER_ROW

    atlas = Image.new("RGBA", (ATLAS_SIZE, ATLAS_SIZE), (0, 0, 0, 0))
    uv_map = {}

    x = y = 0
    count = 0

    for (name, league), img in logos.items():
        if count >= MAX_SPRITES:
            print("Atlas cheio!")
            break

        sprite = Image.new("RGBA", (SPRITE_SIZE, SPRITE_SIZE), (0, 0, 0, 0))
        img_resized = img.copy()
        img_resized.thumbnail((SPRITE_SIZE - 8, SPRITE_SIZE - 8), Image.Resampling.LANCZOS)

        px = (SPRITE_SIZE - img_resized.width) // 2
        py = (SPRITE_SIZE - img_resized.height) // 2
        sprite.paste(img_resized, (px, py), img_resized)

        atlas.paste(sprite, (x * SPRITE_SIZE, y * SPRITE_SIZE))

        u1 = (x * SPRITE_SIZE) / ATLAS_SIZE
        v1 = (y * SPRITE_SIZE) / ATLAS_SIZE
        u2 = ((x + 1) * SPRITE_SIZE) / ATLAS_SIZE
        v2 = ((y + 1) * SPRITE_SIZE) / ATLAS_SIZE

        uv_map[f"{name}|{league}"] = {
            "u1": u1, "v1": v1, "u2": u2, "v2": v2,
            "x": x, "y": y
        }

        count += 1
        x += 1
        if x >= SPRITES_PER_ROW:
            x = 0
            y += 1

    print(f"Atlas criado com {count} sprites")
    return atlas, uv_map

def main():
    dna_path = Path("historico/team_dna.json")
    if not dna_path.exists():
        print(f"ERRO: {dna_path} não encontrado")
        return

    print("A processar equipas (search + thumb)...")
    logos = process_all_teams(dna_path)

    if not logos:
        print("Nenhum logo obtido!")
        return

    print("A criar atlas...")
    atlas, uv_map = create_atlas(logos)

    OUTPUT_DIR = Path("dna")
    ATLAS_PNG = OUTPUT_DIR / "atlas.png"
    ATLAS_JSON = OUTPUT_DIR / "atlas.json"

    atlas.save(ATLAS_PNG)
    print(f"Atlas guardado: {ATLAS_PNG}")

    with open(ATLAS_JSON, 'w', encoding='utf-8') as f:
        json.dump(uv_map, f, ensure_ascii=False, separators=(',', ':'))
    print(f"UV map guardado: {ATLAS_JSON}")

    print("Concluído!")

if __name__ == "__main__":
    main()