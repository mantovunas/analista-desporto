with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The file currently has: '"':"\\"  (double backslash in source = literal backslash in string)
# We need: '"':"\""  (single backslash in source = escaped quote in string)

# Find the exact byte sequence for the esc function
# Current: \'"\':"\\"  (in repr: backslash, quote, colon, quote, backslash, backslash, quote)
# Target: \'"\':"\""  (in repr: backslash, quote, colon, quote, backslash, quote)

# In the actual file bytes, the sequence is: quote, backslash, quote, colon, quote, backslash, backslash, quote
# We need to replace the double backslash with single backslash

# Let's do a precise replacement on the exact substring
old = '"\':"\\\\"'
new = '"\':"\\"'

# But in Python strings, we need to be careful
# The file has literal characters: " \ " : " \ \ "
# We want: " \ " : " \ "

# Let's use the actual content we know exists
# From the repr: '\'"\':"\\"' means the file has: ' " \ ' : " \ \ "
# So the raw bytes are: single-quote, double-quote, backslash, single-quote, colon, double-quote, backslash, backslash, double-quote

# Search for the pattern with double backslash
import re
pattern = r'"\':"\\\\"'
replacement = r'"\':"\\"'

content = re.sub(pattern, replacement, content)

# Also fix escHtml
content = re.sub(r'"\':"\\\\"', r'"\':"\\"', content)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
snippet = content[idx:idx+100]
print('esc:', 'OK' if '\\"' in snippet and '\\\\"' not in snippet else 'CHECK')
print('esc actual:', repr(snippet))

idx2 = content.find('function escHtml')
snippet2 = content[idx2:idx2+100]
print('escHtml:', 'OK' if '\\"' in snippet2 and '\\\\"' not in snippet2 else 'CHECK')
print('escHtml actual:', repr(snippet2))