#!/usr/bin/env python3
"""Sondagem da ESPN: mostra a ESTRUTURA das respostas (sem chaves) para confirmar que o Fantasy percebe os dados."""
import json, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fantasy_comum as fc
import fantasy_pontos as fp
import fantasy_sync as fs


def forma(x, nivel=0):
    if isinstance(x, dict):
        return {k: (forma(v, nivel + 1) if nivel < 3 else type(v).__name__) for k, v in list(x.items())[:25]}
    if isinstance(x, list):
        return ([forma(x[0], nivel + 1)] + [f"... +{len(x) - 1}"]) if x else []
    return x if not isinstance(x, str) or len(x) < 40 else x[:40] + "…"


def main():
    cfg = fc.carregar_config()
    for lg in cfg["ligas"]:
        print(f"\n##### {lg['liga']} ({lg['espn']})")
        try:
            pl = fs.buscar_plantel_espn(lg["espn"], log=print)
            print(f"  plantéis: {len(pl)} clubes; jogadores: {sum(len(e['jogadores']) for e in pl)}; exemplo:", pl[0]["team"], pl[0]["jogadores"][:2])
        except Exception as e:
            print("  ❌ plantéis:", e)
        # último jogo terminado nos últimos 10 dias
        achou = False
        for i in range(1, 11):
            dia = datetime.now(timezone.utc) - timedelta(days=i)
            try:
                evs = [e for e in fp.eventos_do_dia(lg["espn"], dia) if e["completa"]]
            except Exception as e:
                print("  ❌ scoreboard:", e); break
            if evs:
                js = fc.espn_get(f"/{lg['espn']}/summary?event={evs[0]['id']}")
                print(f"  jogo {evs[0]['nome']} ({dia.date()}): chaves =", list(js.keys()))
                r0 = (js.get("rosters") or [{}])[0]
                print("  roster[0] chaves:", list(r0.keys()))
                print("  1 entrada:", json.dumps(forma((r0.get("roster") or [{}])[0]), ensure_ascii=False)[:1500])
                print("  keyEvents (3):", json.dumps(forma((js.get("keyEvents") or [])[:3]), ensure_ascii=False)[:1500])
                info, linhas, dg = fp.parse_summary(js)
                print("  → parse:", info, "| jogadores lidos:", len(linhas), "| avisos:", dg["avisos"])
                for l in linhas[:3]:
                    print("    ", l)
                achou = True
                break
        if not achou:
            print("  (sem jogos terminados nos últimos 10 dias)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
