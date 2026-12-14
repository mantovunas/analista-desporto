#!/usr/bin/env python3
"""
Baixa emblemas para TODOS os clubes em falta, tentando múltiplas fontes:
1. ESPN API (ligas principais)
2. TheSportsDB (chave gratuita 123)
3. seeklogo.com (scraping)
4. football-logos.cc (scraping)
5. Wikimedia Commons (API)
6. GitHub raw (repositórios conhecidos)
7. weltfussball.de
8. transfermarkt CDN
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
from urllib.parse import quote, unquote
from bs4 import BeautifulSoup

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"
AUDIT_CSV = ROOT / "auditoria_emblemas.csv"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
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
    url = club_icon_url_legacy(team_name)
    filename = url.replace("icons/clubs/", "").replace("%20", " ").replace("%26", "&")
    return filename

def redimensionar_imagem(img_data, max_size=500, min_size=200):
    try:
        img = Image.open(BytesIO(img_data))
        if img.mode != 'RGBA':
            img = img.convert('RGBA')

        # Remove fundo branco/cinza se existir - torna transparente
        datas = img.getdata()
        new_data = []
        for item in datas:
            # Se pixel é branco ou quase branco (fundo), torna transparente
            if item[0] > 240 and item[1] > 240 and item[2] > 240:
                new_data.append((255, 255, 255, 0))
            # Se pixel é cinza claro (fundo comum em logos vetorizados)
            elif item[0] > 220 and item[1] > 220 and item[2] > 220 and abs(item[0]-item[1]) < 15 and abs(item[1]-item[2]) < 15:
                new_data.append((255, 255, 255, 0))
            else:
                new_data.append(item)
        img.putdata(new_data)

        bbox = img.getbbox()
        if not bbox:
            return None

        # Crop para remover transparência excessiva nas bordas
        img = img.crop(bbox)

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

        output = BytesIO()
        img.save(output, format='PNG', optimize=True)
        return output.getvalue()
    except Exception as e:
        print(f"    Erro ao processar imagem: {e}")
        return None

def baixar_url(url, referer=None):
    h = HEADERS.copy()
    if referer:
        h["Referer"] = referer
    try:
        resp = requests.get(url, headers=h, timeout=20)
        if resp.status_code == 200 and len(resp.content) > 1000:
            # Verifica se é imagem válida
            try:
                Image.open(BytesIO(resp.content)).verify()
                return resp.content
            except:
                pass
    except Exception as e:
        pass
    return None

def tentar_salvar(team_name, img_data):
    if not img_data:
        return False
    processed = redimensionar_imagem(img_data)
    if not processed:
        return False
    filename = expected_filename(team_name)
    filepath = ICONS_DIR / filename
    try:
        filepath.write_bytes(processed)
        print(f"    ✅ Salvo: {filename} ({len(processed)} bytes)")
        return True
    except Exception as e:
        print(f"    ✗ Erro ao salvar: {e}")
    return False

# ============ FONTES ============

def fonte_espn(team_name, league_slug):
    if not league_slug:
        return None
    try:
        url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league_slug}/teams"
        resp = requests.get(url, headers=HEADERS, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        teams = data.get('sports', [{}])[0].get('leagues', [{}])[0].get('teams', [])
        team_norm = normaliza_equipa(team_name)
        for t in teams:
            team = t.get('team', {})
            for field in ['displayName', 'name', 'shortDisplayName', 'abbreviation']:
                name = team.get(field, '')
                if name and (normaliza_equipa(name) == team_norm or team_norm in normaliza_equipa(name) or normaliza_equipa(name) in team_norm):
                    logos = team.get('logos', [])
                    if logos:
                        return logos[0].get('href')
    except Exception as e:
        pass
    return None

def fonte_thesportsdb(team_name):
    try:
        url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={quote(team_name)}"
        resp = requests.get(url, headers=HEADERS, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        teams = data.get('teams', [])
        team_norm = normaliza_equipa(team_name)
        for t in teams:
            name = t.get('strTeam', '')
            if name and (normaliza_equipa(name) == team_norm or team_norm in normaliza_equipa(name) or normaliza_equipa(name) in team_norm):
                badge = t.get('strBadge') or t.get('strTeamBadge')
                if badge:
                    return badge
    except Exception as e:
        pass
    return None

def fonte_seeklogo(team_name):
    """Busca em seeklogo.com"""
    try:
        # seeklogo usa busca como: https://seeklogo.com/search?q=team+name
        search_query = quote(team_name + " logo")
        url = f"https://seeklogo.com/search?q={search_query}"
        resp = requests.get(url, headers=HEADERS, timeout=15)
        if resp.status_code != 200:
            return None

        soup = BeautifulSoup(resp.content, 'html.parser')
        # Procura links para páginas de logo
        logo_links = soup.find_all('a', href=True)
        for link in logo_links[:5]:  # Primeiros 5 resultados
            href = link.get('href', '')
            if '/logo/' in href or 'logo-' in href:
                logo_url = href if href.startswith('http') else f"https://seeklogo.com{href}"
                # Acessa a página do logo
                logo_resp = requests.get(logo_url, headers=HEADERS, timeout=15)
                if logo_resp.status_code == 200:
                    logo_soup = BeautifulSoup(logo_resp.content, 'html.parser')
                    # Procura imagem do logo (geralmente PNG ou SVG)
                    img_tags = logo_soup.find_all('img', src=True)
                    for img in img_tags:
                        src = img.get('src', '')
                        if '.png' in src or '.svg' in src:
                            if not src.startswith('http'):
                                src = f"https://seeklogo.com{src}"
                            return src
    except Exception as e:
        pass
    return None

def fonte_football_logos_cc(team_name):
    try:
        search_name = team_name.lower().replace(' ', '-').replace('.', '').replace("'", "")
        urls_to_try = [
            f"https://football-logos.cc/logo/{search_name}.png",
            f"https://football-logos.cc/logo/{search_name}-logo.png",
            f"https://football-logos.cc/images/logo/{search_name}.png",
        ]
        for url in urls_to_try:
            img = baixar_url(url, "https://football-logos.cc/")
            if img:
                return img
    except Exception as e:
        pass
    return None

def fonte_wikimedia(team_name):
    try:
        search_term = f"{team_name} logo"
        url = "https://commons.wikimedia.org/w/api.php"
        params = {
            "action": "query",
            "list": "search",
            "srsearch": search_term,
            "srnamespace": 6,
            "srlimit": 5,
            "format": "json"
        }
        resp = requests.get(url, params=params, headers=HEADERS, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        for result in data.get('query', {}).get('search', []):
            title = result.get('title', '')
            if title.startswith('File:'):
                file_title = title[5:]
                params2 = {
                    "action": "query",
                    "titles": f"File:{file_title}",
                    "prop": "imageinfo",
                    "iiprop": "url",
                    "iiurlwidth": 500,
                    "format": "json"
                }
                resp2 = requests.get(url, params=params2, headers=HEADERS, timeout=10)
                if resp2.status_code == 200:
                    data2 = resp2.json()
                    pages = data2.get('query', {}).get('pages', {})
                    for page in pages.values():
                        if 'imageinfo' in page:
                            return page['imageinfo'][0].get('url') or page['imageinfo'][0].get('thumburl')
    except Exception as e:
        pass
    return None

def fonte_github_raw(team_name):
    normalized = icon_file_name(team_name).replace(".png", "").replace(" ", "-").lower()
    repos = [
        f"https://raw.githubusercontent.com/hjnilsson/country-flags/master/svg/{normalized}.svg",
        f"https://raw.githubusercontent.com/amio/badge/master/badges/{normalized}.svg",
    ]
    for url in repos:
        img = baixar_url(url)
        if img:
            return img
    return None

def fonte_weltfussball(team_name):
    try:
        search_name = team_name.lower().replace(' ', '_').replace('.', '').replace("'", "")
        urls = [
            f"https://www.weltfussball.de/image/logo/{search_name}.png",
            f"https://www.weltfussball.de/image/logo/{search_name}_gr.png",
        ]
        for url in urls:
            img = baixar_url(url, "https://www.weltfussball.de/")
            if img:
                return img
    except Exception as e:
        pass
    return None

def fonte_transfermarkt(team_name):
    try:
        search_name = team_name.lower().replace(' ', '_').replace('.', '').replace("'", "")
        url = f"https://img.a.transfermarkt.technology/portrait/header/{search_name}.png"
        img = baixar_url(url, "https://www.transfermarkt.com/")
        if img:
            return img
    except Exception as e:
        pass
    return None

def fonte_fotmob(team_name):
    """Tenta fotmob.com que tem muitos logos"""
    try:
        # Fotmob usa IDs numéricos, mas podemos tentar buscar
        search_name = team_name.lower().replace(' ', '-').replace('.', '').replace("'", "")
        url = f"https://images.fotmob.com/image_resources/logo/teamlogo/{search_name}.png"
        img = baixar_url(url, "https://www.fotmob.com/")
        if img:
            return img
    except Exception as e:
        pass
    return None

def fonte_logolynx(team_name):
    """Tenta logolynx.com"""
    try:
        search_name = quote(team_name)
        url = f"https://www.logolynx.com/search?q={search_name}"
        resp = requests.get(url, headers=HEADERS, timeout=15)
        if resp.status_code != 200:
            return None
        soup = BeautifulSoup(resp.content, 'html.parser')
        img_tags = soup.find_all('img', src=True)
        for img in img_tags[:5]:
            src = img.get('src', '')
            if '.png' in src or '.svg' in src:
                if not src.startswith('http'):
                    src = f"https://www.logolynx.com{src}"
                return src
    except Exception as e:
        pass
    return None

# ============ MAIN ============

def processar_equipa(team_name, league_slug=None):
    filename = expected_filename(team_name)
    filepath = ICONS_DIR / filename

    if filepath.exists():
        return True, "já existe"

    print(f"  🔍 {team_name} -> {filename}")

    fontes = []
    if league_slug:
        fontes.append(("ESPN", lambda: fonte_espn(team_name, league_slug)))
    fontes.extend([
        ("TheSportsDB", lambda: fonte_thesportsdb(team_name)),
        ("seeklogo.com", lambda: fonte_seeklogo(team_name)),
        ("football-logos.cc", lambda: fonte_football_logos_cc(team_name)),
        ("Wikimedia", lambda: fonte_wikimedia(team_name)),
        ("weltfussball.de", lambda: fonte_weltfussball(team_name)),
        ("transfermarkt", lambda: fonte_transfermarkt(team_name)),
        ("fotmob", lambda: fonte_fotmob(team_name)),
        ("logolynx", lambda: fonte_logolynx(team_name)),
    ])

    for nome_fonte, func in fontes:
        print(f"    Tentando {nome_fonte}...")
        result = func()
        if result:
            if isinstance(result, str):  # URL
                img_data = baixar_url(result)
                if img_data and tentar_salvar(team_name, img_data):
                    return True, nome_fonte
            elif isinstance(result, bytes):  # já é bytes
                if tentar_salvar(team_name, result):
                    return True, nome_fonte
        time.sleep(0.8)  # rate limit

    return False, "não encontrado"

def main():
    print("📥 Baixando emblemas para TODOS os clubes em falta (versão completa)...")

    em_falta = []
    with open(AUDIT_CSV, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row['estado'] == 'em_falta':
                em_falta.append(row)

    print(f"📋 {len(em_falta)} equipas em falta")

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
    por_fonte = {}

    for i, row in enumerate(em_falta):
        team = row['equipa']
        liga = row['liga']
        league_slug = LEAGUE_TO_ESPN.get(liga)

        print(f"\n[{i+1}/{len(em_falta)}] {team} ({liga})")

        ok, fonte = processar_equipa(team, league_slug)
        if ok:
            sucessos += 1
            por_fonte[fonte] = por_fonte.get(fonte, 0) + 1
        else:
            falhas.append((team, liga, row['ficheiro_esperado']))

        time.sleep(1.5)  # pausa entre equipas

    print(f"\n📊 RESULTADO FINAL:")
    print(f"  ✅ Sucessos: {sucessos}")
    print(f"  ❌ Falhas: {len(falhas)}")
    print(f"  📈 Por fonte: {por_fonte}")

    if falhas:
        with open(ROOT / "emblemas_falha_final.txt", "w", encoding="utf-8") as f:
            f.write("Equipas que NÃO foi possível obter emblema automaticamente:\n\n")
            for team, liga, esperado in falhas:
                f.write(f"[{liga}] {team} -> esperado: {esperado}\n")
        print(f"\n📝 Falhas salvas em emblemas_falha_final.txt ({len(falhas)} equipas)")

if __name__ == "__main__":
    main()