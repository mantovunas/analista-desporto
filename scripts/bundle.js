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

    def minify_js(content):
        """Basic JS minification that preserves regex literals and URLs."""
        # Simple approach: remove comments, collapse whitespace, but protect regex/URLs

        # First, protect regex literals and URLs globally
        placeholders = []

        def protect_regex(match):
            placeholder = f'__REGEX_{len(placeholders)}__'
            placeholders.append(match.group(0))
            return placeholder

        def protect_url(match):
            placeholder = f'__URL_{len(placeholders)}__'
            placeholders.append(match.group(0))
            return placeholder

        # Protect regex literals: /.../ with flags
        content = re.sub(r'(?<!:)(?<![/*])/(?:\\.|[^/\n\\])+/[gimsuy]*',
                         lambda m: protect_regex(m), content)
        # Protect URLs
        content = re.sub(r'https?://[^\s"\'<>)]+',
                         lambda m: protect_url(m), content)

        # Remove block comments /* ... */
        content = re.sub(r'/\*[\s\S]*?\*/', '', content)

        # Remove line comments //
        content = re.sub(r'(?<!:)//.*$', '', content, flags=re.MULTILINE)

        # Collapse whitespace
        content = re.sub(r'\s+', ' ', content)

        # Restore placeholders
        for i, ph in enumerate(placeholders):
            placeholder_str = f'__REGEX_{i}__' if ph.startswith('/') else f'__URL_{i}__'
            content = content.replace(placeholder_str, placeholders[i])

        # Collapse whitespace again (in case placeholders had spaces)
        content = re.sub(r'\s+', ' ', content)

        return content.strip()

    min_content = minify_js(content)

    with open(min_path, 'w', encoding='utf-8') as f:
        f.write(min_content)

    print(f'Created {min_path}: {len(min_content)/1024:.1f} KB')

if __name__ == '__main__':
    main()