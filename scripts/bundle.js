#!/usr/bin/env python3
"""
Bundle JS files into a single file for production.
Order matters: dependencies first, then modules.
"""

import os
import re
from pathlib import Path

BUNDLE_FILES = [
    ('config.js', 'Config & Constants'),
    ('fallbacks.js', 'Fallbacks & Utilities'),
    ('fotos.js', 'Photo Loading'),
    ('ajustes.js', 'Adjustments'),
    ('noticias-pt.js', 'News'),
    ('perfil.js', 'Profile'),
    ('equipa.js', 'Team'),
    ('liga23.js', 'League'),
    ('tacas.js', 'Cups'),
    ('epoca.js', 'Season'),
    ('resultados.js', 'Results'),
    ('anuncios.js', 'Ads'),
    ('pesquisa.js', 'Search'),
    ('ficha.js', 'Match Details'),
    ('fantasy/fantasy.js', 'Fantasy'),
    ('homem.js', 'Human'),
]

def read_file(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()

def write_bundle(output_path, files):
    bundle = []
    bundle.append('/* ============================================================')
    bundle.append('   Radar do Golo - Bundled JavaScript')
    bundle.append('   Generated automatically - DO NOT EDIT DIRECTLY')
    bundle.append('   ============================================================ */')
    bundle.append('')

    for filename, description in files:
        path = filename
        if not os.path.exists(path):
            print(f'  ⚠ Missing: {path}')
            continue

        content = read_file(path)

        # Remove trailing semicolons from IIFE wrappers if present
        # Keep the (function(){...})() pattern intact

        bundle.append(f'/* ==== {filename} - {description} ==== */')
        bundle.append(content.strip())
        bundle.append('')

    # Remove any duplicate "use strict" declarations (keep first)
    full_content = '\n'.join(bundle)

    # Keep only first "use strict"
    strict_count = full_content.count('"use strict";')
    if strict_count > 1:
        full_content = full_content.replace('"use strict";', '', strict_count - 1)

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(full_content)

    return len(full_content)

def main():
    print('Creating bundle.js...')
    size = write_bundle('bundle.js', BUNDLE_FILES)
    print(f'Created bundle.js: {size/1024:.1f} KB')

    # Also create a minified version (basic)
    min_path = 'bundle.min.js'
    with open('bundle.js', 'r', encoding='utf-8') as f:
        content = f.read()

    # Basic minification: remove comments, extra whitespace
    # Keep license/header comments
    lines = content.split('\n')
    min_lines = []
    in_header = True
    for line in lines:
        stripped = line.strip()
        if in_header and line.startswith('/*'):
            min_lines.append(line)
        elif in_header and '*/' in line:
            min_lines.append(line)
            in_header = False
        elif not in_header:
            # Remove inline comments (but not URLs)
            line = re.sub(r'(?<!:)//.*$', '', line)
            line = line.strip()
            if line:
                min_lines.append(line)

    min_content = ' '.join(min_lines)
    # Fix spacing around operators
    min_content = re.sub(r'\s*([=+\-*/<>!&|,;:{}\[\]\(\)])\s*', r'\1', min_content)
    min_content = re.sub(r'\s+', ' ', min_content)

    with open(min_path, 'w', encoding='utf-8') as f:
        f.write(min_content)

    print(f'Created {min_path}: {len(min_content)/1024:.1f} KB')

if __name__ == '__main__':
    main()