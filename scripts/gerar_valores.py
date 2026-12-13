#!/usr/bin/env python3
"""Gera jogadores/valores.json: valor de mercado e dados extra (altura, pé, contrato) por jogador.
Fonte: dataset aberto 'transfermarkt-datasets' (players.csv.gz). Sem chaves.
Só guarda jogadores que existem no nosso catálogo, para o ficheiro ficar pequeno.
Uso: python scripts/gerar_valores.py   (ou: python scripts/gerar_valores.py caminho/players.csv.gz)"""
import csv, gzip, io, json, os, re, sys, unicodedata, urllib.request
URL = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/players.csv.gz"
def norm(s):
    s = unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()
def ler(p):
    try: return json.load(open(p, encoding="utf-8"))
    except Exception: return None
nossos = set()
for p in (ler("jogadores/jogadores.json") or []): nossos.add(norm(p.get("nome")))
for p in ((ler("fantasy/jogadores_fantasy.json") or {}).get("jogadores") or []): nossos.add(norm(p.get("n")))
nossos.discard("")
if len(sys.argv) > 1: raw = open(sys.argv[1], "rb").read()
else:
    req = urllib.request.Request(URL, headers={"User-Agent": "radar-do-golo"})
    raw = urllib.request.urlopen(req, timeout=120).read()
txt = gzip.decompress(raw).decode("utf-8", "replace")
def num(x):
    try: return int(float(x))
    except Exception: return None
out, n = {}, 0
for r in csv.DictReader(io.StringIO(txt)):
    k = norm(r.get("name"))
    if k not in nossos: continue
    v = num(r.get("market_value_in_eur"))
    if not v: continue
    d = {"v": v}
    m = num(r.get("highest_market_value_in_eur"))
    if m: d["m"] = m
    h = num(r.get("height_in_cm"))
    if h: d["h"] = h
    if r.get("foot"): d["p"] = r["foot"][:1].lower()          # l / r / b
    if r.get("contract_expiration_date"): d["c"] = r["contract_expiration_date"][:10]
    if r.get("current_club_name"): d["e"] = norm(r["current_club_name"])
    out.setdefault(k, []).append(d); n += 1
json.dump(out, open("jogadores/valores.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("valores:", n, "registos;", len(out), "nomes;", os.path.getsize("jogadores/valores.json") // 1024, "KB")
