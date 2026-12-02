#!/usr/bin/env python3
# ============================================
# publish-news.py - Gera arquivo final + mantém arquivo histórico (6 meses)
# ============================================

import os
import sys
import json
import logging
from datetime import datetime, timedelta
from urllib.parse import urlparse, parse_qs, urlencode

# JSON Schema para validação do output
NEWS_SCHEMA = {
    "type": "object",
    "required": ["updated_at", "total", "filters", "category_labels", "category_colors", "news"],
    "properties": {
        "updated_at": {"type": "string", "format": "date-time"},
        "total": {"type": "integer", "minimum": 0},
        "filters": {
            "type": "object",
            "required": ["categories", "leagues", "clubs", "sources", "countries"],
            "properties": {
                "categories": {"type": "array", "items": {"type": "string"}},
                "leagues": {"type": "array", "items": {"type": "string"}},
                "clubs": {"type": "array", "items": {"type": "string"}},
                "sources": {"type": "array", "items": {"type": "string"}},
                "countries": {"type": "array", "items": {"type": "string"}}
            }
        },
        "category_labels": {"type": "object"},
        "category_colors": {"type": "object"},
        "news": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "title", "url", "canonical_url", "source", "published_at", "category"],
                "properties": {
                    "id": {"type": "string"},
                    "title": {"type": "string", "maxLength": 200},
                    "subtitle": {"type": "string"},
                    "summary": {"type": "string"},
                    "content": {"type": "string"},
                    "category": {"type": "string", "enum": ["ultimas_noticias", "portugal", "transferencias", "internacional", "champions_league", "europa_league", "premier_league", "la_liga", "serie_a", "bundesliga", "ligue_1", "selecoes", "futebol_feminino"]},
                    "league": {"type": "string"},
                    "clubs": {"type": "array", "items": {"type": "string"}},
                    "players": {"type": "array", "items": {"type": "string"}},
                    "tags": {"type": "array", "items": {"type": "string"}},
                    "reliability": {"type": "string", "enum": ["alta", "media", "baixa"]},
                    "news_type": {"type": "string", "enum": ["confirmado", "rumor", "especulacao", "oficial"]},
                    "reliability_score": {"type": "number", "minimum": 0, "maximum": 1},
                    "source_credibility": {"type": "string", "enum": ["alta", "media", "baixa"]},
                    "image_url": {"type": "string"},
                    "source": {"type": "string"},
                    "source_country": {"type": "string"},
                    "url": {"type": "string", "format": "uri"},
                    "canonical_url": {"type": "string", "format": "uri"},
                    "published_at": {"type": "string", "format": "date-time"},
                    "processed_at": {"type": "string", "format": "date-time"},
                    "processed_by": {"type": "string"},
                    "article_image": {"type": "string"},
                    "article_sitename": {"type": "string"}
                }
            }
        }
    }
}

def validate_json_schema(data: dict, schema: dict) -> tuple:
    """Valida dados contra schema JSON (implementação simples sem dependências externas)"""
    # Validação básica dos campos obrigatórios
    for field in schema.get("required", []):
        if field not in data:
            return False, f"Campo obrigatório em falta: {field}"

    # Valida tipo do objeto
    if schema.get("type") == "object" and not isinstance(data, dict):
        return False, "Esperado objeto"

    # Valida propriedades
    props = schema.get("properties", {})
    for key, prop_schema in props.items():
        if key not in data:
            continue
        value = data[key]
        expected_type = prop_schema.get("type")
        if expected_type == "string" and not isinstance(value, str):
            return False, f"Campo {key}: esperado string, recebeu {type(value).__name__}"
        elif expected_type == "integer" and not isinstance(value, int):
            return False, f"Campo {key}: esperado integer, recebeu {type(value).__name__}"
        elif expected_type == "number" and not isinstance(value, (int, float)):
            return False, f"Campo {key}: esperado number, recebeu {type(value).__name__}"
        elif expected_type == "array" and not isinstance(value, list):
            return False, f"Campo {key}: esperado array, recebeu {type(value).__name__}"
        elif expected_type == "object" and not isinstance(value, dict):
            return False, f"Campo {key}: esperado object, recebeu {type(value).__name__}"

        # Valida enum
        if "enum" in prop_schema and value not in prop_schema["enum"]:
            return False, f"Campo {key}: valor '{value}' não está em {prop_schema['enum']}"

        # Valida array items
        if expected_type == "array" and "items" in prop_schema:
            item_schema = prop_schema["items"]
            if isinstance(item_schema, dict) and item_schema.get("type") == "object":
                for item in value:
                    if isinstance(item, dict):
                        # Valida required fields do item
                        for req_field in item_schema.get("required", []):
                            if req_field not in item:
                                return False, f"Item em {key} falta campo obrigatório: {req_field}"

    return True, "OK"

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

INPUT_FILE = "site/data/news_processed.json"
ARCHIVE_FILE = "site/data/news_archive.json"  # Arquivo histórico
OUTPUT_FILE = "site/data/news_final.json"     # O que o site lê (igual ao archive)

# Retenção: 6 meses
RETENTION_DAYS = 180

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
}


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


def parse_date(dt_str: str) -> datetime:
    """Parse data ISO com fallback"""
    if not dt_str:
        return datetime.min
    try:
        # Remove Z e parse
        dt_str = dt_str.replace("Z", "+00:00")
        return datetime.fromisoformat(dt_str)
    except Exception:
        return datetime.min


def is_within_retention(dt_str: str, retention_days: int = RETENTION_DAYS) -> bool:
    """Verifica se notícia está dentro do período de retenção"""
    dt = parse_date(dt_str)
    if dt == datetime.min:
        return True  # Se não tem data, mantém
    cutoff = datetime.now(dt.tzinfo) - timedelta(days=retention_days) if dt.tzinfo else datetime.now() - timedelta(days=retention_days)
    return dt >= cutoff


def load_archive(archive_path: str) -> list:
    """Carrega arquivo histórico existente"""
    if os.path.exists(archive_path):
        try:
            with open(archive_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("news", [])
        except Exception as e:
            logger.warning(f"⚠️ Erro a ler archive: {e}")
    return []


def save_archive(news_list: list, archive_path: str):
    """Guarda arquivo histórico"""
    os.makedirs(os.path.dirname(archive_path), exist_ok=True)

    # Extrai listas únicas para filtros do frontend
    categories = sorted(list(set(n.get("category", "") for n in news_list if n.get("category"))))
    leagues = sorted(list(set(n.get("league", "") for n in news_list if n.get("league"))))
    clubs = sorted(list(set(c for n in news_list for c in n.get("clubs", []))))
    sources = sorted(list(set(n.get("source", "") for n in news_list if n.get("source"))))
    countries = sorted(list(set(n.get("source_country", "") for n in news_list if n.get("source_country"))))

    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(news_list),
        "filters": {
            "categories": categories,
            "leagues": leagues,
            "clubs": clubs,
            "sources": sources,
            "countries": countries
        },
        "category_labels": CATEGORY_LABELS,
        "category_colors": CATEGORY_COLORS,
        "news": news_list
    }

    with open(archive_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info(f"💾 Archive guardado: {len(news_list)} notícias -> {archive_path}")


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


def validate_and_sanitize(news: dict) -> dict:
    """Valida e sanitiza campos da notícia"""
    # Campos obrigatórios
    if not news.get("title") or not news.get("url"):
        return None

    canonical_url = canonicalize_url(news.get("url", ""))

    return {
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
        "image_url": sanitize_html(news.get("image_url", "") or news.get("article_image", "")),
        "source": sanitize_html(news.get("source", "")),
        "source_country": sanitize_html(news.get("source_country", "")),
        "url": sanitize_html(news.get("url", "")),
        "canonical_url": canonical_url,
        "published_at": news.get("published_at", ""),
        "processed_at": news.get("processed_at", ""),
        "processed_by": news.get("processed_by", ""),
        # Campos extra do scraping
        "article_image": sanitize_html(news.get("article_image", "")),
        "article_sitename": sanitize_html(news.get("article_sitename", "")),
    }


def merge_into_archive(new_articles: list, archive: list) -> list:
    """Merge novas notícias no arquivo, deduplicando por canonical_url"""
    # Mapa do archive existente: canonical_url -> artigo
    archive_map = {}
    for article in archive:
        curl = article.get("canonical_url") or canonicalize_url(article.get("url", ""))
        if curl:
            archive_map[curl] = article

    merged_count = 0
    skipped_count = 0

    for new_article in new_articles:
        curl = new_article.get("canonical_url") or canonicalize_url(new_article.get("url", ""))

        if curl in archive_map:
            # Já existe - verifica se a nova é mais completa (tem content IA)
            existing = archive_map[curl]
            existing_has_content = bool(existing.get("content", "").strip())
            new_has_content = bool(new_article.get("content", "").strip())

            if new_has_content and not existing_has_content:
                # Nova tem conteúdo IA, substitui
                archive_map[curl] = new_article
                merged_count += 1
                logger.info(f"🔄 Atualizado (com conteúdo IA): {new_article.get('title', '')[:60]}")
            elif new_has_content and existing_has_content:
                # Ambas têm conteúdo - mantém a mais recente
                new_date = parse_date(new_article.get("published_at", ""))
                existing_date = parse_date(existing.get("published_at", ""))
                if new_date > existing_date:
                    archive_map[curl] = new_article
                    merged_count += 1
            else:
                skipped_count += 1
        else:
            # Nova notícia
            archive_map[curl] = new_article
            merged_count += 1

    logger.info(f"📊 Merge: {merged_count} adicionadas/atualizadas, {skipped_count} duplicadas ignoradas")
    return list(archive_map.values())


def filter_by_retention(news_list: list, retention_days: int = RETENTION_DAYS) -> list:
    """Filtra notícias fora do período de retenção"""
    cutoff = datetime.now() - timedelta(days=retention_days)
    filtered = []
    removed = 0

    for news in news_list:
        # Usa published_at ou processed_at
        date_str = news.get("published_at") or news.get("processed_at") or ""
        if is_within_retention(date_str, retention_days):
            filtered.append(news)
        else:
            removed += 1

    if removed:
        logger.info(f"🗑️ Removidas {removed} notícias antigas (>{retention_days} dias)")
    return filtered


def generate_final(archive: list, output_path: str):
    """Gera ficheiro final para o site (igual ao archive mas com metadados)"""
    # Ordena por data (mais recente primeiro)
    sorted_news = sorted(
        archive,
        key=lambda x: x.get("published_at") or x.get("processed_at", ""),
        reverse=True
    )

    # Extrai listas únicas para filtros do frontend
    categories = sorted(list(set(n.get("category", "") for n in sorted_news if n.get("category"))))
    leagues = sorted(list(set(n.get("league", "") for n in sorted_news if n.get("league"))))
    clubs = sorted(list(set(c for n in sorted_news for c in n.get("clubs", []))))
    sources = sorted(list(set(n.get("source", "") for n in sorted_news if n.get("source"))))
    countries = sorted(list(set(n.get("source_country", "") for n in sorted_news if n.get("source_country"))))

    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(sorted_news),
        "filters": {
            "categories": categories,
            "leagues": leagues,
            "clubs": clubs,
            "sources": sources,
            "countries": countries
        },
        "category_labels": CATEGORY_LABELS,
        "category_colors": CATEGORY_COLORS,
        "news": sorted_news
    }

    # Valida schema JSON antes de gravar
    is_valid, error = validate_json_schema(output, NEWS_SCHEMA)
    if not is_valid:
        logger.error(f"❌ Validação JSON Schema falhou: {error}")
        raise ValueError(f"Output inválido: {error}")

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info(f"✅ Final gerado: {len(sorted_news)} notícias -> {output_path}")
    logger.info(f"📊 Filtros: {len(categories)} categorias, {len(leagues)} ligas, {len(clubs)} clubes, {len(sources)} fontes")


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default=INPUT_FILE)
    parser.add_argument("--archive", default=ARCHIVE_FILE)
    parser.add_argument("--output", default=OUTPUT_FILE)
    parser.add_argument("--retention-days", type=int, default=RETENTION_DAYS)
    args = parser.parse_args()

    logger.info("📦 A iniciar publicação + arquivo histórico...")

    # 1. Carrega archive existente
    archive = load_archive(args.archive)
    logger.info(f"📚 Archive atual: {len(archive)} notícias")

    # 2. Carrega novas notícias processadas
    logger.info(f"📂 A ler: {args.input}")
    with open(args.input, "r", encoding="utf-8") as f:
        input_data = json.load(f)

    new_articles_raw = input_data.get("news", [])
    logger.info(f"📰 Novas notícias a processar: {len(new_articles_raw)}")

    # 3. Valida e sanitiza novas
    validated_new = []
    for news in new_articles_raw:
        validated = validate_and_sanitize(news)
        if validated:
            validated_new.append(validated)
        else:
            logger.warning(f"⚠️ Notícia inválida ignorada: {news.get('title', '')[:50]}")

    logger.info(f"✅ Novas válidas: {len(validated_new)}")

    # 4. Merge no archive
    merged_archive = merge_into_archive(validated_new, archive)

    # 5. Filtra por retenção (6 meses)
    filtered_archive = filter_by_retention(merged_archive, args.retention_days)

    # 6. Guarda archive actualizado
    save_archive(filtered_archive, args.archive)

    # 7. Gera ficheiro final para o site
    generate_final(filtered_archive, args.output)

    logger.info("✅ Publicação + arquivo concluída!")


if __name__ == "__main__":
    main()