with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

idx = content.find('const esc=s=>')
snippet = content[idx:idx+100]
print("Snippet:", repr(snippet))

for i, ch in enumerate(snippet):
    if ch == '"' or ch == '\\':
        print(f'Pos {i}: ord={ord(ch)} char={repr(ch)} context={repr(snippet[max(0,i-5):i+10])}')