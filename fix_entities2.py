with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The HTML entity for double quote is 6 characters: & q u o t ;
# In the file it appears as literal characters: & q u o t ;
# We need to replace it with the JS string: " (which in JS source is written as "\"")

# Build the entity string programmatically
entity = "&" + "q" + "u" + "o" + "t" + ";"
replacement = '"'

# Replace all occurrences
content = content.replace(entity, replacement)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)

print('Fixed! Replaced', content.count(entity), 'occurrences remaining')
print('Replacement count:', content.count(replacement))