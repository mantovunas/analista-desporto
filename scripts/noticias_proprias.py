#!/usr/bin/env python3
"""Notícias 100% próprias do Radar do Golo.
Pega nos RESULTADOS REAIS dos últimos dias (historico/fixtures.csv) e na classificação calculada por nós,
e pede ao Gemini um artigo de "resumo da jornada" por liga, só com esses factos (nada inventado).
Escreve site/data/news_proprias.json (o site junta isto às outras notícias). Sem GEMINI_API_KEY não faz nada."""
import csv, importlib.util, json, os, re, sys
from datetime import datetime, timedelta, timezone

spec = importlib.util.spec_from_file_location("newsia", os.path.join(os.path.dirname(__file__), "news-ia.py"))
IA = importlib.util.module_from_spec(spec); spec.loader.exec_module(IA)

LIGAS = [("Premier League", "premier_league"), ("La Liga", "la_liga"), ("Serie A", "serie_a"),
         ("Bundesliga", "bundesliga"), ("Ligue 1", "ligue_1"), ("Liga Portugal", "portugal")]
MAX_POR_EXECUCAO = 3
GUARDAR = 40
OUT = "site/data/news_proprias.json"

SYSTEM = """És jornalista desportivo e escreves EXCLUSIVAMENTE em português de Portugal (PT-PT), nunca brasileiro.
Escreves o "resumo da jornada" do Radar do Golo a partir de FACTOS em JSON (resultados e classificação).
REGRAS:
- Usa SÓ os factos recebidos. Não inventes marcadores, minutos, lesões, declarações, expulsões nem contexto que não esteja nos dados.
- Podes destacar: maiores goleadas, empates, número total de golos, quem lidera e a diferença para os seguintes.
- Vocabulário PT-PT: golo, equipa, época, jornada, treinador, classificação, descida de divisão, relvado, adeptos.
- Proibido: gol, time, temporada, rodada, elenco, técnico, atacante, placar, equipe.
- Tom jornalístico, claro e sóbrio. Sem markdown, sem emojis, sem listas.
Responde APENAS com JSON válido: {"title": "...", "subtitle": "...", "summary": "...", "content": "..."}
- title: máximo 100 caracteres. subtitle: 1 frase. summary: 2 a 3 frases.
- content: entre 180 e 330 palavras, em 3 a 4 parágrafos separados por uma linha em branco."""

def limpa(n): return re.sub(r"\s+(FC|CF|AFC|AC|SC)$", "", re.sub(r"^(FC|AC|AS|SS|SSC|RC|RCD)\s+", "", n or "")).strip()

def ler():
    with open("historico/fixtures.csv", encoding="utf-8", newline="") as f: return list(csv.DictReader(f))

def tabela(jogos):
    T = {}
    for g in jogos:
        if g["golos_casa"] in ("", None) or g["golos_fora"] in ("", None): continue
        a, b, x, y = g["casa"], g["fora"], int(g["golos_casa"]), int(g["golos_fora"])
        for n in (a, b): T.setdefault(n, dict(nome=limpa(n), j=0, p=0, gm=0, gs=0))
        T[a]["j"] += 1; T[b]["j"] += 1; T[a]["gm"] += x; T[a]["gs"] += y; T[b]["gm"] += y; T[b]["gs"] += x
        if x > y: T[a]["p"] += 3
        elif x < y: T[b]["p"] += 3
        else: T[a]["p"] += 1; T[b]["p"] += 1
    L = sorted(T.values(), key=lambda e: (-e["p"], -(e["gm"] - e["gs"]), -e["gm"]))
    return [dict(pos=i + 1, equipa=e["nome"], jogos=e["j"], pontos=e["p"], diferenca_golos=e["gm"] - e["gs"]) for i, e in enumerate(L[:6])]

def main():
    chave = os.getenv("GEMINI_API_KEY", "").strip()
    if not chave: print("Sem GEMINI_API_KEY: nada a fazer."); return
    existentes = []
    if os.path.exists(OUT):
        try: existentes = json.load(open(OUT, encoding="utf-8")).get("news", [])
        except Exception: pass
    ids = {n["id"] for n in existentes}
    agora = datetime.now(timezone.utc); corte = agora - timedelta(hours=40)
    todos = ler(); novos = []
    modelos = IA.escolher_modelo(chave)
    for liga, cat in LIGAS:
        if len(novos) >= MAX_POR_EXECUCAO: break
        da_liga = [g for g in todos if g["liga"] == liga]
        rec = []
        for g in da_liga:
            try: d = datetime.fromisoformat(g["data_utc"].replace("Z", "+00:00"))
            except Exception: continue
            if corte <= d <= agora and g["golos_casa"] not in ("", None) and g["golos_fora"] not in ("", None): rec.append((d, g))
        if len(rec) < 4: continue
        dia = max(d for d, _ in rec).strftime("%Y-%m-%d"); nid = f"rg-{cat}-{dia}"
        if nid in ids: continue
        factos = dict(liga=liga, jornada=max((g["jornada"] for _, g in rec), key=lambda j: int(j) if str(j).isdigit() else 0),
                      resultados=[dict(casa=limpa(g["casa"]), fora=limpa(g["fora"]), golos_casa=int(g["golos_casa"]), golos_fora=int(g["golos_fora"])) for _, g in sorted(rec, key=lambda x: x[0])],
                      classificacao_top6=tabela(da_liga))
        d = None
        for m in modelos[:2]:
            try: d = IA.chamar(chave, m, SYSTEM, json.dumps(factos, ensure_ascii=False))
            except Exception as e: print(liga, m, "falhou:", e); continue
            if not d: continue
            tudo = " ".join(str(d.get(k, "")) for k in ("title", "subtitle", "summary", "content"))
            if not all(str(d.get(k, "")).strip() for k in ("title", "subtitle", "summary", "content")) or IA.BRASILEIRISMOS.search(tudo) or not IA.lingua_ok(tudo):
                print(liga, "texto rejeitado"); d = None; continue
            break
        if not d: continue
        novos.append(dict(id=nid, title=d["title"].strip(), subtitle=d["subtitle"].strip(), summary=d["summary"].strip(), content=d["content"].strip(),
                          category=cat, league=liga, clubs=[], players=[], tags=["jornada", "resumo"], reliability="alta", news_type="", reliability_score=1.0,
                          source="Radar do Golo", source_country="PT", url="", canonical_url="", image_url="", original=True,
                          published_at=agora.isoformat(), processed_at=agora.isoformat(), processed_by="radar-do-golo"))
        print("criada:", nid)
    todas = (novos + existentes)[:GUARDAR]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(dict(updated_at=agora.isoformat(), news=todas), open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("total:", len(todas), "novas:", len(novos))

if __name__ == "__main__":
    try: main()
    except IA.SemChave as e: print("Chave Gemini recusada:", e)
