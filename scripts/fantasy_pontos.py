#!/usr/bin/env python3
"""
fantasy_pontos.py - Calcula os pontos de cada jogador numa ronda (semana) já terminada.
Fonte: ESPN (grátis). Por cada jogo terminado lê o "summary" (onzes, substituições, golos, cartões).
Regra de ouro: se não percebe a resposta da ESPN, NÃO grava nada (melhor sem pontos do que pontos errados).

Pontuação: jogar 1-59 min = 1; 60+ min = 2; golo GR/DEF 6, MED 5, AVA 4; assistência 3;
baliza a zero (60+ min) GR/DEF 4, MED 1; cada 3 defesas (GR) 1; amarelo -1; vermelho -3; autogolo -2.
O capitão a dobrar é feito na base de dados.
"""
import json, re, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fantasy_comum as fc

GOLO = {"GR": 6, "DEF": 6, "MED": 5, "AVA": 4}


def pontos_jogador(r, pos):
    """r: {minutes, goals, assists, yellow, red, conceded, saves, og}. Devolve (pontos, detalhe) ou None."""
    mins = r.get("minutes") or 0
    if mins <= 0:
        return None
    det = {"min": int(mins)}
    det["jogo"] = 2 if mins >= 60 else 1
    if r.get("goals"):
        det["golos"] = int(r["goals"]) * GOLO.get(pos, 4)
    if r.get("assists"):
        det["assist"] = int(r["assists"]) * 3
    if mins >= 60 and r.get("conceded") == 0:
        cs = 4 if pos in ("GR", "DEF") else 1 if pos == "MED" else 0
        if cs:
            det["baliza_zero"] = cs
    if pos == "GR" and (r.get("saves") or 0) >= 3:
        det["defesas"] = int(r["saves"] // 3)
    if r.get("yellow"):
        det["amarelos"] = -int(r["yellow"])
    if r.get("red"):
        det["vermelhos"] = -3 * int(r["red"])
    if r.get("og"):
        det["autogolos"] = -2 * int(r["og"])
    return sum(v for k, v in det.items() if k != "min"), det


# ---------- leitura do summary da ESPN ----------
def _minuto(ev):
    c = ev.get("clock") or {}
    txt = str(c.get("displayValue") or "")
    m = re.match(r"\s*(\d+)", txt)
    if m:
        return int(m.group(1))
    v = c.get("value")
    if isinstance(v, (int, float)) and v > 0:
        return max(1, int(round(v / 60)))
    return None


def _stat(entry, *nomes):
    for s in entry.get("stats") or []:
        if isinstance(s, dict) and s.get("name") in nomes:
            try:
                return float(s.get("value", s.get("displayValue")))
            except (TypeError, ValueError):
                return 0.0
    return 0.0


def _ids_participantes(ev):
    out = []
    for p in ev.get("participants") or []:
        a = (p or {}).get("athlete") or {}
        if a.get("id") is not None:
            out.append(str(a["id"]))
    return out


def parse_summary(js):
    """Devolve (info, linhas, diag). info={'completa':bool,'gols':{team_id:int}}; linhas=[dict por jogador]."""
    diag = {"avisos": []}
    comp = (((js.get("header") or {}).get("competitions")) or [{}])[0]
    completa = bool(((comp.get("status") or {}).get("type") or {}).get("completed"))
    golos = {}
    for c in comp.get("competitors") or []:
        try:
            golos[str((c.get("team") or {}).get("id"))] = int(c.get("score"))
        except (TypeError, ValueError):
            pass
    info = {"completa": completa, "golos": golos}
    rosters = js.get("rosters") or []
    entradas = {}
    for r in rosters:
        tid = str((r.get("team") or {}).get("id"))
        for e in r.get("roster") or []:
            a = e.get("athlete") or {}
            if a.get("id") is None:
                continue
            entradas[str(a["id"])] = (tid, e)
    n_tit = sum(1 for _, e in entradas.values() if e.get("starter"))
    if n_tit < 18:
        diag["avisos"].append(f"só {n_tit} titulares")
        return info, [], diag
    # substituições, vermelhos, golos, assistências, amarelos a partir dos lances
    ent_min, sai_min, verm_min = {}, {}, {}
    golos_j, assist_j, amar_j, verm_j, og_j = {}, {}, {}, {}, {}
    subs_total = subs_ok = 0
    for ev in js.get("keyEvents") or []:
        t = ((ev.get("type") or {}).get("text") or "").lower()
        m = _minuto(ev)
        ids = _ids_participantes(ev)
        if "substitution" in t:
            subs_total += 1
            if len(ids) >= 2 and m is not None:
                a, b = ids[0], ids[1]
                a_tit = bool(entradas.get(a, (None, {}))[1].get("starter")) if a in entradas else None
                b_tit = bool(entradas.get(b, (None, {}))[1].get("starter")) if b in entradas else None
                if a_tit and not b_tit:
                    sai, ent = a, b
                elif b_tit and not a_tit:
                    sai, ent = b, a
                else:
                    ent, sai = a, b
                ent_min[ent] = m
                sai_min[sai] = m
                subs_ok += 1
        elif "red card" in t or t == "red card" or "second yellow" in t:
            if ids and m is not None:
                verm_min[ids[0]] = m
        elif "own goal" in t:
            if ids:
                og_j[ids[0]] = og_j.get(ids[0], 0) + 1
    if subs_total and subs_ok < 0.5 * subs_total:
        diag["avisos"].append("substituições sem jogadores identificados")
        return info, [], diag
    linhas = []
    for pid, (tid, e) in entradas.items():
        tit = bool(e.get("starter"))
        entrou = pid in ent_min
        if not tit and not entrou:
            if _stat(e, "appearances") >= 1 and not _stat(e, "subIns"):
                pass
            if not (_stat(e, "subIns") >= 1):
                continue
        if tit:
            ini, fim = 0, 90
        else:
            ini, fim = ent_min.get(pid, 65), 90
        if pid in sai_min:
            fim = min(fim, sai_min[pid])
        if pid in verm_min:
            fim = min(fim, verm_min[pid])
        mins = max(1, fim - ini)
        outro = [g for k, g in golos.items() if k != tid]
        linhas.append({
            "id": int(pid) if pid.isdigit() else pid, "tid": tid, "minutes": mins,
            "goals": _stat(e, "totalGoals", "goals"), "assists": _stat(e, "goalAssists", "assists"),
            "yellow": _stat(e, "yellowCards"), "red": _stat(e, "redCards"),
            "saves": _stat(e, "saves"), "og": _stat(e, "ownGoals") or og_j.get(pid, 0),
            "conceded": outro[0] if outro else None,
            "min_estimado": (not tit and not entrou),
        })
    return info, linhas, diag


def eventos_do_dia(slug, dia, req=None):
    js = fc.espn_get(f"/{slug}/scoreboard?dates={dia.strftime('%Y%m%d')}", req)
    out = []
    for ev in js.get("events") or []:
        comp = (ev.get("competitions") or [{}])[0]
        completa = bool(((comp.get("status") or ev.get("status") or {}).get("type") or {}).get("completed"))
        out.append({"id": str(ev.get("id")), "completa": completa, "nome": ev.get("shortName") or ev.get("name")})
    return out


def calcular_ronda(ronda, ini, fim, cfg_ligas, catalogo, n_fixtures_terminados, buscar_dia, buscar_summary, log=print):
    """Devolve (linhas_pontos|None, diag)."""
    pos_de = {j["id"]: j["pos"] for j in catalogo}
    diag = {"eventos": 0, "completos": 0, "erros": 0, "jogadores_com_pontos": 0, "estimados": 0}
    totais, detalhes = {}, {}
    dias = []
    d = ini.date()
    while d <= fim.date():
        dias.append(datetime(d.year, d.month, d.day, tzinfo=timezone.utc))
        d += timedelta(days=1)
    for lg in cfg_ligas:
        vistos = set()
        for dia in dias:
            try:
                evs = buscar_dia(lg["espn"], dia)
            except Exception as e:
                diag["erros"] += 1
                log(f"  ⚠️ {lg['liga']} {dia.date()}: {e}")
                continue
            for ev in evs:
                if ev["id"] in vistos or not ev["completa"]:
                    continue
                vistos.add(ev["id"])
                diag["eventos"] += 1
                try:
                    js = buscar_summary(lg["espn"], ev["id"])
                    info, linhas, dg = parse_summary(js)
                except Exception as e:
                    diag["erros"] += 1
                    log(f"  ⚠️ jogo {ev['id']}: {e}")
                    continue
                if not info["completa"] or not linhas:
                    diag["erros"] += 1
                    log(f"  ⚠️ jogo {ev['id']} ({ev.get('nome')}) ilegível: {dg['avisos']}")
                    continue
                diag["completos"] += 1
                for r in linhas:
                    pos = pos_de.get(r["id"])
                    if not pos:
                        continue
                    res = pontos_jogador(r, pos)
                    if res is None:
                        continue
                    if r.get("min_estimado"):
                        diag["estimados"] += 1
                    totais[r["id"]] = totais.get(r["id"], 0) + res[0]
                    detalhes.setdefault(r["id"], {})[ev["id"]] = res[1]
    diag["jogadores_com_pontos"] = len(totais)
    tentativas = diag["completos"] + diag["erros"]
    if diag["completos"] == 0:
        log("❌ Nenhum jogo legível na ESPN. Não gravo.")
        return None, diag
    if diag["erros"] > 0.10 * max(1, tentativas):
        log(f"❌ Demasiados erros ({diag['erros']}/{tentativas}). Não gravo.")
        return None, diag
    if diag["completos"] < 0.85 * n_fixtures_terminados:
        log(f"❌ A ESPN só tem {diag['completos']} de {n_fixtures_terminados} jogos. Não gravo (tento mais tarde).")
        return None, diag
    if diag["jogadores_com_pontos"] < diag["completos"] * 14:
        log("❌ Poucos jogadores pontuados por jogo. Não gravo.")
        return None, diag
    linhas = [{"ronda": ronda, "jogador": k, "pontos": int(v), "detalhe": detalhes[k]} for k, v in totais.items()]
    return linhas, diag


def jogos_terminados(fixtures, cfg_ligas, ini, fim):
    n = 0
    for d, r in fc.fixtures_validas(fixtures, cfg_ligas):
        if ini <= d <= fim and (r.get("estado") or "").lower() == "terminado":
            n += 1
    return n


def jogos_pendentes(fixtures, cfg_ligas, ini, fim):
    return sum(1 for d, r in fc.fixtures_validas(fixtures, cfg_ligas)
               if ini <= d <= fim and (r.get("estado") or "").lower() != "terminado")


def main():
    chave = fc.chave_supabase()
    if not chave:
        print("❌ Falta o Secret SUPABASE_SERVICE_ROLE_KEY no GitHub.")
        return 1
    cfg = fc.carregar_config()
    fixtures = fc.ler_fixtures()
    cat = json.loads((fc.RAIZ / "fantasy" / "jogadores_fantasy.json").read_text(encoding="utf-8"))["jogadores"]
    agora = datetime.now(timezone.utc)
    rondas = fc.sb_get("fg_rondas", "estado=eq.aberta&order=id.asc&select=id,inicio,bloqueio,fim", chave)
    req = fc.http()
    feitas = 0
    for r in rondas:
        ini, fim = fc.parse_utc(r["inicio"]), fc.parse_utc(r["fim"])
        if fim > agora - timedelta(hours=3):
            continue
        if jogos_pendentes(fixtures, cfg["ligas"], ini, fim) > 0:
            print(f"⏳ {r['id']}: ainda há jogos sem resultado registado.")
            continue
        n = jogos_terminados(fixtures, cfg["ligas"], ini, fim)
        if not n:
            continue
        if not fc.sb_get("fg_equipas", f"ronda=eq.{r['id']}&select=utilizador&limit=1", chave):
            print(f"↷ {r['id']}: ninguém montou equipa nesta ronda; não gasto pedidos.")
            continue
        print(f"== Ronda {r['id']}: {n} jogos terminados ==")
        linhas, diag = calcular_ronda(
            r["id"], ini, fim, cfg["ligas"], cat, n,
            lambda slug, dia: eventos_do_dia(slug, dia, req),
            lambda slug, eid: fc.espn_get(f"/{slug}/summary?event={eid}", req))
        print("  diagnóstico:", diag)
        if linhas is None:
            continue
        fc.sb_upsert("fg_pontos", linhas, chave, "ronda,jogador")
        fc.sb_patch("fg_rondas", f"id=eq.{r['id']}", {"estado": "calculada"}, chave)
        feitas += 1
        print(f"✅ {r['id']}: {len(linhas)} jogadores pontuados.")
    print(f"Rondas calculadas: {feitas}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
