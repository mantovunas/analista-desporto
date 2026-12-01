with open('index.html', 'rb') as f:
    content = f.read()

# The broken pattern: triple quote """ in JS source
# We need to replace """ with "
# In the file, the pattern is: backslash, quote, colon, quote, quote, quote, }
# Which is: \'"\':"""}

# Find and replace the exact byte sequence
# Broken: b'\'"\':"""}'  (in bytes: backslash, single-quote, backslash, single-quote, colon, quote, quote, quote, brace)
# Correct: b'\'"\':"}'  (in bytes: backslash, single-quote, backslash, single-quote, colon, quote, brace)

broken = b'\\\'\\\':"""}'
correct = b'\\\'\\\':"}'

# But wait, in the actual file it's different. Let's check the actual bytes
idx = content.find(b'const esc=s=>String(s).replace')
if idx >= 0:
    snippet = content[idx:idx+120]
    print("Current esc:", snippet)

# Find the exact pattern for """
# The pattern is: backslash, quote, colon, quote, quote, quote
# In the file it's: \'"\':"""}
# We need: \'"\':"}

# Let's find and replace
content = content.replace(b'\\\'\\\':"""', b'\\\'\\\':"')

# Also fix escHtml
content = content.replace(b'\\\'\\\':"""', b'\\\'\\\':"')

with open('index.html', 'wb') as f:
    f.write(content)

print("Done!")

# Verify
with open('index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()
print("Line 476:", repr(lines[475]))
print("Line 657:", repr(lines[656]))