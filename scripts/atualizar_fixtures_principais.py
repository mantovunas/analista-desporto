#!/usr/bin/env python3
"""
Mantém o historico/fixtures.csv (8 ligas principais) ATUALIZADO: datas/horas novas,
jogos adiados ou cancelados e jornadas, usando a football-data.org (grátis, chave FOOTBALL_DATA_KEY).

Regras de segurança:
- NUNCA apaga jogos nem acrescenta jogos: só altera linhas que já existem (liga + casa + fora iguais).
- Se uma liga vier com menos de 50% dos jogos esperados, é ignorada.
- Se a fonte falhar, o ficheiro fica exatamente como estava.
- Acrescenta uma coluna 'estado' (vazio = normal; 'adiado'; 'cancelado'; 'terminado').
- Nunca escreve nem mostra a chave.
"""
import csv
import os
import sys
import time
from datetime import datetime, timezone

import requests

CSV = os.environ.get("FIXTURES_CSV", "historico/fixtures.csv")
COLS = ["liga", "data_utc", "casa", "fora", "jornada", "estadio", "arbitro", "estado"]
KEY = os.environ.get("FOOTBALL_DATA_KEY", "")
LIGAS = {  # nome no fixtures.csv -> código football-data.org
    "Premier League": "PL", "Championship": "ELC", "La Liga": "PD", "Serie A": "SA",
    "Bundesliga": "BL1", "Ligue 1": "FL1", "Eredivisie": "DED", "Liga Portugal": "PPL",
}
ESTADO = {"POSTPONED": "adiado", "SUSPENDED": "adiado", "CANCELLED": "cancelado",
          "FINISHED": "terminado", "AWARDED": "terminado"}
PAUSA = 6.5  # 10 pedidos/min no plano grátis


def norm_data(txt):
    """'2026-12-12T15:00:00Z' (ou +00:00) -> '2026-12-12T15:00:00Z' (formato do ficheiro)."""
    try:
        d = datetime.fromisoformat(str(txt).strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def buscar(codigo):
    r = requests.get(f"https://api.football-data.org/v4/competitions/{codigo}/matches",
                     headers={"X-Auth-Token": KEY, "User-Agent": "RadarDoGolo/1.0"}, timeout=30)
    if r.status_code != 200:
        raise RuntimeError(f"HTTP {r.status_code}")
    return r.json().get("matches", [])


def atualizar(rows, liga, jogos):
    """Altera rows (lista de dicts) da liga com base em jogos da fonte. Devolve contadores."""
    c = dict(datas=0, adiados=0, jornadas=0, estados=0, sem_par=0)
    idx = {(r["casa"], r["fora"]): r for r in rows if r["liga"] == liga}
    if not idx:
        return c
    if len(jogos) < 0.5 * len(idx):
        raise RuntimeError(f"fonte devolveu só {len(jogos)} jogos (esperados ~{len(idx)})")
    for m in jogos:
        casa = (m.get("homeTeam") or {}).get("name") or ""
        fora = (m.get("awayTeam") or {}).get("name") or ""
        r = idx.get((casa, fora))
        if not r:
            c["sem_par"] += 1
            continue
        estado = ESTADO.get(m.get("status"), "")
        nova = norm_data(m.get("utcDate"))
        if estado in ("adiado", "cancelado"):
            c["adiados"] += r.get("estado") != estado
        elif nova and nova != norm_data(r["data_utc"]):
            r["data_utc"] = nova
            c["datas"] += 1
        if m.get("matchday") and str(m["matchday"]) != r.get("jornada", ""):
            r["jornada"] = str(m["matchday"])
            c["jornadas"] += 1
        if r.get("estado", "") != estado:
            r["estado"] = estado
            c["estados"] += 1
    return c


def main():
    if not KEY:
        print("⚠️ Sem FOOTBALL_DATA_KEY — nada a fazer.")
        return 0
    if not os.path.exists(CSV):
        print("⚠️ fixtures.csv não existe — nada a fazer.")
        return 0
    with open(CSV, encoding="utf-8", newline="") as f:
        original = [{c: r.get(c, "") for c in COLS} for r in csv.DictReader(f)]
    rows = [dict(r) for r in original]
    linhas = []
    for liga, codigo in LIGAS.items():
        try:
            c = atualizar(rows, liga, buscar(codigo))
            linhas.append(f"| {liga} | {c['datas']} | {c['adiados']} | {c['jornadas']} | {c['sem_par']} | ok |")
        except Exception as e:
            linhas.append(f"| {liga} | – | – | – | – | ignorada: {str(e)[:60]} |")
        print(linhas[-1])
        time.sleep(PAUSA)
    mudou = rows != original
    if mudou:
        tmp = CSV + ".tmp"
        with open(tmp, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=COLS)
            w.writeheader()
            w.writerows(rows)
        os.replace(tmp, CSV)
    print("✅ fixtures.csv atualizado" if mudou else "Sem alterações.")
    resumo = os.environ.get("GITHUB_STEP_SUMMARY")
    if resumo:
        with open(resumo, "a", encoding="utf-8") as f:
            f.write("## Fixtures principais\n\n| Liga | Datas mudadas | Adiados | Jornadas | Sem par | Estado |\n|---|---|---|---|---|---|\n")
            f.write("\n".join(linhas) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
