#!/usr/bin/env python3
# ============================================
# cleanup_news_archive.py - Remove notícias > 6 meses do archive
# Corre no GitHub Actions (if: always())
# ============================================

import json
import os
from datetime import datetime, timedelta

ARCHIVE_PATH = "site/data/news_archive.json"
RETENTION_DAYS = 180

def main():
    print("🧹 A limpar notícias antigas (>6 meses) no archive...")

    if not os.path.exists(ARCHIVE_PATH):
        print("ℹ️ Archive não existe, nada a limpar")
        return

    with open(ARCHIVE_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    news = data.get("news", [])
    cutoff = datetime.now() - timedelta(days=RETENTION_DAYS)
    filtered = []
    removed = 0

    for n in news:
        dt_str = n.get("published_at") or n.get("processed_at") or ""
        try:
            dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
            if dt >= cutoff:
                filtered.append(n)
            else:
                removed += 1
        except Exception:
            filtered.append(n)  # mantém se data inválida

    if removed > 0:
        data["news"] = filtered
        data["updated_at"] = datetime.now().isoformat()
        data["total"] = len(filtered)
        with open(ARCHIVE_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        print(f"🗑️ Removidas {removed} notícias antigas (>180 dias)")
    else:
        print("ℹ️ Nenhuma notícia para remover")

if __name__ == "__main__":
    main()