#!/usr/bin/env python3
"""
Baixa emblemas em falta do ESPN e TheSportsDB.
Usa o nome esperado pelo site (iconFileName).
"""
import requests
import json
import time
import os
import re
import unicodedata
from pathlib import Path
from urllib.parse import quote, unquote
from PIL import Image
import io

# ============================================================
# Configuração
# ============================================================
ICONS_DIR = Path("icons/clubs")
ICONS_DIR.mkdir(parents=True, exist_ok=True)

ESPN_LEAGUES = {
    # Portugal
    "por.1": "Liga Portugal",
    "por.2": "Liga Portugal 2",
    "por.taca.portugal": "Taça de Portugal",
    "por.taca.liga": "Taça da Liga",
    # England
    "eng.1": "Premier League",
    "eng.2": "Championship",
    "eng.fa": "FA Cup",
    "eng.league_cup": "League Cup",
    # Spain
    "esp.1": "La Liga",
    "esp.2": "La Liga 2",
    "esp.copa_del_rey": "Copa del Rey",
    # Italy
    "ita.1": "Serie A",
    "ita.2": "Serie B",
    "ita.coppa_italia": "Coppa Italia",
    # Germany
    "ger.1": "Bundesliga",
    "ger.2": "2. Bundesliga",
    "ger.dfb_pokal": "DFB Pokal",
    # France
    "fra.1": "Ligue 1",
    "fra.2": "Ligue 2",
    "fra.coupe_de_france": "Coupe de France",
    # Netherlands
    "ned.1": "Eredivisie",
    # Turkey
    "tur.1": "Süper Lig",
    # Belgium
    "bel.1": "Pro League",
    # Brazil
    "bra.1": "Brasileirão",
    # UEFA
    "uefa.champions": "Champions League",
    "uefa.europa": "Europa League",
    "uefa.europa.conf": "Europa Conference League",
}

# Lista de emblemas em falta (do auditoria + console errors)
EMBLEMAS_FALTA = [
    # Originais da auditoria
    "AEK Athens",
    "Ajax Amsterdam",
    "Amed SFK",
    "Arminia Bielefeld",
    "Athletico Paranaense",
    "Atlético CP",
    "Atlético-MG",
    "Bahia",
    "Bodo/Glimt",
    "Botafogo",
    "C.D. Nacional",
    "Caykur Rizespor",
    "Cercle Brugge KSV",
    "Chapecoense",
    "Corinthians",
    "Coritiba",
    "Cruzeiro",
    "Deportivo",
    "Erzurum BB",
    "FC Cologne",
    "FC Twente",
    "Flamengo",
    "Frosinone",
    "Grêmio",
    "Hapoel Be'er",
    "Hertha Berlin",
    "Internazionale",
    "KV Kortrijk",
    "KV Mechelen",
    "KVC Westerlo",
    "Kaiserslautern",
    "Kasimpasa",
    "Lillestrom",
    "Maritimo",
    "NEC Nijmegen",
    "NK Celje",
    "Palmeiras",
    "Parma",
    "RB Salzburg",
    "Racing Genk",
    "Racing Santander",
    "Red Bull Bragantino",
    "Remo",
    "Royal Charleroi SC",
    "SC Cambuur",
    "SV Elversberg",
    "Sassuolo",
    "Stade Rennais",
    "TSV Eintracht Braunschweig",
    "Troyes",
    "Twente",
    "Udinese",
    "Union St.-Gilloise",
    "Vasco da Gama",
    "Waasland-Beveren",
    "Willem II",
    # Adicionais do console (404 errors)
    "Real Sociedad Futbol",
    "Vitoria Guimaraes",
    "Oxford United",
    "Plymouth Argyle",
    "Cartagena",
    "Bradford City",
    "Antequera",
    "Real Zaragoza",
    "Palermo",
    "Benfica e Castelo Branco",
    "Alcains",
    "Aljustrelense",
    "Mortagua",
    "Penalva do Castelo",
    "Serpa",
    "Sertanense",
    "Fatima",
    "Machico",
    "O Grandolense",
    "Ferreiras",
    "Beira Mar",
    "Naval 1893",
    "Malveira",
    "Espinho",
    "Olimpico Montijo",
    "Sintrense",
    "Nogueirense",
    "Cinfaes",
    "Camacha",
    "Uniao Lamas",
]

# Mapeamento manual para nomes que a ESPN/TheSportsDB podem usar diferente
NOME_MAPPING = {
    "AEK Athens": {"espn": "AEK Athens", "tsdb": "AEK Athens"},
    "Ajax Amsterdam": {"espn": "Ajax Amsterdam", "tsdb": "AFC Ajax"},
    "Amed SFK": {"espn": "Amed", "tsdb": "Amed SFK"},
    "Arminia Bielefeld": {"espn": "Arminia Bielefeld", "tsdb": "Arminia Bielefeld"},
    "Athletico Paranaense": {"espn": "Athletico Paranaense", "tsdb": "Athletico Paranaense"},
    "Atlético CP": {"espn": "Atlético CP", "tsdb": "Atlético CP"},
    "Atlético-MG": {"espn": "Atlético Mineiro", "tsdb": "Atlético Mineiro"},
    "Bahia": {"espn": "Bahia", "tsdb": "EC Bahia"},
    "Bodo/Glimt": {"espn": "Bodø/Glimt", "tsdb": "Bodø/Glimt"},
    "Botafogo": {"espn": "Botafogo", "tsdb": "Botafogo FR"},
    "C.D. Nacional": {"espn": "Nacional", "tsdb": "CD Nacional"},
    "Caykur Rizespor": {"espn": "Çaykur Rizespor", "tsdb": "Caykur Rizespor"},
    "Cercle Brugge KSV": {"espn": "Cercle Brugge", "tsdb": "Cercle Brugge"},
    "Chapecoense": {"espn": "Chapecoense", "tsdb": "Chapecoense AF"},
    "Corinthians": {"espn": "Corinthians", "tsdb": "Corinthians Paulista"},
    "Coritiba": {"espn": "Coritiba", "tsdb": "Coritiba FBC"},
    "Cruzeiro": {"espn": "Cruzeiro", "tsdb": "Cruzeiro EC"},
    "Deportivo": {"espn": "Deportivo La Coruña", "tsdb": "Deportivo La Coruña"},
    "Erzurum BB": {"espn": "Erzurumspor", "tsdb": "Erzurum BB"},
    "FC Cologne": {"espn": "1. FC Köln", "tsdb": "FC Köln"},
    "FC Twente": {"espn": "FC Twente", "tsdb": "FC Twente"},
    "Flamengo": {"espn": "Flamengo", "tsdb": "CR Flamengo"},
    "Frosinone": {"espn": "Frosinone", "tsdb": "Frosinone Calcio"},
    "Grêmio": {"espn": "Grêmio", "tsdb": "Grêmio FBPA"},
    "Hapoel Be'er": {"espn": "Hapoel Be'er Sheva", "tsdb": "Hapoel Be'er Sheva"},
    "Hertha Berlin": {"espn": "Hertha BSC", "tsdb": "Hertha BSC"},
    "Internazionale": {"espn": "Inter Milan", "tsdb": "Inter Milan"},
    "KV Kortrijk": {"espn": "KV Kortrijk", "tsdb": "KV Kortrijk"},
    "KV Mechelen": {"espn": "KV Mechelen", "tsdb": "KV Mechelen"},
    "KVC Westerlo": {"espn": "KVC Westerlo", "tsdb": "KVC Westerlo"},
    "Kaiserslautern": {"espn": "1. FC Kaiserslautern", "tsdb": "1. FC Kaiserslautern"},
    "Kasimpasa": {"espn": "Kasımpaşa", "tsdb": "Kasimpasa"},
    "Lillestrom": {"espn": "Lillestrøm", "tsdb": "Lillestrøm SK"},
    "Maritimo": {"espn": "Marítimo", "tsdb": "CS Marítimo"},
    "NEC Nijmegen": {"espn": "NEC Nijmegen", "tsdb": "NEC Nijmegen"},
    "NK Celje": {"espn": "NK Celje", "tsdb": "NK Celje"},
    "Palmeiras": {"espn": "Palmeiras", "tsdb": "SE Palmeiras"},
    "Parma": {"espn": "Parma", "tsdb": "Parma Calcio 1913"},
    "RB Salzburg": {"espn": "Red Bull Salzburg", "tsdb": "Red Bull Salzburg"},
    "Racing Genk": {"espn": "KRC Genk", "tsdb": "KRC Genk"},
    "Racing Santander": {"espn": "Racing Santander", "tsdb": "Racing Santander"},
    "Red Bull Bragantino": {"espn": "Red Bull Bragantino", "tsdb": "Red Bull Bragantino"},
    "Remo": {"espn": "Remo", "tsdb": "Clube do Remo"},
    "Royal Charleroi SC": {"espn": "Charleroi", "tsdb": "Royal Charleroi SC"},
    "SC Cambuur": {"espn": "Cambuur", "tsdb": "SC Cambuur"},
    "SV Elversberg": {"espn": "SV Elversberg", "tsdb": "SV Elversberg"},
    "Sassuolo": {"espn": "Sassuolo", "tsdb": "US Sassuolo Calcio"},
    "Stade Rennais": {"espn": "Stade Rennais", "tsdb": "Stade Rennais FC 1901"},
    "TSV Eintracht Braunschweig": {"espn": "Eintracht Braunschweig", "tsdb": "Eintracht Braunschweig"},
    "Troyes": {"espn": "Troyes", "tsdb": "ES Troyes AC"},
    "Twente": {"espn": "FC Twente", "tsdb": "FC Twente"},
    "Udinese": {"espn": "Udinese", "tsdb": "Udinese Calcio"},
    "Union St.-Gilloise": {"espn": "Union Saint-Gilloise", "tsdb": "Union Saint-Gilloise"},
    "Vasco da Gama": {"espn": "Vasco da Gama", "tsdb": "CR Vasco da Gama"},
    "Waasland-Beveren": {"espn": "Waasland-Beveren", "tsdb": "Waasland-Beveren"},
    "Willem II": {"espn": "Willem II", "tsdb": "Willem II Tilburg"},
    # Novos do console
    "Real Sociedad Futbol": {"espn": "Real Sociedad", "tsdb": "Real Sociedad"},
    "Vitoria Guimaraes": {"espn": "Vitória de Guimarães", "tsdb": "Vitória de Guimarães"},
    "Oxford United": {"espn": "Oxford United", "tsdb": "Oxford United"},
    "Plymouth Argyle": {"espn": "Plymouth Argyle", "tsdb": "Plymouth Argyle"},
    "Cartagena": {"espn": "Cartagena", "tsdb": "Cartagena"},
    "Bradford City": {"espn": "Bradford City", "tsdb": "Bradford City"},
    "Antequera": {"espn": "Antequera", "tsdb": "Antequera"},
    "Real Zaragoza": {"espn": "Real Zaragoza", "tsdb": "Real Zaragoza"},
    "Palermo": {"espn": "Palermo", "tsdb": "Palermo"},
    "Benfica e Castelo Branco": {"espn": "Benfica e Castelo Branco", "tsdb": "Benfica e Castelo Branco"},
    "Alcains": {"espn": "Alcains", "tsdb": "Alcains"},
    "Aljustrelense": {"espn": "Aljustrelense", "tsdb": "Aljustrelense"},
    "Mortagua": {"espn": "Mortágua", "tsdb": "Mortágua"},
    "Penalva do Castelo": {"espn": "Penalva do Castelo", "tsdb": "Penalva do Castelo"},
    "Serpa": {"espn": "Serpa", "tsdb": "Serpa"},
    "Sertanense": {"espn": "Sertanense", "tsdb": "Sertanense"},
    "Fatima": {"espn": "Fátima", "tsdb": "Fátima"},
    "Machico": {"espn": "Machico", "tsdb": "Machico"},
    "O Grandolense": {"espn": "O Grandolense", "tsdb": "O Grandolense"},
    "Ferreiras": {"espn": "Ferreiras", "tsdb": "Ferreiras"},
    "Beira Mar": {"espn": "Beira-Mar", "tsdb": "Beira-Mar"},
    "Naval 1893": {"espn": "Naval 1893", "tsdb": "Naval 1893"},
    "Malveira": {"espn": "Malveira", "tsdb": "Malveira"},
    "Espinho": {"espn": "Espinho", "tsdb": "Espinho"},
    "Olimpico Montijo": {"espn": "Olímpico Montijo", "tsdb": "Olímpico Montijo"},
    "Sintrense": {"espn": "Sintrense", "tsdb": "Sintrense"},
    "Nogueirense": {"espn": "Nogueirense", "tsdb": "Nogueirense"},
    "Cinfaes": {"espn": "Cinfaes", "tsdb": "Cinfaes"},
    "Camacha": {"espn": "Camacha", "tsdb": "Camacha"},
    "Uniao Lamas": {"espn": "União Lamas", "tsdb": "União Lamas"},
}

# ============================================================
# Funções utilitárias (réplicas do index.html)
# ============================================================

def normalizaEquipa_py(equipa):
    if not equipa:
        return ""
    s = str(equipa)
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and)\b\.?", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip()

def iconFileName(teamName):
    if not teamName:
        return ""
    s = str(teamName).strip()
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"[/\\:*?\"<>|]", "", s)
    s = re.sub(r"[._-]", " ", s)
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?", " ", s)
    s = re.sub(r"\s+", " ", s)
    s = s.strip()
    return s + ".png" if s else ""

# ============================================================
# Download functions
# ============================================================

def download_image(url, filepath, max_size=512):
    """Download image, resize if needed, save as PNG with transparency"""
    try:
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        resp = requests.get(url, headers=headers, timeout=15)
        if resp.status_code != 200:
            return False, f"HTTP {resp.status_code}"

        # Verify it's an image
        content_type = resp.headers.get("Content-Type", "")
        if not content_type.startswith("image/"):
            return False, f"Not an image: {content_type}"

        # Open with PIL
        img = Image.open(io.BytesIO(resp.content))

        # Convert to RGBA if not already
        if img.mode != "RGBA":
            img = img.convert("RGBA")

        # Resize if larger than max_size (keep aspect ratio)
        if max(img.size) > max_size:
            img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)

        # Save as PNG
        img.save(filepath, "PNG", optimize=True)
        return True, f"OK ({img.size[0]}x{img.size[1]})"
    except Exception as e:
        return False, str(e)

def search_espn_team(team_name):
    """Search for team in ESPN leagues, return logo URL if found"""
    for league_slug, league_name in ESPN_LEAGUES.items():
        try:
            url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league_slug}/teams"
            resp = requests.get(url, timeout=10)
            if resp.status_code != 200:
                continue
            data = resp.json()

            if "sports" in data and data["sports"]:
                for sport in data["sports"]:
                    for league in sport.get("leagues", []):
                        for team_entry in league.get("teams", []):
                            team = team_entry.get("team", {})
                            display_name = team.get("displayName", "")
                            short_name = team.get("shortDisplayName", "")
                            abbreviation = team.get("abbreviation", "")

                            # Match by name
                            search_lower = team_name.lower()
                            if (search_lower == display_name.lower() or
                                search_lower == short_name.lower() or
                                search_lower == abbreviation.lower() or
                                search_lower in display_name.lower() or
                                display_name.lower() in search_lower):

                                logos = team.get("logos", [])
                                if logos and logos[0].get("href"):
                                    return logos[0]["href"], display_name, league_name
        except Exception as e:
            continue
    return None, None, None

def search_thesportsdb_team(team_name):
    """Search for team in TheSportsDB, return badge URL if found"""
    try:
        url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={quote(team_name)}"
        resp = requests.get(url, timeout=10)
        if resp.status_code != 200:
            return None, None

        data = resp.json()
        if data.get("teams") and len(data["teams"]) > 0:
            team = data["teams"][0]
            badge = team.get("strBadge") or team.get("strTeamBadge")
            if badge:
                return badge, team.get("strTeam", "")
    except Exception as e:
        pass
    return None, None

# ============================================================
# Main
# ============================================================

def main():
    print("=" * 60)
    print("DOWNLOAD DE EMBLEMAS EM FALTA")
    print("=" * 60)

    # Carregar _index.json existente
    with open("icons/clubs/_index.json", encoding="utf-8") as f:
        existing = set(json.load(f))

    resultados = []
    sucessos = 0
    falhas = 0

    for i, equipa_original in enumerate(EMBLEMAS_FALTA):
        print(f"\n[{i+1}/{len(EMBLEMAS_FALTA)}] {equipa_original}")

        # Nome do ficheiro esperado
        fname = iconFileName(equipa_original)
        fpath = ICONS_DIR / fname

        # Verificar se já existe (pode ter sido baixado antes)
        if fpath.exists():
            print(f"  Já existe: {fname}")
            resultados.append({"equipa": equipa_original, "ficheiro": fname, "fonte": "existente", "status": "ok"})
            sucessos += 1
            continue

        # Tentar ESPN primeiro
        mapping = NOME_MAPPING.get(equipa_original, {})
        espn_name = mapping.get("espn", equipa_original)
        tsdb_name = mapping.get("tsdb", equipa_original)

        logo_url = None
        fonte = None
        nome_encontrado = None

        # 1. ESPN
        print(f"  A procurar na ESPN: {espn_name}")
        logo_url, nome_encontrado, liga = search_espn_team(espn_name)
        if logo_url:
            fonte = f"ESPN ({liga})"
            print(f"  Encontrado na ESPN: {nome_encontrado} -> {logo_url}")
        else:
            # 2. TheSportsDB
            print(f"  A procurar no TheSportsDB: {tsdb_name}")
            logo_url, nome_encontrado = search_thesportsdb_team(tsdb_name)
            if logo_url:
                fonte = "TheSportsDB"
                print(f"  Encontrado no TheSportsDB: {nome_encontrado} -> {logo_url}")

        if logo_url:
            # Download
            ok, msg = download_image(logo_url, fpath)
            if ok:
                print(f"  ✓ Guardado: {fname} ({msg})")
                resultados.append({
                    "equipa": equipa_original,
                    "ficheiro": fname,
                    "fonte": fonte,
                    "nome_encontrado": nome_encontrado,
                    "url_origem": logo_url,
                    "status": "ok"
                })
                sucessos += 1
                existing.add(fname)
            else:
                print(f"  ✗ Erro no download: {msg}")
                resultados.append({
                    "equipa": equipa_original,
                    "ficheiro": fname,
                    "fonte": fonte,
                    "status": f"erro_download: {msg}"
                })
                falhas += 1
        else:
            print(f"  ✗ Não encontrado em nenhuma fonte")
            resultados.append({
                "equipa": equipa_original,
                "ficheiro": fname,
                "status": "nao_encontrado"
            })
            falhas += 1

        # Pausa para respeitar rate limits
        time.sleep(1)

    # Atualizar _index.json
    print("\n" + "=" * 60)
    print("Atualizando icons/clubs/_index.json...")
    with open("icons/clubs/_index.json", "w", encoding="utf-8") as f:
        json.dump(sorted(list(existing)), f, ensure_ascii=False, indent=2)

    # Resumo
    print("\n" + "=" * 60)
    print("RESUMO")
    print("=" * 60)
    print(f"Total processados: {len(EMBLEMAS_FALTA)}")
    print(f"Sucessos: {sucessos}")
    print(f"Falhas: {falhas}")

    # Guardar log detalhado
    with open("emblemas_baixados_log.json", "w", encoding="utf-8") as f:
        json.dump(resultados, f, ensure_ascii=False, indent=2)

    # Lista por resolver
    por_resolver = [r["equipa"] for r in resultados if r["status"] != "ok"]
    with open("emblemas_por_resolver.txt", "w", encoding="utf-8") as f:
        for eq in por_resolver:
            f.write(eq + "\n")

    print(f"\nPor resolver ({len(por_resolver)}):")
    for eq in por_resolver:
        print(f"  - {eq}")

    print(f"\nFicheiros para carregar no GitHub:")
    print(f"  - icons/clubs/_index.json")
    for r in resultados:
        if r["status"] == "ok" and r.get("fonte") != "existente":
            print(f"  - icons/clubs/{r['ficheiro']}")

if __name__ == "__main__":
    main()