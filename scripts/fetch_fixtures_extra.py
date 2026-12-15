#!/usr/bin/env python3
"""
Calendários completos (até ao fim da época) para as ligas que NÃO estão no
historico/fixtures.csv: Liga Portugal 2, Liga 3, 2. Bundesliga, Taça da Alemanha,
Escócia, Bélgica, Turquia, Brasileirão, MLS e Argentina.

Fontes (todas gratuitas), tentadas por ordem; usa-se a primeira que devolva um
calendário com jogos futuros:
  - OpenLigaDB   (Alemanha, sem chave)
  - ESPN         (API não oficial, sem chave)
  - football-data.org (só Brasileirão; chave opcional FOOTBALL_DATA_KEY)
  - TheSportsDB  (chave pública "123"; fallback)

Escreve:
  historico/fixtures_extra.csv           (calendário + resultados)
  site/data/calendarios_estado.json      (estado por liga)
Nunca escreve chaves em lado nenhum. Se uma liga falhar, mantém-se o que já existia.
"""
import csv
import json
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone

import requests

OUT_CSV = os.environ.get("EXTRA_CSV", "historico/fixtures_extra.csv")
OUT_ESTADO = os.environ.get("EXTRA_ESTADO", "site/data/calendarios_estado.json")
COLUNAS = ["liga", "data_utc", "casa", "fora", "jornada", "estadio", "arbitro",
           "estado", "golos_casa", "golos_fora", "fonte"]
UA = "RadarDoGolo/1.0 (calendarios; github.com/mantovunas/analista-desporto)"
TSDB_KEY = os.environ.get("THESPORTSDB_KEY", "123")  # chave pública gratuita
FD_KEY = os.environ.get("FOOTBALL_DATA_KEY", "")
MIN_FUTUROS = 8          # abaixo disto a fonte é considerada "sem calendário"
PAUSA_ESPN = 0.4
PAUSA_TSDB = 2.2         # 30 pedidos/min
PEDIDOS = {"n": 0}

# ---------------------------------------------------------------- configuração
# tipo: "euro" = época jul→jun; "cal" = ano civil (MLS, Brasil, Argentina)
LIGAS = [
    dict(nome="Liga Portugal 2", tipo="euro", espn=["por.2"], tsdb=(4662, ["portug"], 34)),
    dict(nome="Liga 3", tipo="euro", espn=["por.3"], tsdb=(5216, ["portug"], 30)),
    dict(nome="2. Bundesliga", tipo="euro", oldb="bl2", espn=["ger.2"], tsdb=(4399, ["bundesliga"], 34)),
    dict(nome="Taça da Alemanha", tipo="euro", oldb="dfb", espn=["ger.dfb_pokal"]),
    dict(nome="Taça de Portugal", tipo="euro", espn=["por.taca.portugal"], tsdb=(4510, ["portugal"], 0)),
    dict(nome="Taça da Liga", tipo="euro", espn=["por.taca.liga", "por.league_cup"], tsdb=(4509, ["liga", "league"], 0)),
    dict(nome="Taça de Inglaterra", tipo="euro", espn=["eng.fa"], tsdb=(4482, ["fa cup"], 0)),
    dict(nome="Taça da Liga Inglesa", tipo="euro", espn=["eng.league_cup"], tsdb=(4570, ["league cup", "efl"], 0)),
    dict(nome="Taça de Espanha", tipo="euro", espn=["esp.copa_del_rey"], tsdb=(4483, ["copa"], 0)),
    dict(nome="Taça de Itália", tipo="euro", espn=["ita.coppa_italia"]),
    dict(nome="Taça de França", tipo="euro", espn=["fra.coupe_de_france"]),
    dict(nome="Liga Escocesa", tipo="euro", espn=["sco.1"], tsdb=(4330, ["scot"], 38)),
    dict(nome="Liga Belga", tipo="euro", espn=["bel.1"], tsdb=(4338, ["belg"], 40)),
    dict(nome="Liga Turca", tipo="euro", espn=["tur.1"], tsdb=(4339, ["turk"], 38)),
    dict(nome="Brasileirão", tipo="cal", fd="BSA", espn=["bra.1"], tsdb=(4351, ["brazil"], 38)),
    dict(nome="MLS", tipo="cal", espn=["usa.1"], tsdb=(4346, ["major league", "mls", "american"], 40)),
    dict(nome="Liga Argentina", tipo="cal", espn=["arg.1"], tsdb=(4406, ["argentin"], 30)),
]


# ---------------------------------------------------------------------- rede
def http_json(url, params=None, headers=None, tentativas=3):  # 429 espera até 65 s
    """GET que devolve JSON ou levanta RuntimeError com mensagem curta (sem chaves)."""
    h = {"User-Agent": UA, "Accept": "application/json"}
    if headers:
        h.update(headers)
    ultimo = "erro desconhecido"
    for i in range(tentativas):
        PEDIDOS["n"] += 1
        try:
            r = requests.get(url, params=params, headers=h, timeout=25)
        except requests.RequestException as e:
            ultimo = "rede: " + type(e).__name__
            time.sleep(2 * (i + 1))
            continue
        if r.status_code == 429:
            ultimo = "HTTP 429 (limite de pedidos)"
            try:
                espera = min(int(r.headers.get("Retry-After", "20")), 65)
            except ValueError:
                espera = 20
            time.sleep(espera)
            continue
        if r.status_code >= 500:
            ultimo = f"HTTP {r.status_code}"
            time.sleep(2 * (i + 1))
            continue
        if r.status_code != 200:
            raise RuntimeError(f"HTTP {r.status_code}")
        try:
            return r.json()
        except ValueError:
            raise RuntimeError("resposta não é JSON")
    raise RuntimeError(ultimo)


# --------------------------------------------------------------------- utilitários
def janela(tipo, hoje=None):
    hoje = hoje or date.today()
    if tipo == "euro":
        ano = hoje.year if hoje.month >= 7 else hoje.year - 1
        return date(ano, 7, 1), date(ano + 1, 6, 30)
    fim_ano = hoje.year + 1 if hoje.month == 12 else hoje.year
    return hoje - timedelta(days=45), date(fim_ano, 12, 31)


def epoca_tsdb(tipo, hoje=None):
    hoje = hoje or date.today()
    if tipo == "euro":
        a = hoje.year if hoje.month >= 7 else hoje.year - 1
        return f"{a}-{a + 1}"
    return str(hoje.year + 1 if hoje.month == 12 else hoje.year)


def blocos_mensais(ini, fim):
    atual = ini
    while atual <= fim:
        prox = (atual.replace(day=1) + timedelta(days=32)).replace(day=1)
        yield atual, min(prox - timedelta(days=1), fim)
        atual = prox


def iso_utc(txt):
    """Aceita '2026-12-12T15:00Z', '...+00:00', '2026-12-12T15:00:00' (assume UTC)."""
    if not txt:
        return None
    t = str(txt).strip().replace(" ", "T")
    if t.endswith("Z"):
        t = t[:-1] + "+00:00"
    try:
        d = datetime.fromisoformat(t)
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")


def jogo(liga, data, casa, fora, fonte, jornada="", estadio="", estado="agendado", gc="", gf=""):
    data = iso_utc(data)
    casa, fora = (casa or "").strip(), (fora or "").strip()
    if not data or not casa or not fora:
        return None
    return dict(liga=liga, data_utc=data, casa=casa, fora=fora, jornada=str(jornada or ""),
                estadio=estadio or "", arbitro="", estado=estado,
                golos_casa="" if gc is None else str(gc), golos_fora="" if gf is None else str(gf),
                fonte=fonte)


def so_int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


# ------------------------------------------------------------------ OpenLigaDB
def _fase_dfb(nome):
    n = (nome or "").strip()
    m = re.match(r"(\d+)\.\s*Runde", n, re.I)
    if m:
        return f"{m.group(1)}.ª eliminatória"
    mapa = {"achtelfinale": "Oitavos de final", "viertelfinale": "Quartos de final",
            "halbfinale": "Meias-finais", "finale": "Final"}
    return mapa.get(n.lower(), n)


def parse_openligadb(dados, liga, dfb=False):
    out = []
    for m in dados if isinstance(dados, list) else []:
        g = m.get("group") or {}
        jor = _fase_dfb(g.get("groupName")) if dfb else (g.get("groupOrderID") or "")
        final = next((r for r in (m.get("matchResults") or []) if r.get("resultTypeID") == 2), None)
        acabou = bool(m.get("matchIsFinished")) and final is not None
        loc = m.get("location") or {}
        j = jogo(liga, m.get("matchDateTimeUTC") or m.get("matchDateTime"),
                 (m.get("team1") or {}).get("teamName"), (m.get("team2") or {}).get("teamName"),
                 "OpenLigaDB", jor, loc.get("locationStadium", ""),
                 "terminado" if acabou else "agendado",
                 final.get("pointsTeam1") if acabou else None,
                 final.get("pointsTeam2") if acabou else None)
        if j:
            out.append(j)
    return out


def buscar_openligadb(cfg, ini, fim):
    ano = ini.year
    dados = http_json(f"https://api.openligadb.de/getmatchdata/{cfg['oldb']}/{ano}")
    return parse_openligadb(dados, cfg["nome"], dfb=(cfg["oldb"] == "dfb"))


# ------------------------------------------------------------------------ ESPN
def parse_espn(dados, liga):
    out = []
    for ev in (dados or {}).get("events", []) or []:
        comp = (ev.get("competitions") or [{}])[0]
        cs = comp.get("competitors") or []
        casa = next((c for c in cs if c.get("homeAway") == "home"), None)
        fora = next((c for c in cs if c.get("homeAway") == "away"), None)
        if not casa or not fora:
            continue
        st = ((ev.get("status") or comp.get("status") or {}).get("type") or {})
        nome_estado = (st.get("name") or "").upper()
        if "POSTPONED" in nome_estado:
            estado = "adiado"
        elif "CANCEL" in nome_estado:
            estado = "cancelado"
        elif st.get("completed") or st.get("state") == "post":
            estado = "terminado"
        elif st.get("state") == "in":
            estado = "a decorrer"
        else:
            estado = "agendado"
        gc = gf = None
        if estado in ("terminado", "a decorrer"):
            gc, gf = so_int(casa.get("score")), so_int(fora.get("score"))
        j = jogo(liga, ev.get("date") or comp.get("date"),
                 (casa.get("team") or {}).get("displayName"), (fora.get("team") or {}).get("displayName"),
                 "ESPN", "", (comp.get("venue") or {}).get("fullName", ""), estado, gc, gf)
        if j:
            out.append(j)
    return out


def buscar_espn(cfg, ini, fim):
    """Tenta cada slug; devolve o resultado com mais jogos. Pedidos mensais (mais fiável)."""
    melhor, erros = [], []
    for slug in cfg.get("espn", []):
        jogos, falhou_slug = [], None
        # variantes de pedido: se uma der HTTP 400, tenta a seguinte e fica com a que funcionar
        variantes = [lambda a, b: {"dates": f"{a:%Y%m%d}-{b:%Y%m%d}", "limit": 1000},
                     lambda a, b: {"dates": f"{a:%Y%m%d}-{b:%Y%m%d}"},
                     lambda a, b: {"dates": f"{a:%Y%m%d}", "limit": 1000}]
        v = 0
        for a, b in blocos_mensais(ini, fim):
            url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard"
            dados = None
            while v < len(variantes):
                try:
                    dados = http_json(url, params=variantes[v](a, b))
                    break
                except RuntimeError as e:
                    time.sleep(PAUSA_ESPN)
                    if str(e) == "HTTP 400" and v + 1 < len(variantes):
                        v += 1          # esta forma de pedir não é aceite → tenta outra
                        continue
                    if str(e) in ("HTTP 400", "HTTP 404"):
                        falhou_slug = f"{slug}: {e}"
                    else:
                        erros.append(f"{slug}: {e}")
                    break
            time.sleep(PAUSA_ESPN)
            if falhou_slug:
                break
            if dados is None:
                continue
            jogos += parse_espn(dados, cfg["nome"])
        if falhou_slug:
            erros.append(falhou_slug)
        if len(jogos) > len(melhor):
            melhor = jogos
    if not melhor and erros:
        raise RuntimeError("; ".join(sorted(set(erros)))[:200])
    return melhor


# ---------------------------------------------------------------- football-data.org
def parse_footballdata(dados, liga):
    out = []
    est = {"FINISHED": "terminado", "IN_PLAY": "a decorrer", "PAUSED": "a decorrer",
           "POSTPONED": "adiado", "CANCELLED": "cancelado", "SUSPENDED": "adiado"}
    for m in (dados or {}).get("matches", []) or []:
        estado = est.get(m.get("status"), "agendado")
        ft = ((m.get("score") or {}).get("fullTime") or {})
        gc = ft.get("home") if estado in ("terminado", "a decorrer") else None
        gf = ft.get("away") if estado in ("terminado", "a decorrer") else None
        j = jogo(liga, m.get("utcDate"), (m.get("homeTeam") or {}).get("name"),
                 (m.get("awayTeam") or {}).get("name"), "football-data.org",
                 m.get("matchday") or "", "", estado, gc, gf)
        if j:
            out.append(j)
    return out


def buscar_footballdata(cfg, ini, fim):
    if not FD_KEY:
        raise RuntimeError("sem chave FOOTBALL_DATA_KEY")
    jogos = []
    for ano in sorted({ini.year, fim.year}):
        try:
            d = http_json(f"https://api.football-data.org/v4/competitions/{cfg['fd']}/matches",
                          params={"season": ano}, headers={"X-Auth-Token": FD_KEY})
        except RuntimeError as e:
            if str(e).startswith("HTTP 4") and "429" not in str(e):
                continue            # época não disponível no plano grátis: tenta a outra
            raise
        jogos += parse_footballdata(d, cfg["nome"])
        time.sleep(6.5)             # 10 pedidos/min
    return [j for j in jogos if ini.isoformat() <= j["data_utc"][:10] <= fim.isoformat()]


# -------------------------------------------------------------------- TheSportsDB
def parse_tsdb(dados, liga, tokens):
    out = []
    for ev in (dados or {}).get("events") or []:
        nome = (ev.get("strLeague") or "").lower()
        if tokens and not any(t in nome for t in tokens):
            continue                # liga errada → ignora (proteção contra ids trocados)
        est = (ev.get("strStatus") or "").lower()
        if "postp" in est:
            estado = "adiado"
        elif "cancel" in est or "abandon" in est:
            estado = "cancelado"
        elif "finished" in est or est in ("ft", "aet", "pen"):
            estado = "terminado"
        else:
            estado = "agendado"
        data = ev.get("strTimestamp")
        if not data and ev.get("dateEvent"):
            data = f"{ev['dateEvent']}T{(ev.get('strTime') or '12:00:00')[:8]}"
        gc = so_int(ev.get("intHomeScore")) if estado == "terminado" else None
        gf = so_int(ev.get("intAwayScore")) if estado == "terminado" else None
        j = jogo(liga, data, ev.get("strHomeTeam"), ev.get("strAwayTeam"), "TheSportsDB",
                 ev.get("intRound") or "", ev.get("strVenue") or "", estado, gc, gf)
        if j:
            out.append(j)
    return out


def buscar_tsdb(cfg, ini, fim):
    liga_id, tokens, max_jornadas = cfg["tsdb"]
    epoca = epoca_tsdb(cfg["tipo"])
    base = f"https://www.thesportsdb.com/api/v1/json/{TSDB_KEY}"
    jogos = []
    d = http_json(f"{base}/eventsseason.php", params={"id": liga_id, "s": epoca})
    jogos += parse_tsdb(d, cfg["nome"], tokens)
    time.sleep(PAUSA_TSDB)
    # o plano grátis corta as linhas: completa jornada a jornada
    vazias = 0
    for r in range(1, max_jornadas + 1):
        try:
            d = http_json(f"{base}/eventsround.php", params={"id": liga_id, "r": r, "s": epoca})
        except RuntimeError:
            vazias += 1
            if vazias >= 3:
                break
            continue
        novos = parse_tsdb(d, cfg["nome"], tokens)
        vazias = vazias + 1 if not novos else 0
        jogos += novos
        time.sleep(PAUSA_TSDB)
        if vazias >= 3:
            break
    return jogos


# ----------------------------------------------------------------------- lógica
def limpar(jogos, ini, fim):
    vistos, out = set(), []
    for j in sorted(jogos, key=lambda x: (x["data_utc"], x["casa"])):
        if not (ini.isoformat() <= j["data_utc"][:10] <= fim.isoformat()):
            continue
        k = (j["data_utc"], j["casa"].lower(), j["fora"].lower())
        if k in vistos:
            continue
        vistos.add(k)
        out.append(j)
    return out


def n_futuros(jogos, agora_iso):
    return sum(1 for j in jogos if j["data_utc"] >= agora_iso)


def buscar_liga(cfg, hoje=None):
    """Devolve (jogos, fonte, tentativas[list de str])."""
    ini, fim = janela(cfg["tipo"], hoje)
    agora = (datetime.now(timezone.utc)).strftime("%Y-%m-%dT%H:%M:%S+00:00")
    passos = []
    if cfg.get("oldb"):
        passos.append(("OpenLigaDB", buscar_openligadb))
    if cfg.get("espn"):
        passos.append(("ESPN", buscar_espn))
    if cfg.get("fd"):
        passos.append(("football-data.org", buscar_footballdata))
    if cfg.get("tsdb"):
        passos.append(("TheSportsDB", buscar_tsdb))
    tentativas, melhor, fonte = [], [], ""
    for nome, fn in passos:
        try:
            jogos = limpar(fn(cfg, ini, fim), ini, fim)
        except Exception as e:                     # uma fonte a falhar nunca pára as outras
            tentativas.append(f"{nome}: {str(e)[:120]}")
            continue
        fut = n_futuros(jogos, agora)
        tentativas.append(f"{nome}: {len(jogos)} jogos ({fut} futuros)")
        if len(jogos) > len(melhor) or (fut and not n_futuros(melhor, agora)):
            melhor, fonte = jogos, nome
        if fut >= MIN_FUTUROS:
            break
    return melhor, fonte, tentativas


def ler_existente(caminho):
    if not os.path.exists(caminho):
        return {}
    por_liga = {}
    with open(caminho, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            por_liga.setdefault(r.get("liga", ""), []).append({c: r.get(c, "") for c in COLUNAS})
    return por_liga


def escrever_csv(caminho, por_liga):
    os.makedirs(os.path.dirname(caminho) or ".", exist_ok=True)
    tmp = caminho + ".tmp"
    linhas = [j for l in sorted(por_liga) for j in por_liga[l]]
    linhas.sort(key=lambda j: (j["data_utc"], j["liga"], j["casa"]))
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUNAS)
        w.writeheader()
        w.writerows(linhas)
    os.replace(tmp, caminho)
    return len(linhas)


def decidir(novos, antigos):
    """Mantém o ficheiro anterior se a nova resposta for claramente pior."""
    if not novos:
        return antigos, "mantido (fonte sem jogos)"
    if antigos and len(novos) < 0.9 * len(antigos):
        return antigos, f"mantido (novo {len(novos)} < antigo {len(antigos)})"
    return novos, "atualizado"


LIMITE_S = 27 * 60          # a action nunca passa dos ~30 min: o que faltar fica com os dados anteriores


def main():
    T0 = time.time()
    antigo = ler_existente(OUT_CSV)
    resultado, estado = {}, {}
    agora = datetime.now(timezone.utc)
    agora_iso = agora.strftime("%Y-%m-%dT%H:%M:%S+00:00")
    for cfg in LIGAS:
        nome = cfg["nome"]
        print(f"\n== {nome}")
        if time.time() - T0 > LIMITE_S:
            print("    ⏱ tempo esgotado: mantém os dados anteriores")
            resultado[nome] = antigo.get(nome, [])
            estado[nome] = dict(jogos=len(resultado[nome]), futuros=n_futuros(resultado[nome], agora_iso), ultimo_jogo=max((j["data_utc"][:10] for j in resultado[nome]), default=""), fonte="anterior", acao="tempo esgotado", tentativas=["tempo esgotado"])
            continue
        try:
            jogos, fonte, tent = buscar_liga(cfg)
        except Exception as e:
            jogos, fonte, tent = [], "", [f"erro: {str(e)[:120]}"]
        for t in tent:
            print("   ", t)
        final, acao = decidir(jogos, antigo.get(nome, []))
        resultado[nome] = final
        fut = n_futuros(final, agora_iso)
        ultimo = max((j["data_utc"][:10] for j in final), default="")
        estado[nome] = dict(jogos=len(final), futuros=fut, ultimo_jogo=ultimo,
                            fonte=fonte or ("anterior" if final else ""), acao=acao, tentativas=tent)
        print(f"    -> {acao}: {len(final)} jogos, {fut} futuros, até {ultimo or '—'}")
    # 2.ª passagem: ligas sem jogos por causa do limite de pedidos (429) tentam de novo
    pendentes = [c for c in LIGAS if not resultado[c["nome"]] and any("429" in t for t in estado[c["nome"]]["tentativas"])]
    if pendentes and time.time() - T0 < LIMITE_S - 240:
        print("\n⏳ A esperar 70 s e a repetir:", ", ".join(c["nome"] for c in pendentes))
        time.sleep(70)
        for cfg in pendentes:
            try:
                jogos, fonte, tent = buscar_liga(cfg)
            except Exception as e:
                jogos, fonte, tent = [], "", [f"erro: {str(e)[:120]}"]
            final, acao = decidir(jogos, antigo.get(cfg["nome"], []))
            resultado[cfg["nome"]] = final
            estado[cfg["nome"]].update(jogos=len(final), futuros=n_futuros(final, agora_iso),
                                       ultimo_jogo=max((j["data_utc"][:10] for j in final), default=""),
                                       fonte=fonte or ("anterior" if final else ""), acao=acao + " (2.ª tentativa)",
                                       tentativas=estado[cfg["nome"]]["tentativas"] + tent)
    # ligas que já existiam no ficheiro mas já não estão na configuração: mantém
    for liga, rows in antigo.items():
        resultado.setdefault(liga, rows)
    total = escrever_csv(OUT_CSV, resultado)
    os.makedirs(os.path.dirname(OUT_ESTADO) or ".", exist_ok=True)
    with open(OUT_ESTADO, "w", encoding="utf-8") as f:
        json.dump(dict(atualizado=agora_iso, pedidos=PEDIDOS["n"], ligas=estado), f, ensure_ascii=False, indent=2)
    print(f"\n✅ {total} jogos em {OUT_CSV} ({PEDIDOS['n']} pedidos)")
    resumo = os.environ.get("GITHUB_STEP_SUMMARY")
    if resumo:
        with open(resumo, "a", encoding="utf-8") as f:
            f.write("## Calendários extra\n\n| Liga | Fonte | Jogos | Futuros | Último jogo | Estado |\n|---|---|---|---|---|---|\n")
            for n, e in estado.items():
                f.write(f"| {n} | {e['fonte'] or '—'} | {e['jogos']} | {e['futuros']} | {e['ultimo_jogo'] or '—'} | {e['acao']} |\n")
            f.write("\n### Detalhe das fontes\n")
            for n, e in estado.items():
                f.write(f"- **{n}**: " + " · ".join(e["tentativas"]) + "\n")
            f.write(f"\nPedidos feitos: {PEDIDOS['n']}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
