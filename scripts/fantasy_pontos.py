#!/usr/bin/env python3
"""
fantasy_pontos.py - Calcula os pontos de cada jogador numa ronda (semana) que já acabou.
Regra de ouro: se não percebe a resposta da API, NÃO grava nada (melhor sem pontos do que pontos errados).

Pontuação: jogar 1-59 min = 1; 60+ min = 2; golo GR/DEF 6, MED 5, AVA 4; assistência 3;
baliza a zero (60+ min) GR/DEF 4, MED 1; cada 3 defesas (GR) 1; amarelo -1; vermelho -3;
autogolo -2; penálti falhado -2. O capitão a dobrar é feito na base de dados.
"""
import json, os, sys, time
from datetime import datetime, timedelta, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fantasy_comum as fc

GOLO = {"GR": 6, "DEF": 6, "MED": 5, "AVA": 4}
ALIAS = {
    "minutos": ("minutes_played", "minutes", "min", "minutos"),
    "golos": ("goals", "goals_scored", "goal"),
    "assist": ("goal_assist", "assists", "assist"),
    "amarelos": ("yellow_card", "yellow_cards", "yellow"),
    "vermelhos": ("red_card", "red_cards", "red"),
    "sofridos": ("goals_conceded", "goals_against", "conceded"),
    "defesas": ("saves", "goalkeeper_saves"),
    "autogolos": ("own_goal", "own_goals"),
    "pen_falhados": ("penalty_missed", "penalties_missed", "pen_missed"),
}
CHAVES_DATA = ("date", "event_date", "match_date", "kickoff", "kickoff_time", "start_time", "datetime", "utc_date", "event_datetime")


def _num(row, campo):
    """(valor, existe)"""
    for k in ALIAS[campo]:
        if k in row and row[k] is not None:
            try:
                return float(row[k]), True
            except (TypeError, ValueError):
                pass
    return 0.0, False


def _data_linha(row):
    for k in CHAVES_DATA:
        if row.get(k):
            d = fc.parse_utc(str(row[k]))
            if d:
                return d
    for sub in ("event", "match", "fixture", "game"):
        if isinstance(row.get(sub), dict):
            d = _data_linha(row[sub])
            if d:
                return d
    return None


def extrair_linhas(resp):
    """A API pode devolver lista, {'results': [...]} ou {'stats': [...]}."""
    if isinstance(resp, list):
        return [r for r in resp if isinstance(r, dict)]
    if isinstance(resp, dict):
        for k in ("results", "stats", "matches", "data", "history"):
            if isinstance(resp.get(k), list):
                return [r for r in resp[k] if isinstance(r, dict)]
    return []


def pontos_linha(row, pos, sofridos_fix=None):
    """Devolve (pontos, detalhe) ou None se não jogou."""
    mins, tem_min = _num(row, "minutos")
    if not tem_min or mins <= 0:
        return None
    g, _ = _num(row, "golos"); a, _ = _num(row, "assist")
    am, _ = _num(row, "amarelos"); vm, _ = _num(row, "vermelhos")
    sof, tem_sof = _num(row, "sofridos")
    if not tem_sof:
        sof = sofridos_fix
    df, _ = _num(row, "defesas"); ag, _ = _num(row, "autogolos"); pf, _ = _num(row, "pen_falhados")
    det = {"min": int(mins)}
    pts = 2 if mins >= 60 else 1
    det["jogo"] = pts
    if g:
        det["golos"] = int(g) * GOLO.get(pos, 4)
    if a:
        det["assist"] = int(a) * 3
    if mins >= 60 and sof is not None and sof == 0:
        cs = 4 if pos in ("GR", "DEF") else 1 if pos == "MED" else 0
        if cs:
            det["baliza_zero"] = cs
    if pos == "GR" and df >= 3:
        det["defesas"] = int(df // 3)
    if am:
        det["amarelos"] = -int(am)
    if vm:
        det["vermelhos"] = -3 * int(vm)
    if ag:
        det["autogolos"] = -2 * int(ag)
    if pf:
        det["pen_falhado"] = -2 * int(pf)
    total = sum(v for k, v in det.items() if k != "min")
    return total, det


def jogos_da_ronda(fixtures, cfg_ligas, ini, fim):
    """Jogos terminados das ligas do Fantasy dentro da janela."""
    out = []
    for d, r in fc.fixtures_validas(fixtures, cfg_ligas):
        if ini <= d <= fim and (r.get("estado") or "").lower() == "terminado":
            try:
                out.append((d, r["casa"], r["fora"], int(r["golos_casa"]), int(r["golos_fora"])))
            except (ValueError, TypeError, KeyError):
                pass
    return out


def jogos_pendentes(fixtures, cfg_ligas, ini, fim):
    n = 0
    for d, r in fc.fixtures_validas(fixtures, cfg_ligas):
        if ini <= d <= fim and (r.get("estado") or "").lower() != "terminado":
            n += 1
    return n


def calcular_ronda(ronda, catalogo, jogos, buscar_stats, max_pedidos=3500, log=print):
    """
    catalogo: lista {id,pos,eq,...}; jogos: [(data, casa, fora, gc, gf)];
    buscar_stats(id) -> resposta crua da API (ou levanta exceção).
    Devolve (linhas_pontos, diag) ou (None, diag) se não é fiável.
    """
    equipas_jogaram = {}
    for d, c, f, gc, gf in jogos:
        equipas_jogaram.setdefault(c, []).append((d, gf))   # sofridos da casa = golos fora
        equipas_jogaram.setdefault(f, []).append((d, gc))
    alvo = [j for j in catalogo if j["eq"] in equipas_jogaram]
    diag = {"jogadores_pedidos": 0, "erros": 0, "linhas_na_janela": 0, "sem_data": 0, "sem_minutos": 0, "com_pontos": 0}
    if len(alvo) > max_pedidos:
        log(f"⚠️ {len(alvo)} jogadores a consultar; limite {max_pedidos}. A ronda fica para outro dia.")
        return None, diag
    linhas = []
    for j in alvo:
        diag["diag_ultimo"] = j["id"]
        try:
            resp = buscar_stats(j["id"])
            diag["jogadores_pedidos"] += 1
        except Exception as e:
            diag["erros"] += 1
            continue
        total, det_all = 0, {}
        for row in extrair_linhas(resp):
            d = _data_linha(row)
            if d is None:
                diag["sem_data"] += 1
                continue
            jogo = None
            for (dj, sof) in equipas_jogaram[j["eq"]]:
                if abs((d - dj).total_seconds()) <= 36 * 3600:
                    jogo = (dj, sof)
                    break
            if jogo is None:
                continue
            diag["linhas_na_janela"] += 1
            r = pontos_linha(row, j["pos"], jogo[1])
            if r is None:
                if not any(k in row for k in ALIAS["minutos"]):
                    diag["sem_minutos"] += 1
                continue
            total += r[0]
            det_all[jogo[0].date().isoformat()] = r[1]
        if det_all:
            diag["com_pontos"] += 1
            linhas.append({"ronda": ronda, "jogador": j["id"], "pontos": int(total), "detalhe": det_all})
    # Verificações de fiabilidade
    pedidos = diag["jogadores_pedidos"] + diag["erros"]
    if pedidos == 0 or diag["erros"] / pedidos > 0.10:
        log(f"❌ Demasiados erros na API ({diag['erros']}/{pedidos}). Não gravo.")
        return None, diag
    if diag["linhas_na_janela"] == 0:
        log("❌ Nenhuma linha de estatísticas casou com os jogos da ronda (datas?). Não gravo. Corre o 'Fantasy - sondar API'.")
        return None, diag
    if diag["sem_minutos"] > 0.5 * max(1, diag["linhas_na_janela"]):
        log("❌ A API não traz minutos jogados (formato diferente do esperado). Não gravo.")
        return None, diag
    esperado = len(jogos) * 11 * 2 * 0.5   # pelo menos metade de 11 titulares por equipa
    if diag["com_pontos"] < esperado:
        log(f"❌ Poucos jogadores com pontos ({diag['com_pontos']} < {int(esperado)}). Não gravo.")
        return None, diag
    return linhas, diag


def main():
    chave = fc.chave_supabase()
    token = os.environ.get("BZZOIRO_TOKEN", "").strip()
    if not chave or not token:
        print("❌ Faltam os Secrets SUPABASE_SERVICE_ROLE_KEY e/ou BZZOIRO_TOKEN no GitHub.")
        return 1
    cfg = fc.carregar_config()
    fixtures = fc.ler_fixtures()
    cat = json.loads((fc.RAIZ / "fantasy" / "jogadores_fantasy.json").read_text(encoding="utf-8"))["jogadores"]
    agora = datetime.now(timezone.utc)
    rondas = fc.sb_get("fg_rondas", "estado=eq.aberta&order=id.asc&select=id,inicio,bloqueio,fim", chave)
    req = fc.http()
    contador = {"n": 0}

    def buscar(pid):
        contador["n"] += 1
        time.sleep(0.2)
        r = req.get(f"{fc.BZ_BASE}/players/{pid}/stats/", headers={"Authorization": f"Token {token}"}, timeout=20)
        if r.status_code == 429:
            time.sleep(int(r.headers.get("Retry-After", 30)))
            r = req.get(f"{fc.BZ_BASE}/players/{pid}/stats/", headers={"Authorization": f"Token {token}"}, timeout=20)
        r.raise_for_status()
        return r.json()

    feitas = 0
    for r in rondas:
        ini, fim = fc.parse_utc(r["inicio"]), fc.parse_utc(r["fim"])
        if fim > agora - timedelta(hours=3):
            continue  # ainda a decorrer
        if jogos_pendentes(fixtures, cfg["ligas"], ini, fim) > 0:
            print(f"⏳ {r['id']}: ainda há jogos sem resultado registado.")
            continue
        jogos = jogos_da_ronda(fixtures, cfg["ligas"], ini, fim)
        if not jogos:
            continue
        if not fc.sb_get("fg_equipas", f"ronda=eq.{r['id']}&select=utilizador&limit=1", chave):
            print(f"↷ {r['id']}: ninguém montou equipa nesta ronda; não gasto pedidos à API.")
            continue
        if contador["n"] > 3500:
            print("⏸️ Limite diário de pedidos desta execução atingido; continua na próxima.")
            break
        print(f"== Ronda {r['id']}: {len(jogos)} jogos ==")
        linhas, diag = calcular_ronda(r["id"], cat, jogos, buscar)
        print("  diagnóstico:", {k: v for k, v in diag.items() if k != "diag_ultimo"})
        if linhas is None:
            continue
        fc.sb_upsert("fg_pontos", linhas, chave, "ronda,jogador")
        fc.sb_patch("fg_rondas", f"id=eq.{r['id']}", {"estado": "calculada"}, chave)
        feitas += 1
        print(f"✅ {r['id']}: {len(linhas)} jogadores pontuados.")
    print(f"Pedidos à API: {contador['n']} | rondas calculadas: {feitas}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
