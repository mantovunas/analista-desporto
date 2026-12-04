#!/usr/bin/env python3
# ============================================
# fetch-news.py - Recolha de notícias via RSS apenas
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
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse, parse_qs, urlencode

# Configuração logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============================================
# FONTES DE NOTÍCIAS (RSS) - APENAS FEEDS
# ============================================
NEWS_SOURCES = {
    # Portugal
    "record": {
        "name": "Record",
        "url": "https://www.record.pt/rss",
        "type": "rss",
        "leagues": ["Liga Portugal", "Taça de Portugal", "Taça da Liga", "Champions League"],
        "country": "PT",
        "fix_xml": True,
        "headers": {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
    },
    "ojogo": {
        "name": "O Jogo",
        "url": "https://www.ojogo.pt/rss.xml",
        "type": "rss",
        "leagues": ["Liga Portugal", "Taça de Portugal", "Champions League"],
        "country": "PT",
        "fix_xml": True,
        "active": False
    },
    "abola": {
        "name": "A Bola",
        "url": "https://www.abola.pt/rss-articles.xml",
        "type": "rss",
        "leagues": ["Liga Portugal", "Champions League", "Europa League"],
        "country": "PT",
        "fix_xml": False,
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

    # Brasil
    "espn_br": {
        "name": "ESPN Brasil",
        "url": "https://www.espn.com.br/espn/rss",
        "type": "rss",
        "leagues": ["Brasileirão", "Libertadores", "Copa do Brasil"],
        "country": "BR",
    },
    "ge_globo": {
        "name": "ge.globo",
        "url": "https://ge.globo.com/rss.xml",
        "type": "rss",
        "leagues": ["Brasileirão", "Libertadores", "Copa do Brasil"],
        "country": "BR",
        "fix_xml": True,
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
    "valencia", "sevilla", "villarreal", "real sociedade",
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
        pattern = r'(?<!\w)' + re.escape(keyword) + r'(?!\w)'
        if re.search(pattern, text, re.IGNORECASE):
            return True
    return False


def canonicalize_url(url: str) -> str:
    """Normaliza URL para deduplicação (remove utm_, fbclid, etc.)"""
    try:
        parsed = urlparse(url)
        tracking_params = {
            'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
            'fbclid', 'gclid', 'msclkid', 'ref', 'source', 'cmpid', 'share',
            'amp', '__twitter_impression', 's', 'ns_mchannel', 'ns_source',
            'ns_campaign', 'ns_linkname', 'ns_fee', 'mc_cid', 'mc_eid'
        }
        query_params = parse_qs(parsed.query, keep_blank_values=True)
        filtered = {k: v for k, v in query_params.items() if k.lower() not in tracking_params}
        new_query = urlencode(filtered, doseq=True)
        clean = parsed._replace(query=new_query, fragment="")
        return clean.geturl()
    except Exception:
        return url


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
    def decode_numeric_entity(match):
        try:
            num = int(match.group(1))
            if 0 <= num <= 0x10FFFF and num not in (0xFFFE, 0xFFFF):
                return chr(num)
        except (ValueError, OverflowError):
            pass
        return ''

    def decode_hex_entity(match):
        try:
            num = int(match.group(1), 16)
            if 0 <= num <= 0x10FFFF and num not in (0xFFFE, 0xFFFF):
                return chr(num)
        except (ValueError, OverflowError):
            pass
        return ''

    xml_text = re.sub(r'&#(\d{1,5});', decode_numeric_entity, xml_text)
    xml_text = re.sub(r'&#x([0-9a-fA-F]{1,4});', decode_hex_entity, xml_text)

    return xml_text


def parse_datetime_aware(dt_str: str):
    """Parseia data ISO e devolve datetime com timezone (UTC se não tiver)"""
    if not dt_str:
        return datetime.now(timezone.utc)
    try:
        # Normaliza Z para +00:00
        dt_str = dt_str.replace("Z", "+00:00")
        dt = datetime.fromisoformat(dt_str)
        # Se é naive, assume UTC
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return datetime.now(timezone.utc)


def fetch_rss_feed(source_config, max_items=15):
    """Busca notícias de um feed RSS - com fix para XML malformado"""
    if not source_config.get("active", True):
        logger.info(f"⏭️  A saltar {source_config['name']} (inativo)")
        return []

    try:
        logger.info(f"📡 A buscar RSS: {source_config['name']}")

        headers = source_config.get("headers", {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"})

        # Para feeds com XML malformado, baixa raw e limpa antes de parsear
        if source_config.get("fix_xml", False):
            try:
                raw_response = requests.get(source_config["url"], headers=headers, timeout=15)
                raw_response.raise_for_status()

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

        if not hasattr(feed, 'entries') or not feed.entries:
            logger.warning(f"⚠️ Feed sem entries válidos: {source_config['name']}")
            return []

        if feed.bozo:
            logger.warning(f"⚠️ Feed com problemas: {source_config['name']} - {feed.bozo_exception}")

        items = []

        for entry in feed.entries[:max_items]:
            try:
                # Limpa CDATA e HTML do título
                title = entry.get("title", "").strip()
                title = re.sub(r'<!\[CDATA\[(.*?)\]\]>', r'\1', title)
                title = re.sub(r'<[^>]+>', '', title)
                title = title.strip()
                summary = entry.get("summary", "").strip()
                link = entry.get("link", "").strip()

                if not title or not link:
                    continue

                # Filtra apenas notícias de futebol
                if not is_football_news(entry.get("title", ""), entry.get("summary", "")):
                    continue

                # Data - usa parse_datetime_aware
                published = None
                if hasattr(entry, "published_parsed") and entry.published_parsed:
                    published = datetime(*entry.published_parsed[:6], tzinfo=timezone.utc).isoformat()
                elif hasattr(entry, "updated_parsed") and entry.updated_parsed:
                    published = datetime(*entry.updated_parsed[:6], tzinfo=timezone.utc).isoformat()
                else:
                    published = datetime.now(timezone.utc).isoformat()

                # Hash único para deduplicação
                canonical_url = canonicalize_url(link)
                content_hash = hashlib.md5(f"{title}{canonical_url}".encode()).hexdigest()[:12]

                # Imagem do feed (se vier)
                image_url = ""
                if hasattr(entry, "media_content") and entry.media_content:
                    image_url = entry.media_content[0].get("url", "")
                elif hasattr(entry, "media_thumbnail") and entry.media_thumbnail:
                    image_url = entry.media_thumbnail[0].get("url", "")
                elif hasattr(entry, "enclosures") and entry.enclosures:
                    for enc in entry.enclosures:
                        if enc.get("type", "").startswith("image/"):
                            image_url = enc.get("href", "")
                            break

                # Limpa HTML do summary do RSS
                clean_summary = re.sub(r'<[^>]+>', '', summary)
                clean_summary = re.sub(r'\s+', ' ', clean_summary).strip()

                items.append({
                    "id": content_hash,
                    "title": title,
                    "summary": clean_summary[:500],
                    "url": link,
                    "canonical_url": canonical_url,
                    "source": source_config["name"],
                    "source_country": source_config.get("country", ""),
                    "leagues": source_config.get("leagues", []),
                    "published_at": published,
                    "fetched_at": datetime.now(timezone.utc).isoformat(),
                    "type": "rss",
                    "image_url": image_url,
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
        "updated_at": datetime.now(timezone.utc).isoformat(),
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
    title = unicodedata.normalize('NFD', title)
    title = ''.join(c for c in title if unicodedata.category(c) != 'Mn')
    title = title.lower()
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
                existing_sources = set(existing.get("sources", [existing.get("source", "")]))
                existing_sources.add(item.get("source", ""))
                existing["sources"] = list(existing_sources)
                existing["source"] = ", ".join(existing["sources"])
                if len(item.get("url", "")) > len(existing.get("url", "")):
                    existing["url"] = item["url"]
                    existing["canonical_url"] = item["canonical_url"]
                is_dup = True
                logger.info(f"🔄 Deduplicado cross-source (sim={similarity:.2f}): {item.get('title', '')[:60]}")
                break

        if not is_dup:
            item["sources"] = [item.get("source", "")]
            unique.append(item)

    logger.info(f"🔄 Deduplicação cross-source: {len(news_list)} -> {len(unique)}")
    return unique


def main():
    logger.info("🚀 A iniciar recolha de notícias (RSS apenas)...")

    news = fetch_all_sources()

    # 1. Deduplicação por URL canónico
    seen = set()
    unique_by_url = []
    for item in news:
        key = item.get("canonical_url") or f"{item['title']}{item['url']}"
        if key not in seen:
            seen.add(key)
            unique_by_url.append(item)

    # 2. Deduplicação cross-source
    unique_news = deduplicate_cross_source(unique_by_url)

    logger.info(f"📰 Notícias únicas (após dedup): {len(unique_news)}")

    save_news(unique_news)

    logger.info("✅ Recolha concluída!")


if __name__ == "__main__":
    main()