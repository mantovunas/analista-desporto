#!/usr/bin/env python3
# ============================================
# fetch-news.py - Recolha de notícias de múltiplas fontes + scraping artigo completo
# ============================================

import os
import sys
import json
import feedparser
import requests
import time
import hashlib
import logging
import re
import pickle
from datetime import datetime, timedelta
from urllib.parse import urljoin, urlparse, parse_qs, urlencode
import trafilatura

# Configuração logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============================================
# CACHE DE SCRAPING (evita re-scraping URLs iguais)
# ============================================
CACHE_DIR = "cache"
CACHE_FILE = os.path.join(CACHE_DIR, "scrape_cache.pkl")
CACHE_TTL_DAYS = 7  # Cache válido por 7 dias

def load_scrape_cache() -> dict:
    """Carrega cache de scraping do disco"""
    if os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, "rb") as f:
                cache = pickle.load(f)
            # Remove entradas expiradas
            now = time.time()
            valid_cache = {}
            for url, (content, timestamp) in cache.items():
                if now - timestamp < CACHE_TTL_DAYS * 86400:
                    valid_cache[url] = (content, timestamp)
            logger.info(f"📦 Cache de scraping carregado: {len(valid_cache)} entradas válidas")
            return valid_cache
        except Exception as e:
            logger.warning(f"⚠️ Erro a ler cache: {e}")
    return {}

def save_scrape_cache(cache: dict):
    """Guarda cache de scraping no disco"""
    os.makedirs(CACHE_DIR, exist_ok=True)
    try:
        with open(CACHE_FILE, "wb") as f:
            pickle.dump(cache, f)
    except Exception as e:
        logger.warning(f"⚠️ Erro a guardar cache: {e}")

# Cache global (carregado uma vez)
SCRAPE_CACHE = load_scrape_cache()

# ============================================
# FONTES DE NOTÍCIAS (RSS/API) - COM FIXES PARA SITES PROBLEMÁTICOS
# ============================================
NEWS_SOURCES = {
    # Portugal - RSS corrigidos
    "record": {
        "name": "Record",
        "url": "https://www.record.pt/rss.xml",
        "type": "rss",
        "leagues": ["Liga Portugal", "Taça de Portugal", "Taça da Liga", "Champions League"],
        "country": "PT",
        "fix_xml": True  # XML malformado
    },
    "ojogo": {
        "name": "O Jogo",
        "url": "https://www.ojogo.pt/rss.xml",
        "type": "rss",
        "leagues": ["Liga Portugal", "Taça de Portugal", "Champions League"],
        "country": "PT",
        "fix_xml": True  # XML malformado
    },
    "abola": {
        "name": "A Bola",
        "url": "https://www.abola.pt/rss",
        "type": "rss",
        "leagues": ["Liga Portugal", "Champions League", "Europa League"],
        "country": "PT",
        "fix_xml": True  # XML malformado
    },

    # Inglaterra
    "bbc_sport": {
        "name": "BBC Sport",
        "url": "https://feeds.bbci.co.uk/sport/football/rss.xml",
        "type": "rss",
        "leagues": ["Premier League", "Championship", "FA Cup", "League Cup"],
        "country": "GB"
    },
    "guardian": {
        "name": "The Guardian Football",
        "url": "https://www.theguardian.com/football/rss",
        "type": "rss",
        "leagues": ["Premier League", "Champions League", "Europa League"],
        "country": "GB"
    },
    "skysports": {
        "name": "Sky Sports",
        "url": "https://www.skysports.com/rss/12040",
        "type": "rss",
        "leagues": ["Premier League", "Championship", "Champions League"],
        "country": "GB"
    },

    # Espanha
    "marca": {
        "name": "Marca",
        "url": "https://www.marca.com/rss/futbol.xml",
        "type": "rss",
        "leagues": ["La Liga", "Champions League", "Copa del Rey"],
        "country": "ES"
    },
    "mundodeportivo": {
        "name": "Mundo Deportivo",
        "url": "https://www.mundodeportivo.com/rss/portada.xml",
        "type": "rss",
        "leagues": ["La Liga", "Champions League"],
        "country": "ES"
    },
    "as": {
        "name": "AS",
        "url": "https://rss.as.com/rss/tags/rss_futbol.xml",
        "type": "rss",
        "leagues": ["La Liga", "Champions League"],
        "country": "ES"
    },

    # Itália
    "gazzetta": {
        "name": "Gazzetta dello Sport",
        "url": "https://www.gazzetta.it/rss/home.xml",
        "type": "rss",
        "leagues": ["Serie A", "Champions League", "Coppa Italia"],
        "country": "IT"
    },

    # Alemanha
    "kicker": {
        "name": "Kicker",
        "url": "https://www.kicker.de/news/fussball/rss.xml",
        "type": "rss",
        "leagues": ["Bundesliga", "DFB Pokal", "Champions League"],
        "country": "DE"
    },

    # França
    "lequipe": {
        "name": "L'Équipe",
        "url": "https://www.lequipe.fr/rss.xml",
        "type": "rss",
        "leagues": ["Ligue 1", "Champions League", "Coupe de France"],
        "country": "FR"
    },

    # Brasil - RSS + jina.ai fallback
    "espn_br": {
        "name": "ESPN Brasil",
        "url": "https://www.espn.com.br/espn/rss",
        "type": "rss",
        "leagues": ["Brasileirão", "Libertadores", "Copa do Brasil"],
        "country": "BR",
        "use_jina": True  # Bloqueia scraping, usa jina.ai
    },
    "ge_globo": {
        "name": "ge.globo",
        "url": "https://ge.globo.com/rss.xml",
        "type": "rss",
        "leagues": ["Brasileirão", "Libertadores", "Copa do Brasil"],
        "country": "BR",
        "fix_xml": True,
        "use_jina": True
    },

    # Internacionais
    "uefa": {
        "name": "UEFA",
        "url": "https://www.uefa.com/rss.xml",
        "type": "rss",
        "leagues": ["Champions League", "Europa League", "Conference League", "Nations League"],
        "country": "INT"
    },
}

# ============================================
# PALAVRAS-CHAVE DE FUTEBOL (para filtrar)
# ============================================
FOOTBALL_KEYWORDS = [
    # Geral
    "futebol", "football", "soccer", "gol", "golo", "goal",
    "jogo", "match", "partida", "partido",
    "campeonato", "liga", "league", "championship",
    "taça", "cup", "copa", "taça de portugal", "taça da liga",
    "champions league", "liga dos campeões", "uefa champions league",
    "europa league", "liga europa", "conference league",
    "mundial", "world cup", "euro", "eurocopa", "europeu",
    "seleção", "seleções", "national team",

    # Portugal
    "liga portugal", "primeira liga", "liga portugal betclic",
    "taça de portugal", "taça da liga", "supertaça",
    "benfica", "porto", "sporting", "braga", "guimarães",
    "boavista", "famalicão", "arouca", "estrela", "estoril",
    "farense", "gil vicente", "casa pia", "vizela", "chaves",
    "rio ave", "portimonense", "avs", "nacional", "santa clara",

    # Inglaterra
    "premier league", "championship", "fa cup", "league cup",
    "manchester city", "manchester united", "liverpool", "arsenal",
    "chelsea", "tottenham", "newcastle", "aston villa",
    "west ham", "brighton", "fulham", "crystal palace",
    "wolves", "everton", "nottingham forest", "bournemouth",
    "luton", "sheffield united", "burnley",

    # Espanha
    "la liga", "laliga", "real madrid", "barcelona", "atlético",
    "valencia", "sevilla", "villarreal", "real sociedad",
    "betis", "athletic bilbao", "athletic", "osasuna",
    "girona", "mallorca", "las palmas", "celta",

    # Itália
    "serie a", "inter", "milan", "juventus", "napoli", "roma",
    "lazio", "atalanta", "fiorentina", "bologna", "torino",
    "monza", "sassuolo", "empoli", "udinese", "verona",
    "cagliari", "genoa", "salernitana",

    # Alemanha
    "bundesliga", "bayern", "dortmund", "leipzig", "leverkusen",
    "stuttgart", "freiburg", "wolfsburg", "mainz", "hoffenheim",
    "union berlin", "köln", "gladbach", "augsburg", "bochum",

    # França
    "ligue 1", "psg", "paris saint germain", "marseille", "lyon",
    "monaco", "lille", "rennes", "lens", "nice", "reims",
    "montpellier", "toulouse", "nantes", "brest", "strasbourg",

    # Competições
    "champions league", "uefa champions league",
    "europa league", "uefa europa league",
    "conference league", "uefa conference league",
    "nations league", "liga das nações",
    "world cup", "mundial", "euro", "eurocopa",

    # Transferências
    "transferência", "transfer", "mercado", "mercado de transferências",
    "contratação", "contratado", "empréstimo", "emprestimo",
    "fim de contrato", "livre", "livre transferência",

    # Jogadores/treinadores
    "ronaldo", "messi", "mbappé", "haaland", "vinícius",
    "benzema", "modric", "kroos", "de bruyne", "salah",
    "guardiola", "ancelotti", "klopp", "arteta", "xavi",
    "alonso", "simeone", "mourinho", "tuchel", "nagelsmann",

    # Feminino
    "futebol feminino", "women football", "women's football",
    "liga feminina", "champions league feminina"
]


def normalize_text(text):
    """Normaliza texto para comparação"""
    import unicodedata
    text = text.lower()
    replacements = {
        "ã": "a", "á": "a", "à": "a", "â": "a",
        "é": "e", "ê": "e",
        "í": "i",
        "ó": "o", "ô": "o", "õ": "o",
        "ú": "u",
        "ç": "c",
        "ñ": "n",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    return text


def is_football_news(title, summary=""):
    """Verifica se notícia é sobre futebol - usa regex com word boundaries para precisão"""
    text = normalize_text(f"{title} {summary}")
    for keyword in FOOTBALL_KEYWORDS:
        # Usa word boundaries para evitar falsos positivos (ex: "gol" em "golpe")
        pattern = r'(?<!\w)' + re.escape(keyword) + r'(?!\w)'
        if re.search(pattern, text, re.IGNORECASE):
            return True
    return False


def canonicalize_url(url: str) -> str:
    """Normaliza URL para deduplicação (remove utm_, fbclid, etc.)"""
    try:
        parsed = urlparse(url)
        # Remove query params de tracking
        tracking_params = {
            'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
            'fbclid', 'gclid', 'msclkid', 'ref', 'source', 'cmpid', 'share',
            'amp', '__twitter_impression', 's', 'ns_mchannel', 'ns_source',
            'ns_campaign', 'ns_linkname', 'ns_fee', 'mc_cid', 'mc_eid'
        }
        query_params = parse_qs(parsed.query, keep_blank_values=True)
        filtered = {k: v for k, v in query_params.items() if k.lower() not in tracking_params}
        new_query = urlencode(filtered, doseq=True)
        # Reconstrói URL sem fragment
        clean = parsed._replace(query=new_query, fragment="")
        return clean.geturl()
    except Exception:
        return url


def clean_jina_content(text: str) -> str:
    """Limpa o output do jina.ai: remove navegação, markdown, metadados, mantém só o artigo"""
    if not text:
        return ""

    lines = text.split('\n')
    content_lines = []

    # Padrões para remover (navegação, UI, metadados, menus, rodapés)
    skip_patterns = [
        # Metadados jina.ai
        r'^URL Source:',
        r'^Published Time:',
        r'^Markdown Content:',
        r'^Final URL:',
        r'^Source:',
        r'^Title:',
        r'^Author:',
        r'^Date:',
        r'^Category:',
        r'^Tags:',
        r'^Image:',
        r'^Site:',
        r'^Language:',
        r'^Ir para o conteúdo principal',
        r'^Ir para o Menu Principal',
        r'^Skip to main content',
        r'^Skip to navigation',

        # Navegação/UI genérica
        r'^Ir para o conteúdo',
        r'^Ir para o Menu',
        r'^Skip to content',
        r'^Skip to main',
        r'^Menu',
        r'^Navegação',
        r'^Navigation',
        r'^Header',
        r'^Footer',
        r'^Sidebar',
        r'^Cookie',
        r'^Privacidade',
        r'^Privacy',
        r'^Termos',
        r'^Terms',
        r'^Acessibilidade',
        r'^Accessibility',

        # Menus de ligas/campeonatos
        r'^Campeonatos',
        r'^Competições',
        r'^Leagues',
        r'^Competitions',
        r'^Ver Tudo',
        r'^View All',
        r'^Ver mais',
        r'^See more',

        # UI ESPN/globoesporte - textos específicos de navegação
        r'^Bem[- ]?vindo',
        r'^Welcome',
        r'^Seguindo',
        r'^Following',
        r'^Para gerenciar',
        r'^To manage',
        r'^Edição Brasil',
        r'^Brazil Edition',
        r'^Aceder edições',
        r'^Access editions',
        r'^Entrar',
        r'^Login',
        r'^Criar conta',
        r'^Sign up',
        r'^Registar',
        r'^Register',
        r'^Você está na Edição',
        r'^You are in the',
        r'^Para acessar edições',
        r'^To access editions',
        r'^Gerenciar o que você segue',
        r'^Manage what you follow',
        r'^Faça login ou crie uma conta',
        r'^Log in or create an account',
        r'^Edição Brasil',
        r'^Brazil Edition',

        # Imagens/figuras
        r'^!Image',
        r'^!\[Image',
        r'^Image \d+',
        r'^Figure',
        r'^Figura',

        # Markdown links/bullets
        r'^\[.*\]\(https?://',
        r'^\s*\*\s+\[',
        r'^\s*[\*\-\+]\s+\[',
        r'^\s*[\*\-\+]\s*$',

        # Listas de campeonatos (linhas curtas repetidas)
        r'^(Copa do Mundo|Brasileiro|Série [AB]|Libertadores|Sul-Americana|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|NBA|NFL|NHL|MLB)\s*\d*$',

        # Datas isoladas
        r'^\d{1,2} (Jan|Fev|Mar|Abr|Mai|Jun|Jul|Ago|Set|Out|Nov|Dez|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$',
        r'^\d{4}-\d{2}-\d{2}$',
    ]

    article_started = False
    content_lines = []
    consecutive_short = 0

    for line in lines:
        line_stripped = line.strip()

        # Skip linhas de metadados/navegação/UI
        should_skip = False
        for pattern in skip_patterns:
            if re.match(pattern, line_stripped, re.IGNORECASE):
                should_skip = True
                break

        if should_skip:
            continue

        # Detecta início do artigo:
        # - linha longa (>120 chars) com estrutura de frase (tem verbo, pontuação)
        # - não é lista de navegação
        if not article_started:
            # Heurística: artigo real tem frases completas, não apenas substantivos
            has_sentence_structure = bool(re.search(r'[.!?]', line_stripped))
            has_verbs = bool(re.search(r'\b(é|foi|será|está|disse|confirmou|anunciou|revelou|afirmou|declarou|segundo|conforme|de acordo|informou|noticiou|avancou|avança|confirmou|negou|criticou|elogiou|analisou|comentou)\b', line_stripped, re.IGNORECASE))
            is_long_enough = len(line_stripped) > 120
            not_markup = not line_stripped.startswith(('[', '!', '*', '-', '+', '#', '>'))
            not_list = not bool(re.match(r'^(\s*[\*\-\+]\s*)?\w+\s*$', line_stripped))

            if is_long_enough and has_sentence_structure and not_markup and not_list:
                article_started = True
            else:
                continue

        if article_started:
            # Remove markdown residual
            line_clean = re.sub(r'\[([^\]]+)\]\(https?://[^\)]+\)', r'\1', line)
            line_clean = re.sub(r'\*\*([^\*]+)\*\*', r'\1', line_clean)
            line_clean = re.sub(r'\*([^\*]+)\*', r'\1', line_clean)
            line_clean = re.sub(r'`([^`]+)`', r'\1', line_clean)
            line_clean = re.sub(r'^[\*\-\+]\s+', '', line_clean)
            line_clean = re.sub(r'^#{1,6}\s+', '', line_clean)
            line_clean = line_clean.strip()

            # Skip se ficou muito curto após limpeza
            if len(line_clean) < 40:
                consecutive_short += 1
                if consecutive_short > 3:
                    break
                continue

            consecutive_short = 0
            content_lines.append(line_clean)

    # Junta parágrafos
    result = '\n\n'.join(content_lines)

    # Remove linhas duplicadas consecutivas
    result = re.sub(r'\n\s*\n\s*\n+', '\n\n', result)

    # Remove espaços excessivos
    result = re.sub(r' {2,}', ' ', result)

    # Se resultado ainda tem navegação, tenta extrair só parágrafos longos
    if result.count('Image') > 5 or result.count('Campeonato') > 3:
        paragraphs = result.split('\n\n')
        long_paragraphs = [p for p in paragraphs if len(p) > 200]
        if long_paragraphs:
            result = '\n\n'.join(long_paragraphs)

    return result.strip()


def fetch_via_jina(url: str, timeout: int = 20) -> dict:
    """Usa jina.ai para extrair texto limpo (gratuito, sem chave, funciona em sites bloqueados)"""
    try:
        parsed = urlparse(url)
        url_no_proto = f"{parsed.netloc}{parsed.path}"
        if parsed.query:
            url_no_proto += f"?{parsed.query}"
        jina_url = f"https://r.jina.ai/http://{url_no_proto}"

        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Accept": "text/plain",
        }
        response = requests.get(jina_url, headers=headers, timeout=timeout)

        if not response.ok or len(response.text.strip()) < 200 or is_blocked_content(response.text):
            jina_url = f"https://r.jina.ai/https://{url_no_proto}"
            response = requests.get(jina_url, headers=headers, timeout=timeout)

        if response.ok and len(response.text.strip()) > 200:
            text = response.text.strip()
            if is_blocked_content(text):
                logger.warning(f"⚠️ jina.ai devolveu conteúdo bloqueado para {url}")
                return {"full_text": "", "error": "jina_blocked"}

            # Limpa o conteúdo do jina.ai
            cleaned = clean_jina_content(text)

            # Se limpeza falhou (muito curto), usa texto bruto se não for bloqueado
            if len(cleaned) < 300:
                logger.warning(f"⚠️ Limpeza jina.ai resultou em {len(cleaned)} chars para {url}, a usar texto bruto")
                if not is_blocked_content(text) and len(text) > 500:
                    # Usa texto bruto mas remove linhas óbvias de navegação
                    raw_lines = text.split('\n')
                    filtered = [l for l in raw_lines if not any(skip in l.lower() for skip in ['image', 'campeonato', 'ver tudo', 'bem-vindo', 'você está na', 'para acessar', 'seguir', 'login', 'criar conta'])]
                    raw_cleaned = '\n'.join(filtered)
                    if len(raw_cleaned) > 500:
                        cleaned = raw_cleaned

            if len(cleaned) > 300:
                lines = cleaned.split('\n')
                title = lines[0] if lines else ""
                content = '\n\n'.join(lines[1:]) if len(lines) > 1 else cleaned

                logger.info(f"✅ jina.ai extraiu e limpou {len(content)} chars de {url}")
                return {
                    "full_text": content,
                    "title": title,
                    "author": "",
                    "date": "",
                    "description": "",
                    "categories": [],
                    "tags": [],
                    "image_url": "",
                    "sitename": "jina.ai",
                    "language": "pt",
                }
    except Exception as e:
        logger.warning(f"⚠️ jina.ai falhou para {url}: {e}")
    return {"full_text": "", "error": "jina_failed"}


def fetch_full_article(url: str, timeout: int = 30, use_jina: bool = False, max_retries: int = 3) -> dict:
    """Extrai artigo completo - tenta trafilatura primeiro, fallback jina.ai
    Usa cache para evitar re-scraping da mesma URL. Retry com backoff exponencial."""
    global SCRAPE_CACHE

    # Cache key: URL canónica
    cache_key = canonicalize_url(url)

    # Verifica cache
    if cache_key in SCRAPE_CACHE:
        cached_content, timestamp = SCRAPE_CACHE[cache_key]
        if time.time() - timestamp < CACHE_TTL_DAYS * 86400:
            logger.info(f"📦 Cache hit para {url[:60]}...")
            return cached_content
        else:
            # Expirado, remove do cache
            del SCRAPE_CACHE[cache_key]

    # Headers realistas para evitar bloqueios
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "pt-PT,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Cache-Control": "max-age=0",
    }

    # Se marcado para usar jina.ai (sites que bloqueiam), vai direto
    if use_jina:
        return fetch_via_jina_with_retry(url, timeout, max_retries)

    # Tenta com trafilatura primeiro (com retry)
    for attempt in range(max_retries):
        try:
            response = requests.get(url, headers=headers, timeout=timeout, allow_redirects=True)

            # Log status para diagnóstico
            logger.info(f"📡 {url[:80]}... Status: {response.status_code}")

            if response.status_code == 403:
                logger.warning(f"🚫 403 Forbidden para {url[:60]}... Tentando jina.ai")
                return fetch_via_jina_with_retry(url, timeout, max_retries)

            if response.status_code == 429:
                retry_after = int(response.headers.get("Retry-After", 60))
                logger.warning(f"⚠️ Rate limited (429). Aguardando {retry_after}s...")
                time.sleep(retry_after)
                continue

            response.raise_for_status()

            # Verifica content-type
            content_type = response.headers.get("content-type", "")
            if "xml" in content_type or "rss" in content_type or "atom" in content_type:
                # É um feed RSS/XML, não artigo HTML
                logger.info(f"📄 Feed XML detectado para {url[:60]}")
                return {"full_text": "", "error": "rss_feed", "content_type": content_type}

            response.encoding = response.apparent_encoding or "utf-8"

            # Usa trafilatura para extrair artigo
            downloaded = response.text
            article = trafilatura.extract(
                downloaded,
                include_comments=False,
                include_tables=False,
                include_formatting=False,
                favor_precision=True,
                output_format='json',
                with_metadata=True
            )

            if article:
                import json as json_lib
                parsed = json_lib.loads(article)
                full_text = parsed.get("text", "")

                # Valida se trafilatura extraiu conteúdo útil
                if full_text and len(full_text) > 200 and not is_blocked_content(full_text):
                    result = {
                        "full_text": full_text,
                        "title": parsed.get("title", ""),
                        "author": parsed.get("author", ""),
                        "date": parsed.get("date", ""),
                        "description": parsed.get("description", ""),
                        "categories": parsed.get("categories", []),
                        "tags": parsed.get("tags", []),
                        "image_url": parsed.get("image", ""),
                        "sitename": parsed.get("sitename", ""),
                        "language": parsed.get("language", ""),
                    }
                    logger.info(f"✅ Artigo extraído: {len(full_text)} chars")
                    return save_to_cache_and_return(cache_key, result)
                else:
                    logger.warning(f"⚠️ Conteúdo curto/bloqueado ({len(full_text)} chars). Tentando jina.ai...")
                    return fetch_via_jina_with_retry(url, timeout, max_retries)
            else:
                logger.warning(f"⚠️ Trafilatura falhou para {url[:60]}. Tentando jina.ai...")
                return fetch_via_jina_with_retry(url, timeout, max_retries)

        except requests.exceptions.Timeout:
            logger.warning(f"⏱️ Timeout ({timeout}s) a buscar: {url[:60]}... Tentativa {attempt+1}/{max_retries}")
            if attempt == max_retries - 1:
                return fetch_via_jina_with_retry(url, timeout, max_retries)
            time.sleep(2 ** attempt)  # backoff exponencial
        except requests.exceptions.RequestException as e:
            logger.warning(f"❌ Erro HTTP a buscar {url[:60]}: {e}. Tentativa {attempt+1}/{max_retries}")
            if attempt == max_retries - 1:
                return fetch_via_jina_with_retry(url, timeout, max_retries)
            time.sleep(2 ** attempt)
        except Exception as e:
            logger.warning(f"❌ Erro a extrair artigo {url[:60]}: {e}. Tentativa {attempt+1}/{max_retries}")
            if attempt == max_retries - 1:
                return fetch_via_jina_with_retry(url, timeout, max_retries)
            time.sleep(2 ** attempt)

    # Se chegou aqui, todas as tentativas falharam
    return fetch_via_jina_with_retry(url, timeout, max_retries)


def fetch_via_jina_with_retry(url: str, timeout: int = 30, max_retries: int = 2) -> dict:
    """Wrapper para jina.ai com retry"""
    for attempt in range(max_retries):
        try:
            result = fetch_via_jina(url, timeout)
            if result and isinstance(result, dict) and result.get("full_text"):
                return save_to_cache_and_return(canonicalize_url(url), result)
            if attempt < max_retries - 1:
                time.sleep(2 ** attempt)
        except Exception as e:
            logger.warning(f"❌ jina.ai falhou para {url[:60]}: {e}")
            if attempt == max_retries - 1:
                break
            time.sleep(2 ** attempt)

    logger.error(f"❌ Todas as tentativas falharam para {url[:60]}")
    return {"full_text": "", "error": "all_retries_failed"}


def save_to_cache_and_return(cache_key: str, result: dict) -> dict:
    """Guarda no cache e retorna resultado"""
    if result and isinstance(result, dict):
        SCRAPE_CACHE[cache_key] = (result, time.time())
        if len(SCRAPE_CACHE) % 10 == 0:
            save_scrape_cache(SCRAPE_CACHE)
    return result


def is_blocked_content(text: str) -> bool:
    """Deteta se o conteúdo é página de bloqueio/erro"""
    if not text or len(text.strip()) < 200:
        return True
    text_lower = text.lower()
    blocked_patterns = [
        "javascript is disabled",
        "enable javascript",
        "verify you're not a robot",
        "verify you are not a robot",
        "captcha",
        "cloudflare",
        "access denied",
        "blocked",
        "rate limit",
        "too many requests",
        "por favor, ative o javascript",
        "verifique se não é um robô",
        "desafio de segurança",
        "enable cookies",
        "please enable javascript",
        "checking your browser",
        "ddos protection",
        "ray id",
        "cf-ray",
    ]
    for pattern in blocked_patterns:
        if pattern in text_lower:
            return True
    # Heurística: se o texto for muito curto para ser um artigo e tiver palavras de bloqueio
    if len(text) < 500 and any(w in text_lower for w in ["javascript", "robot", "verify", "enable", "blocked", "access"]):
        return True
    return False


def fix_malformed_xml(xml_text: str) -> str:
    """Limpa XML malformado (chars de controlo, entities não definidas, etc.)"""
    if not xml_text:
        return xml_text

    # Remove caracteres de controlo inválidos em XML (exceto \t, \n, \r)
    xml_text = re.sub(r'[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]', '', xml_text)

    # Substitui entities HTML comuns não definidas em XML
    entity_map = {
        '&nbsp;': ' ',
        '&ldquo;': '"',
        '&rdquo;': '"',
        '&lsquo;': "'",
        '&rsquo;': "'",
        '&mdash;': '—',
        '&ndash;': '–',
        '&hellip;': '…',
        '&copy;': '©',
        '&reg;': '®',
        '&trade;': '™',
        '&euro;': '€',
        '&pound;': '£',
        '&sect;': '§',
        '&para;': '¶',
        '&middot;': '·',
        '&bull;': '•',
        '&laquo;': '«',
        '&raquo;': '»',
        '&times;': '×',
        '&divide;': '÷',
    }
    for entity, char in entity_map.items():
        xml_text = xml_text.replace(entity, char)

    # Converte entities numéricas (decimal e hex) para caracteres Unicode
    # Em vez de remover, converte para o char correspondente
    def decode_numeric_entity(match):
        try:
            num = int(match.group(1))
            # Valida range Unicode válido
            if 0 <= num <= 0x10FFFF and num not in (0xFFFE, 0xFFFF):
                return chr(num)
        except (ValueError, OverflowError):
            pass
        return ''  # Se inválido, remove

    def decode_hex_entity(match):
        try:
            num = int(match.group(1), 16)
            if 0 <= num <= 0x10FFFF and num not in (0xFFFE, 0xFFFF):
                return chr(num)
        except (ValueError, OverflowError):
            pass
        return ''

    # &#123; -> decimal
    xml_text = re.sub(r'&#(\d{1,5});', decode_numeric_entity, xml_text)
    # &#x1F; -> hex
    xml_text = re.sub(r'&#x([0-9a-fA-F]{1,4});', decode_hex_entity, xml_text)

    return xml_text


def fetch_rss_feed(source_config, max_items=15):
    """Busca notícias de um feed RSS - com fix para XML malformado"""
    try:
        logger.info(f"📡 A buscar RSS: {source_config['name']}")

        # Para feeds com XML malformado, baixa raw e limpa antes de parsear
        if source_config.get("fix_xml", False):
            try:
                headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
                raw_response = requests.get(source_config["url"], headers=headers, timeout=15)
                raw_response.raise_for_status()

                # Valida resposta: content-type XML e tamanho mínimo
                content_type = raw_response.headers.get('Content-Type', '').lower()
                if 'xml' not in content_type and 'rss' not in content_type and 'atom' not in content_type:
                    logger.warning(f"⚠️ Content-Type inesperado para {source_config['name']}: {content_type}")
                if len(raw_response.content) < 500:
                    logger.warning(f"⚠️ Resposta muito pequena ({len(raw_response.content)} bytes) para {source_config['name']}")
                    return []

                raw_xml = fix_malformed_xml(raw_response.text)
                feed = feedparser.parse(raw_xml)
            except Exception as e:
                logger.warning(f"⚠️ Falha a baixar/limpar XML para {source_config['name']}: {e}, a tentar parse direto")
                feed = feedparser.parse(source_config["url"])
        else:
            feed = feedparser.parse(source_config["url"])

        # Valida se o feedparser conseguiu extrair entries
        if not hasattr(feed, 'entries') or not feed.entries:
            logger.warning(f"⚠️ Feed sem entries válidos: {source_config['name']}")
            return []

        if feed.bozo:
            logger.warning(f"⚠️ Feed com problemas: {source_config['name']} - {feed.bozo_exception}")

        items = []
        use_jina = source_config.get("use_jina", False)

        for entry in feed.entries[:max_items]:
            try:
                title = entry.get("title", "").strip()
                summary = entry.get("summary", "").strip()
                link = entry.get("link", "").strip()

                if not title or not link:
                    continue

                # Filtra apenas notícias de futebol
                if not is_football_news(entry.get("title", ""), entry.get("summary", "")):
                    continue

                # Data
                published = None
                if hasattr(entry, "published_parsed") and entry.published_parsed:
                    published = datetime(*entry.published_parsed[:6]).isoformat()
                elif hasattr(entry, "updated_parsed") and entry.updated_parsed:
                    published = datetime(*entry.updated_parsed[:6]).isoformat()
                else:
                    published = datetime.now().isoformat()

                # Hash único para deduplicação (baseado no URL canónico)
                canonical_url = canonicalize_url(link)
                content_hash = hashlib.md5(f"{title}{canonical_url}".encode()).hexdigest()[:12]

                # Busca artigo completo (com rate limiting)
                time.sleep(0.5)  # Pausa entre scrapes
                article_data = fetch_full_article(link, use_jina=use_jina)

                items.append({
                    "id": content_hash,
                    "title": title,
                    "summary": summary[:500],
                    "url": link,
                    "canonical_url": canonical_url,
                    "source": source_config["name"],
                    "source_country": source_config.get("country", ""),
                    "leagues": source_config.get("leagues", []),
                    "published_at": published,
                    "fetched_at": datetime.now().isoformat(),
                    "type": "rss",
                    # Dados do artigo completo
                    "full_text": article_data.get("full_text", ""),
                    "article_title": article_data.get("title", ""),
                    "article_author": article_data.get("author", ""),
                    "article_date": article_data.get("date", ""),
                    "article_image": article_data.get("image_url", ""),
                    "article_sitename": article_data.get("sitename", ""),
                })

            except Exception as e:
                logger.warning(f"Erro a processar entrada: {e}")
                continue

        logger.info(f"✅ {source_config['name']}: {len(items)} notícias")
        return items

    except Exception as e:
        logger.error(f"❌ Erro a buscar {source_config['name']}: {e}")
        return []


def fetch_all_sources(active_only=True, max_per_source=15):
    """Busca notícias de todas as fontes ativas"""
    all_news = []
    sources = NEWS_SOURCES

    for source_id, config in sources.items():
        if active_only and not config.get("active", True):
            continue

        items = fetch_rss_feed(config, max_items=max_per_source)
        all_news.extend(items)

        # Rate limiting entre fontes
        time.sleep(1)

    logger.info(f"📰 Total notícias recolhidas: {len(all_news)}")
    return all_news


def save_news(news_list, output_path="site/data/news.json"):
    """Guarda notícias em JSON"""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    # Ordena por data (mais recente primeiro)
    news_sorted = sorted(news_list, key=lambda x: x.get("published_at", ""), reverse=True)

    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(news_list),
        "news": news_sorted
    }

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info(f"💾 Notícias guardadas em: {output_path}")


def normalize_title_for_dedup(title: str) -> str:
    """Normaliza título para deduplicação cross-source"""
    import unicodedata
    if not title:
        return ""
    # NFD para separar acentos, remove diacríticos, lowercase
    title = unicodedata.normalize('NFD', title)
    title = ''.join(c for c in title if unicodedata.category(c) != 'Mn')
    title = title.lower()
    # Remove pontuação, números, palavras vazias
    title = re.sub(r'[^\w\s]', ' ', title)
    title = re.sub(r'\d+', '', title)
    stopwords = {'a','o','as','os','um','uma','uns','umas','de','da','do','das','dos','e','em','no','na','nos','nas',
                 'para','por','com','sem','sob','sobre','entre','após','antes','depois','durante','contra','desde','até',
                 'perto','longe','aqui','ali','lá','que','qual','quais','se','como','onde','quando','porque','pois',
                 'mais','menos','muito','pouco','bastante','demais','ainda','já','nunca','sempre','às','vezes','frequentemente',
                 'raramente','hoje','amanhã','ontem','agora','depois','antes','durante','enquanto','desde','até'}
    words = [w for w in title.split() if w not in stopwords and len(w) > 2]
    return ' '.join(words)


def deduplicate_cross_source(news_list: list, title_threshold: float = 0.85) -> list:
    """Remove duplicados cross-source baseando-se em similaridade de título"""
    from difflib import SequenceMatcher

    if not news_list:
        return []

    # Ordena por data (mais recente primeiro) para priorizar fontes mais recentes
    news_sorted = sorted(news_list, key=lambda x: x.get("published_at", ""), reverse=True)

    unique = []
    for item in news_sorted:
        norm_title = normalize_title_for_dedup(item.get("title", ""))
        is_dup = False

        for existing in unique:
            existing_norm = normalize_title_for_dedup(existing.get("title", ""))
            if not norm_title or not existing_norm:
                continue
            similarity = SequenceMatcher(None, norm_title, existing_norm).ratio()
            if similarity >= title_threshold:
                # Mesmo assunto - funde fontes
                existing_sources = set(existing.get("sources", [existing.get("source", "")]))
                existing_sources.add(item.get("source", ""))
                existing["sources"] = list(existing_sources)
                existing["source"] = ", ".join(existing["sources"])
                # Mantém o URL mais completo
                if len(item.get("url", "")) > len(existing.get("url", "")):
                    existing["url"] = item["url"]
                    existing["canonical_url"] = item["canonical_url"]
                is_dup = True
                logger.info(f"🔄 Deduplicado cross-source (sim={similarity:.2f}): {item.get('title', '')[:60]}")
                break

        if not is_dup:
            # Adiciona campo sources para tracking
            item["sources"] = [item.get("source", "")]
            unique.append(item)

    logger.info(f"🔄 Deduplicação cross-source: {len(news_list)} -> {len(unique)}")
    return unique


def main():
    logger.info("🚀 A iniciar recolha de notícias...")

    # Busca todas as fontes
    news = fetch_all_sources()

    # 1. Deduplicação por URL canónico (mesmo artigo, mesmo site)
    seen = set()
    unique_by_url = []
    for item in news:
        key = item.get("canonical_url") or f"{item['title']}{item['url']}"
        if key not in seen:
            seen.add(key)
            unique_by_url.append(item)

    # 2. Deduplicação cross-source (mesmo assunto, fontes diferentes)
    unique_news = deduplicate_cross_source(unique_by_url)

    logger.info(f"📰 Notícias únicas (após dedup): {len(unique_news)}")

    # Guarda
    save_news(unique_news)

    logger.info("✅ Recolha concluída!")


if __name__ == "__main__":
    main()