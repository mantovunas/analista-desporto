with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The issue: we have double backslash \\" where we need single backslash \"
# Pattern to find: \\" followed by } (in the esc function)
# Replace with: \"

content = content.replace('\\\\"', '\\"')

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+100]
print('After fix:', repr(snippet))

# Also fix escHtml if same issue
idx2 = content.find('function escHtml')
if idx2 >= 0:
    snippet2 = content[idx2:idx2+100]
    print('escHtml:', repr(snippet2))