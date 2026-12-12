#!/usr/bin/env python3
"""
fantasy_sync.py - Prepara o catálogo do Fantasy.
 1) Junta os plantéis (jogadores/*.json) com os clubes REAIS de cada liga do Fantasy
    (nomes vindos de historico/fixtures.csv).
 2) Calcula preços (posição + força da equipa + forma recente).
 3) Escreve fantasy/jogadores_fantasy.json (o site lê este ficheiro).
 4) Se houver SUPABASE_SERVICE_ROLE_KEY: grava preços em fg_jogadores e cria as rondas (semanas).
Não usa a Bzzoiro (só ficheiros já existentes) => 0 pedidos à API.
"""
import json, os, sys
from datetime import datetime, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fantasy_comum as fc


def construir_catalogo(cfg, fixtures, jogadores, equipas, historico=None):
    """Devolve (lista_jogadores, relatorio). historico: {jogador_id: [pontos...], '_rondas': n} ou None."""
    historico = historico or {}
    tem_hist = historico.get("_rondas", 0) >= 2
    rel = {"ligas": {}, "sem_match": []}
    por_equipa = {}
    for j in jogadores:
        por_equipa.setdefault(j.get("equipa_id"), []).append(j)
    saida, vistos = [], set()
    for lg in cfg["ligas"]:
        nome_liga, bz_id = lg["liga"], lg["bz_liga_id"]
        ids = set(lg.get("bz_liga_ids") or [bz_id])
        cand = {e["nome"]: e for e in equipas if e.get("liga_id") in ids}
        clubes = sorted({r["casa"] for r in fixtures if r.get("liga") == nome_liga} |
                        {r["fora"] for r in fixtures if r.get("liga") == nome_liga})
        fatores = fc.fatores_equipa(fixtures, nome_liga)
        casados = 0
        for clube in clubes:
            nome_bz = fc.casar_clube(clube, cand)
            if not nome_bz:
                rel["sem_match"].append(f"{nome_liga}: {clube}")
                continue
            casados += 1
            eq = cand[nome_bz]
            for j in por_equipa.get(eq["id_bzzoiro"], []):
                jid = j["id_bzzoiro"]
                if jid in vistos or not j.get("nome"):
                    continue
                vistos.add(jid)
                pos = fc.posicao_correta(j)
                h = historico.get(jid)
                media = (sum(h) / len(h)) if h else None
                preco = fc.preco_jogador(pos, fatores.get(clube, 1.0), media, tem_hist, cfg)
                saida.append({"id": jid, "n": j["nome"], "pos": pos, "eq": clube, "eid": eq["id_bzzoiro"],
                              "liga": nome_liga, "lid": bz_id, "pr": preco,
                              "f": 1 if j.get("tem_foto") else 0, "cam": j.get("camisola")})
        rel["ligas"][nome_liga] = {"clubes_fixtures": len(clubes), "clubes_casados": casados}
    saida.sort(key=lambda x: (-x["pr"], x["n"]))
    return saida, rel


def carregar_historico(chave, req=None):
    """Pontos dos últimos 5 rondas calculadas (para ajustar preços)."""
    rondas = fc.sb_get("fg_rondas", "estado=eq.calculada&order=id.desc&limit=5&select=id", chave, req)
    ids = [r["id"] for r in rondas]
    h = {"_rondas": len(ids)}
    if len(ids) < 2:
        return h
    lista = ",".join(ids)
    for p in fc.sb_get("fg_pontos", f"ronda=in.({lista})&select=jogador,pontos", chave, req):
        h.setdefault(p["jogador"], []).append(p["pontos"])
    return h


def main():
    cfg = fc.carregar_config()
    raiz = fc.RAIZ
    fixtures = fc.ler_fixtures()
    jogadores = json.loads((raiz / "jogadores" / "jogadores.json").read_text(encoding="utf-8"))
    equipas = json.loads((raiz / "jogadores" / "equipas.json").read_text(encoding="utf-8"))
    if not fixtures:
        print("❌ historico/fixtures.csv vazio. A parar sem alterar nada.")
        return 1
    chave = fc.chave_supabase()
    hist = None
    if chave:
        try:
            hist = carregar_historico(chave)
        except Exception as e:
            print(f"⚠️ Sem histórico de pontos ({e}); preços só por posição/equipa.")
    cat, rel = construir_catalogo(cfg, fixtures, jogadores, equipas, hist)
    print("== Relatório ==")
    for l, v in rel["ligas"].items():
        print(f"  {l}: {v['clubes_casados']}/{v['clubes_fixtures']} clubes encontrados")
    for s in rel["sem_match"]:
        print(f"  ⚠️ sem plantel: {s}")
    por_pos = {}
    for j in cat:
        por_pos[j["pos"]] = por_pos.get(j["pos"], 0) + 1
    print(f"  Jogadores: {len(cat)} {por_pos}")
    if len(cat) < 100 or por_pos.get("GR", 0) < 10 or por_pos.get("AVA", 0) < 10:
        print("❌ Catálogo pequeno demais ou sem posições. Não escrevo nada (para não estragar o jogo).")
        return 1

    rondas = fc.calcular_rondas(fixtures, cfg["ligas"], futuras=cfg.get("rondas_futuras", 3))
    agora = datetime.now(timezone.utc)
    out = {"atualizado": agora.isoformat(timespec="seconds"), "orcamento": cfg["orcamento"],
           "ligas": [l["liga"] for l in cfg["ligas"]], "jogadores": cat,
           "rondas": [{"id": r["id"], "bloqueio": r["bloqueio"].isoformat(), "fim": r["fim"].isoformat()} for r in rondas]}
    dest = raiz / "fantasy" / "jogadores_fantasy.json"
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
