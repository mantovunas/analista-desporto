#!/usr/bin/env python3
# ============================================
# fetch-news.py - Recolha de notícias de múltiplas fontes
# ============================================

import os
import sys
import json
import feedparser
import requests
import time
from datetime import datetime, timedelta
from urllib.parse import urljoin, urlparse
import hashlib
import logging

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
        "leagues": ["Liga Portugal", "Champions League", "Europa League"],
        "country": "PT"
    },
    "abola": {
        "name": "A Bola",
        "url": "https://www.abola.pt/rss",
        "type": "rss",
        "leagues": ["Liga Portugal", "Champions League", "Europa League"],
        "country": "PT"
    },
    "ojogo": {
        "name": "O Jogo",
        "url": "https://www.ojogo.pt/rss.xml",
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
    "skysports": {
        "name": "Sky Sports",
        "url": "https://www.skysports.com/rss/12040",
        "type": "rss",
        "leagues": ["Premier League", "Championship", "Champions League"],
        "country": "GB"
    },
    "guardian": {
        "name": "The Guardian Football",
        "url": "https://www.theguardian.com/football/rss",
        "type": "rss",
        "leagues": ["Premier League", "Champions League", "Europa League"],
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
    "as": {
        "name": "AS",
        "url": "https://as.com/rss/tags/ultimas_noticias.xml",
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

    # Itália
    "gazzetta": {
        "name": "Gazzetta dello Sport",
        "url": "https://www.gazzetta.it/rss/home.xml",
        "type": "rss",
        "leagues": ["Serie A", "Champions League", "Coppa Italia"],
        "country": "IT"
    },
    "corrieredellosport": {
        "name": "Corriere dello Sport",
        "url": "https://www.corrieredellosport.it/rss",
        "type": "rss",
        "leagues": ["Serie A", "Champions League", "Coppa Italia"],
        "country": "IT"
    },
    "tuttosport": {
        "name": "Tuttosport",
        "url": "https://www.tuttosport.com/rss",
        "type": "rss",
        "leagues": ["Serie A", "Champions League", "Coppa Italia"],
        "country": "IT"
    },

    # Alemanha
    "kicker": {
        "name": "Kicker",
        "url": "https://www.kicker.de/news/fussball/rss/rss.xml",
        "type": "rss",
        "leagues": ["Bundesliga", "2. Bundesliga", "DFB-Pokal", "Champions League"],
        "country": "DE"
    },

    # França
    "lequipe": {
        "name": "L'Équipe",
        "url": "https://www.lequipe.fr/rss/actu_football.xml",
        "type": "rss",
        "leagues": ["Ligue 1", "Ligue 2", "Coupe de France", "Champions League"],
        "country": "FR"
    },

    # Internacionais
    "uefa": {
        "name": "UEFA",
        "url": "https://www.uefa.com/rssfeed/news/",
        "type": "rss",
        "leagues": ["Champions League", "Europa League", "Conference League", "Nations League"],
        "country": "EU"
    },
    "fifa": {
        "name": "FIFA",
        "url": "https://www.fifa.com/rss-feeds/news/",
        "type": "rss",
        "leagues": ["World Cup", "Seleções", "Internacional"],
        "country": "INT"
    },

    # Brasil
    "globoesporte": {
        "name": "Globo Esporte",
        "url": "https://ge.globo.com/rss/ultimas/",
        "type": "rss",
        "leagues": ["Brasileirão", "Copa do Brasil", "Libertadores", "Seleção"],
        "country": "BR"
    },
    "espn_br": {
        "name": "ESPN Brasil",
        "url": "https://www.espn.com.br/espn/rss",
        "type": "rss",
        "leagues": ["Brasileirão", "Libertadores", "Copa do Brasil"],
        "country": "BR"
    },

    # APIs (requerem chave)
    # "newsapi": {
    #     "name": "NewsAPI",
    #     "url": "https://newsapi.org/v2/everything?q=football&language=pt&sortBy=publishedAt",
    #     "type": "api",
    #     "headers": {"X-Api-Key": os.getenv("NEWSAPI_KEY")},
    #     "leagues": ["Todas"],
    #     "country": "INT"
    # },
}

# ============================================
# PALAVRAS-CHAVE DE FUTEBOL (para filtrar)
# ============================================
FOOTBALL_KEYWORDS = [
    # Geral
    "futebol", "football", "soccer", "gol", "golo", "goal",
    "jogo", "match", "partida", "partido",
    "campeonato", "liga", "league", "championship",
    "taça", "cup", "copa", "taça de portugal", "taça de portugal",
    "champions league", "liga dos campeões", "uefa champions league",
    "europa league", "liga europa", "conference league",
    "mundial", "world cup", "euro", "eurocopa", "europeu",
    "seleção", "seleções", "national team",

    # Portugal
    "liga portugal", "primeira liga", "liga portugal betclic",
    "taça de portugal", "taça da liga", "supertaça",
    "benfica", "porto", "sporting", "braga", "guimarães",
    "boavista", "famalicao", "arouca", "estarrela", "estoril",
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
    "la liga", "laliga", "real madrid", "barcelona", "atletico",
    "valencia", "sevilla", "villarreal", "real sociedad",
    "betis", "athletic bilbao", "athletic", "osasuna",
    "girona", "mallorca", "las palmas", "celta", "valencia",

    # Itália
    "serie a", "inter", "milan", "juventus", "napoli", "roma",
    "lazio", "atalanta", "fiorentina", "bologna", "torino",
    "monza", "sassuolo", "empoli", "udinese", "verona",
    "cagliari", "genoa", "sassuolo", "salernitana",

    # Alemanha
    "bundesliga", "bayern", "dortmund", "leipzig", "leverkusen",
    "stuttgart", "freiburg", "wolfsburg", "mainz", "hoffenheim",
    "union berlin", "koln", "gladbach", "augsburg", "bochum",
    "heidenheim", "darmstadt", "st pauli", "kiel",

    # França
    "ligue 1", "psg", "paris saint germain", "marseille", "lyon",
    "monaco", "lille", "rennes", "lens", "nice", "reims",
    "montpellier", "toulouse", "nantes", "brest", "strasbourg",
    "metz", "lorient", "le havre", "auxerre", "angers",

    # Competições
    "champions league", "uefa champions league",
    "europa league", "uefa europa league",
    "conference league", "uefa conference league",
    "europa conference league",
    "nations league", "liga das nações",
    "world cup", "mundial", "euro", "eurocopa",

    # Transferências
    "transferência", "transfer", "mercado", "mercado de transferências",
    "contratação", "contratado", "empréstimo", "emprestimo",
    "fim de contrato", "livre", "livre transferência",

    # Jogadores/treinadores
    "ronaldo", "messi", "mbappe", "haaland", "vinicius",
    "benzema", "modric", "kroos", "de bruyne", "salah",
    "guardiola", "ancelotti", "klopp", "arteta", "xavi",
    "alonso", "simone", "mourinho", "tuchel", "nagelsmann",

    # Feminino
    "futebol feminino", "women football", "women's football",
    "liga feminina", "champions league feminina"
]


def normalize_text(text):
    """Normaliza texto para comparação"""
    import unicodedata
    text = text.lower()
    text = text.replace("ã", "a").replace("á", "a").replace("à", "a")
    text = text.replace("é", "e").replace("é", "e").replace("ê", "e")
    text = text.replace("í", "i").replace("ó", "o").replace("ô", "o")
    text = text.replace("õ", "o").replace("ú", "u").replace("ç", "c")
    return text


def is_football_news(title, summary=""):
    """Verifica se notícia é sobre futebol"""
    text = normalize_text(f"{title} {summary}")
    for keyword in FOOTBALL_KEYWORDS:
        if keyword in text:
            return True
    return False


def fetch_rss_feed(source_config, max_items=20):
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

                # Hash único para deduplicação
                content_hash = hashlib.md5(f"{title}{link}".encode()).hexdigest()[:12]

                items.append({
                    "id": content_hash,
                    "title": title,
                    "summary": summary[:500],
                    "url": link,
                    "source": source_config["name"],
                    "source_country": source_config.get("country", ""),
                    "leagues": source_config.get("leagues", []),
                    "published_at": published,
                    "fetched_at": datetime.now().isoformat(),
                    "type": "rss"
                })

            except Exception as e:
                logger.warning(f"Erro a processar entrada: {e}")
                continue

        logger.info(f"✅ {source_config['name']}: {len(items)} notícias")
        return items

    except Exception as e:
        logger.error(f"❌ Erro a buscar {source_config['name']}: {e}")
        return []


def fetch_all_sources(active_only=True, max_per_source=20):
    """Busca notícias de todas as fontes ativas"""
    all_news = []
    sources = NEWS_SOURCES

    for source_id, config in sources.items():
        if active_only and not config.get("active", True):
            continue

        items = fetch_rss_feed(config, max_items=20)
        all_news.extend(items)

        # Rate limiting - pausa entre fontes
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

    # Remove duplicados (mesmo título/link)
    seen = set()
    unique_news = []
    for item in news:
        key = f"{item['title']}{item['url']}"
        if key not in seen:
            seen.add(key)
            unique_news.append(item)

    logger.info(f"📰 Notícias únicas: {len(unique_news)}")

    # Guarda
    save_news(unique_news)

    logger.info("✅ Recolha concluída!")


if __name__ == "__main__":
    main()