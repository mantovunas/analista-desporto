with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The CORRECT JavaScript for esc function:
# Key for double quote: '"' (string containing one double quote)
# Value: """ (HTML entity)
new_esc = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));'
new_escHtml = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }'

# Find and replace the broken versions
# Current broken: has \'"\':"\\"
# We need to find whatever is there and replace with correct version

import re

# Pattern to match the esc function (any version)
content = re.sub(
    r'const esc=s=>String\(s\)\.replace\(/\[&<>"]/g,c=>\(\{"&":"&","<":"<",">":">",.*?\}\)\);',
    new_esc,
    content
)

content = re.sub(
    r'function escHtml\(s\)\{ return String\(s\)\.replace\(/\[&<>"]/g, c=>\(\{"&":"&","<":"<",">":">",.*?\}\) \}',
    new_escHtml,
    content
)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+120]
print('esc fixed:', 'OK' if '"' in content[idx:idx+120] else 'CHECK')
print('esc:', repr(content[idx:idx+120]))