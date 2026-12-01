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
# FONTES DE NOTÍCIAS (RSS/API)
# ============================================
NEWS_SOURCES = {
    # Portugal
    "record": {
        "name": "Record",
        "url": "https://www.record.pt/rss.xml",
        "type": "rss",
        "leagues": ["Liga Portugal", "Taça de Portugal", "Taça da Liga", "Champions League"],
        "country": "PT"
    },
    "ojogo": {
        "name": "O Jogo",
        "url": "https://www.ojogo.pt/rss.xml",
        "type": "rss",
        "leagues": ["Liga Portugal", "Taça de Portugal", "Champions League"],
        "country": "PT"
    },
    "abola": {
        "name": "A Bola",
        "url": "https://www.abola.pt/rss",
        "type": "rss",
        "leagues": ["Liga Portugal", "Champions League", "Europa League"],
        "country": "PT"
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
        "country": "BR"
    },
    "ge_globo": {
        "name": "ge.globo",
        "url": "https://ge.globo.com/rss.xml",
        "type": "rss",
        "leagues": ["Brasileirão", "Libertadores", "Copa do Brasil"],
        "country": "BR"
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
    """Verifica se notícia é sobre futebol"""
    text = normalize_text(f"{title} {summary}")
    for keyword in FOOTBALL_KEYWORDS:
        if keyword in text:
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


def fetch_full_article(url: str, timeout: int = 15) -> dict:
    """Extrai artigo completo usando trafilatura"""
    try:
        # Headers para evitar bloqueios
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
            "Accept-Language": "pt-PT,pt;q=0.9,en;q=0.8",
        }

        response = requests.get(url, headers=headers, timeout=timeout, allow_redirects=True)
        response.raise_for_status()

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
            return {
                "full_text": parsed.get("text", ""),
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
        else:
            # Fallback: extrai só texto
            text = trafilatura.extract(downloaded, include_comments=False, output_format='txt')
            return {"full_text": text or "", "title": "", "author": "", "date": ""}

    except requests.exceptions.Timeout:
        logger.warning(f"⏱️ Timeout a buscar: {url}")
        return {"full_text": "", "error": "timeout"}
    except requests.exceptions.RequestException as e:
        logger.warning(f"❌ Erro HTTP a buscar {url}: {e}")
        return {"full_text": "", "error": str(e)}
    except Exception as e:
        logger.warning(f"❌ Erro a extrair artigo {url}: {e}")
        return {"full_text": "", "error": str(e)}


def fetch_rss_feed(source_config, max_items=15):
    """Busca notícias de um feed RSS"""
    try:
        logger.info(f"📡 A buscar RSS: {source_config['name']}")
        feed = feedparser.parse(source_config["url"])

        if feed.bozo:
            logger.warning(f"⚠️ Feed com problemas: {source_config['name']} - {feed.bozo_exception}")

        items = []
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
                article_data = fetch_full_article(link)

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


def main():
    logger.info("🚀 A iniciar recolha de notícias...")

    # Busca todas as fontes
    news = fetch_all_sources()

    # Remove duplicados (mesmo URL canónico)
    seen = set()
    unique_news = []
    for item in news:
        key = item.get("canonical_url") or f"{item['title']}{item['url']}"
        if key not in seen:
            seen.add(key)
            unique_news.append(item)

    logger.info(f"📰 Notícias únicas: {len(unique_news)}")

    # Guarda
    save_news(unique_news)

    logger.info("✅ Recolha concluída!")


if __name__ == "__main__":
    main()