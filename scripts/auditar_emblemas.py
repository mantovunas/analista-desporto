#!/usr/bin/env python3
"""
Auditoria de emblemas do Radar do Golo.
Junta TODOS os nomes de equipas usados no site e verifica se o site encontra emblema.
Replica a lógica de iconFileName/normalizaEquipa do index.html.
"""
import csv
import json
import re
import unicodedata
from pathlib import Path
from urllib.parse import unquote

# ============================================================
# Réplica EXATA das funções do index.html
# ============================================================

def normalizaEquipa_py(equipa):
    """Python version of normalizaEquipa"""
    if not equipa:
        return ""
    s = str(equipa)
    # NFD normalization and remove diacritics
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    # Remove common words
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and)\b\.?", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip()

def iconFileName(teamName):
    """Réplica da função iconFileName do index.html"""
    if not teamName:
        return ""
    s = str(teamName).strip()
    # NFD + remove diacritics
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"[/\\:*?\"<>|]", "", s)
    s = re.sub(r"[._-]", " ", s)
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?", " ", s)
    s = re.sub(r"\s+", " ", s)
    s = s.strip()
    return s + ".png" if s else ""

def clube_icon_url(teamName, ICON_ALIASES, ICON_SET, ICON_NRM, ICON_BASE="icons/clubs/"):
    """Réplica da lógica clubIconUrl do index.html"""
    t = str(teamName or "").strip()
    if not t:
        return ""

    # Normaliza para nome de ficheiro (sem .png)
    normalized = iconFileName(t)
    if normalized.endswith(".png"):
        normalized = normalized[:-4]

    # Tentativa 1: match exato nos aliases
    actualFile = ICON_ALIASES.get(normalized)

    # Tentativa 2: variações (simplificado)
    if not actualFile:
        variations = [
            normalized,
            re.sub(r"\bfc\b|\bcf\b|\bsc\b|\bcd\b|\bafc\b|\bac\b|\brc\b|\brcd\b|\bca\b|\bsl\b|\bcp\b|\band\b", "", normalized).strip(),
            re.sub(r"\bunited\b|\bunidos\b", "", normalized).strip(),
            re.sub(r"\bcity\b|\bcidade\b", "", normalized).strip(),
            re.sub(r"\btown\b", "", normalized).strip(),
            re.sub(r"\bhotspur\b", "", normalized).strip(),
            re.sub(r"\bwanderers\b", "", normalized).strip(),
            re.sub(r"\balbion\b", "", normalized).strip(),
            re.sub(r"\bathletic\b|\batletico\b", "", normalized).strip(),
            re.sub(r"\breal\b", "", normalized).strip(),
        ]
        for v in variations:
            if v in ICON_ALIASES:
                actualFile = ICON_ALIASES[v]
                break

    # Se tem ICON_SET, verifica se o ficheiro existe
    if ICON_SET and actualFile:
        if actualFile not in ICON_SET:
            actualFile = None

    # Fallback: ICON_NRM (normalizado -> ficheiro real)
    if not actualFile and ICON_NRM:
        k = normalizaEquipa_py(t)
        hit = ICON_NRM.get(k)
        if hit:
            actualFile = hit

    result = (actualFile or normalized)
    if not result.endswith(".png"):
        result += ".png"
    return ICON_BASE + result

# ============================================================
# Carregar dados do site
# ============================================================

def load_csv_equipas(filepath):
    """Carrega equipas de um CSV (colunas casa/fora/equipa)"""
    equipas = set()
    if not Path(filepath).exists():
        return equipas
    with open(filepath, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            for col in ["casa", "fora", "equipa"]:
                if col in row and row[col]:
                    equipas.add(row[col].strip())
    return equipas

def load_json_equipas(filepath):
    """Carrega equipas de jogos_competicoes.json"""
    equipas = set()
    if not Path(filepath).exists():
        return equipas
    with open(filepath, encoding="utf-8") as f:
        data = json.load(f)
    if "competicoes" in data:
        for comp in data["competicoes"].values():
            for jogo in comp.get("jogos", []):
                if jogo.get("casa"): equipas.add(jogo["casa"].strip())
                if jogo.get("fora"): equipas.add(jogo["fora"].strip())
    return equipas

def load_espn_standings(league_slug):
    """Tenta carregar standings da ESPN para obter nomes oficiais"""
    import requests
    equipas = set()
    try:
        url = f"https://site.api.espn.com/apis/v2/sports/soccer/{league_slug}/standings"
        resp = requests.get(url, timeout=10)
        if resp.ok:
            data = resp.json()
            for child in data.get("children", []):
                for standing in child.get("standings", {}).get("entries", []):
                    team = standing.get("team", {})
                    if team.get("displayName"):
                        equipas.add(team["displayName"])
    except Exception as e:
        print(f"  ESPN {league_slug}: {e}")
    return equipas

# ============================================================
# Main
# ============================================================

def main():
    print("=" * 60)
    print("AUDITORIA DE EMBLEMAS - Radar do Golo")
    print("=" * 60)

    # 1. Carregar _index.json
    print("\n1. Carregando icons/clubs/_index.json...")
    with open("icons/clubs/_index.json", encoding="utf-8") as f:
        index_list = json.load(f)
    ICON_SET = set(index_list)
    print(f"   {len(ICON_SET)} ficheiros PNG no índice")

    # Construir ICON_NRM: normalizado -> ficheiro real
    ICON_NRM = {}
    for f in index_list:
        nome = f.replace(".png", "").replace("_", " ")
        k = normalizaEquipa_py(nome)
        if k and k not in ICON_NRM:
            ICON_NRM[k] = f
    print(f"   {len(ICON_NRM)} entradas no mapa normalizado")

    # 2. Carregar ICON_ALIASES do index.html
    print("\n2. Extraindo ICON_ALIASES do index.html...")
    ICON_ALIASES = {}
    with open("index.html", encoding="utf-8") as f:
        html = f.read()

    # Encontrar ICON_ALIASES = { ... } - usar regex mais robusto
    # Procurar entre "const ICON_ALIASES = {" e o "};" que fecha
    start = html.find("const ICON_ALIASES = {")
    if start != -1:
        # Encontrar o fim - contar chaves
        brace_count = 0
        end = start
        for i, ch in enumerate(html[start:], start):
            if ch == '{':
                brace_count += 1
            elif ch == '}':
                brace_count -= 1
                if brace_count == 0:
                    end = i + 1
                    break
        js_obj = html[start:end]
        # Extrair só o objeto (entre { e })
        js_obj = js_obj[js_obj.find("{"):js_obj.rfind("}")+1]

        # Converter JS object para Python dict
        # Substituir chaves sem aspas por chaves com aspas
        js_obj = re.sub(r'(\s*)([a-zA-Z0-9_\-\.\s]+)(\s*):', r'\1"\2"\3:', js_obj)
        # Remover trailing commas
        js_obj = re.sub(r",\s*}", "}", js_obj)
        js_obj = re.sub(r",\s*]", "]", js_obj)
        # Substituir aspas simples por duplas
        js_obj = js_obj.replace("'", '"')
        try:
            ICON_ALIASES = json.loads(js_obj)
            print(f"   {len(ICON_ALIASES)} aliases carregados")
        except Exception as e:
            print(f"   Erro a parsear ICON_ALIASES: {e}")
            # Tentar fallback mais simples
            pass
    else:
        print("   ICON_ALIASES não encontrado no index.html")

    # 3. Juntar TODOS os nomes de equipas
    print("\n3. Juntando nomes de equipas de todas as fontes...")
    todas_equipas = set()

    # CSVs
    csv_files = [
        "historico/fixtures.csv",
        "historico/fixtures_extra.csv",
        "historico/simulacao.csv",
    ]
    for csv_f in csv_files:
        eqs = load_csv_equipas(csv_f)
        todas_equipas.update(eqs)
        print(f"   {csv_f}: {len(eqs)} equipas")

    # jogos_competicoes.json
    eqs = load_json_equipas("site/data/jogos_competicoes.json")
    todas_equipas.update(eqs)
    print(f"   site/data/jogos_competicoes.json: {len(eqs)} equipas")

    # ESPN standings para ligas principais
    espn_leagues = [
        "eng.1", "eng.2", "esp.1", "ita.1", "ger.1", "ger.2",
        "fra.1", "por.1", "ned.1", "tur.1", "bel.1", "bra.1",
        "uefa.champions", "uefa.europa", "uefa.europa.conf"
    ]
    print("\n4. Carregando standings ESPN (pode demorar)...")
    for league in espn_leagues:
        eqs = load_espn_standings(league)
        todas_equipas.update(eqs)
        print(f"   ESPN {league}: {len(eqs)} equipas")

    print(f"\n   TOTAL equipas únicas: {len(todas_equipas)}")

    # 5. Auditar cada equipa
    print("\n5. Auditoria de cada equipa...")
    resultados = []

    for equipa in sorted(todas_equipas):
        url = clube_icon_url(equipa, ICON_ALIASES, ICON_SET, ICON_NRM)
        ficheiro = unquote(url.split("/")[-1])
        existe = ficheiro in ICON_SET

        # Verificar se é "duvidoso" - o ficheiro pertence a outro clube?
        estado = "ok" if existe else "em_falta"

        # Heurística para duvidoso: nome do ficheiro não contém palavras do nome da equipa
        if existe:
            equipa_norm = normalizaEquipa_py(equipa)
            ficheiro_norm = normalizaEquipa_py(ficheiro.replace(".png", ""))
            # Verifica sobreposição significativa
            palavras_equipa = set(equipa_norm.split())
            palavras_fich = set(ficheiro_norm.split())
            # Remove stopwords
            stopwords = {"fc", "cf", "sc", "cd", "afc", "sad", "club", "clube", "de", "ac", "rc", "rcd", "ca", "sl", "cp", "and", "fc", "cf", "sc", "cd", "united", "city", "town", "hotspur", "wanderers", "albion", "athletic", "atletico", "real"}
            palavras_equipa -= stopwords
            palavras_fich -= stopwords
            if palavras_equipa and palavras_fich:
                intersecao = palavras_equipa & palavras_fich
                if len(intersecao) == 0:
                    estado = "duvidoso"

        resultados.append({
            "equipa": equipa,
            "ficheiro_esperado": ficheiro,
            "ficheiro_existe": existe,
            "estado": estado,
            "url": url
        })

    # 6. Gerar CSV
    print("\n6. Gerando auditoria_emblemas.csv...")
    with open("auditoria_emblemas.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["equipa", "ficheiro_esperado", "ficheiro_existe", "estado", "url"])
        writer.writeheader()
        writer.writerows(resultados)

    # 7. Resumo
    print("\n" + "=" * 60)
    print("RESUMO DA AUDITORIA")
    print("=" * 60)
    ok = sum(1 for r in resultados if r["estado"] == "ok")
    falta = sum(1 for r in resultados if r["estado"] == "em_falta")
    duv = sum(1 for r in resultados if r["estado"] == "duvidoso")
    print(f"Total equipas analisadas: {len(resultados)}")
    print(f"  OK: {ok}")
    print(f"  Em falta: {falta}")
    print(f"  Duvidosos: {duv}")

    # Por liga (precisaria de mapear equipa->liga, simplificado)
    if duv > 0:
        print(f"\nEquipas duvidosas (exemplos):")
        for r in resultados:
            if r["estado"] == "duvidoso":
                print(f"  {r['equipa']} -> {r['ficheiro_esperado']}")
                if len([x for x in resultados if x["estado"] == "duvidoso"]) > 20:
                    print(f"  ... e mais {duv - 20}")
                    break

    if falta > 0:
        print(f"\nEquipas em falta (exemplos):")
        for r in resultados:
            if r["estado"] == "em_falta":
                print(f"  {r['equipa']} -> {r['ficheiro_esperado']}")
                if len([x for x in resultados if x["estado"] == "em_falta"]) > 20:
                    print(f"  ... e mais {falta - 20}")
                    break

if __name__ == "__main__":
    main()