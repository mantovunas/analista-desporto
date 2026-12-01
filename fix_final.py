with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Build the exact strings we need
# Broken pattern in file: \'"\':"\\"
# This is literally: backslash, single-quote, backslash, single-quote, colon, quote, backslash, backslash, quote

# In Python, to represent the broken pattern as a string:
broken = "\\" + "'" + "\\" + "'" + ':"\\\\"'
# broken = \'"\':"\\"

# Correct pattern:
# Key: '"'  (quote, quote)
# Value: """  (quote, q, u, o, t, ;, quote) OR just escaped quote: "\""
# Let's use the HTML entity which is safer
correct = '"' + ':' + '"' + '"' + '"'
# correct = '":"""'

print("Broken pattern:", repr(broken))
print("Correct pattern:", repr(correct))

# Replace
content = content.replace(broken, correct)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+120]
print('esc fixed:', 'OK' if '"""' in snippet else 'CHECK')
print('esc:', repr(snippet))