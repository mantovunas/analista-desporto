#!/usr/bin/env python3
"""Torna transparente o fundo branco dos emblemas em icons/clubs/*.png.
Só mexe no branco ligado às bordas da imagem (o branco DENTRO do emblema fica).
Uso (na raiz do projeto):  python scripts/remover_fundo_branco.py
      python scripts/remover_fundo_branco.py --ver   (só lista, não altera)
Precisa de:  pip install pillow numpy
"""
import sys, glob, os
from collections import deque
import numpy as np
from PIL import Image

PASTA = os.path.join("icons", "clubs")
LIM = 28      # quão perto de branco conta como fundo (0-255)
SO_VER = "--ver" in sys.argv

def a_limpar(im):
    a = np.array(im.convert("RGBA")).astype(np.int16)
    h, w = a.shape[:2]
    dist = 255 - a[:, :, :3].min(axis=2)           # 0 = branco puro
    fundo = ((dist <= LIM) & (a[:, :, 3] > 200)) | (a[:, :, 3] < 12)
    vis = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if fundo[y, x] and not vis[y, x]: vis[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if fundo[y, x] and not vis[y, x]: vis[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and fundo[ny, nx] and not vis[ny, nx]:
                vis[ny, nx] = True; q.append((ny, nx))
    # só conta como "tinha fundo branco" se havia branco opaco ligado à borda
    branco_opaco = vis & (a[:, :, 3] > 200)
    if branco_opaco.sum() < 0.04 * h * w:
        return None
    if vis.sum() > 0.92 * h * w:                    # imagem quase toda branca: não mexer
        return None
    # suaviza o contorno: pixel ao lado do fundo e quase branco fica meio transparente
    out = a.copy()
    out[vis, 3] = 0
    borda = np.zeros((h, w), bool)
    borda[1:, :] |= vis[:-1, :]; borda[:-1, :] |= vis[1:, :]
    borda[:, 1:] |= vis[:, :-1]; borda[:, :-1] |= vis[:, 1:]
    borda &= ~vis
    suave = borda & (dist <= LIM * 2)
    out[suave, 3] = np.minimum(out[suave, 3], (dist[suave] * 255 // (LIM * 2)).astype(np.int16) + 60)
    return Image.fromarray(out.astype(np.uint8), "RGBA")

n = 0
for f in sorted(glob.glob(os.path.join(PASTA, "*.png"))):
    try:
        im = Image.open(f)
        novo = a_limpar(im)
    except Exception as e:
        print("ignorado", f, e); continue
    if novo is None: continue
    n += 1
    print(("a corrigir: " if not SO_VER else "tem fundo branco: ") + os.path.basename(f))
    if not SO_VER: novo.save(f, optimize=True)
print(f"\nTerminado: {n} emblemas {'com fundo branco' if SO_VER else 'corrigidos'}.")
