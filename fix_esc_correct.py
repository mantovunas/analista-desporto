with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Fix esc function - correct key for double quote and correct replacement value
old_esc = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"\\\\"}[c]));'
new_esc = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));'

# Fix escHtml function - same issue
old_escHtml = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"\\\\"}[c])) }'
new_escHtml = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }'

content = content.replace(old_esc, new_esc)
content = content.replace(old_escHtml, new_escHtml)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
print('esc:', 'OK' if '"' in content[idx:idx+100] else 'FAIL')

idx2 = content.find('function escHtml')
print('escHtml:', 'OK' if '"' in content[idx2:idx2+100] else 'FAIL')