with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Current broken: \'"\':"\\"  (in file: backslash, quote, colon, quote, backslash, backslash, quote)
# Need: \'"\':"\""  (in file: backslash, quote, colon, quote, backslash, quote)

# The file has literal characters: ' " \ ' : " \ \ "
# We want: ' " \ ' : " \ "

# In Python string terms:
# File has: \'"\':"\\"  (that's: quote, backslash, quote, colon, quote, backslash, backslash, quote)
# We want: \'"\':"\""  (quote, backslash, quote, colon, quote, backslash, quote)

old = r'\'"\':"\\"'
new = r'\'"\':"\""'

content = content.replace(old, new)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

# Verify
idx = content.find('const esc=s=>')
print('esc:', 'OK' if '\\"' in content[idx:idx+100] and '\\\\"' not in content[idx:idx+100] else 'CHECK')
print('esc:', repr(content[idx:idx+120]))