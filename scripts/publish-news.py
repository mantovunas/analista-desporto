#!/usr/bin/env python3
# ============================================
# publish-news.py - Gera ficheiros JSON/HTML para o site
# ============================================

import os
import sys
import json
import logging
from datetime import datetime
from collections import defaultdict

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

INPUT_FILE = "site/data/news_final.json"
OUTPUT_DIR = "site/data"

# ============================================
# TEMPLATES HTML
# ============================================
NEWS_CARD_TEMPLATE = """
<article class="news-card" data-category="{category}" data-league="{league}" data-clubs="{clubs_str}">
    {image_html}
    <div class="news-content">
        <div class="news-meta">
            <span class="news-category">{category_label}</span>
            <span class="news-time">{time_ago}</span>
        </div>
        <h3 class="news-title"><a href="{url}" target="_blank" rel="noopener">{title}</a></h3>
        <p class="news-summary">{summary}</p>
        <div class="news-footer">
            <span class="news-source">{source}</span>
            <span class="news-time-full">{published_at}</span>
        </div>
    </article>
"""

NEWS_DETAIL_TEMPLATE = """<!DOCTYPE html>
<html lang="pt-PT">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{title} | Radar do Golo</title>
    <meta name="description" content="{summary}">
    <link rel="stylesheet" href="../styles.css">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,800;1,800&family=Archivo:wght@400;500;700;900&display=swap" rel="stylesheet">
</head>
<body>
    <div class="wrap">
        <header>
            <div class="brand">
                <h1>Radar do Golo</h1>
                <div class="sub">Previsões e notícias de futebol</div>
            </div>
        </header>
        <nav>
            <a href="../index.html">Início</a>
            <a href="news.html">Notícias</a>
        </nav>
        <main>
            <article class="news-detail">
                {image_html}
                <header class="news-header">
                    <span class="news-category">{category_label}</span>
                    <h1>{title}</h1>
                    <p class="news-subtitle">{subtitle}</p>
                    <div class="news-meta">
                        <span>{source}</span>
                        <span>·</span>
                        <time datetime="{published_at}">{published_formatted}</span>
                        <span>·</span>
                        <a href="{url}" target="_blank" rel="noopener">Fonte original</a>
                    </div>
                </header>
                {image_html_main}
                <div class="news-content">
                    {content_html}
                </div>
                <footer class="news-footer">
                    <h3>Fontes consultadas</h3>
                    <ul class="sources-list">
                        {sources_html}
                    </ul>
                    <div class="related-news">
                        <h3>Notícias relacionadas</h3>
                        {related_html}
                    </div>
                </footer>
            </article>
        </main>
    </div>
</body>
</html>
"""

# Categorias para label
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
        diff = datetime.now(dt.tzinfo) - dt if dt.tzinfo else datetime.now() - dt.replace(tzinfo=None)

        seconds = diff.total_seconds()
        if seconds < 60:
            return "agora mesmo"
        elif seconds < 3600:
            mins = int(seconds / 60)
            return f"há {mins}min"
        elif seconds < 86400:
            hours = int(seconds / 3600)
            return f"há {hours}h"
        else:
            days = int(seconds / 86400)
            return f"há {days}d"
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
    labels = {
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
    return labels.get(category, category.replace("_", " ").title())


def get_category_color(category: str) -> str:
    colors = {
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
    return colors.get(category, "#6d4aff")


def generate_news_card(news: dict) -> str:
    """Gera HTML do card de notícia"""
    category = news.get("category", "ultimas_noticias")
    category_label = CATEGORY_LABELS.get(news.get("category", ""), news.get("category", ""))
    category_color = CATEGORY_COLORS.get(news.get("category", ""), "#6d4aff")

    image_html = ""
    if news.get("image_url"):
        image_html = f'<img src="{news["image_url"]}" alt="" class="news-image" loading="lazy">'

    clubs = news.get("clubs", [])
    clubs_str = ", ".join(clubs) if clubs else ""

    time_ago = format_time_ago(news.get("published_at") or news.get("processed_at", ""))
    published_formatted = format_date_full(news.get("published_at") or news.get("processed_at", ""))

    category_label = CATEGORY_LABELS.get(news.get("category", ""), news.get("category", ""))
    category_color = CATEGORY_COLORS.get(news.get("category", ""), "#6d4aff")

    return f"""
<article class="news-card" data-category="{news.get('category', '')}" data-league="{news.get('league', '')}" data-clubs="{', '.join(news.get('clubs', []))}">
    {'<div class="news-image-wrap"><img src="' + news.get('image_url', '') + '" alt="" class="news-image" loading="lazy"></div>' if news.get('image_url') else ''}
    <div class="news-content">
        <div class="news-meta">
            <span class="news-category" style="background:{CATEGORY_COLORS.get(news.get('category', ''), '#6d4aff')}">{CATEGORY_LABELS.get(news.get('category', ''), news.get('category', ''))}</span>
            <span class="news-time">{format_time_ago(news.get('published_at') or news.get('processed_at', ''))}</span>
        </div>
        <h3 class="news-title"><a href="{news.get('url', '#')}" target="_blank" rel="noopener">{news.get('title', '')}</a></h3>
        <p class="news-summary">{news.get('summary', '')}</p>
        <div class="news-footer">
            <span class="news-source">{news.get('source', '')}</span>
            <span class="news-time-full">{format_date_full(news.get('published_at') or news.get('processed_at', ''))}</span>
        </div>
    </article>
"""


def generate_news_json(input_file="site/data/news_final.json", output_dir="site/data"):
    """Gera ficheiros JSON para o site"""
    with open("site/data/news_final.json", "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])

    # Agrupa por categoria
    by_category = defaultdict(list)
    for news in news_list:
        cat = news.get("category", "ultimas_noticias")
        by_category[news.get("category", "ultimas_noticias")].append(news)

    # Gera news.json completo
    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(news_list),
        "categories": list(set(n.get("category") for n in news_list if n.get("category"))),
        "leagues": list(set(n.get("league") for n in news_list if n.get("league"))),
        "clubs": list(set(c for n in news_list for c in n.get("clubs", []))),
        "news": news_list
    }

    os.makedirs("site/data", exist_ok=True)
    with open("site/data/news.json", "w", encoding="utf-8") as f:
        json.dump({
            "updated_at": datetime.now().isoformat(),
            "total": len(news_list),
            "news": news_list
        }, f, ensure_ascii=False, indent=2)

    # Por categoria
    by_cat = defaultdict(list)
    for n in news_list:
        cat = n.get("category", "ultimas_noticias")
        by_category[cat].append(n)

    for cat, items in by_category.items():
        with open(f"site/data/news_{cat}.json", "w", encoding="utf-8") as f:
            json.dump({
                "updated_at": datetime.now().isoformat(),
                "category": cat,
                "total": len(items),
                "news": items
            }, f, ensure_ascii=False, indent=2)

    # Por liga
    by_league = defaultdict(list)
    for n in news_list:
        if n.get("league"):
            by_league[n.get("league")].append(n)

    for league, items in by_league.items():
        with open(f"site/data/news_league_{league.replace(' ', '_').lower()}.json", "w", encoding="utf-8") as f:
            json.dump({
                "updated_at": datetime.now().isoformat(),
                "league": league,
                "total": len(items),
                "news": items
            }, f, ensure_ascii=False, indent=2)

    # Por clube
    by_club = defaultdict(list)
    for n in news_list:
        for club in n.get("clubs", []):
            by_club[club].append(n)

    for club, items in by_club.items():
        safe_name = club.lower().replace(" ", "-").replace(".", "").replace("/", "-")
        with open(f"site/data/news_club_{safe_name}.json", "w", encoding="utf-8") as f:
            json.dump({
                "updated_at": datetime.now().isoformat(),
                "club": club,
                "total": len(items),
                "news": items
            }, f, ensure_ascii=False, indent=2)

    logger.info(f"📁 Ficheiros JSON gerados em site/data/")


def generate_news_html(news_list: list, output_dir="site/news"):
    """Gera páginas HTML estáticas para notícias"""
    os.makedirs(output_dir, exist_ok=True)

    # Página principal de notícias
    all_news_html = ""
    for news in news_list[:50]:  # Primeiras 50
        all_news_html += generate_news_card(news)

    html = f"""<!DOCTYPE html>
<html lang="pt-PT">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Notícias | Radar do Golo</title>
    <meta name="description" content="Últimas notícias de futebol - Radar do Golo">
    <link rel="stylesheet" href="../styles.css">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,800;1,800&family=Archivo:wght@400;500;700;900&display=swap" rel="stylesheet">
</head>
<body>
    <div class="wrap">
        <header>
            <div class="brand">
                <h1>Radar do Golo</h1>
                <div class="sub">Previsões e notícias de futebol</div>
            </div>
        </header>
        <nav>
            <a href="../index.html">Início</a>
            <a href="news.html" aria-current="page">Notícias</a>
        </nav>
        <main>
            <header class="page-header">
                <h1>Notícias de Futebol</h1>
                <p class="page-subtitle">Últimas notícias, transferências, rumores e análises</p>
                <div class="filters">
                    <select id="categoryFilter"><option value="">Todas as categorias</option></select>
                    <select id="leagueFilter"><option value="">Todas as ligas</option></select>
                    <input type="search" id="searchInput" placeholder="Pesquisar...">
                </div>
            </header>
            <div id="newsGrid" class="news-grid">
                {all_news_html}
            </div>
        </main>
        <footer>
            <p>Radar do Golo · Dados atualizados: {datetime.now().strftime('%d/%m/%Y %H:%M')}</p>
        </footer>
    </div>
    <script src="../news.js"></script>
</body>
</html>"""

    os.makedirs("site/news", exist_ok=True)
    with open("site/news/index.html", "w", encoding="utf-8") as f:
        f.write(html)

    logger.info(f"📄 HTML gerado: site/news/index.html ({len(news_list)} notícias)")


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="site/data/news_final.json")
    parser.add_argument("--output-dir", default="site/data")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
    logger = logging.getLogger(__name__)

    logger.info(f"📂 A ler: {args.input}")

    with open("site/data/news_final.json", "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 A processar {len(news_list)} notícias...")

    # Gera JSONs
    generate_news_json("site/data/news_final.json", "site/data")

    # Gera HTML (opcional)
    # generate_news_html(news_list)

    logger.info("✅ Publicação concluída!")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
    main()