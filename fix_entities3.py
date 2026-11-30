with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The broken pattern: three consecutive double quotes """ in JS object value
# This appears in two places: esc function and escHtml function
# Pattern to find: '"""}' (three quotes followed by })
# Replace with: '"\\"}' (escaped quote in JS string)

# Fix: replace triple quote with escaped quote in JS string
# In JS source: the value should be "\"" (backslash quote)
# In HTML file: we write the literal chars: " \ "

content = content.replace('"""}', '"\\"}' )

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

print('Fixed!')

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()
idx = content.find('function escHtml')
snippet = content[idx:idx+120]
print('After fix:', repr(snippet))