#!/usr/bin/env python3
"""
Auditoria de emblemas v2 - usa a lógica EXATA do site para determinar
que ficheiro o site espera, e verifica se esse ficheiro existe.
"""

import csv
import json
import re
from pathlib import Path
from collections import defaultdict
import unicodedata

# Configurações
ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"
HISTORICO_DIR = ROOT / "historico"
SITE_DATA_DIR = ROOT / "site" / "data"

def normaliza_equipa(nome):
    """Replica a função normalizaEquipa do index.html"""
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
    """Replica a função iconFileName do index.html"""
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
    """Carrega os aliases do index.html (extraindo do JavaScript)"""
    index_html = ROOT / "index.html"
    content = index_html.read_text(encoding="utf-8")

    aliases = {}
    # Encontra o objeto ICON_ALIASES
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

    # Também carrega o Object.assign extra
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
    """Replica clubIconUrlLegacy do index.html - EXATA réplica do JS"""
    # Primeiro chama iconFileName (que já adiciona .png)
    normalized = icon_file_name(team_name).replace(".png", "")

    # Tentativa 1: match exato no ICON_ALIASES
    actual_file = ICON_ALIASES.get(normalized)

    # Tentativa 2: variações COMUNS (réplica EXATA do index.html linhas 1708-1775)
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

def get_existing_icons():
    """Lista todos os PNGs existentes em icons/clubs/"""
    icons = set()
    for f in ICONS_DIR.glob("*.png"):
        name = f.stem  # sem .png
        icons.add(name)
    return icons

def extrair_equipas_csv(caminho):
    """Extrai nomes de equipas de um CSV (colunas casa/fora/equipa)"""
    equipas = set()
    if not caminho.exists():
        return equipas
    with open(caminho, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            for col in ["casa", "fora", "equipa"]:
                if col in row and row[col]:
                    equipas.add(row[col].strip())
    return equipas

def extrair_equipas_json(caminho):
    """Extrai nomes de equipas do jogos_competicoes.json"""
    equipas = set()
    if not caminho.exists():
        return equipas
    with open(caminho, "r", encoding="utf-8") as f:
        data = json.load(f)

    competicoes = data.get("competicoes", {})
    for comp_key, comp_data in competicoes.items():
        jogos = comp_data.get("jogos", [])
        for jogo in jogos:
            for col in ["casa", "fora"]:
                if col in jogo and jogo[col]:
                    equipas.add(jogo[col].strip())
    return equipas

def classificar_estado(team_name, existing_icons):
    """Determina o estado do emblema: ok, em_falta, duvidoso"""
    url = club_icon_url_legacy(team_name)
    # Extrai o nome do ficheiro da URL
    filename = url.replace("icons/clubs/", "")
    # Decodifica URL encoding
    filename = filename.replace("%20", " ").replace("%26", "&")

    # Verifica se o ficheiro existe
    filepath = ICONS_DIR / filename
    if filepath.exists():
        # Verifica se é duvidoso (o ficheiro pertence a outro clube)
        normalized = normaliza_equipa(team_name)
        expected_file = icon_file_name(team_name).replace(".png", "")

        # Verifica se o arquivo encontrado corresponde ao esperado via aliases
        alias_target = ICON_ALIASES.get(normalized, expected_file)

        # Se o arquivo real não é o esperado pelo alias, pode ser duvidoso
        if filename.replace(".png", "") != alias_target:
            # Verifica conflitos conhecidos
            conflitos = {
                "milan": ["inter", "inter milan", "internazionale"],
                "inter": ["milan", "ac milan"],
                "barcelona": ["espanyol", "espanyol barcelona"],
                "espanyol": ["barcelona"],
                "paris saint germain": ["paris fc", "paris"],
                "psg": ["paris fc", "paris"],
                "sporting braga": ["braga"],
                "braga": ["sporting braga"],
                "vitoria guimaraes": ["vitoria setubal", "ec vitoria", "vitoria"],
            }

            team_norm = normalized.lower()
            for principal, outros in conflitos.items():
                if team_norm in [principal] + outros:
                    if alias_target == principal and team_norm != principal:
                        return "duvidoso", filename
                    if team_norm == principal and alias_target in outros:
                        return "duvidoso", filename

        return "ok", filename
    else:
        return "em_falta", filename

def main():
    print("🔍 Iniciando auditoria de emblemas v2...")

    # 1. Carrega ícones existentes
    existing_icons = get_existing_icons()
    print(f"📁 {len(existing_icons)} ícones encontrados em icons/clubs/")

    # 2. Junta todas as equipas
    todas_equipas = set()

    # CSVs do histórico
    for csv_file in ["fixtures.csv", "fixtures_extra.csv", "simulacao.csv"]:
        path = HISTORICO_DIR / csv_file
        equipas = extrair_equipas_csv(path)
        todas_equipas.update(equipas)
        print(f"  📄 {csv_file}: {len(equipas)} equipas")

    # JSON do site
    json_path = SITE_DATA_DIR / "jogos_competicoes.json"
    equipas_json = extrair_equipas_json(json_path)
    todas_equipas.update(equipas_json)
    print(f"  📄 jogos_competicoes.json: {len(equipas_json)} equipas")

    print(f"\n📊 Total de equipas únicas: {len(todas_equipas)}")

    # 3. Classifica cada equipa
    resultados = []

    # Tenta inferir liga pelo nome da equipa
    equipa_para_liga = {}
    equipas_csv = HISTORICO_DIR / "equipas.csv"
    if equipas_csv.exists():
        with open(equipas_csv, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                if "equipa" in row and "liga" in row:
                    equipa_para_liga[row["equipa"].strip()] = row["liga"].strip()

    for equipa in sorted(todas_equipas):
        liga = equipa_para_liga.get(equipa, "desconhecida")
        estado, arquivo = classificar_estado(equipa, existing_icons)
        resultados.append({
            "liga": liga,
            "equipa": equipa,
            "ficheiro_esperado": arquivo,
            "estado": estado
        })

    # 4. Gera CSV de auditoria
    output_csv = ROOT / "auditoria_emblemas.csv"
    with open(output_csv, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["liga", "equipa", "ficheiro_esperado", "estado"])
        writer.writeheader()
        writer.writerows(resultados)

    print(f"\n✅ Auditoria salva em: {output_csv}")

    # 5. Resumo por liga
    resumo = defaultdict(lambda: {"ok": 0, "em_falta": 0, "duvidoso": 0})
    for r in resultados:
        resumo[r["liga"]][r["estado"]] += 1

    print("\n📈 Resumo por liga:")
    print(f"{'Liga':<35} {'OK':>5} {'Em falta':>10} {'Duvidoso':>10}")
    print("-" * 60)
    for liga in sorted(resumo.keys()):
        r = resumo[liga]
        print(f"{liga:<35} {r['ok']:>5} {r['em_falta']:>10} {r['duvidoso']:>10}")

    total_ok = sum(r["ok"] for r in resumo.values())
    total_falta = sum(r["em_falta"] for r in resumo.values())
    total_duv = sum(r["duvidoso"] for r in resumo.values())
    print("-" * 60)
    print(f"{'TOTAL':<35} {total_ok:>5} {total_falta:>10} {total_duv:>10}")

    # 6. Lista equipas por resolver (em_falta)
    por_resolver = [r for r in resultados if r["estado"] in ("em_falta", "duvidoso")]
    output_txt = ROOT / "emblemas_por_resolver.txt"
    with open(output_txt, "w", encoding="utf-8") as f:
        f.write("Emblemas por resolver (em_falta ou duvidoso):\n\n")
        for r in por_resolver:
            f.write(f"[{r['liga']}] {r['equipa']} -> {r['estado']}")
            if r['ficheiro_esperado']:
                f.write(f" (esperado: {r['ficheiro_esperado']})")
            f.write("\n")

    print(f"\n📝 Lista 'por resolver' salva em: {output_txt}")
    print(f"   Total: {len(por_resolver)} equipas")

    # 7. Mostra alguns exemplos de em_falta com o ficheiro esperado
    print("\n🔍 Exemplos de em_falta (primeiros 30):")
    for r in [x for x in resultados if x["estado"] == "em_falta"][:30]:
        print(f"  [{r['liga']}] {r['equipa']} -> espera: {r['ficheiro_esperado']}")

if __name__ == "__main__":
    main()