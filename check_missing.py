import json
import re
import create_atlas

with open('historico/team_dna.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

teams = set()
for t in data['teams']:
    teams.add((t['name'], t['league']))

CLUB_SEARCH = create_atlas.CLUB_SEARCH

def norm(s):
    s = s.lower().strip()
    s = re.sub(r"[^\w\s-]", '', s.replace("'", ''))
    s = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and)\b', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()

missing = []
for name, league in sorted(teams):
    key = norm(name)
    if key not in CLUB_SEARCH:
        missing.append((name, league, key))

print(f'Total equipas: {len(teams)}')
print(f'No CLUB_SEARCH: {len(teams) - len(missing)}')
print(f'Em falta: {len(missing)}')
print()
for name, league, key in missing:
    print(f'  {name} | {league} -> chave: "{key}"')