#!/usr/bin/env python3
"""
Radar do Golo · descarrega os emblemas que faltam (clubes, ligas e competições).

Como decide quais faltam: lê todos os nomes de equipas dos calendários (historico/*.csv e site/data/*.json),
e para cada um vê se o site já tem um emblema (ficheiro com o nome exato, alias ou nome simplificado).
Para os que faltam, procura SÓ correspondências exatas de nome (nunca "parecidas"), para não voltar a
haver emblemas trocados: ESPN (listas de equipas das ligas/taças) e depois TheSportsDB.
Os nomes duvidosos ficam no relatório, sem emblema.

Grava icons/clubs/<nome exato>.png + .webp e icons/leagues/<liga>.webp, e regenera icons/clubs/_index.json.
Uso:  python scripts/emblemas_em_falta.py            (descarrega)
      python scripts/emblemas_em_falta.py --dry      (só mostra o que falta, sem rede)
"""
import argparse, csv, io, json, os, re, sys, time, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLUBES = ROOT / "icons" / "clubs"
LIGAS = ROOT / "icons" / "leagues"
ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer"
TSDB = "https://www.thesportsdb.com/api/v1/json/123"
HDR = {"User-Agent": "Mozilla/5.0 (RadarDoGolo emblemas)"}

STOP = set("fc cf sc cd afc ac rc rcd ca sl cp ud sd club clube de da do dos del la le the sad as ss fk sk".split())
AMBIG = set("atletico athletic sporting real union racing olympique dynamo dinamo inter internacional nacional sport deportivo independiente rangers city united town wanderers rovers albion villa olimpico juventude america central universidad estudiantes gimnasia argentino huracan defensa belgrano velez".split())

# ligas e taças ESPN (nome no site -> slug)
LIGAS_ESPN = {
    "Liga Portugal": "por.1", "Liga Portugal 2": "por.2", "Taça de Portugal": "por.taca.portugal",
    "Premier League": "eng.1", "Championship": "eng.2", "League One": "eng.3", "League Two": "eng.4",
    "Taça de Inglaterra": "eng.fa", "Taça da Liga Inglesa": "eng.league_cup",
    "La Liga": "esp.1", "Liga 2 Espanha": "esp.2", "Taça de Espanha": "esp.copa_del_rey",
    "Serie A": "ita.1", "Serie B": "ita.2", "Taça de Itália": "ita.coppa_italia",
    "Bundesliga": "ger.1", "2. Bundesliga": "ger.2", "Taça da Alemanha": "ger.dfb_pokal",
    "Ligue 1": "fra.1", "Ligue 2": "fra.2", "Taça de França": "fra.coupe_de_france",
    "Eredivisie": "ned.1", "Liga Turca": "tur.1", "Liga Belga": "bel.1", "Liga Escocesa": "sco.1",
    "MLS": "usa.1", "Liga Argentina": "arg.1", "Brasileirão": "bra.1", "Liga MX": "mex.1",
    "Liga dos Campeões": "uefa.champions", "Liga Europa": "uefa.europa", "Liga Conferência": "uefa.europa.conf",
}
# o que a ESPN não tem (nome no site -> id TheSportsDB)
LIGAS_TSDB = {"Liga Portugal 2": 4662, "Liga 3": 5216, "Taça da Liga": 4509, "Taça de Portugal": 4510,
              "Taça de Inglaterra": 4482, "Taça da Liga Inglesa": 4570, "Taça de Espanha": 4483}

_sessao = None
def http(url, params=None, timeout=25):
    """Pedido GET; devolve a resposta ou None."""
    global _sessao
    import requests
    if _sessao is None:
        _sessao = requests.Session(); _sessao.headers.update(HDR)
    try:
        r = _sessao.get(url, params=params, timeout=timeout)
        return r if r.status_code == 200 else None
    except Exception:
        return None

def k0(n):
    """Mesma normalização do site (emblemas-seguro.js)."""
    s = unicodedata.normalize("NFD", str(n or ""))
    s = re.sub(r"[\u0300-\u036f]", "", s).lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()

def icon_file_name(n):
    """Mesma função iconFileName() do index.html."""
    s = unicodedata.normalize("NFD", str(n or "").strip())
    s = re.sub(r"[\u0300-\u036f]", "", s).lower()
    s = re.sub(r'[/\\:*?"<>|]', "", s)
    s = re.sub(r"[._-]", " ", s)
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb)\b\.?", " ", s)
    return re.sub(r"\s+", " ", s).strip() + ".png"

def core(n):
    return frozenset(w for w in k0(n).split() if w not in STOP and w != "and")

def ambiguo(n):
    toks = k0(n).split(); c = [w for w in toks if w not in STOP]
    return len(c) == 1 and c[0] in AMBIG and len(toks) > 1

def ler_aliases():
    alias = {}
    for f in ("index.html", "emblemas-fix.js"):
        p = ROOT / f
        if not p.exists(): continue
        txt = p.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r"ICON_ALIASES\s*=\s*\{(.*?)\n\};?", txt, re.S) if f == "index.html" else None
        bloco = m.group(1) if m else (txt if f != "index.html" else "")
        for a, b in re.findall(r'"([^"]+)"\s*:\s*"([^"]+)"', bloco):
            alias[a] = b
    return alias

def nomes_e_logos():
    nomes, logos = set(), {}
    for f in sorted((ROOT / "historico").glob("*.csv")):
        try:
            for r in csv.DictReader(open(f, encoding="utf-8")):
                for c in ("casa", "fora"):
                    if r.get(c): nomes.add(r[c].strip())
        except Exception:
            pass
    def anda(o):
        if isinstance(o, dict):
            for lado in ("casa", "fora"):
                if isinstance(o.get(lado), str) and o.get(lado):
                    nomes.add(o[lado].strip())
                    u = o.get("logo_" + lado)
                    if isinstance(u, str) and u.startswith("http"): logos.setdefault(o[lado].strip(), u)
            for v in o.values(): anda(v)
        elif isinstance(o, list):
            for v in o: anda(v)
    for f in sorted((ROOT / "site" / "data").glob("*.json")):
        if f.name.startswith("news"): continue
        try: anda(json.load(open(f, encoding="utf-8")))
        except Exception: pass
    return {n for n in nomes if n and len(n) > 1}, logos

def ligas_dos_csv():
    out = set()
    for f in sorted((ROOT / "historico").glob("*.csv")):
        try:
            for r in csv.DictReader(open(f, encoding="utf-8")):
                l = (r.get("liga") or "").strip()
                if l and l != l.lower() and l != "Champions League": out.add(l)   # ignora códigos internos (champions, europa…)
        except Exception: pass
    return out

# ---------- imagens ----------
def processa(conteudo, lado, so_webp=False, dest_base=None):
    from PIL import Image
    im = Image.open(io.BytesIO(conteudo)); im.load()
    if min(im.size) < 24: raise ValueError("imagem demasiado pequena")
    im = im.convert("RGBA"); im.thumbnail((lado, lado), Image.LANCZOS)
    if not so_webp: im.save(str(dest_base) + ".png", optimize=True)
    im.save(str(dest_base) + ".webp", "WEBP", quality=82, method=6)

def baixa_img(url):
    r = http(url)
    if not r or not r.content: return None
    t = r.headers.get("content-type", "")
    return r.content if ("image" in t or url.lower().split("?")[0].endswith((".png", ".webp", ".jpg", ".jpeg"))) else None

# ---------- fontes ----------
def indice_espn(slugs):
    """core(nome) -> conjunto de URLs de emblema, a partir das listas de equipas da ESPN."""
    idx, equipas = {}, {}
    for s in slugs:
        r = http(f"{ESPN}/{s}/teams", params={"limit": 1000})
        if not r: continue
        try: js = r.json()
        except Exception: continue
        for sp in js.get("sports", []):
            for lg in sp.get("leagues", []):
                for t in lg.get("teams", []):
                    t = t.get("team", t); logos = t.get("logos") or []
                    url = (logos[0].get("href") if logos else None)
                    if not url: continue
                    if t.get("displayName"): equipas.setdefault(t["displayName"], url)
                    for campo in ("displayName", "shortDisplayName", "name", "location"):
                        c = core(t.get(campo))
                        if c: idx.setdefault(c, set()).add(url)
        time.sleep(0.4)
    return idx, equipas

def tsdb_procura(nome):
    r = http(f"{TSDB}/searchteams.php", params={"t": nome})
    if not r: return None
    try: eq = (r.json() or {}).get("teams") or []
    except Exception: return None
    alvo, urls = core(nome), set()
    for t in eq:
        if t.get("strSport") != "Soccer": continue
        nomes = [t.get("strTeam"), t.get("strTeamShort")] + str(t.get("strAlternate") or "").split(",")
        if any(core(x) == alvo for x in nomes if x):
            u = t.get("strBadge") or t.get("strTeamBadge")
            if u: urls.add(u)
    return next(iter(urls)) if len(urls) == 1 else None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="só lista o que falta")
    ap.add_argument("--max-tsdb", type=int, default=150, help="máximo de pesquisas na TheSportsDB por execução")
    ap.add_argument("--max-espn-extra", type=int, default=600, help="máximo de emblemas extra vindos das listas da ESPN")
    ap.add_argument("--refazer", help="ficheiro com emblemas errados: linhas 'nome do ficheiro | nome a procurar'")
    ap.add_argument("--so-ligas", action="store_true")
    ap.add_argument("--so-clubes", action="store_true")
    a = ap.parse_args()
    CLUBES.mkdir(parents=True, exist_ok=True); LIGAS.mkdir(parents=True, exist_ok=True)
    rel = {"clubes_novos": [], "clubes_sem_correspondencia": [], "clubes_ambiguos": [], "ligas_novas": [], "ligas_sem_emblema": [], "erros": []}

    # ===== emblemas errados: descarrega de novo (só nome exato) ou apaga, para ficarem as iniciais =====
    if a.refazer and not a.dry and Path(a.refazer).exists():
        linhas = [l.strip() for l in Path(a.refazer).read_text(encoding="utf-8").splitlines() if l.strip() and not l.strip().startswith("#")]
        if linhas:
            idx_r, _eq = indice_espn(sorted(set(LIGAS_ESPN.values())))
            for l in linhas:
                fich, _, procura = [x.strip() for x in l.partition("|")]
                if fich.startswith("liga:"):      # emblema de liga errado: apaga, e a parte das ligas descarrega o certo
                    nome_l = fich[5:].strip()
                    for ext in (".png", ".webp"): (LIGAS / (nome_l + ext)).unlink(missing_ok=True)
                    rel.setdefault("refeitos", []).append("liga " + nome_l); continue
                procura = procura or fich
                url = None
                urls = idx_r.get(core(procura))
                if urls and len(urls) == 1 and not ambiguo(procura): url = next(iter(urls))
                if not url:
                    url = tsdb_procura(procura); time.sleep(2.5)
                dados = baixa_img(url) if url else None
                try:
                    if not dados: raise ValueError("sem correspondência exata")
                    processa(dados, 128, dest_base=CLUBES / fich); rel.setdefault("refeitos", []).append(fich)
                except Exception:
                    for ext in (".png", ".webp"):
                        (CLUBES / (fich + ext)).unlink(missing_ok=True)
                    rel.setdefault("apagados_errados", []).append(fich)
            Path(a.refazer).write_text("# Emblemas errados: uma linha por clube, no formato:  nome do ficheiro | nome a procurar\n", encoding="utf-8")

    # ===== clubes =====
    if not a.so_ligas:
        existentes = {f.name for f in CLUBES.glob("*.png")}
        alias = ler_aliases()
        nomes, logos = nomes_e_logos()
        def tem(n):
            k = k0(n)
            if not k: return True
            if (k + ".png") in existentes or icon_file_name(n) in existentes: return True
            return bool(alias.get(k)) and (alias[k] + ".png") in existentes
        faltam = sorted(n for n in nomes if not tem(n))
        # um nome só por ficheiro (variantes do mesmo clube)
        unicos = {}
        for n in faltam: unicos.setdefault(k0(n), n)
        faltam = list(unicos.values())
        print(f"Nomes de equipas: {len(nomes)} · sem emblema: {len(faltam)}")
        if a.dry:
            for n in faltam: print("  -", n)
        else:
            slugs = sorted(set(LIGAS_ESPN.values()))
            idx, equipas = indice_espn(slugs); print(f"ESPN: {len(idx)} nomes indexados · {len(equipas)} equipas")
            n_ts = 0
            for n in faltam:
                if ambiguo(n):
                    rel["clubes_ambiguos"].append(n); continue
                url = logos.get(n)
                if not url:
                    urls = idx.get(core(n))
                    if urls and len(urls) == 1: url = next(iter(urls))
                if not url and n_ts < a.max_tsdb:
                    n_ts += 1; url = tsdb_procura(n); time.sleep(2.5)
                if not url:
                    rel["clubes_sem_correspondencia"].append(n); continue
                dados = baixa_img(url)
                if not dados:
                    rel["erros"].append(f"{n}: não consegui descarregar {url}"); continue
                try:
                    processa(dados, 128, dest_base=CLUBES / k0(n)); rel["clubes_novos"].append(n)
                except Exception as e:
                    rel["erros"].append(f"{n}: imagem inválida ({e})")

        # nomes completos da ESPN que o site pode mostrar (jogos ao vivo / taças) e ainda não têm emblema
        if not a.dry:
            extra = 0
            for nome, url in sorted(equipas.items()):
                if extra >= a.max_espn_extra: break
                if k0(nome) in unicos or tem(nome) or (CLUBES / (k0(nome) + ".png")).exists() or ambiguo(nome): continue
                dados = baixa_img(url)
                if not dados: continue
                try: processa(dados, 128, dest_base=CLUBES / k0(nome)); rel["clubes_novos"].append(nome); extra += 1
                except Exception: pass

    # ===== ligas e competições =====
    if not a.so_clubes and not a.dry:
        nomes_ligas = set(LIGAS_ESPN) | set(LIGAS_TSDB) | ligas_dos_csv()
        for nome in sorted(nomes_ligas):
            chave = k0(nome).replace(" ", "_")
            if not chave or (LIGAS / (chave + ".webp")).exists() or (LIGAS / (chave + ".png")).exists(): continue
            url = None
            slug = LIGAS_ESPN.get(nome)
            if slug:
                r = http(f"{ESPN}/{slug}/scoreboard")
                try:
                    lgs = (r.json().get("leagues") or [{}])[0].get("logos") or [] if r else []
                    pref = [x for x in lgs if "dark" not in " ".join(x.get("rel", [])) and "scoreboard" not in " ".join(x.get("rel", []))] or lgs
                    url = pref[0]["href"] if pref else None
                except Exception: url = None
            if not url and nome in LIGAS_TSDB:
                r = http(f"{TSDB}/lookupleague.php", params={"id": LIGAS_TSDB[nome]}); time.sleep(2.5)
                try: url = ((r.json().get("leagues") or [{}])[0].get("strBadge") or (r.json().get("leagues") or [{}])[0].get("strLogo")) if r else None
                except Exception: url = None
            if not url: rel["ligas_sem_emblema"].append(nome); continue
            dados = baixa_img(url)
            try:
                processa(dados, 192, so_webp=True, dest_base=LIGAS / chave); rel["ligas_novas"].append(nome)
            except Exception as e:
                rel["erros"].append(f"liga {nome}: {e}")

    # ===== índice =====
    if not a.dry and (rel["clubes_novos"] or rel.get("refeitos") or rel.get("apagados_errados") or a.so_ligas is False):
        sys.path.insert(0, str(ROOT / "scripts"))
        import regenerar_index; regenerar_index.main()

    if not a.dry:
        fs = sorted(f.name for f in LIGAS.iterdir() if f.suffix in (".png", ".webp"))
        (LIGAS / "_index.json").write_text(json.dumps(fs, ensure_ascii=False), encoding="utf-8")

    # ===== relatório =====
    L = ["## Emblemas: resultado", ""]
    L.append(f"- Clubes novos: **{len(rel['clubes_novos'])}** · Ligas/competições novas: **{len(rel['ligas_novas'])}**")
    L.append(f"- Clubes sem correspondência exata (ficam com iniciais): {len(rel['clubes_sem_correspondencia'])}")
    L.append(f"- Nomes ambíguos ignorados de propósito: {len(rel['clubes_ambiguos'])}")
    for t, k in (("Emblemas errados refeitos", "refeitos"), ("Emblemas errados apagados (ficam iniciais)", "apagados_errados"), ("Clubes novos", "clubes_novos"), ("Ligas novas", "ligas_novas"), ("Ligas sem emblema", "ligas_sem_emblema"),
                 ("Sem correspondência", "clubes_sem_correspondencia"), ("Ambíguos", "clubes_ambiguos"), ("Erros", "erros")):
        if rel[k]: L += ["", f"### {t}"] + [f"- {x}" for x in rel[k][:200]]
    txt = "\n".join(L); print(txt)
    p = os.environ.get("GITHUB_STEP_SUMMARY")
    if p:
        with open(p, "a", encoding="utf-8") as f: f.write(txt + "\n")
    return 0

if __name__ == "__main__":
    sys.exit(main())
