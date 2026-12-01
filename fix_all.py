with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Fix line 476 (esc function) - replace """ with "
old_476 = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));\n'
new_476 = 'const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&","<":"<",">":">",\'"\':"""}[c]));\n'

# Fix line 657 (escHtml function) - replace """ with "
old_657 = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n'
new_657 = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n'

# Apply fixes
for i, line in enumerate(lines):
    if line == old_476:
        lines[i] = new_476
        print(f"Fixed line {i+1} (esc)")
    elif line == old_657:
        lines[i] = new_657
        print(f"Fixed line {i+1} (escHtml)")

# Also ensure importmap has no trailing whitespace issues
# The importmap looks correct but let's make sure no BOM or invisible chars
for i, line in enumerate(lines):
    if '<script type="importmap">' in line:
        # Check next few lines for issues
        for j in range(i, min(i+10, len(lines))):
            lines[j] = lines[j].rstrip() + '\n'
        break

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

print("Done!")

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print("Line 476:", repr(lines[475]))
print("Line 657:", repr(lines[656]))