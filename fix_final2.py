with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Fix line 476 - replace """ with "
for i, line in enumerate(lines):
    if 'const esc=s=>String(s).replace' in line and 'escHtml' not in line:
        # Replace triple quote with single quote in the value
        lines[i] = line.replace('"""}', '"}')
        print(f"Fixed line {i+1} (esc): {repr(lines[i])}")
    elif 'function escHtml' in line:
        lines[i] = line.replace('"""}', '"}')
        print(f"Fixed line {i+1} (escHtml): {repr(lines[i])}")

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print("Line 476:", repr(lines[475]))
print("Line 657:", repr(lines[656]))