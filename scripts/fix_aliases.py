#!/usr/bin/env python3
"""
Fix ICON_ALIASES in index.html to match the actual files in icons/clubs/
After removing duplicates, many aliases point to deleted files.
"""

import re

# Read index.html
with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Mapping of OLD alias values (deleted files) -> NEW alias values (kept files)
alias_fixes = {
    # Sporting Braga
    "sporting braga": "braga",
    "braga": "braga",
    "sc braga": "braga",

    # AZ Alkmaar
    "az": "az alkmaar",

    # Inter Milan
    "inter": "inter milan",

    # Como 1907
    "como": "como 1907",

    # Olympique Marseille
    "olympique marseille": "marseille",
    "marseille": "marseille",

    # NEC Nijmegen
    "nijmegen": "nec",
    "nec nijmegen": "nec",

    # Queens Park Rangers
    "queens park rangers": "qpr",
    "qpr": "qpr",

    # Racing Lens
    "racing lens": "lens",
    "lens": "lens",

    # Rayo Vallecano
    "rayo vallecano": "rayo vallecano",
    "rayo vallecano madrid": "rayo vallecano",
    "rayo": "rayo vallecano",

    # Real Betis
    "real betis": "real betis",
    "real betis balompie": "real betis",
    "betis": "real betis",

    # Strasbourg
    "strasbourg": "strasbourg",
    "strasbourg alsace": "strasbourg",
    "rc strasbourg": "strasbourg",

    # Telstar
    "telstar 1963": "telstar",
    "telstar": "telstar",

    # West Ham
    "west ham united": "west ham",
    "west ham united fc": "west ham",
    "west ham": "west ham",

    # Wolverhampton
    "wolverhampton wanderers": "wolves",
    "wolverhampton": "wolves",
    "wolves": "wolves",

    # PEC Zwolle
    "pec zwolle": "zwolle",
    "zwolle": "zwolle",

    # Cagliari
    "cagliari": "cagliari calcio",
    "cagliari calcio": "cagliari calcio",

    # Coventry
    "coventry": "coventry city",
    "coventry city": "coventry city",

    # Estoril
    "estoril": "estoril praia",
    "estoril praia": "estoril praia",

    # Estrela
    "estrela": "estrela da amadora",
    "estrela da amadora": "estrela da amadora",

    # Ipswich
    "ipswich": "ipswich town",
    "ipswich town": "ipswich town",

    # Leeds
    "leeds": "leeds united",
    "leeds united": "leeds united",

    # Lille
    "lille osc": "lille",
    "lille": "lille",

    # Manchester City
    "man city": "manchester city",
    "manchester city fc": "manchester city",

    # Manchester United
    "man united": "manchester united",
    "manchester united fc": "manchester united",

    # Bayer Leverkusen
    "bayer leverkusen": "bayer 04 leverkusen",
    "bayer 04 leverkusen": "bayer 04 leverkusen",

    # Bayern Munich
    "bayern munich": "bayern munchen",
    "bayern munchen": "bayern munchen",

    # Bodø/Glimt
    "bodoglimt": "bodøglimt",
    "bodøglimt": "bodøglimt",

    # Borussia Dortmund
    "dortmund": "borussia dortmund",
    "borussia dortmund": "borussia dortmund",
    "borussia_dortmund": "borussia dortmund",

    # Espanyol
    "espanol": "espanyol barcelona",
    "espanyol barcelona": "espanyol barcelona",
    "fc_barcelona": "espanyol barcelona",

    # Hull
    "hull": "hull city",
    "hull city": "hull city",

    # Inter
    "inter": "inter milan",
    "inter milan": "inter milan",
    "internazionale": "inter milan",
    "internazionale milano": "inter milan",

    # Sporting Portugal
    "sporting portugal": "sporting",
    "sporting lisbon": "sporting",
    "sporting cp": "sporting",
    "sporting lisboa": "sporting",
    "sporting": "sporting",
    "sporting clube de portugal": "sporting",

    # Strasbourg
    "strasbourg": "strasbourg",
    "strasbourg alsace": "strasbourg",

    # Union Saint-Gilloise
    "union saint gilloise": "union st gilloise",
    "union st gilloise": "union st gilloise",

    # West Bromwich Albion
    "west bromwich albion": "west bromwich albion",
    "west brom": "west bromwich albion",

    # Willem II
    "willem ii": "willem ii tilburg",
    "willem ii tilburg": "willem ii tilburg",

    # Wolfsburg
    "wolfsburg": "wolfsburg",
    "vfb stuttgart": "vfb stuttgart",
    "stuttgart": "stuttgart",
}

# Extract the ICON_ALIASES section and update it
# First, find the const ICON_ALIASES = { ... } block
start = content.find('const ICON_ALIASES = {')
if start == -1:
    print("ERROR: Could not find ICON_ALIASES")
    exit(1)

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

if brace_count != 0:
    print("ERROR: Could not find matching brace")
    exit(1)

aliases_str = content[start:end]

# Parse the aliases
aliases = {}
pairs = re.findall(r'"([^"]+)"\s*:\s*"([^"]+)"', aliases_str)
for k, v in pairs:
    if not v.startswith('#'):
        aliases[k] = v

print(f"Original aliases: {len(aliases)}")

# Apply fixes
fixed_count = 0
for key, new_value in alias_fixes.items():
    if key in aliases:
        old_value = aliases[key]
        if old_value != new_value:
            aliases[key] = new_value
            fixed_count += 1
            print(f"  Fixed: {key}: {old_value} -> {new_value}")
    else:
        # Add new alias if it doesn't exist
        aliases[key] = new_value
        fixed_count += 1
        print(f"  Added: {key}: {new_value}")

# Also fix the Object.assign section
assign_start = content.find('Object.assign(ICON_ALIASES, {')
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
    assign_pairs = re.findall(r'"([^"]+)"\s*:\s*"([^"]+)"', assign_str)
    for k, v in assign_pairs:
        if not v.startswith('#') and k in alias_fixes:
            old_v = v
            new_v = alias_fixes[k]
            if old_v != new_v:
                # Replace in content
                content = content.replace(f'"{k}": "{old_v}"', f'"{k}": "{new_v}"')
                print(f"  Fixed Object.assign: {k}: {old_v} -> {new_v}")

# Rebuild the ICON_ALIASES block
# Sort aliases for consistent output
sorted_aliases = sorted(aliases.items())

new_aliases_str = 'const ICON_ALIASES = {\n'
for k, v in sorted_aliases:
    new_aliases_str += f'  "{k}": "{v}",\n'
new_aliases_str += '};'

# Replace in content
new_content = content[:start] + new_aliases_str + content[end:]

# Write back
with open('index.html', 'w', encoding='utf-8') as f:
    f.write(new_content)

print(f"\nTotal fixes applied: {fixed_count}")
print("index.html updated successfully!")

# Verify by checking a few
print("\nVerification:")
for key in ['sporting braga', 'az', 'inter', 'como', 'olympique marseille', 'nijmegen', 'queens park rangers']:
    if key in aliases:
        print(f"  {key} -> {aliases[key]}")
    else:
        print(f"  {key} -> NOT FOUND")