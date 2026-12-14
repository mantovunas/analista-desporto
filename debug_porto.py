import re
import unicodedata

# Simula o que o clubIconUrlLegacy faz - EXATAMENTE como no JS
team = 'FC Porto'
# iconFileName
normalized = team.strip()
normalized = unicodedata.normalize('NFD', normalized)
normalized = ''.join(c for c in normalized if unicodedata.category(c) != 'Mn')
normalized = normalized.lower()
normalized = re.sub(r'[/\\:*?"<>|]', '', normalized)
normalized = re.sub(r'[._-]', ' ', normalized)
normalized = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?', ' ', normalized)
normalized = re.sub(r'\s+', ' ', normalized).strip()
print('iconFileName normalized:', repr(normalized))

# ICON_ALIASES lookup
ICON_ALIASES = {'porto': 'fc porto', 'fc porto': 'fc porto'}
actual_file = ICON_ALIASES.get(normalized)
print('ICON_ALIASES lookup:', actual_file)

# Resulting URL
if actual_file:
    url = f'icons/clubs/{actual_file}.png'
else:
    url = f'icons/clubs/{normalized}.png'
print('Final URL:', url)