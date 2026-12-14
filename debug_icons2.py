import re
import unicodedata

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

# Testa para Sint-Truiden
team = "Sint-Truiden"
norm = normaliza_equipa(team)
filename = icon_file_name(team)
print(f"Team: {team}")
print(f"  normalizaEquipa: '{norm}'")
print(f"  iconFileName: '{filename}'")

# Testa para Sint-Truidense
team = "Sint-Truidense"
norm = normaliza_equipa(team)
filename = icon_file_name(team)
print(f"Team: {team}")
print(f"  normalizaEquipa: '{norm}'")
print(f"  iconFileName: '{filename}'")

# Verifica se sint-truiden aparece nos CSVs
import csv
from pathlib import Path

ROOT = Path(__file__).parent.parent
HISTORICO_DIR = ROOT / "historico"

for csv_file in ["fixtures.csv", "fixtures_extra.csv", "simulacao.csv"]:
    path = HISTORICO_DIR / csv_file
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                for col in ["casa", "fora", "equipa"]:
                    if col in row and row[col]:
                        if "truiden" in row[col].lower():
                            print(f"  Encontrado em {csv_file}: {row[col]} (coluna: {col})")

# Verifica jogos_competicoes.json
import json
SITE_DATA_DIR = ROOT / "site" / "data"
json_path = SITE_DATA_DIR / "jogos_competicoes.json"
if json_path.exists():
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    competicoes = data.get("competicoes", {})
    for comp_key, comp_data in competicoes.items():
        jogos = comp_data.get("jogos", [])
        for jogo in jogos:
            for col in ["casa", "fora"]:
                if col in jogo and jogo[col]:
                    if "truiden" in jogo[col].lower():
                        print(f"  Encontrado em jogos_competicoes.json ({comp_key}): {jogo[col]} (coluna: {col})")