#!/usr/bin/env python3
"""Atualiza SÓ os resultados da Liga Portugal 2 e da Liga 3 (poucos pedidos, corre de hora a hora).
Usa as jornadas dos jogos recentes por fechar em historico/fixtures_extra.csv e pede-as à TheSportsDB
(chave pública gratuita). Só preenche resultados que faltam; nunca apaga jogos.
Nota: a TheSportsDB grátis não dá o minuto ao vivo, só o resultado final."""
import os, sys
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(__file__))
import fetch_fixtures_extra as F

CSV = os.environ.get("EXTRA_CSV", "historico/fixtures_extra.csv")
LIGAS = [("Liga Portugal 2", 4662, ["portug"]), ("Liga 3", 5216, ["portug"])]

def main():
    por = F.ler_existente(CSV)
    if not por:
        print("Sem CSV, nada a fazer."); return
    agora = datetime.now(timezone.utc)
    mudou = 0
    base = f"https://www.thesportsdb.com/api/v1/json/{F.TSDB_KEY}"
    epoca = F.epoca_tsdb("euro")
    for nome, lid, tokens in LIGAS:
        jogos = por.get(nome, [])
        pend = []
        for j in jogos:
            try: d = datetime.fromisoformat(j["data_utc"].replace("Z", "+00:00"))
            except Exception: continue
            if j["estado"] != "terminado" and timedelta(hours=-1) < agora - d < timedelta(days=10): pend.append(j)
        rondas = sorted({j["jornada"] for j in pend if str(j["jornada"]).isdigit()}, key=int)[:3]
        novos = []
        for r in rondas:
            try:
                dados = F.http_json(f"{base}/eventsround.php", params={"id": lid, "r": r, "s": epoca})
                novos += F.parse_tsdb(dados, nome, tokens)
            except Exception as e:
                print(nome, "jornada", r, "falhou:", e)
            F.time.sleep(F.PAUSA_TSDB)
        try:
            novos += F.parse_tsdb(F.http_json(f"{base}/eventspastleague.php", params={"id": lid}), nome, tokens)
        except Exception as e:
            print(nome, "eventspastleague falhou:", e)
        idx = {(j["casa"], j["fora"]): j for j in jogos}
        for n in novos:
            if n["estado"] != "terminado" or n["golos_casa"] == "" or n["golos_fora"] == "": continue
            j = idx.get((n["casa"], n["fora"]))
            if j and (j["estado"] != "terminado" or j["golos_casa"] != n["golos_casa"] or j["golos_fora"] != n["golos_fora"]):
                j["estado"], j["golos_casa"], j["golos_fora"], j["fonte"] = "terminado", n["golos_casa"], n["golos_fora"], "TheSportsDB"
                mudou += 1
        print(nome, "pendentes:", len(pend), "jornadas:", rondas, "pedidos novos:", len(novos))
    if mudou:
        F.escrever_csv(CSV, por)
    print("resultados atualizados:", mudou)

if __name__ == "__main__":
    main()
