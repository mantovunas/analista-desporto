with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find escHtml function line
for i, line in enumerate(lines):
    if 'function escHtml' in line:
        print(f"Found at line {i+1}: {repr(line)}")
        # Fix it
        new_line = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n'
        lines[i] = new_line
        print(f"Fixed line {i+1}: {repr(new_line)}")
        break

with open('index.html', 'w', encoding='utf-8') as f:
    f.writelines(lines)

print("Done!")