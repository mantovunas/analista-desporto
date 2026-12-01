with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# The CORRECT JavaScript:
# const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",'"':"""}[c]));
# In the HTML file, we write this as a literal line.

# Build the correct line programmatically
# The JS object value for double quote key should be the string """
# In Python string, we write: '"\':"""'
esc_line = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));\n'
escHtml_line = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n'

# Apply fixes
for i, line in enumerate(lines):
    if 'const esc=s=>String(s).replace' in line and 'escHtml' not in line:
        lines[i] = esc_line
        print(f"Fixed line {i+1} (esc)")
    elif 'function escHtml' in line:
        lines[i] = escHtml_line
        print(f"Fixed line {i+1} (escHtml)")

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

print("Done!")

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print("Line 476:", repr(lines[475]))
print("Line 657:", repr(lines[656]))