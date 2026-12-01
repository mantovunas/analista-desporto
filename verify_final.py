with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Verify esc
idx = content.find('const esc=s=>')
esc_ok = '"' in content[idx:idx+120]
print('esc:', 'OK' if esc_ok else 'FAIL')

# Verify escHtml
idx2 = content.find('function escHtml')
escHtml_ok = '"' in content[idx2:idx2+120]
print('escHtml:', 'OK' if escHtml_ok else 'FAIL')

# Verify importmap
idx3 = content.find('<script type="importmap">')
print('importmap:', 'OK' if idx3 >= 0 else 'FAIL')

# Show snippets
print('esc:', repr(content[idx:idx+120]))
print('escHtml:', repr(content[idx2:idx2+120]))