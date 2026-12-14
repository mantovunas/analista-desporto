import re, unicodedata

team = 'RB Leipzig'
# iconFileName
s = team.strip()
s = unicodedata.normalize('NFD', s)
s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
s = s.lower()
s = re.sub(r'[/\\:*?"<>|]', '', s)
s = re.sub(r'[._-]', ' ', s)
s = re.sub(r'\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?', ' ', s)
s = re.sub(r'\s+', ' ', s).strip()
print('iconFileName normalized:', repr(s))

# ICON_ALIASES
ICON_ALIASES = {'rb leipzig': 'rb leipzig', 'leipzig': 'rb leipzig'}
actual_file = ICON_ALIASES.get(s)
print('ICON_ALIASES lookup:', actual_file)