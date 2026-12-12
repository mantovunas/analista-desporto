#!/usr/bin/env python3
"""Funções partilhadas pelos scripts do Fantasy (sem chaves no código)."""
import csv, json, os, re, time, unicodedata, difflib
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
    LISBOA = ZoneInfo("Europe/Lisbon")
except Exception:  # pragma: no cover
    LISBOA = timezone.utc

RAIZ = Path(__file__).resolve().parent.parent
BZ_BASE = "https://sports.bzzoiro.com/api/v2"
SUPABASE_URL = os.environ.get("SUPABASE_URL") or "https://zpxnygxrunamgubnmhwi.supabase.co"

POS_BZ = {"G": "GR", "D": "DEF", "M": "MED", "F": "AVA", "A": "AVA"}
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
_POS_ESPN = {
    "G": "GR", "GK": "GR",
    "D": "DEF", "CB": "DEF", "CD": "DEF", "LB": "DEF", "RB": "DEF", "WB": "DEF", "LWB": "DEF", "RWB": "DEF", "SW": "DEF", "CD-L": "DEF", "CD-R": "DEF",
    "M": "MED", "CM": "MED", "DM": "MED", "AM": "MED", "LM": "MED", "RM": "MED", "CAM": "MED", "CDM": "MED", "CM-L": "MED", "CM-R": "MED",
    "F": "AVA", "FW": "AVA", "CF": "AVA", "ST": "AVA", "SS": "AVA", "LW": "AVA", "RW": "AVA", "CF-L": "AVA", "CF-R": "AVA", "A": "AVA",
}


def posicao_espn(abrev, nome=""):
    a = (abrev or "").strip().upper()
    if a in _POS_ESPN:
        return _POS_ESPN[a]
    n = (nome or "").lower()
    for chave, v in (("goalkeeper", "GR"), ("defen", "DEF"), ("back", "DEF"), ("midfield", "MED"), ("forward", "AVA"), ("striker", "AVA"), ("winger", "AVA")):
        if chave in n:
            return v
    return None


def espn_get(caminho, req=None, tentativas=3):
    """GET à API pública da ESPN. Devolve JSON ou levanta erro."""
    req = req or http()
    ultimo = None
    for i in range(tentativas):
        try:
            time.sleep(0.25)
            r = req.get(ESPN_BASE + caminho, timeout=25, headers={"User-Agent": "Mozilla/5.0 RadarDoGolo"})
            if r.status_code == 429:
                time.sleep(5 * (i + 1)); continue
            r.raise_for_status()
            return r.json()
        except Exception as e:
            ultimo = e
            time.sleep(1 + i)
    raise RuntimeError(f"ESPN {caminho}: {ultimo}")


def carregar_config():
    return json.loads((RAIZ / "fantasy" / "config.json").read_text(encoding="utf-8"))


def posicao_correta(j):
    """A Bzzoiro usa F para avançados; o ficheiro antigo marcava-os como MED."""
    pz = (j.get("posicao_bz") or "").strip().upper()
    if pz in POS_BZ:
        return POS_BZ[pz]
    return j.get("posicao") if j.get("posicao") in ("GR", "DEF", "MED", "AVA") else "MED"


# ---------- nomes de clubes ----------
_RUIDO = {"fc", "afc", "cf", "sc", "ac", "as", "ssc", "rc", "og", "fk", "de", "the", "club", "football", "calcio"}
_ALIAS = {
    "wolverhampton wanderers": "wolverhampton", "brighton and hove albion": "brighton hove albion",
    "paris saint germain": "paris saint germain", "psg": "paris saint germain",
    "olympique de marseille": "marseille", "olympique lyonnais": "lyon", "olympique lyon": "lyon",
    "as monaco": "monaco", "stade rennais": "rennes", "stade de reims": "reims",
    "rc lens": "lens", "losc lille": "lille", "ogc nice": "nice", "rc strasbourg alsace": "strasbourg",
    "manchester utd": "manchester united", "spurs": "tottenham hotspur", "west brom": "west bromwich albion",
    "cologne": "1 koln", "fc cologne": "1 koln", "sporting cp": "sporting clube portugal", "deportivo": "deportivo la coruna", "brest": "stade brestois 29",
    "qpr": "queens park rangers", "sheffield utd": "sheffield united", "leeds": "leeds united",
}


def norm_clube(nome):
    s = unicodedata.normalize("NFKD", nome or "").encode("ascii", "ignore").decode().lower()
    s = s.replace("&", " and ").replace("-", " ")
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = " ".join(s.split())
    s = _ALIAS.get(s, s)
    toks = [t for t in s.split() if t not in _RUIDO and not (t.isdigit() and len(t) == 4)]
    s = " ".join(toks)
    return _ALIAS.get(s, s)


def casar_clube(nome, candidatos):
    """candidatos: dict {nome_bz: valor}. Devolve (nome_bz|None)."""
    alvo = norm_clube(nome)
    nc = {c: norm_clube(c) for c in candidatos}
    for c, n in nc.items():
        if n == alvo:
            return c
    ta = set(alvo.split())
    sub = [c for c, n in nc.items() if n and (set(n.split()) <= ta or ta <= set(n.split())) and len(set(n.split()) & ta) >= 1
           and min(len(n), len(alvo)) >= 4]
    if len(sub) == 1:
        return sub[0]
    melhor, score = None, 0.0
    for c, n in nc.items():
        r = difflib.SequenceMatcher(None, n, alvo).ratio()
        if r > score:
            melhor, score = c, r
    return melhor if score >= 0.82 else None


# ---------- fixtures ----------
def ler_fixtures(caminho=None):
    p = Path(caminho) if caminho else RAIZ / "historico" / "fixtures.csv"
    if not p.exists():
        return []
    with open(p, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def parse_utc(s):
    s = (s or "").strip().replace("Z", "+00:00")
    try:
        d = datetime.fromisoformat(s)
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def segunda_lisboa(d):
    """00:00 (Lisboa) da segunda-feira da semana de d."""
    dl = d.astimezone(LISBOA)
    seg = (dl - timedelta(days=dl.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return seg


def id_ronda(d):
    dl = d.astimezone(LISBOA)
    y, w, _ = dl.isocalendar()
    return f"{y}-W{w:02d}"


def fixtures_validas(fixtures, ligas_cfg):
    """Jogos das ligas do Fantasy, sem adiados/cancelados, com data."""
    nomes = {l["liga"] for l in ligas_cfg}
    out = []
    for r in fixtures:
        if r.get("liga") not in nomes:
            continue
        if (r.get("estado") or "").strip().lower() in ("adiado", "cancelado"):
            continue
        d = parse_utc(r.get("data_utc"))
        if d:
            out.append((d, r))
    return out


def calcular_rondas(fixtures, ligas_cfg, agora=None, futuras=3, passadas=6):
    agora = agora or datetime.now(timezone.utc)
    por = {}
    for d, r in fixtures_validas(fixtures, ligas_cfg):
        por.setdefault(id_ronda(d), []).append(d)
    seg_agora = segunda_lisboa(agora)
    lim_ini = seg_agora - timedelta(weeks=passadas)
    lim_fim = seg_agora + timedelta(weeks=futuras + 1)
    rondas = []
    for rid, ds in sorted(por.items()):
        ini = segunda_lisboa(min(ds))
        if ini < lim_ini or ini >= lim_fim:
            continue
        rondas.append({"id": rid, "inicio": ini.astimezone(timezone.utc), "bloqueio": min(ds),
                       "fim": max(ds) + timedelta(hours=3)})
    return rondas


def preco_jogador(pos, fator_equipa, media_pts, tem_historico, cfg):
    p = cfg["preco_base"].get(pos, 7.5) * fator_equipa
    if tem_historico:
        adj = 0.8 if media_pts is None else min(1.3, max(0.85, 0.85 + 0.07 * media_pts))
        p *= adj
    p = round(p * 2) / 2
    return float(min(16.0, max(3.5, p)))


def fatores_equipa(fixtures, liga):
    """{nome_equipa_fixtures: fator 0.82..1.18} pelo ranking de pontos/jogo (se >=3 jogos)."""
    pts, jg = {}, {}
    for r in fixtures:
        if r.get("liga") != liga or (r.get("estado") or "").lower() != "terminado":
            continue
        try:
            gc, gf = int(r["golos_casa"]), int(r["golos_fora"])
        except (ValueError, KeyError, TypeError):
            continue
        for eq, a, b in ((r["casa"], gc, gf), (r["fora"], gf, gc)):
            jg[eq] = jg.get(eq, 0) + 1
            pts[eq] = pts.get(eq, 0) + (3 if a > b else 1 if a == b else 0)
    equipas = {r["casa"] for r in fixtures if r.get("liga") == liga} | {r["fora"] for r in fixtures if r.get("liga") == liga}
    ppg = {e: pts[e] / jg[e] for e in jg if jg[e] >= 3}
    ordem = sorted(ppg, key=lambda e: -ppg[e])
    n = len(ordem)
    out = {}
    for e in equipas:
        if e in ppg and n > 1:
            out[e] = round(0.82 + 0.36 * (1 - ordem.index(e) / (n - 1)), 3)
        else:
            out[e] = 1.0
    return out


# ---------- HTTP (injectável nos testes) ----------
def http():
    import requests
    return requests


def sb_headers(chave, extra=None):
    h = {"apikey": chave, "Authorization": f"Bearer {chave}", "Content-Type": "application/json"}
    if extra:
        h.update(extra)
    return h


def sb_upsert(tabela, linhas, chave, conflito, ignorar=False, lote=500, req=None):
    req = req or http()
    prefer = "resolution=ignore-duplicates" if ignorar else "resolution=merge-duplicates"
    for i in range(0, len(linhas), lote):
        r = req.post(f"{SUPABASE_URL}/rest/v1/{tabela}?on_conflict={conflito}",
                     headers=sb_headers(chave, {"Prefer": prefer + ",return=minimal"}),
                     data=json.dumps(linhas[i:i + lote], default=str), timeout=60)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {tabela}: HTTP {r.status_code} {r.text[:200]}")


def sb_get(tabela, query, chave, req=None):
    req = req or http()
    out, off = [], 0
    while True:
        r = req.get(f"{SUPABASE_URL}/rest/v1/{tabela}?{query}", timeout=60,
                    headers=sb_headers(chave, {"Range-Unit": "items", "Range": f"{off}-{off + 999}"}))
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {tabela}: HTTP {r.status_code} {r.text[:200]}")
        lote = r.json()
        out += lote
        if len(lote) < 1000:
            return out
        off += 1000


def sb_patch(tabela, filtro, corpo, chave, req=None):
    req = req or http()
    r = req.patch(f"{SUPABASE_URL}/rest/v1/{tabela}?{filtro}", headers=sb_headers(chave, {"Prefer": "return=minimal"}),
                  data=json.dumps(corpo), timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f"Supabase {tabela}: HTTP {r.status_code} {r.text[:200]}")


def chave_supabase():
    k = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    return k or None
