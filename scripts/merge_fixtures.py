#!/usr/bin/env python3
"""
Junta fixtures_top.csv e fixtures_other.csv no fixtures.csv, MAS sem nunca apagar nada:
- uma liga só é substituída se a nova lista tiver pelo menos 90% dos jogos que já existiam;
- ligas que não vêm nos ficheiros novos ficam como estão;
- se nada mudar, o ficheiro nem é reescrito.
"""
import csv
import os
from collections import defaultdict

COLS = ["liga", "data_utc", "casa", "fora", "jornada", "estadio", "arbitro", "estado", "golos_casa", "golos_fora"]
SAIDA = "historico/fixtures.csv"
ENTRADAS = ["historico/fixtures_top.csv", "historico/fixtures_other.csv"]


def ler(caminho):
    if not os.path.exists(caminho):
        return []
    with open(caminho, encoding="utf-8", newline="") as f:
        return [{c: r.get(c, "") for c in COLS} for r in csv.DictReader(f)]


def juntar(existente, novos):
    por_liga = defaultdict(list)
    for r in existente:
        por_liga[r["liga"]].append(r)
    novas = defaultdict(list)
    for r in novos:
        if r["liga"] and r["data_utc"]:
            novas[r["liga"]].append(r)
    for liga, rows in novas.items():
        antigo = por_liga.get(liga, [])
        if antigo and len(rows) < 0.9 * len(antigo):
            print(f"⚠️ {liga}: novo ({len(rows)}) < antigo ({len(antigo)}) — mantido o antigo")
            continue
        por_liga[liga] = rows
    todos = [r for rows in por_liga.values() for r in rows]
    todos.sort(key=lambda r: (r["data_utc"], r["liga"], r["casa"]))
    return todos


def main():
    novos = []
    for e in ENTRADAS:
        rows = ler(e)
        print(f"📖 {e}: {len(rows)} jogos")
        novos += rows
    if not novos:
        print("Nada de novo para juntar — fixtures.csv fica como está.")
        return
    existente = ler(SAIDA)
    final = juntar(existente, novos)
    if final == existente:
        print("Sem alterações.")
        return
    with open(SAIDA + ".tmp", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLS)
        w.writeheader()
        w.writerows(final)
    os.replace(SAIDA + ".tmp", SAIDA)
    print(f"✅ {len(final)} jogos em {SAIDA}")


if __name__ == "__main__":
    main()
