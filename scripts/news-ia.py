#!/usr/bin/env python3
# ============================================
# news-ia.py - Escreve as notícias em português de Portugal com a IA Gemini (grátis)
#
# Corre ENTRE "process-news.py" e "validate-news.py" no workflow news-pipeline.
#   1) Notícias novas de site/data/news_processed.json
#   2) Atrasadas: notícias do arquivo (news_archive.json) ainda sem texto PT-PT
# Para cada uma: vai buscar o texto da fonte, pede à IA um artigo ORIGINAL em PT-PT
# (250 a 400 palavras) e só aceita se passar nas verificações (palavras, língua, brasileirismos).
# Sem chave GEMINI_API_KEY, ou se a IA falhar, não estraga nada: sai e o resto segue como antes.
# A chave só é lida do ambiente (GitHub Secrets) e nunca é escrita em ficheiros ou logs.
# ============================================
import os, sys, re, json, time, logging
from datetime import datetime, timezone
from html.parser import HTMLParser
import requests

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
log = logging.getLogger("news-ia")

PROCESSED = os.getenv("NEWS_PROCESSED", "site/data/news_processed.json")
ARCHIVE = os.getenv("NEWS_ARCHIVE", "site/data/news_archive.json")
MAX_PER_RUN = int(os.getenv("NEWS_IA_MAX", "30"))
PAUSA = float(os.getenv("NEWS_IA_PAUSA", "6"))          # segundos entre pedidos (respeita os limites grátis)
ORCAMENTO_S = int(os.getenv("NEWS_IA_SEGUNDOS", "600"))  # máximo 10 minutos por execução
MIN_PAL, MAX_PAL = 250, 400
MIN_FONTE = 700                                          # texto mínimo da fonte para escrever artigo completo
PREFERIDOS = ["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"]
API = "https://generativelanguage.googleapis.com/v1beta"

BRASILEIRISMOS = re.compile(r"\b(gol|gols|time|times|temporada|temporadas|rodada|rodadas|elenco|técnico|técnicos|atacante|atacantes|meia|meias|zagueiro|zagueiros|goleiro|goleiros|torcida|torcedor|torcedores|rebaixamento|rebaixado|brasileirão|cartola|ingresso|ingressos|gramado|camisa|placar|equipe|equipes|você|vocês|jogador de linha)\b", re.I)
ESPANHOL = re.compile(r"\b(el|los|las|una|unos|unas|y|pero|también|porque|según|esta|este|fue|han|sus|del|al|más|su|con el|para el)\b", re.I)
INGLES = re.compile(r"\b(the|and|with|will|has|have|his|her|their|after|against|which|said|says)\b", re.I)
PT_OK = re.compile(r"\b(de|o|a|os|as|que|não|um|uma|do|da|para|com|em|na|no|foi|é|se)\b", re.I)

SYSTEM = """És jornalista desportivo e escreves EXCLUSIVAMENTE em português de Portugal (PT-PT), nunca brasileiro.
Vais receber o título e o texto de uma notícia de futebol (em qualquer língua). Escreve uma notícia ORIGINAL, com as tuas palavras, baseada só nesses factos.
REGRAS:
- Não inventes NADA: factos, números, datas, declarações, resultados ou transferências que não estejam no texto. Não copies frases do original.
- Rumores são rumores ("segundo o jornal X", "terá"); não os apresentes como factos.
- Citações só se estiverem no texto, e atribuídas a quem as disse.
- Vocabulário PT-PT: golo, equipa, época, jornada, plantel, treinador, avançado, médio, defesa, guarda-redes, bancada, bilhete, classificação, descida de divisão, taça, relvado, adeptos, balneário, fato de treino.
- Proibido: gol, time, temporada, rodada, elenco, técnico, atacante, meia, zagueiro, goleiro, torcida, rebaixamento, placar, equipe.
- Tom jornalístico, claro e sóbrio. Sem markdown, sem emojis, sem listas.
Responde APENAS com JSON válido: {"title": "...", "subtitle": "...", "summary": "...", "content": "..."}
- title: máximo 100 caracteres, informativo, em PT-PT.
- subtitle: 1 frase.
- summary: 2 a 3 frases.
- content: o artigo, entre %d e %d palavras, em 3 a 5 parágrafos separados por uma linha em branco. Começa pelo mais importante. Termina sem inventar conclusões."""
SYSTEM_CURTO = """És jornalista desportivo e escreves EXCLUSIVAMENTE em português de Portugal (PT-PT).
Vais receber o título e um breve excerto de uma notícia de futebol (em qualquer língua). Traduz e resume SEM inventar nada.
Vocabulário PT-PT (golo, equipa, época, jornada, plantel, treinador, avançado, médio, guarda-redes, adeptos). Sem markdown nem emojis.
Responde APENAS com JSON válido: {"title": "...", "subtitle": "...", "summary": "..."}
- title: máximo 100 caracteres. subtitle: 1 frase. summary: 2 a 3 frases só com o que está no excerto."""


# ---------- extração de texto da página ----------
class _P(HTMLParser):
    def __init__(self):
        super().__init__(); self.in_art = 0; self.in_p = 0; self.skip = 0; self.cur = []; self.all = []; self.art = []
    def handle_starttag(self, t, a):
        if t in ("script", "style", "noscript", "nav", "footer", "aside", "form", "figure", "header"): self.skip += 1
        elif t == "article": self.in_art += 1
        elif t == "p": self.in_p += 1; self.cur = []
    def handle_endtag(self, t):
        if t in ("script", "style", "noscript", "nav", "footer", "aside", "form", "figure", "header"): self.skip = max(0, self.skip - 1)
        elif t == "article": self.in_art = max(0, self.in_art - 1)
        elif t == "p" and self.in_p:
            self.in_p -= 1
            s = re.sub(r"\s+", " ", "".join(self.cur)).strip()
            if len(s) >= 60 and not self.skip:
                self.all.append(s)
                if self.in_art: self.art.append(s)
    def handle_data(self, d):
        if self.in_p and not self.skip: self.cur.append(d)

def texto_fonte(url, timeout=12):
    try:
        r = requests.get(url, timeout=timeout, headers={"User-Agent": "Mozilla/5.0 (compatible; RadarDoGolo/1.0)", "Accept-Language": "pt,en;q=0.8,es;q=0.6"})
        if r.status_code != 200 or "html" not in r.headers.get("content-type", ""): return ""
        p = _P(); p.feed(r.text)
        paras = p.art if sum(len(x) for x in p.art) >= 500 else p.all
        out, seen = [], set()
        for s in paras:
            if s in seen: continue
            seen.add(s); out.append(s)
        return "\n".join(out)[:7000]
    except Exception as e:
        log.warning("  sem texto da fonte (%s)", type(e).__name__)
        return ""


# ---------- Gemini ----------
class SemChave(Exception): pass

def escolher_modelo(chave):
    forc = os.getenv("GEMINI_MODEL", "").strip()
    try:
        r = requests.get(API + "/models", params={"key": chave, "pageSize": 200}, timeout=20)
        if r.status_code in (400, 401, 403): raise SemChave(f"HTTP {r.status_code}")
        nomes = [m["name"].split("/")[-1] for m in r.json().get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]
    except SemChave: raise
    except Exception as e:
        log.warning("Não consegui listar modelos (%s); uso a lista por defeito", type(e).__name__); nomes = []
    cand = ([forc] if forc else []) + [m for m in PREFERIDOS if (not nomes or m in nomes)]
    cand += [n for n in nomes if re.fullmatch(r"gemini-[\d.]+-flash(-lite)?", n) and n not in cand]
    return cand

def chamar(chave, modelo, system, user):
    corpo = {"systemInstruction": {"parts": [{"text": system}]}, "contents": [{"role": "user", "parts": [{"text": user}]}],
             "generationConfig": {"temperature": 0.3, "maxOutputTokens": 2500, "responseMimeType": "application/json"}}
    for tent in range(3):
        r = requests.post(f"{API}/models/{modelo}:generateContent", params={"key": chave}, json=corpo, timeout=60)
        if r.status_code == 200:
            try:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(re.sub(r"^```(?:json)?|```$", "", txt.strip(), flags=re.M).strip())
            except Exception:
                return None
        if r.status_code in (429, 500, 503):
            time.sleep(15 * (tent + 1)); continue
        if r.status_code in (400, 401, 403): raise SemChave(f"HTTP {r.status_code}")
        if r.status_code == 404: raise FileNotFoundError(modelo)
        return None
    raise RuntimeError("limite/instabilidade")


def chamar_openrouter(system, user):
    # Plano B (opcional): só é usado se o Gemini falhar por limite e existir OPENROUTER_API_KEY nos Secrets
    k = os.getenv("OPENROUTER_API_KEY", "").strip(); m = os.getenv("OPENROUTER_MODEL", "").strip()
    if not k or not m: return None
    try:
        r = requests.post("https://openrouter.ai/api/v1/chat/completions", headers={"Authorization": "Bearer " + k}, timeout=90,
                          json={"model": m, "temperature": 0.3, "max_tokens": 2500, "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]})
        if r.status_code != 200: return None
        txt = r.json()["choices"][0]["message"]["content"]
        txt = re.sub(r"^```(?:json)?|```$", "", txt.strip(), flags=re.M).strip()
        return json.loads(txt[txt.find("{"):txt.rfind("}") + 1])
    except Exception:
        return None


# ---------- validação ----------
def palavras(t): return len(re.findall(r"\w+", t or "", re.UNICODE))

def lingua_ok(t):
    w = max(1, palavras(t))
    return (len(ESPANHOL.findall(t)) / w < 0.04 and len(INGLES.findall(t)) / w < 0.04 and len(PT_OK.findall(t)) / w > 0.18)

def validar(d, longo):
    if not isinstance(d, dict): return "sem JSON"
    for k in (["title", "subtitle", "summary"] + (["content"] if longo else [])):
        if not str(d.get(k, "")).strip(): return "falta " + k
    tudo = " ".join(str(d.get(k, "")) for k in ("title", "subtitle", "summary", "content"))
    if BRASILEIRISMOS.search(tudo): return "brasileirismo: " + BRASILEIRISMOS.search(tudo).group(0)
    if not lingua_ok(tudo): return "língua não é PT-PT"
    if len(d["title"]) > 120: return "título longo"
    if longo and not (MIN_PAL <= palavras(d["content"]) <= MAX_PAL): return f"{palavras(d['content'])} palavras"
    return ""

def escrever(chave, modelos, n):
    fonte = texto_fonte(n.get("url", "")) if n.get("url") else ""
    base = (n.get("summary") or "") + "\n" + (n.get("subtitle") or "")
    texto = fonte if len(fonte) >= MIN_FONTE else (fonte + "\n" + base).strip()
    longo = len(fonte) >= MIN_FONTE
    pedido = f"TÍTULO: {n.get('title','')}\nFONTE: {n.get('source','')}\nTEXTO:\n{texto[:7000]}"
    sistema = (SYSTEM % (MIN_PAL, MAX_PAL)) if longo else SYSTEM_CURTO
    ultimo = ""
    for tent in range(2):
        extra = "" if tent == 0 else f"\n\nATENÇÃO: a tentativa anterior falhou ({ultimo}). Corrige: {MIN_PAL}-{MAX_PAL} palavras no content, só PT-PT."
        for m in list(modelos):
            try:
                d = chamar(chave, m, sistema, pedido + extra)
            except FileNotFoundError:
                modelos.remove(m); continue
            except RuntimeError:                      # Gemini sem quota/instável -> tenta o OpenRouter, se existir
                d = chamar_openrouter(sistema, pedido + extra)
                m = "openrouter" if d else m
                if not d: raise
            erro = validar(d, longo)
            if not erro: return d, longo, m
            ultimo = erro; break
        else:
            return None, longo, ""
    log.info("  rejeitada: %s", ultimo)
    return None, longo, ""


def aplicar(n, d, longo, modelo):
    n["title"] = d["title"].strip(); n["subtitle"] = d["subtitle"].strip(); n["summary"] = d["summary"].strip()
    if longo: n["content"] = re.sub(r"\n{3,}", "\n\n", d["content"].strip())
    n["processed_by"] = "gemini"; n["ia_modelo"] = modelo; n["processed_at"] = datetime.now(timezone.utc).isoformat()

def precisa(n):
    return n.get("processed_by") != "gemini"

def carregar(f):
    try:
        with open(f, encoding="utf-8") as fh: return json.load(fh)
    except Exception: return None

def guardar(f, d):
    tmp = f + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh: json.dump(d, fh, ensure_ascii=False, indent=2)
    os.replace(tmp, f)

def main():
    chave = os.getenv("GEMINI_API_KEY", "").strip()
    if not chave:
        log.warning("GEMINI_API_KEY não definida: sem IA nesta execução (nada é alterado)."); return 0
    proc, arq = carregar(PROCESSED), carregar(ARCHIVE)
    if not proc or "news" not in proc: log.warning("news_processed.json em falta"); return 0
    try:
        modelos = escolher_modelo(chave)
    except SemChave as e:
        log.error("A chave Gemini foi recusada (%s). Verifica o Secret GEMINI_API_KEY.", e); return 0
    if not modelos: log.error("Sem modelos Gemini disponíveis."); return 0
    log.info("Modelos a usar (por ordem): %s", ", ".join(modelos[:3]))

    por_data = lambda L: sorted(L, key=lambda x: x.get("published_at", ""), reverse=True)
    fila = [(n, proc) for n in por_data(proc["news"]) if precisa(n)]
    arq_news = (arq or {}).get("news", []) if isinstance(arq, dict) else []
    vistos = {n.get("canonical_url") or n.get("url") for n, _ in fila}
    fila += [(n, arq) for n in por_data(arq_news) if precisa(n) and (n.get("canonical_url") or n.get("url")) not in vistos]
    log.info("Por escrever: %d (limite %d por execução)", len(fila), MAX_PER_RUN)

    feitas = falhas = seguidas = 0; t0 = time.time(); mexidos = set()
    for n, origem in fila:
        if feitas + falhas >= MAX_PER_RUN or time.time() - t0 > ORCAMENTO_S or seguidas >= 4: break
        log.info("• %s", (n.get("title") or "")[:80])
        try:
            d, longo, m = escrever(chave, modelos, n)
        except SemChave as e:
            log.error("Chave recusada (%s). A parar.", e); break
        except Exception as e:
            log.warning("  falhou (%s)", type(e).__name__); d = None
        if d:
            aplicar(n, d, longo, m); feitas += 1; seguidas = 0; mexidos.add(id(origem))
            log.info("  ✓ %s (%s)", "artigo completo" if longo else "título+resumo", m)
        else:
            falhas += 1; seguidas += 1
        time.sleep(PAUSA)
    if feitas:
        if proc is not None: guardar(PROCESSED, proc)
        if arq is not None and id(arq) in mexidos: guardar(ARCHIVE, arq)
    log.info("Resultado: %d escritas, %d falhadas, %d ainda por escrever.", feitas, falhas, max(0, len(fila) - feitas - falhas))
    return 0

if __name__ == "__main__":
    sys.exit(main())
