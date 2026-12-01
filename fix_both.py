with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The broken pattern at positions 58-64:
# Key: \'"\'  (backslash, quote, backslash, quote) - WRONG
# Value: "\\"  (backslash, backslash, quote) - WRONG

# Correct:
# Key: '"'  (quote, quote) - a string containing one double quote
# Value: """  - the HTML entity

# In the file, the broken sequence is: \'"\':"\\"
# We need: '"':"""

# Let's find and replace the exact broken sequence
old = r'\'"\':"\\"'
new = r'"':"""'

content = content.replace(old, new)

# Also fix escHtml function (same pattern)
content = content.replace(old, new)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+120]
print('esc fixed:', 'OK' if '"' in snippet else 'FAIL')
print('esc:', repr(snippet))