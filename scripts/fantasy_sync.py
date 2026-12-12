#!/usr/bin/env python3
"""
fantasy_sync.py - Prepara o catálogo do Fantasy (fonte: ESPN, grátis, sem chave).
 1) Vai buscar os plantéis de todos os clubes das ligas do Fantasy (fantasy/config.json).
 2) Calcula preços (posição + força da equipa + forma recente).
 3) Escreve fantasy/jogadores_fantasy.json (o site lê este ficheiro).
 4) Se houver SUPABASE_SERVICE_ROLE_KEY: grava preços em fg_jogadores e cria as rondas (semanas).
Se a ESPN falhar numa liga, mantém os jogadores antigos dessa liga (não estraga o jogo).
"""
import json, os, sys
from datetime import datetime, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fantasy_comum as fc


def _lista_atletas(js):
    out = []
    for a in js.get("athletes") or []:
        if isinstance(a, dict) and isinstance(a.get("items"), list):
            out += [x for x in a["items"] if isinstance(x, dict)]
        elif isinstance(a, dict):
            out.append(a)
    return out


def buscar_plantel_espn(slug, req=None, log=print):
    """[{'tid','team','jogadores':[{'id','n','pos','cam','f'}]}]"""
    js = fc.espn_get(f"/{slug}/teams", req)
    equipas = []
    for sp in js.get("sports") or []:
        for lg in sp.get("leagues") or []:
            for t in lg.get("teams") or []:
                tm = t.get("team") or t
                if tm.get("id") and tm.get("displayName"):
                    equipas.append((str(tm["id"]), tm["displayName"]))
    if not equipas:
        raise RuntimeError(f"ESPN {slug}: lista de equipas vazia")
    out = []
    for tid, nome in equipas:
        try:
            r = fc.espn_get(f"/{slug}/teams/{tid}/roster", req)
        except Exception as e:
            log(f"  ⚠️ {nome}: {e}")
            continue
        jog = []
        for a in _lista_atletas(r):
            pos = fc.posicao_espn((a.get("position") or {}).get("abbreviation"), (a.get("position") or {}).get("name"))
            try:
                jid = int(a["id"])
            except (KeyError, ValueError, TypeError):
                continue
            nome_j = a.get("displayName") or a.get("fullName")
            if not pos or not nome_j:
                continue
            jog.append({"id": jid, "n": nome_j, "pos": pos, "cam": a.get("jersey"), "f": 1 if (a.get("headshot") or {}).get("href") else 0})
        out.append({"tid": int(tid), "team": nome, "jogadores": jog})
    return out


def construir_catalogo(cfg, fixtures, plantéis, historico=None):
    """plantéis: {liga: [ {tid, team, jogadores[]} ]}. Devolve (lista, relatorio)."""
    historico = historico or {}
    tem_hist = historico.get("_rondas", 0) >= 2
    rel = {"ligas": {}, "sem_fixture": []}
    saida, vistos = [], set()
    for lg in cfg["ligas"]:
        nome_liga = lg["liga"]
        clubes_fx = sorted({r["casa"] for r in fixtures if r.get("liga") == nome_liga} |
                           {r["fora"] for r in fixtures if r.get("liga") == nome_liga})
        fatores = fc.fatores_equipa(fixtures, nome_liga)
        cand = {c: c for c in clubes_fx}
        n = 0
        for eq in plantéis.get(nome_liga, []):
            clube_fx = fc.casar_clube(eq["team"], cand) if cand else None
            if cand and not clube_fx:
                rel["sem_fixture"].append(f"{nome_liga}: {eq['team']}")
            fator = fatores.get(clube_fx, 1.0) if clube_fx else 1.0
            for j in eq["jogadores"]:
                if j["id"] in vistos:
                    continue
                vistos.add(j["id"])
                h = historico.get(j["id"])
                media = (sum(h) / len(h)) if h else None
                preco = fc.preco_jogador(j["pos"], fator, media, tem_hist, cfg)
                saida.append({"id": j["id"], "n": j["n"], "pos": j["pos"], "eq": eq["team"], "eid": eq["tid"],
                              "liga": nome_liga, "lid": 0, "pr": preco, "f": j.get("f", 0), "cam": j.get("cam")})
                n += 1
        rel["ligas"][nome_liga] = {"clubes": len(plantéis.get(nome_liga, [])), "jogadores": n}
    saida.sort(key=lambda x: (-x["pr"], x["n"]))
    return saida, rel


def carregar_historico(chave, req=None):
    rondas = fc.sb_get("fg_rondas", "estado=eq.calculada&order=id.desc&limit=5&select=id", chave, req)
    ids = [r["id"] for r in rondas]
    h = {"_rondas": len(ids)}
    if len(ids) < 2:
        return h
    for p in fc.sb_get("fg_pontos", f"ronda=in.({','.join(ids)})&select=jogador,pontos", chave, req):
        h.setdefault(p["jogador"], []).append(p["pontos"])
    return h


def main():
    cfg = fc.carregar_config()
    raiz = fc.RAIZ
    fixtures = fc.ler_fixtures()
    if not fixtures:
        print("❌ historico/fixtures.csv vazio. A parar sem alterar nada.")
        return 1
    dest = raiz / "fantasy" / "jogadores_fantasy.json"
    antigo = {}
    if dest.exists():
        try:
            antigo = json.loads(dest.read_text(encoding="utf-8"))
        except Exception:
            antigo = {}
    plantéis = {}
    for lg in cfg["ligas"]:
        print(f"== {lg['liga']} ({lg['espn']}) ==")
        try:
            plantéis[lg["liga"]] = buscar_plantel_espn(lg["espn"])
            tot = sum(len(e["jogadores"]) for e in plantéis[lg["liga"]])
            print(f"  {len(plantéis[lg['liga']])} clubes, {tot} jogadores")
            if tot < 150:
                raise RuntimeError("poucos jogadores")
        except Exception as e:
            print(f"  ⚠️ falhou: {e}")
            velhos = [j for j in antigo.get("jogadores", []) if j.get("liga") == lg["liga"]]
            if velhos:
                print(f"  ↺ mantenho {len(velhos)} jogadores antigos desta liga")
                por = {}
                for j in velhos:
                    por.setdefault((j["eid"], j["eq"]), []).append({"id": j["id"], "n": j["n"], "pos": j["pos"], "cam": j.get("cam"), "f": j.get("f", 0)})
                plantéis[lg["liga"]] = [{"tid": k[0], "team": k[1], "jogadores": v} for k, v in por.items()]
            else:
                plantéis[lg["liga"]] = []
    chave = fc.chave_supabase()
    hist = None
    if chave:
        try:
            hist = carregar_historico(chave)
        except Exception as e:
            print(f"⚠️ Sem histórico de pontos ({e}); preços só por posição/equipa.")
    cat, rel = construir_catalogo(cfg, fixtures, plantéis, hist)
    print("== Relatório ==")
    for l, v in rel["ligas"].items():
        print(f"  {l}: {v['clubes']} clubes, {v['jogadores']} jogadores")
    for s in rel["sem_fixture"]:
        print(f"  ℹ️ clube sem correspondência no calendário (preço neutro): {s}")
    por_pos = {}
    for j in cat:
        por_pos[j["pos"]] = por_pos.get(j["pos"], 0) + 1
    print(f"  Total: {len(cat)} {por_pos}")
    if len(cat) < 300 or por_pos.get("GR", 0) < 20 or por_pos.get("AVA", 0) < 20:
        print("❌ Catálogo pequeno demais ou sem posições. Não escrevo nada (para não estragar o jogo).")
        return 1

    rondas = fc.calcular_rondas(fixtures, cfg["ligas"], futuras=cfg.get("rondas_futuras", 3))
    agora = datetime.now(timezone.utc)
    out = {"atualizado": agora.isoformat(timespec="seconds"), "orcamento": cfg["orcamento"],
           "ligas": [l["liga"] for l in cfg["ligas"]], "jogadores": cat,
           "rondas": [{"id": r["id"], "bloqueio": r["bloqueio"].isoformat(), "fim": r["fim"].isoformat()} for r in rondas]}
    dest.parent.mkdir(exist_ok=True)

    if chave:
        linhas = [{"id": j["id"], "nome": j["n"], "posicao": j["pos"], "equipa_id": j["eid"], "equipa": j["eq"],
                   "liga_id": j["lid"], "liga": j["liga"], "preco": j["pr"], "ativo": True,
                   "atualizado_em": agora.isoformat()} for j in cat]
        fc.sb_upsert("fg_jogadores", linhas, chave, "id")
        antigos = fc.sb_get("fg_jogadores", "ativo=eq.true&select=id", chave)
        novos = {j["id"] for j in cat}
        sumir = [a["id"] for a in antigos if a["id"] not in novos]
        for i in range(0, len(sumir), 200):
            fc.sb_patch("fg_jogadores", "id=in.(" + ",".join(map(str, sumir[i:i + 200])) + ")", {"ativo": False}, chave)

        def linha(r):
            return {"id": r["id"], "inicio": r["inicio"].isoformat(), "bloqueio": r["bloqueio"].isoformat(),
                    "fim": r["fim"].isoformat(), "estado": "aberta"}
        fut = [linha(r) for r in rondas if r["bloqueio"] > agora]
        pas = [linha(r) for r in rondas if r["bloqueio"] <= agora]
        if fut:
            fc.sb_upsert("fg_rondas", fut, chave, "id")
        if pas:
            fc.sb_upsert("fg_rondas", pas, chave, "id", ignorar=True)
        print(f"✅ Supabase: {len(linhas)} jogadores, {len(fut)} rondas futuras, {len(sumir)} retirados.")
    else:
        print("ℹ️ Sem SUPABASE_SERVICE_ROLE_KEY: só escrevi o ficheiro JSON.")
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"✅ {dest.name} escrito ({dest.stat().st_size // 1024} KB).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
