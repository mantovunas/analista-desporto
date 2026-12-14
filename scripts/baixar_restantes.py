#!/usr/bin/env python3
"""
Tenta baixar os 22 emblemas restantes com buscas mais específicas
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

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

EQUIPAS_RESTANTES = [
    ("Ararat-Armenia", "ararat armenia.png"),
    ("Club Brugge KV", "brugge kv.png"),
    ("DSC Arminia Bielefeld", "dsc arminia bielefeld.png"),
    ("F.C. København", "f c københavn.png"),
    ("FC Carl Zeiss Jena", "carl zeiss jena.png"),
    ("FC Lugano", "lugano.png"),
    ("Hapoel Be'er Sheva", "hapoel be'er sheva.png"),
    ("Kasımpaşa", "kasımpasa.png"),
    ("Kocaelispor", "kocaelispor.png"),
    ("Konyaspor", "konyaspor.png"),
    ("Oud-Heverlee Leuven", "oud heverlee leuven.png"),
    ("PAE AEK", "pae aek.png"),
    ("PAOK", "paok.png"),
    ("Red Star Belgrade", "red star belgrade.png"),
    ("Rot-Weiss Essen", "rot weiss essen.png"),
    ("SC Verl", "verl.png"),
    ("Sint-Truiden", "sint truiden.png"),
    ("Sint-Truidense", "sint truidense.png"),
    ("St. Gallen", "st gallen.png"),
    ("TSV 1860 München", "tsv 1860 munchen.png"),
    ("Union Saint-Gilloise", "union saint gilloise.png"),
    ("VfB 1921 Krieschow", "1921 krieschow.png"),
]

def redimensionar_imagem(img_data, max_size=500, min_size=200):
    try:
        img = Image.open(BytesIO(img_data))
        if img.mode != 'RGBA':
            img = img.convert('RGBA')

        # Remove fundo branco/cinza se existir - torna transparente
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

# Nomes alternativos para busca no TheSportsDB
NOMES_ALTERNATIVOS = {
    "Ararat-Armenia": ["Ararat Armenia", "Ararat Yerevan", "FC Ararat"],
    "Club Brugge KV": ["Club Brugge", "Club Brugge KV", "Brugge"],
    "DSC Arminia Bielefeld": ["Arminia Bielefeld", "DSC Arminia", "Arminia"],
    "F.C. København": ["FC Kobenhavn", "FC Copenhagen", "Kobenhavn", "København"],
    "FC Carl Zeiss Jena": ["Carl Zeiss Jena", "FC Carl Zeiss Jena", "Jena"],
    "FC Lugano": ["Lugano", "FC Lugano"],
    "Hapoel Be'er Sheva": ["Hapoel Beer Sheva", "Hapoel Be'er Sheva", "Hapoel B Sheva"],
    "Kasımpaşa": ["Kasimpasa", "Kasımpaşa SK", "Kasimpasa SK"],
    "Kocaelispor": ["Kocaelispor", "Kocaeli Spor"],
    "Konyaspor": ["Konyaspor", "Konya Spor"],
    "Oud-Heverlee Leuven": ["OH Leuven", "Oud Heverlee Leuven", "Leuven"],
    "PAE AEK": ["AEK Athens", "AEK", "AEK FC"],
    "PAOK": ["PAOK Thessaloniki", "PAOK FC", "PAOK Salonika"],
    "Red Star Belgrade": ["Red Star", "Crvena Zvezda", "Red Star Belgrade"],
    "Rot-Weiss Essen": ["Rot Weiss Essen", "RWE", "Rot-Weiss Essen"],
    "SC Verl": ["Verl", "SC Verl", "Sportclub Verl"],
    "Sint-Truiden": ["Sint Truiden", "STVV", "Sint-Truidense VV"],
    "Sint-Truidense": ["Sint Truiden", "STVV", "Sint-Truidense VV"],
    "St. Gallen": ["St Gallen", "FC St Gallen", "FC St. Gallen"],
    "TSV 1860 München": ["1860 Munich", "TSV 1860 Munich", "1860 Munchen", "TSV 1860"],
    "Union Saint-Gilloise": ["Union SG", "Union Saint Gilloise", "Royale Union Saint-Gilloise"],
    "VfB 1921 Krieschow": ["VfB Krieschow", "Krieschow"],
}

def buscar_thesportsdb_variacoes(team_name):
    """Tenta múltiplas variações do nome no TheSportsDB"""
    nomes = [team_name] + NOMES_ALTERNATIVOS.get(team_name, [])
    for nome in nomes:
        try:
            url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={quote(nome)}"
            resp = requests.get(url, headers=HEADERS, timeout=10)
            if resp.status_code == 200:
                data = resp.json()
                teams = data.get('teams', [])
                if teams:
                    for t in teams:
                        badge = t.get('strBadge') or t.get('strTeamBadge')
                        if badge:
                            return badge, nome
        except Exception as e:
            pass
        time.sleep(0.3)
    return None, None

def buscar_seeklogo(team_name):
    """Busca no seeklogo.com"""
    try:
        search_query = quote(team_name + " logo vector")
        url = f"https://seeklogo.com/search?q={search_query}"
        resp = requests.get(url, headers=HEADERS, timeout=15)
        if resp.status_code != 200:
            return None

        soup = BeautifulSoup(resp.content, 'html.parser')
        # Procura links para páginas de logo
        logo_links = soup.find_all('a', href=True)
        for link in logo_links[:8]:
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
        pass
    return None

def buscar_weltfussball_variacoes(team_name):
    """Tenta variações no weltfussball.de"""
    nomes = [team_name] + NOMES_ALTERNATIVOS.get(team_name, [])
    for nome in nomes:
        search_name = nome.lower().replace(' ', '_').replace('.', '').replace("'", "").replace('ö', 'oe').replace('ü', 'ue').replace('ä', 'ae').replace('ß', 'ss')
        urls = [
            f"https://www.weltfussball.de/image/logo/{search_name}.png",
            f"https://www.weltfussball.de/image/logo/{search_name}_gr.png",
        ]
        for url in urls:
            img = baixar_url(url, "https://www.weltfussball.de/")
            if img:
                return img
        time.sleep(0.3)
    return None

def buscar_transfermarkt_variacoes(team_name):
    """Tenta variações no transfermarkt"""
    nomes = [team_name] + NOMES_ALTERNATIVOS.get(team_name, [])
    for nome in nomes:
        search_name = nome.lower().replace(' ', '_').replace('.', '').replace("'", "").replace('ö', 'oe').replace('ü', 'ue').replace('ä', 'ae').replace('ß', 'ss')
        url = f"https://img.a.transfermarkt.technology/portrait/header/{search_name}.png"
        img = baixar_url(url, "https://www.transfermarkt.com/")
        if img:
            return img
        time.sleep(0.3)
    return None

def buscar_fotmob_variacoes(team_name):
    """Tenta variações no fotmob"""
    nomes = [team_name] + NOMES_ALTERNATIVOS.get(team_name, [])
    for nome in nomes:
        search_name = nome.lower().replace(' ', '-').replace('.', '').replace("'", "").replace('ö', 'oe').replace('ü', 'ue').replace('ä', 'ae').replace('ß', 'ss')
        url = f"https://images.fotmob.com/image_resources/logo/teamlogo/{search_name}.png"
        img = baixar_url(url, "https://www.fotmob.com/")
        if img:
            return img
        time.sleep(0.3)
    return None

def buscar_football_logos_cc(team_name):
    """Tenta football-logos.cc com variações"""
    nomes = [team_name] + NOMES_ALTERNATIVOS.get(team_name, [])
    for nome in nomes:
        search_name = nome.lower().replace(' ', '-').replace('.', '').replace("'", "")
        urls_to_try = [
            f"https://football-logos.cc/logo/{search_name}.png",
            f"https://football-logos.cc/logo/{search_name}-logo.png",
            f"https://football-logos.cc/images/logo/{search_name}.png",
        ]
        for url in urls_to_try:
            img = baixar_url(url, "https://football-logos.cc/")
            if img:
                return img
        time.sleep(0.3)
    return None

def main():
    print(f"🎯 Tentando baixar {len(EQUIPAS_RESTANTES)} emblemas restantes...")

    sucessos = 0
    falhas = []

    for i, (team_name, filename) in enumerate(EQUIPAS_RESTANTES):
        filepath = ICONS_DIR / filename
        if filepath.exists():
            print(f"\n[{i+1}/{len(EQUIPAS_RESTANTES)}] {team_name} -> JÁ EXISTE")
            sucessos += 1
            continue

        print(f"\n[{i+1}/{len(EQUIPAS_RESTANTES)}] {team_name} -> {filename}")
        encontrado = False

        # 1. TheSportsDB com variações
        print("  Tentando TheSportsDB (variações)...")
        badge_url, nome_usado = buscar_thesportsdb_variacoes(team_name)
        if badge_url:
            print(f"    Encontrado com nome: {nome_usado}")
            img_data = baixar_url(badge_url)
            if img_data and tentar_salvar(team_name, filename, img_data):
                sucessos += 1
                encontrado = True

        if not encontrado:
            # 2. seeklogo.com
            print("  Tentando seeklogo.com...")
            logo_url = buscar_seeklogo(team_name)
            if logo_url:
                img_data = baixar_url(logo_url, "https://seeklogo.com/")
                if img_data and tentar_salvar(team_name, filename, img_data):
                    sucessos += 1
                    encontrado = True

        if not encontrado:
            # 3. weltfussball.de
            print("  Tentando weltfussball.de...")
            img_data = buscar_weltfussball_variacoes(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                sucessos += 1
                encontrado = True

        if not encontrado:
            # 4. transfermarkt
            print("  Tentando transfermarkt...")
            img_data = buscar_transfermarkt_variacoes(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                sucessos += 1
                encontrado = True

        if not encontrado:
            # 5. fotmob
            print("  Tentando fotmob...")
            img_data = buscar_fotmob_variacoes(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                sucessos += 1
                encontrado = True

        if not encontrado:
            # 6. football-logos.cc
            print("  Tentando football-logos.cc...")
            img_data = buscar_football_logos_cc(team_name)
            if img_data and tentar_salvar(team_name, filename, img_data):
                sucessos += 1
                encontrado = True

        if not encontrado:
            print(f"  ❌ NÃO ENCONTRADO")
            falhas.append((team_name, filename))

        time.sleep(1)

    print(f"\n📊 RESULTADO: {sucessos} sucessos, {len(falhas)} falhas")

    if falhas:
        with open(ROOT / "emblemas_falha_absoluta.txt", "w", encoding="utf-8") as f:
            f.write("Equipas que NÃO foi possível obter emblema de forma alguma:\n\n")
            for team, filename in falhas:
                f.write(f"{team} -> {filename}\n")
        print(f"📝 Falhas absolutas salvas em emblemas_falha_absoluta.txt")

if __name__ == "__main__":
    main()