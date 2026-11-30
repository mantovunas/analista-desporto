with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Fix esc function - same pattern
content = content.replace('"""}', '"\\"}' )

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+120]
print('After fix:', repr(snippet))