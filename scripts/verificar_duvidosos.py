#!/usr/bin/env python3
"""
Verifica emblemas duvidosos - onde o ficheiro pode pertencer a outro clube
"""

import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons" / "clubs"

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

def main():
    print("🔍 Verificando emblemas duvidosos...")

    # Conflitos conhecidos
    conflitos = {
        "milan": ["inter", "inter milan", "internazionale", "ac milan"],
        "inter": ["milan", "ac milan"],
        "barcelona": ["espanyol", "espanyol barcelona"],
        "espanyol": ["barcelona", "fc barcelona"],
        "paris saint germain": ["paris fc", "paris"],
        "psg": ["paris fc", "paris"],
        "sporting braga": ["braga", "sc braga"],
        "braga": ["sporting braga"],
        "vitoria guimaraes": ["vitoria setubal", "ec vitoria", "vitoria"],
        "porto": ["porto b", "fc porto"],
        "benfica": ["benfica b", "sl benfica"],
        "sporting": ["sporting b", "sporting cp", "sporting lisboa", "sporting portugal", "sporting lisbon"],
        "real madrid": ["real madrid cf", "madrid"],
        "atletico madrid": ["atletico", "atletico de madrid"],
        "athletic": ["athletic bilbao", "athletic club"],
        "bayern": ["bayern munchen", "bayern munich", "fc bayern"],
        "dortmund": ["borussia dortmund"],
        "leverkusen": ["bayer leverkusen", "bayer 04 leverkusen"],
        "leipzig": ["rb leipzig"],
        "stuttgart": ["vfb stuttgart"],
        "monchengladbach": ["borussia monchengladbach"],
        "koln": ["1 koln", "fc koln", "1 fc koln"],
        "union berlin": ["1 union berlin"],
        "mainz": ["1 fsv mainz 05", "fsv mainz 05"],
        "freiburg": ["sc freiburg"],
        "wolfsburg": ["vfl wolfsburg"],
        "bremen": ["werder bremen"],
        "bochum": ["vfl bochum"],
        "heidenheim": ["1 fc heidenheim", "1 fc heidenheim 1846"],
        "hamburg": ["hamburger sv", "hsv"],
        "st pauli": ["fc st pauli"],
        "augsburg": ["fc augsburg"],
        "darmstadt": ["sv darmstadt 98"],
        "kiel": ["holstein kiel"],
        "gladbach": ["borussia monchengladbach", "monchengladbach"],
        "frankfurt": ["eintracht frankfurt"],
        "lazio": ["ss lazio"],
        "roma": ["as roma"],
        "napoli": ["ssc napoli"],
        "juventus": ["juventus fc"],
        "atalanta": ["atalanta bc"],
        "fiorentina": ["acf fiorentina"],
        "bologna": ["bologna 1909", "bologna fc"],
        "torino": ["torino fc"],
        "udinese": ["udinese calcio"],
        "sassuolo": ["us sassuolo", "us sassuolo calcio"],
        "genoa": ["genoa cfc"],
        "cagliari": ["cagliari calcio"],
        "empoli": ["empoli fc"],
        "verona": ["hellas verona"],
        "lecce": ["us lecce"],
        "parma": ["parma calcio", "parma calcio 1913"],
        "monza": ["ac monza"],
        "cremonese": ["us cremonese"],
        "sampdoria": ["uc sampdoria"],
        "spezia": ["spezia calcio"],
        "benevento": ["benevento calcio"],
        "crotone": ["fc crotone"],
        "pescara": ["delfino pescara"],
        "frosinone": ["frosinone calcio"],
        "psg": ["paris saint germain", "paris sg"],
        "monaco": ["as monaco"],
        "marseille": ["olympique marseille"],
        "lyon": ["olympique lyonnais", "olympique lyon"],
        "lille": ["lille osc"],
        "rennes": ["stade rennais", "stade rennais 1901"],
        "nice": ["ogc nice"],
        "reims": ["stade reims"],
        "montpellier": ["montpellier hsc"],
        "strasbourg": ["rc strasbourg", "strasbourg alsace"],
        "brest": ["stade brestois", "stade brestois 29"],
        "nantes": ["fc nantes"],
        "lorient": ["fc lorient"],
        "troyes": ["es troyes"],
        "angers": ["angers sco"],
        "metz": ["fc metz"],
        "clermont": ["clermont foot"],
        "le havre": ["le havre ac"],
        "auxerre": ["aj auxerre"],
        "ajaccio": ["ac ajaccio"],
        "toulouse": ["toulouse fc"],
        "arsenal": ["arsenal fc"],
        "aston villa": ["aston villa fc"],
        "bournemouth": ["afc bournemouth"],
        "brentford": ["brentford fc"],
        "brighton": ["brighton & hove albion", "brighton hove albion"],
        "burnley": ["burnley fc"],
        "chelsea": ["chelsea fc"],
        "crystal palace": ["crystal palace fc"],
        "everton": ["everton fc"],
        "fulham": ["fulham fc"],
        "liverpool": ["liverpool fc"],
        "man city": ["manchester city", "manchester city fc"],
        "man united": ["manchester united", "manchester united fc"],
        "newcastle": ["newcastle united", "newcastle united fc"],
        "nottingham": ["nottingham forest", "nottingham forest fc"],
        "southampton": ["southampton fc"],
        "tottenham": ["tottenham hotspur", "tottenham hotspur fc"],
        "west ham": ["west ham united", "west ham united fc"],
        "wolves": ["wolverhampton", "wolverhampton wanderers", "wolverhampton wanderers fc"],
        "ajax": ["afc ajax", "ajax amsterdam"],
        "psv": ["psv eindhoven"],
        "feyenoord": ["feyenoord rotterdam"],
        "twente": ["fc twente", "twente '65"],
        "utrecht": ["fc utrecht"],
        "az": ["az alkmaar"],
        "heerenveen": ["sc heerenveen"],
        "groningen": ["fc groningen"],
        "zwolle": ["pec zwolle"],
        "nec": ["nec nijmegen"],
        "cambuur": ["cambuur leeuwarden"],
        "sparta rotterdam": ["sparta rotterdam"],
        "excelsior": ["sbv excelsior"],
        "fortuna sittard": ["fortuna sittard"],
        "go ahead eagles": ["go ahead eagles"],
        "heracles": ["heracles almelo"],
        "nac breda": ["nac breda"],
        "telstar": ["telstar 1963"],
        "volendam": ["fc volendam"],
        "waalwijk": ["rkC waalwijk"],
        "anderlecht": ["rsc anderlecht"],
        "club brugge": ["club brugge kv", "brugge"],
        "antwerp": ["royal antwerp fc"],
        "gent": ["kaa gent", "k.a.a. gent"],
        "genk": ["krc genk"],
        "standard liege": ["standard liège"],
        "st truiden": ["sint-truiden", "sint truidense"],
        "kortrijk": ["kv kortrijk"],
        "cercle brugge": ["cercle brugge kv"],
        "charleroi": ["sporting charleroi"],
        "mechelen": ["kv mechelen"],
        "beveren": ["waasland beveren", "ksk beveren"],
        "oh leuven": ["oud-heverlee leuven"],
        "union sg": ["union saint-gilloise", "royale union saint-gilloise"],
        "westerlo": ["kvc westerlo"],
        "eupen": ["kas eupen"],
        "mouscron": ["royal excel mouscron"],
        "ostende": ["kv ostende"],
        "waasland": ["waasland beveren"],
        "zilina": ["msK zilina"],
        "sparta prague": ["ac sparta prague"],
        "slavia prague": ["sk slavia prague"],
        "viktoria plzen": ["fc viktoria plzen"],
        "banik ostrava": ["fc banik ostrava"],
        "slovan liberec": ["fc slovan liberec"],
        "teplice": ["fk teplice"],
        "mlada boleslav": ["fk mlada boleslav"],
        "jablonec": ["fk jablonec"],
        "pribram": ["fk pribram"],
        "brno": ["fc zbrojovka brno"],
        "dynamo budweis": ["sk dynamo budweis"],
        "karvina": ["mfk karvina"],
        "hradec kralove": ["fk hradec kralove"],
        "pardubice": ["fk pardubice"],
        "bohemians": ["bohemians 1905"],
        "sigma olomouc": ["sk sigma olomouc"],
        "fastav zlin": ["fc fastav zlin"],
        "benfica b": ["benfica"],
        "porto b": ["porto"],
        "sporting b": ["sporting"],
        "vitoria guimaraes b": ["vitoria guimaraes"],
        "braga b": ["braga", "sporting braga"],
    }

    # Verifica cada alias se aponta para ficheiro que também serve outro clube
    ficheiro_para_clubes = {}
    for alias, target in ICON_ALIASES.items():
        if target not in ficheiro_para_clubes:
            ficheiro_para_clubes[target] = []
        ficheiro_para_clubes[target].append(alias)

    print("📂 Ficheiros partilhados por múltiplos aliases:")
    for ficheiro, aliases in ficheiro_para_clubes.items():
        if len(aliases) > 1:
            print(f"  {ficheiro}.png <- {aliases}")

    # Verifica conflitos específicos
    print("\n⚠️  Conflitos potenciais:")
    for principal, outros in conflitos.items():
        principal_norm = normaliza_equipa(principal)
        principal_file = ICON_ALIASES.get(principal_norm, principal_norm)

        for outro in outros:
            outro_norm = normaliza_equipa(outro)
            outro_file = ICON_ALIASES.get(outro_norm, outro_norm)

            if principal_file == outro_file:
                print(f"  CONFLITO: '{principal}' ({principal_file}) == '{outro}' ({outro_file})")
            elif principal_file != outro_file:
                # Verifica se ambos os ficheiros existem
                p1 = ICONS_DIR / f"{principal_file}.png"
                p2 = ICONS_DIR / f"{outro_file}.png"
                if p1.exists() and p2.exists():
                    print(f"  OK: '{principal}' -> {principal_file}.png, '{outro}' -> {outro_file}.png")
                elif p1.exists() and not p2.exists():
                    print(f"  ⚠️  '{outro}' espera {outro_file}.png (NÃO EXISTE), mas '{principal}' tem {principal_file}.png")
                elif not p1.exists() and p2.exists():
                    print(f"  ⚠️  '{principal}' espera {principal_file}.png (NÃO EXISTE), mas '{outro}' tem {outro_file}.png")
                else:
                    print(f"  ❌ Ambos em falta: '{principal}' -> {principal_file}.png, '{outro}' -> {outro_file}.png")

if __name__ == "__main__":
    main()