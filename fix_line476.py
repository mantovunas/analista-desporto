with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Line 476 is index 475 (0-based)
print("Old line 476:", repr(lines[475]))

# Replace with correct version
# We need to escape backslashes and quotes properly for the JavaScript source
# The JS should be: const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",'"':"""}[c]));
# In Python string, we write it as:
new_line = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));\n'

lines[475] = new_line

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print("New line 476:", repr(lines[475]))