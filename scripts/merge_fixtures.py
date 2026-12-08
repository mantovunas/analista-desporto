#!/usr/bin/env python3
"""
Merge fixtures_top.csv and fixtures_other.csv into fixtures.csv
Run after both fetch scripts complete.
"""

import os
import csv
import glob

def merge_fixtures():
    input_files = [
        "historico/fixtures_top.csv",
        "historico/fixtures_other.csv",
    ]

    output_path = "historico/fixtures.csv"

    all_rows = []

    for input_file in input_files:
        if not os.path.exists(input_file):
            print(f"⚠️ {input_file} não existe, a pular...")
            continue

        print(f"📖 A ler {input_file}...")
        with open(input_file, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                all_rows.append(row)

    if not all_rows:
        print("❌ Nenhum ficheiro para mergiar!")
        return

    # Sort by date
    all_rows.sort(key=lambda r: r["data_utc"])

    # Write merged CSV
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["liga", "data_utc", "casa", "fora", "jornada", "estadio", "arbitro"])
        writer.writeheader()
        writer.writerows(all_rows)

    print(f"✅ {len(all_rows)} jogos mergeados em {output_path}")

    # Count by league
    from collections import Counter
    league_counts = Counter(r["liga"] for r in all_rows)
    for league, count in sorted(league_counts.items()):
        print(f"  {league}: {count} jogos")

if __name__ == "__main__":
    merge_fixtures()