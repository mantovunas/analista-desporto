import re

# Read the corrected is_pt_pt function
with open('is_pt_pt_corrected.py', 'r', encoding='utf-8') as f:
    corrected_function = f.read()

# Read the process-news.py file
with open('process-news.py', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the is_pt_pt function and replace it
# Find the start of is_pt_pt function
start_marker = 'def is_pt_pt(text: str) -> bool:'
start_idx = content.find(start_marker)

if start_idx == -1:
    print("ERROR: Could not find is_pt_pt function")
    exit(1)

# Find the end of the function (next function definition or end of file)
# Look for the next function definition after is_pt_pt
next_func_idx = content.find('\ndef ', start_idx + 1)
if next_func_idx == -1:
    # No next function, replace to end of file
    end_idx = len(content)
else:
    end_idx = next_func_idx

# Replace the function
new_content = content[:start_idx] + corrected_function + content[end_idx:]

# Write back
with open('process-news.py', 'w', encoding='utf-8') as f:
    f.write(new_content)

print("Successfully replaced is_pt_pt function in process-news.py")