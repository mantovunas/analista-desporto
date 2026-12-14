#!/usr/bin/env python3
"""
Tenta baixar os 2 últimos emblemas: Club Brugge KV e Sint-Truidense
"""

import requests
from pathlib import Path
from PIL import Image
from io import BytesIO
from bs4 import BeautifulSoup
from urllib.parse import quote

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

EQUIPAS_FINAIS = [
    ("Club Brugge KV", "brugge kv.png"),
    ("Sint-Truidense", "sint truidense.png"),
]

def redimensionar_imagem(img_data, max_size=500, min_size=200):
    try:
        img = Image.open(BytesIO(img_data))
        if img.mode != 'RGBA':
            img = img.convert('RGBA')

        datas = img.getdata()
        new_data = []
        for item in datas:
            if item[0] > 240 and item[1] > 240 and item[2] > 240:
                new_data.append((255, 255, 255, 0))
            elif item[0] > 220 and item[1] > 220 and item[2] > 220 and abs(item[0]-item[1]) < 15 and abs(item[1]-item[2]) < 15:
                new_data.append((255, 255, 255, 0))
            else:
                new_data.append(item)
        img.putdata(new_data)

        bbox = img.getbbox()
        if not bbox:
            return None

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
            try:
                Image.open(BytesIO(resp.content)).verify()
                return resp.content
            except:
                pass
    except Exception as e:
        pass
    return None

def tentar_salvar(team_name, filename, img_data):
    if not img_data:
        return False
    processed = redimensionar_imagem(img_data)
    if not processed:
        return False
    filepath = ICONS_DIR / filename
    try:
        filepath.write_bytes(processed)
        print(f"    ✅ Salvo: {filename} ({len(processed)} bytes)")
        return True
    except Exception as e:
        print(f"    ✗ Erro ao salvar: {e}")
    return False

def buscar_seeklogo_especifico(team_name):
    """Busca específica no seeklogo.com"""
    try:
        search_query = quote(team_name + " logo vector svg")
        url = f"https://seeklogo.com/search?q={search_query}"
        resp = requests.get(url, headers=HEADERS, timeout=15)
        if resp.status_code != 200:
            return None

        soup = BeautifulSoup(resp.content, 'html.parser')
        logo_links = soup.find_all('a', href=True)
        for link in logo_links[:10]:
            href = link.get('href', '')
            if '/logo/' in href or 'logo-' in href:
                logo_url = href if href.startswith('http') else f"https://seeklogo.com{href}"
                logo_resp = requests.get(logo_url, headers=HEADERS, timeout=15)
                if logo_resp.status_code == 200:
                    logo_soup = BeautifulSoup(logo_resp.content, 'html.parser')
                    img_tags = logo_soup.find_all('img', src=True)
                    for img in img_tags:
                        src = img.get('src', '')
                        if '.png' in src or '.svg' in src or '.jpg' in src:
                            if not src.startswith('http'):
                                src = f"https://seeklogo.com{src}"
                            return src
    except Exception as e:
        print(f"    Erro seeklogo: {e}")
    return None

def buscar_football_logos_cc(team_name):
    """Tenta football-logos.cc"""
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

def buscar_weltfussball(team_name):
    """Tenta weltfussball.de"""
    try:
        search_name = team_name.lower().replace(' ', '_').replace('.', '').replace("'", "").replace('ö', 'oe').replace('ü', 'ue').replace('ä', 'ae').replace('ß', 'ss')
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

def buscar_transfermarkt(team_name):
    """Tenta transfermarkt"""
    try:
        search_name = team_name.lower().replace(' ', '_').replace('.', '').replace("'", "").replace('ö', 'oe').replace('ü', 'ue').replace('ä', 'ae').replace('ß', 'ss')
        url = f"https://img.a.transfermarkt.technology/portrait/header/{search_name}.png"
        img = baixar_url(url, "https://www.transfermarkt.com/")
        if img:
            return img
    except Exception as e:
        pass
    return None

def buscar_fotmob(team_name):
    """Tenta fotmob"""
    try:
        search_name = team_name.lower().replace(' ', '-').replace('.', '').replace("'", "").replace('ö', 'oe').replace('ü', 'ue').replace('ä', 'ae').replace('ß', 'ss')
        url = f"https://images.fotmob.com/image_resources/logo/teamlogo/{search_name}.png"
        img = baixar_url(url, "https://www.fotmob.com/")
        if img:
            return img
    except Exception as e:
        pass
    return None

def buscar_wikipedia(team_name):
    """Tenta Wikipedia/Wikimedia Commons"""
    try:
        # Busca na API do Wikimedia
        url = "https://commons.wikimedia.org/w/api.php"
        params = {
            "action": "query",
            "list": "search",
            "srsearch": f"{team_name} logo",
            "srnamespace": 6,
            "srlimit": 3,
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

def main():
    print(f"🎯 Tentando baixar os 2 últimos emblemas...")

    for team_name, filename in EQUIPAS_FINAIS:
        filepath = ICONS_DIR / filename
        if filepath.exists():
            print(f"\n{team_name} -> JÁ EXISTE")
            continue

        print(f"\n{team_name} -> {filename}")
        encontrado = False

        # 1. seeklogo.com
        print("  Tentando seeklogo.com...")
        logo_url = buscar_seeklogo_especifico(team_name)
        if logo_url:
            img_data = baixar_url(logo_url, "https://seeklogo.com/")
            if img_data and tentar_salvar(team_name, filename, img_data):
                encontrado = True

        if not encontrado:
            # 2. football-logos.cc
            print("  Tentando football-logos.cc...")
            img_data = buscar_football_logos_cc(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                encontrado = True

        if not encontrado:
            # 3. weltfussball.de
            print("  Tentando weltfussball.de...")
            img_data = buscar_weltfussball(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                encontrado = True

        if not encontrado:
            # 4. transfermarkt
            print("  Tentando transfermarkt...")
            img_data = buscar_transfermarkt(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                encontrado = True

        if not encontrado:
            # 5. fotmob
            print("  Tentando fotmob...")
            img_data = buscar_fotmob(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                encontrado = True

        if not encontrado:
            # 6. Wikimedia Commons
            print("  Tentando Wikimedia Commons...")
            logo_url = buscar_wikipedia(team_name)
            if logo_url:
                img_data = baixar_url(logo_url, "https://commons.wikimedia.org/")
                if img_data and tentar_salvar(team_name, filename, img_data):
                    encontrado = True

        if not encontrado:
            print(f"  ❌ NÃO ENCONTRADO AUTOMATICAMENTE")

        import time
        time.sleep(2)

if __name__ == "__main__":
    main()