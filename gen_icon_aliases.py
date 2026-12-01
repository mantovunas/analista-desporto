#!/usr/bin/env python3
"""Gera ICON_ALIASES para index.html a partir dos ficheiros em icons/clubs/"""

import os
import json
import re
import unicodedata

icons_dir = "icons/clubs"
aliases = {}

# Prefixos que iconFileName() remove (com word boundaries \b)
PREFIXES = [
    "fc", "cf", "sc", "cd", "afc", "sad", "club", "clube", "de", "futebol",
    "ac", "ud", "rc", "rcd", "ca", "sl", "gd", "cp", "and", "fk", "sk",
    "bk", "if", "ff", "gf", "id", "ik", "tb", "tv", "vs", "sv", "tsg",
    "vfb", "vfl", "rb", "sv"
]

# Compila regex com word boundaries para cada prefixo
PREFIX_REGEX = [re.compile(rf"\b{re.escape(p)}\b\.?") for p in PREFIXES]

def normalize_name(name: str) -> str:
    """Aplica a MESMA normalização que iconFileName() usa"""
    # 1. NFD + remove acentos
    name = unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode("ascii")
    # 2. Lowercase
    name = name.lower()
    # 3. Remove caracteres especiais
    name = name.replace("/", " ").replace("\\", " ").replace(":", " ").replace("*", " ").replace("?", " ").replace('"', " ").replace("<", " ").replace(">", " ").replace("|", " ")
    # 4. Substitui . _ - por espaço
    name = name.replace(".", " ").replace("_", " ").replace("-", " ")
    # 4. Remove prefixos (com word boundaries)
    for regex in PREFIX_REGEX:
        name = regex.sub(" ", name)
    # 5. Normaliza espaços
    name = " ".join(name.split())
    return name

for f in sorted(os.listdir(icons_dir)):
    if f.endswith(".png"):
        name = f[:-4]  # remove .png
        normalized = normalize_name(name)

        # Mapeia: normalizado -> nome real do ficheiro (sem .png)
        if normalized:  # só adiciona se não for vazio
            aliases[normalized] = name

# Output JSON pronto para colar no index.html
print("const ICON_ALIASES = {")
for k, v in sorted(aliases.items()):
    print(f'  "{k}": "{v}",')
print("};")

print(f"\n// Total: {len(aliases)} aliases", file=os.sys.stderr)