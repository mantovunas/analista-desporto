with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Fix line 476 (esc function)
# Current: \'"\':"""  (three literal quotes)
# Correct: \'"\':"""  (HTML entity as string value)
lines[475] = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));\n'

# Fix line 657 (escHtml function)
lines[656] = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n'

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print('Line 476:', repr(lines[475]))
print('Line 657:', repr(lines[656]))