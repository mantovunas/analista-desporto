with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Fix line 476 (esc function) - correct HTML entities
# The JS object values should be: & < > "
# In HTML file, we write them as literal strings
new_476 = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));\n'

# Fix line 657 (escHtml function)
new_657 = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n'

# Apply fixes
for i, line in enumerate(lines):
    if 'const esc=s=>String(s).replace' in line and 'escHtml' not in line:
        lines[i] = new_476
        print(f"Fixed line {i+1} (esc)")
    elif 'function escHtml' in line:
        lines[i] = new_657
        print(f"Fixed line {i+1} (escHtml)")

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

print("Done!")

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print("Line 476:", repr(lines[475]))
print("Line 657:", repr(lines[656]))