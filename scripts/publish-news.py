#!/usr/bin/env python3
# ============================================
# publish-news.py - Gera ficheiro JSON único para o site
# ============================================

import os
import sys
import json
import logging
from datetime import datetime

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

INPUT_FILE = "site/data/news_processed.json"
OUTPUT_FILE = "site/data/news_final.json"

# Categorias para label (usado pelo frontend para filtrar)
CATEGORY_LABELS = {
    "ultimas_noticias": "Últimas Notícias",
    "portugal": "Portugal",
    "transferencias": "Transferências",
    "internacional": "Internacional",
    "champions_league": "Champions League",
    "europa_league": "Europa League",
    "premier_league": "Premier League",
    "la_liga": "La Liga",
    "serie_a": "Serie A",
    "bundesliga": "Bundesliga",
    "ligue_1": "Ligue 1",
    "selecoes": "Seleções",
    "futebol_feminino": "Futebol Feminino",
    "transferencias": "Transferências"
}

CATEGORY_COLORS = {
    "ultimas_noticias": "#6d4aff",
    "portugal": "#006847",
    "transferencias": "#e4372c",
    "internacional": "#6d4aff",
    "champions_league": "#fff200",
    "europa_league": "#e8b923",
    "premier_league": "#3772FF",
    "la_liga": "#EE252A",
    "serie_a": "#0098DB",
    "bundesliga": "#D0091B",
    "ligue_1": "#0033A0",
    "selecoes": "#0065BD",
    "futebol_feminino": "#E30613",
    "transferencias": "#e4372c"
}


def format_time_ago(dt_str: str) -> str:
    """Formata tempo relativo (ex: 'há 2h')"""
    if not dt_str:
        return ""
    try:
        dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
        now = datetime.now(dt.tzinfo) if dt.tzinfo else datetime.now()
        diff = now - dt

        seconds = diff.total_seconds()
        if seconds < 60:
            return "agora mesmo"
        elif seconds < 3600:
            mins = int(seconds / 60)
            return "há %dmin" % mins
        elif seconds < 86400:
            hours = int(seconds / 3600)
            return "há %dh" % hours
        else:
            days = int(seconds / 86400)
            return "há %dd" % days
    except:
        return ""


def format_date_full(dt_str: str) -> str:
    """Formata data completa PT-PT"""
    if not dt_str:
        return ""
    try:
        dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
        return dt.strftime("%d de %B de %Y às %H:%M")
    except:
        return dt_str


def get_category_label(category: str) -> str:
    return CATEGORY_LABELS.get(category, category.replace("_", " ").title())


def get_category_color(category: str) -> str:
    return CATEGORY_COLORS.get(category, "#6d4aff")


def sanitize_html(text: str) -> str:
    """Sanitiza texto para prevenir XSS"""
    if not text:
        return ""
    return (text
        .replace("&", "&")
        .replace("<", "<")
        .replace(">", ">")
        .replace('"', "")
        .replace("'", ""))


def generate_news_final(input_file: str, output_file: str):
    """Gera ficheiro único news_final.json para o site"""
    logger.info("📂 A ler: %s" % input_file)

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info("📰 A processar %d notícias..." % len(news_list))

    # Sanitiza e valida cada notícia
    validated_news = []
    for news in news_list:
        # Campos obrigatórios
        if not news.get("title") or not news.get("url"):
            logger.warning("⚠️ Notícia sem título ou URL ignorada: %s" % news.get('id', 'unknown'))
            continue

        # Sanitiza campos de texto
        validated = {
            "id": news.get("id", ""),
            "title": sanitize_html(news.get("title", "")),
            "subtitle": sanitize_html(news.get("subtitle", "")),
            "summary": sanitize_html(news.get("summary", "")),
            "content": sanitize_html(news.get("content", "")),
            "category": news.get("category", "ultimas_noticias"),
            "league": sanitize_html(news.get("league", "")),
            "clubs": [sanitize_html(c) for c in news.get("clubs", [])],
            "players": [sanitize_html(p) for p in news.get("players", [])],
            "tags": [sanitize_html(t) for t in news.get("tags", [])],
            "reliability": news.get("reliability", "baixa"),
            "news_type": news.get("news_type", "especulacao"),
            "reliability_score": float(news.get("reliability_score", 0.3)),
            "source_credibility": news.get("source_credibility", "media"),
            "image_url": sanitize_html(news.get("image_url", "")),
            "source": sanitize_html(news.get("source", "")),
            "source_country": sanitize_html(news.get("source_country", "")),
            "url": sanitize_html(news.get("url", "")),
            "published_at": news.get("published_at", ""),
            "processed_at": news.get("processed_at", ""),
            "processed_by": news.get("processed_by", "")
        }
        validated_news.append(validated)

    # Ordena por data (mais recente primeiro)
    validated_news.sort(
        key=lambda x: x.get("published_at") or x.get("processed_at", ""),
        reverse=True
    )

    # Extrai listas únicas para filtros do frontend
    categories = sorted(list(set(n.get("category", "") for n in validated_news if n.get("category"))))
    leagues = sorted(list(set(n.get("league", "") for n in validated_news if n.get("league"))))
    clubs = sorted(list(set(c for n in validated_news for c in n.get("clubs", []))))
    sources = sorted(list(set(n.get("source", "") for n in validated_news if n.get("source"))))
    countries = sorted(list(set(n.get("source_country", "") for n in validated_news if n.get("source_country"))))

    # Output final
    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(validated_news),
        "filters": {
            "categories": categories,
            "leagues": leagues,
            "clubs": clubs,
            "sources": sources,
            "countries": countries
        },
        "category_labels": CATEGORY_LABELS,
        "category_colors": CATEGORY_COLORS,
        "news": validated_news
    }

    os.makedirs(os.path.dirname(output_file), exist_ok=True)
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info("✅ %d notícias validadas -> %s" % (len(validated_news), output_file))
    logger.info("📊 Filtros: %d categorias, %d ligas, %d clubes, %d fontes" % (len(categories), len(leagues), len(clubs), len(sources)))


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="site/data/news_processed.json")
    parser.add_argument("--output", default="site/data/news_final.json")
    args = parser.parse_args()

    logger.info("📦 A iniciar publicação...")
    generate_news_final(args.input, args.output)
    logger.info("✅ Publicação concluída!")


if __name__ == "__main__":
    main()