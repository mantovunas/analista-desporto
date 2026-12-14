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

# Testa para Club Brugge KV
team = "Club Brugge KV"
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

# Verifica aliases
ICON_ALIASES = {
    "club brugge": "club brugge kv",
    "club brugge kv": "club brugge kv",
    "brugge": "brugge",
}

# Simula clubIconUrlLegacy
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

print("\n--- Club Brugge KV ---")
url = club_icon_url_legacy("Club Brugge KV")
print(f"URL esperada: {url}")

print("\n--- Sint-Truidense ---")
url = club_icon_url_legacy("Sint-Truidense")
print(f"URL esperada: {url}")