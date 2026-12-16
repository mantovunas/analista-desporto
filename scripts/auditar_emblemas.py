#!/usr/bin/env python3
"""
Auditoria de emblemas - Radar do Golo
Verifica quais equipas têm emblema em icons/clubs/ e quais faltam
"""

import csv
import json
import os
import re
import unicodedata
from pathlib import Path
from collections import defaultdict

# ===== CONFIG =====
ICONS_DIR = Path("icons/clubs")
INDEX_FILE = ICONS_DIR / "_index.json"
CSV_FILES = [
    "historico/fixtures.csv",
    "historico/fixtures_extra.csv",
    "historico/simulacao.csv",
    "historico/fixtures_top.csv",
    "historico/fixtures_other.csv",
]

# ESPN leagues to check
ESPN_LEAGUES = [
    "eng.1", "eng.2", "esp.1", "ita.1", "ger.1", "ger.2",
    "fra.1", "por.1", "ned.1", "tur.1", "bel.1", "bra.1",
    "uefa.champions", "uefa.europa", "uefa.europa.conf"
]

# ===== NORMALIZATION FUNCTIONS (replicating JS exactly) =====
def normalizaEquipa(equipa):
    """Replica a função normalizaEquipa do index.html"""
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
    """Replica a função iconFileName do index.html"""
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

# ===== LOAD ICON_ALIASES from index.html =====
# We'll extract the ICON_ALIASES dict from index.html
def load_icon_aliases():
    """Extrai ICON_ALIASES do index.html"""
    with open("index.html", "r", encoding="utf-8") as f:
        content = f.read()

    # Find the ICON_ALIASES object
    start = content.find("const ICON_ALIASES = {")
    if start == -1:
        return {}

    # Find matching closing brace
    brace_count = 0
    end = start
    for i, ch in enumerate(content[start:], start):
        if ch == '{':
            brace_count += 1
        elif ch == '}':
            brace_count -= 1
            if brace_count == 0:
                end = i + 1
                break

    aliases_str = content[start:end]
    # Convert JS object to Python dict - only non-color values (not starting with #)
    aliases = {}
    pairs = re.findall(r'"([^"]+)"\s*:\s*"([^"]+)"', aliases_str)
    for k, v in pairs:
        if not v.startswith('#'):
            aliases[k] = v

    # Also check for Object.assign section
    assign_start = content.find("Object.assign(ICON_ALIASES, {")
    if assign_start != -1:
        brace_count = 0
        assign_end = assign_start
        for i, ch in enumerate(content[assign_start:], assign_start):
            if ch == '{':
                brace_count += 1
            elif ch == '}':
                brace_count -= 1
                if brace_count == 0:
                    assign_end = i + 1
                    break
        assign_str = content[assign_start:assign_end]
        pairs = re.findall(r'"([^"]+)"\s*:\s*"([^"]+)"', assign_str)
        for k, v in pairs:
            if not v.startswith('#'):
                aliases[k] = v

    return aliases

# ===== MAIN AUDIT =====
def main():
    print("=" * 60)
    print("AUDITORIA DE EMBLEMAS - Radar do Golo")
    print("=" * 60)

    # Load existing icons
    if INDEX_FILE.exists():
        with open(INDEX_FILE, "r", encoding="utf-8") as f:
            existing_icons = set(f.replace('.png', '') for f in json.load(f))
    else:
        existing_icons = set()
    print(f"Emblemas existentes em _index.json: {len(existing_icons)}")

    # Load ICON_ALIASES
    ICON_ALIASES = load_icon_aliases()
    print(f"Aliases definidos no site: {len(ICON_ALIASES)}")

    # Collect all unique teams from CSV files
    all_teams = set()
    teams_by_source = defaultdict(list)

    for csv_file in CSV_FILES:
        if not Path(csv_file).exists():
            print(f"  Aviso: {csv_file} não encontrado")
            continue
        with open(csv_file, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                for col in ['casa', 'fora', 'equipa']:
                    if col in row and row[col]:
                        team = row[col].strip()
                        if team:
                            all_teams.add(team)
                            teams_by_source[team].append(csv_file)

    print(f"\nTotal de equipas únicas encontradas nos CSVs: {len(all_teams)}")

    # Check each team
    results = []
    for team in sorted(all_teams):
        norm = normalizaEquipa(team)
        fname = iconFileName(team).replace('.png', '')

        # Check if file exists (via alias or direct)
        found_file = None
        status = "em_falta"
        notes = ""

        # 1. Check ICON_ALIASES for exact match
        if norm in ICON_ALIASES:
            alias_file = ICON_ALIASES[norm]
            if alias_file in existing_icons:
                found_file = alias_file + ".png"
                status = "ok"
            else:
                notes = f"alias aponta para '{alias_file}' que não existe"
                status = "duvidoso"

        # 2. Check direct filename
        elif fname in existing_icons:
            found_file = fname + ".png"
            status = "ok"

        # 3. Check variations (like clubIconUrlLegacy does)
        else:
            variations = [
                fname,
                re.sub(r'\bfc\b|\bcf\b|\bsc\b|\bcd\b|\bafc\b|\bac\b|\brc\b|\brcd\b|\bca\b|\bsl\b|\bcp\b|\band\b', '', fname).strip(),
                re.sub(r'\bunited\b|\bunidos\b', '', fname).strip(),
                re.sub(r'\bcity\b|\bcidade\b', '', fname).strip(),
                re.sub(r'\btown\b', '', fname).strip(),
                re.sub(r'\bhotspur\b', '', fname).strip(),
                re.sub(r'\bwanderers\b', '', fname).strip(),
                re.sub(r'\balbion\b', '', fname).strip(),
                re.sub(r'\bathletic\b|\batletico\b', '', fname).strip(),
                re.sub(r'\breal\b', '', fname).strip(),
            ]
            found = False
            for var in variations:
                if var in existing_icons:
                    found_file = var + ".png"
                    status = "duvidoso"  # Might be wrong team
                    notes = f"encontrado via variação '{var}'"
                    found = True
                    break
            if not found:
                status = "em_falta"

        results.append({
            "equipa_original": team,
            "liga": teams_by_source[team][0] if teams_by_source[team] else "desconhecida",
            "normalizado": norm,
            "ficheiro_esperado": fname + ".png",
            "ficheiro_encontrado": found_file or "",
            "estado": status,
            "notas": notes
        })

    # Summary
    ok = sum(1 for r in results if r["estado"] == "ok")
    em_falta = sum(1 for r in results if r["estado"] == "em_falta")
    duvidoso = sum(1 for r in results if r["estado"] == "duvidoso")

    print(f"\n{'='*60}")
    print("RESUMO DA AUDITORIA")
    print(f"{'='*60}")
    print(f"OK (emblema correto encontrado):     {ok}")
    print(f"Duvidoso (pode ser errado):          {duvidoso}")
    print(f"Em falta (sem emblema):              {em_falta}")
    print(f"Total:                               {len(results)}")

    # By league
    print(f"\n{'='*60}")
    print("POR LIGA (apenas em_falta e duvidoso)")
    print(f"{'='*60}")
    by_league = defaultdict(lambda: {"em_falta": 0, "duvidoso": 0, "ok": 0})
    for r in results:
        by_league[r["liga"]][r["estado"]] += 1

    for liga, counts in sorted(by_league.items()):
        if counts["em_falta"] > 0 or counts["duvidoso"] > 0:
            print(f"  {liga}: em_falta={counts['em_falta']}, duvidoso={counts['duvidoso']}, ok={counts['ok']}")

    # Show details for missing
    print(f"\n{'='*60}")
    print("EQUIPAS EM FALTA")
    print(f"{'='*60}")
    for r in results:
        if r["estado"] == "em_falta":
            print(f"  {r['equipa_original']} ({r['liga']}) -> esperado: {r['ficheiro_esperado']}")

    print(f"\n{'='*60}")
    print("EQUIPAS DUVIDOSAS")
    print(f"{'='*60}")
    for r in results:
        if r["estado"] == "duvidoso":
            print(f"  {r['equipa_original']} ({r['liga']}) -> {r['ficheiro_encontrado']} ({r['notas']})")

    # Save CSV
    with open("auditoria_emblemas.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=[
            "liga", "equipa_original", "normalizado", "ficheiro_esperado",
            "ficheiro_encontrado", "estado", "notas"
        ])
        writer.writeheader()
        for r in results:
            writer.writerow(r)

    print(f"\n✓ Auditoria guardada em: auditoria_emblemas.csv")
    print(f"  {len(results)} linhas, {ok} ok, {duvidoso} duvidoso, {em_falta} em_falta")

if __name__ == "__main__":
    main()