with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Direct fix: write the exact correct JS source for both functions
# The correct JS should be: '"':"\""}  (single backslash in JS source)

# Fix esc function
old_esc = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"\\\\"}[c]));'
new_esc = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"\""}[c]));'

# Fix escHtml function
old_escHtml = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"\\\\"}[c])) }'
new_escHtml = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"\""}[c])) }'

content = content.replace(old_esc, new_esc)
content = content.replace(old_escHtml, new_escHtml)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+100]
print('esc fixed:', 'OK' if new_esc in content else 'FAIL')

idx2 = content.find('function escHtml')
snippet2 = content[idx2:idx2+100]
print('escHtml fixed:', 'OK' if new_escHtml in content else 'FAIL')

# Show actual
print('esc actual:', repr(content[idx:idx+100]))
print('escHtml actual:', repr(content[idx2:idx2+100]))