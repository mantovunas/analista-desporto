with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The file has HTML entity " (6 chars) where JS needs string """
# Pattern: '"':"  ->  '"':"""
# In the file it appears as: \'"\':""" in repr

# Find and replace the exact bytes
# The entity " is 6 chars: & q u o t ;
# In the source it's written as literal "

# Replace in esc function
content = content.replace(
    '"\':"""',  # This matches the literal chars in file: quote, colon, &, q, u, o, t, ;
    '"\':"""'  # Replace with proper JS string
)

# Replace in escHtml function
content = content.replace(
    '"\':"""',
    '"\':"""'
)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)
print('Fixed!')