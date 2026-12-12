#!/usr/bin/env python3
"""Sondagem da API Bzzoiro: mostra a ESTRUTURA das respostas (sem mostrar chaves) para afinar o Fantasy."""
import json, os, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fantasy_comum as fc


def forma(x, nivel=0, max_n=12):
    if isinstance(x, dict):
        return {k: (forma(v, nivel + 1) if nivel < 2 else type(v).__name__) for k, v in list(x.items())[:max_n * 3]}
    if isinstance(x, list):
        return [forma(x[0], nivel + 1)] + [f"... +{len(x) - 1}"] if x else []
    return x if not isinstance(x, str) or len(x) < 40 else x[:40] + "…"


def main():
    token = os.environ.get("BZZOIRO_TOKEN", "").strip()
    if not token:
        print("❌ BZZOIRO_TOKEN não existe nos Secrets."); return 1
    req = fc.http(); H = {"Authorization": f"Token {token}"}

    def get(caminho):
        time.sleep(0.3)
        r = req.get(f"{fc.BZ_BASE}{caminho}", headers=H, timeout=25)
        print(f"\n### GET {caminho} -> HTTP {r.status_code}")
        try:
            print(json.dumps(forma(r.json()), ensure_ascii=False, indent=1)[:2500])
        except Exception:
            print(r.text[:300])
        return r

    cat = json.loads((fc.RAIZ / "fantasy" / "jogadores_fantasy.json").read_text(encoding="utf-8"))["jogadores"]
    estrelas = [j for j in cat if j["liga"] == "Premier League"][:3]
    for j in estrelas:
        get(f"/players/{j['id']}/stats/")
    if estrelas:
        get(f"/players/{estrelas[0]['id']}/")
    for c in ("/teams/?league_id=1&page=2", "/leagues/", "/events/?league_id=1", "/matches/?league_id=1"):
        get(c)
    return 0


if __name__ == "__main__":
    sys.exit(main())
