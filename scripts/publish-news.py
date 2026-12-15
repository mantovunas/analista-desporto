#!/usr/bin/env python3
# ============================================
# publish-news.py - Gera arquivo final + mantém arquivo histórico (60 dias, max 300)
# Lê de news_validated.json, escreve news_final.json e news_archive.json
# ============================================

import os
import sys
import json
import logging
import argparse
from datetime import datetime, timezone, timedelta
from urllib.parse import urlparse, parse_qs, urlencode

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

INPUT_FILE = "site/data/news_validated.json"
ARCHIVE_FILE = "site/data/news_archive.json"
OUTPUT_FILE = "site/data/news_final.json"

RETENTION_DAYS = 60
MAX_ARCHIVE_ITEMS = 300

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


def parse_datetime_aware(dt_str: str):
    if not dt_str:
        return None
    try:
        dt_str = dt_str.replace("Z", "+00:00")
        dt = datetime.fromisoformat(dt_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def is_within_retention(dt_str: str, retention_days: int = RETENTION_DAYS) -> bool:
    dt = parse_datetime_aware(dt_str)
    if dt is None:
        return True
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)
    return dt >= cutoff


def load_archive(archive_path: str) -> list:
    if os.path.exists(archive_path):
        try:
            with open(archive_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("news", [])
        except Exception as e:
            logger.warning(f"⚠️ Erro a ler archive: {e}")
    return []


def save_archive(news_list: list, archive_path: str):
    os.makedirs(os.path.dirname(archive_path), exist_ok=True)

    categories = sorted(list(set(n.get("category", "") for n in news_list if n.get("category"))))
    leagues = sorted(list(set(n.get("league", "") for n in news_list if n.get("league"))))
    clubs = sorted(list(set(c for n in news_list for c in n.get("clubs", []))))
    sources = sorted(list(set(n.get("source", "") for n in news_list if n.get("source"))))
    countries = sorted(list(set(n.get("source_country", "") for n in news_list if n.get("source_country"))))

    output = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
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


def sanitize_text(text: str) -> str:
    """Sanitiza texto: remove apenas caracteres de controlo e limita tamanho.
    NÃO remove aspas nem apóstrofos - o escape faz-se no site (escHtml)."""
    if not text:
        return ""
    # Remove caracteres de controlo (exceto \n, \r, \t)
    text = re.sub(r'[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]', '', text)
    # Limita tamanho
    if len(text) > 50000:
        text = text[:50000]
    return text


def validate_and_sanitize(news: dict) -> dict:
    """Valida e sanitiza campos da notícia - com try/except por item"""
    try:
        if not news or not isinstance(news, dict):
            return None
        if not news.get("title") or not news.get("url"):
            return None

        # Valida URL e image_url começam por https://
        url = news.get("url", "")
        if url and not url.startswith("https://"):
            logger.warning(f"⚠️ URL não é HTTPS: {url}")
            return None

        image_url = news.get("image_url", "") or news.get("article_image", "")
        if image_url and not image_url.startswith("https://"):
            logger.warning(f"⚠️ image_url não é HTTPS: {image_url}")
            image_url = ""

        canonical_url = canonicalize_url(url)

        # reliability_score protegido
        try:
            reliability_score = float(news.get("reliability_score", 0.3))
            if not (0 <= reliability_score <= 1):
                reliability_score = 0.3
        except (ValueError, TypeError):
            reliability_score = 0.3

        return {
            "id": news.get("id", ""),
            "title": sanitize_text(news.get("title", "")),
            "subtitle": sanitize_text(news.get("subtitle", "")),
            "summary": sanitize_text(news.get("summary", "")),
            "content": sanitize_text(news.get("content", "")),  # pode vir vazio
            "category": news.get("category", "ultimas_noticias"),
            "league": sanitize_text(news.get("league", "")),
            "clubs": [sanitize_text(c) for c in news.get("clubs", [])],
            "players": [sanitize_text(p) for p in news.get("players", [])],
            "tags": [sanitize_text(t) for t in news.get("tags", [])],
            "reliability": news.get("reliability", "baixa"),
            "news_type": news.get("news_type", "especulacao"),
            "reliability_score": reliability_score,
            "source_credibility": news.get("source_credibility", "media"),
            "image_url": sanitize_text(image_url),
            "source": sanitize_text(news.get("source", "")),
            "source_country": sanitize_text(news.get("source_country", "")),
            "url": sanitize_text(url),
            "canonical_url": canonical_url,
            "published_at": news.get("published_at", ""),
            "processed_at": news.get("processed_at", ""),
            "processed_by": news.get("processed_by", ""),
            "article_image": sanitize_text(news.get("article_image", "")),
            "article_sitename": sanitize_text(news.get("article_sitename", "")),
        }
    except Exception as e:
        logger.warning(f"⚠️ Erro a sanitizar notícia: {e}")
        return None


# Mapa de normalização PT-BR -> PT-PT para arquivo histórico
ARCHIVE_NORMALIZE_MAP = {
    "brasileirão": "campeonato brasileiro", "brasileirao": "campeonato brasileiro",
    "brasileirã": "campeonato brasileiro",
    "técnico": "treinador", "técnicos": "treinadores",
    "gol": "golo", "gols": "golos",
    "time": "equipa", "times": "equipas",
    "temporada": "época", "temporadas": "épocas",
    "rodada": "jornada", "rodadas": "jornadas",
    "elenco": "plantel",
    "atacante": "avançado", "atacantes": "avançados",
    "meia": "médio", "meias": "médios",
    "zagueiro": "defesa", "zagueiros": "defesas",
    "goleiro": "guarda-redes", "goleiros": "guarda-redes",
    "arquibancada": "bancada",
    "ingresso": "bilhete", "ingressos": "bilhetes",
    "tabela": "classificação",
    "rebaixamento": "descida de divisão", "rebaixado": "despromovido", "rebaixados": "despromovidos",
    "acesso": "subida de divisão",
    "copa": "taça", "copas": "taças",
    "cartola": "fantasy", "mitar": "escolher",
    "escalado": "convocado", "escalados": "convocados",
    "libertadores": "taça libertadores",
    "copa do brasil": "taça do brasil",
}


def normalize_archive_text(text: str) -> str:
    """Normaliza termos PT-BR para PT-PT no arquivo histórico"""
    if not text:
        return text
    result = text
    for br, pt in ARCHIVE_NORMALIZE_MAP.items():
        pattern = r'(?<!\w)' + re.escape(br) + r'(?!\w)'
        result = re.sub(pattern, pt, result, flags=re.IGNORECASE)
    # Remove URLs (com ou sem protocolo, incluindo paths relativos)
    result = re.sub(r'https?://\S+', '', result)
    result = re.sub(r'(?:www\.)?[a-zA-Z0-9-]+\.(?:com|pt|br|org|net)(?:/\S*)?', '', result)
    # Remove paths tipo "br/futebol/..." ou "www. br/futebol/..."
    result = re.sub(r'(?:www\.\s*)?[a-z]{2,3}/[a-zA-Z0-9\-_/]+', '', result)
    # Fix residual "tecnico" em URLs (ex: "troca-tecnico-vendas" -> "troca-treinador-vendas")
    result = re.sub(r'(?<=[\-/])tecnico(?=[\-/]|$)', 'treinador', result, flags=re.IGNORECASE)
    result = re.sub(r'\s+', ' ', result).strip()
    return result


def normalize_archive_article(article: dict) -> dict:
    """Normaliza todos os campos de texto de um artigo do arquivo"""
    normalized = article.copy()
    for field in ["title", "subtitle", "summary", "content", "league"]:
        if field in normalized and normalized[field]:
            normalized[field] = normalize_archive_text(normalized[field])
    # Normaliza tags
    if "tags" in normalized and normalized["tags"]:
        normalized["tags"] = [normalize_archive_text(t) for t in normalized["tags"]]
    return normalized


def merge_into_archive(new_articles: list, archive: list) -> list:
    archive_map = {}
    for article in archive:
        # Normaliza artigo do arquivo histórico
        normalized = normalize_archive_article(article)
        curl = normalized.get("canonical_url") or canonicalize_url(normalized.get("url", ""))
        if curl:
            archive_map[curl] = normalized

    merged_count = 0
    skipped_count = 0
    normalized_existing = 0

    for new_article in new_articles:
        curl = new_article.get("canonical_url") or canonicalize_url(new_article.get("url", ""))

        if curl in archive_map:
            existing = archive_map[curl]
            existing_has_content = bool(existing.get("content", "").strip())
            new_has_content = bool(new_article.get("content", "").strip())

            if new_has_content and not existing_has_content:
                archive_map[curl] = new_article
                merged_count += 1
                logger.info(f"🔄 Atualizado (com conteúdo): {new_article.get('title', '')[:60]}")
            elif new_has_content and existing_has_content:
                new_date = parse_datetime_aware(new_article.get("published_at", ""))
                existing_date = parse_datetime_aware(existing.get("published_at", ""))
                if new_date and existing_date and new_date > existing_date:
                    archive_map[curl] = new_article
                    merged_count += 1
            else:
                # Duplicado: substitui pela versão normalizada do arquivo
                archive_map[curl] = existing  # existing já está normalizado
                normalized_existing += 1
                skipped_count += 1
        else:
            archive_map[curl] = new_article
            merged_count += 1

    logger.info(f"📊 Merge: {merged_count} adicionadas/atualizadas, {skipped_count} duplicadas ignoradas, {normalized_existing} existentes normalizadas")
    return list(archive_map.values())


def filter_by_retention(news_list: list, retention_days: int = RETENTION_DAYS) -> list:
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)
    filtered = []
    removed = 0
    for news in news_list:
        date_str = news.get("published_at") or news.get("processed_at") or ""
        if is_within_retention(date_str, retention_days):
            filtered.append(news)
        else:
            removed += 1
    if removed:
        logger.info(f"🗑️ Removidas {removed} notícias antigas (>{retention_days} dias)")
    return filtered


def limit_archive_size(news_list: list, max_items: int = MAX_ARCHIVE_ITEMS) -> list:
    if len(news_list) <= max_items:
        return news_list
    # Ordena por data (mais recente primeiro) e corta
    sorted_news = sorted(
        news_list,
        key=lambda x: x.get("published_at") or x.get("processed_at", ""),
        reverse=True
    )
    removed = len(sorted_news) - max_items
    logger.info(f"📏 Archive limitado a {max_items} notícias ({removed} removidas)")
    return sorted_news[:max_items]



# ---- Só PT-PT: notícias por reescrever que continuem noutra língua não vão para o site ----
import re as _re
_ES = set("el los las una unos unas y pero también porque según esta este fue han sus del más su tras está ha ser sobre entre desde donde cuando hasta muy como después año años partido equipo jugador rueda prensa nuevo nueva vuelve puerta dice ante contra en resumen primera segunda final jornada gana pierde".split())
_EN = set("the and with will has have his her their after against which said says of to in is for on as at by from was were be are it this that how what could would not but about over into up out he she they who more than new before keeping isn't".split())
_PT = set("de o a os as que não um uma do da dos das para com em na no nos nas foi é se por mais ao à pelo pela são já mas como ter tem após sobre entre até também seu sua seus suas pelos pelas está estão ser será vai vão há muito".split())
_BR = _re.compile(r"\b(gol|gols|golaço|time|times|torcida|torcedor|técnico|rodada|placar|elenco|goleiro|atacante|zagueiro|fenômeno|equipe|rebaixamento)\b", _re.I)
_NAOFUT = _re.compile(r"\b(futebol americano|NBA|NFL|NHL|MLB|WNBA|Celtics|Grizzlies|Lakers|Warriors|Knicks|Super Bowl|Fórmula 1|MotoGP|andebol|basquetebol|voleibol|hóquei|ciclismo|G20)\b", _re.I)

def lingua_pt(t: str) -> bool:
    if _re.search(r"[ñ¿¡]", t): return False
    w = _re.findall(r"[a-záéíóúâêôãõàç']+", t.lower())
    if len(w) < 3: return True
    es = sum(x in _ES for x in w); en = sum(x in _EN for x in w); pt = sum(x in _PT for x in w)
    if es >= 2 and es >= pt * .7: return False
    if en >= 2 and en >= pt * .7: return False
    if len(w) <= 8 and pt == 0 and (en >= 1 or es >= 1): return False
    return True

def so_pt_pt(n: dict) -> bool:
    txt = (n.get("title") or "") + ". " + (n.get("summary") or n.get("subtitle") or "")
    if _NAOFUT.search(n.get("title") or ""): return False
    if not lingua_pt(txt): return False
    if n.get("processed_by") in ("fallback", None, "") and (_BR.search(txt) or "brasil" in (n.get("source") or "").lower()): return False
    return True

def generate_final(archive: list, output_path: str):
    _antes = len(archive)
    archive = [n for n in archive if so_pt_pt(n)]
    logger.info(f"🇵🇹 Filtro PT-PT: {_antes - len(archive)} notícias fora de PT-PT ficaram de fora do site")
    sorted_news = sorted(
        archive,
        key=lambda x: x.get("published_at") or x.get("processed_at", ""),
        reverse=True
    )

    categories = sorted(list(set(n.get("category", "") for n in sorted_news if n.get("category"))))
    leagues = sorted(list(set(n.get("league", "") for n in sorted_news if n.get("league"))))
    clubs = sorted(list(set(c for n in sorted_news for c in n.get("clubs", []))))
    sources = sorted(list(set(n.get("source", "") for n in sorted_news if n.get("source"))))
    countries = sorted(list(set(n.get("source_country", "") for n in sorted_news if n.get("source_country"))))

    output = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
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

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info(f"✅ Final gerado: {len(sorted_news)} notícias -> {output_path}")
    logger.info(f"📊 Filtros: {len(categories)} categorias, {len(leagues)} ligas, {len(clubs)} clubes, {len(sources)} fontes")


def main():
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

    # 2. Carrega novas notícias validadas
    logger.info(f"📂 A ler: {args.input}")
    with open(args.input, "r", encoding="utf-8") as f:
        input_data = json.load(f)

    new_articles_raw = input_data.get("news", [])
    logger.info(f"📰 Novas notícias a processar: {len(new_articles_raw)}")

    # 3. Valida e sanitiza novas (com try/except por item)
    validated_new = []
    for news in new_articles_raw:
        try:
            validated = validate_and_sanitize(news)
            if validated:
                validated_new.append(validated)
            else:
                logger.warning(f"⚠️ Notícia inválida ignorada: {news.get('title', '')[:50]}")
        except Exception as e:
            logger.warning(f"⚠️ Erro a processar notícia: {e} - ignorada")
            continue

    logger.info(f"✅ Novas válidas: {len(validated_new)}")

    # 4. Merge no archive
    merged_archive = merge_into_archive(validated_new, archive)

    # 5. Filtra por retenção (60 dias)
    filtered_archive = filter_by_retention(merged_archive, args.retention_days)

    # 6. Limita tamanho do archive (max 300)
    final_archive = limit_archive_size(filtered_archive, MAX_ARCHIVE_ITEMS)

    # 7. Guarda archive actualizado
    save_archive(final_archive, args.archive)

    # 8. Gera ficheiro final para o site
    generate_final(final_archive, args.output)

    logger.info("✅ Publicação + arquivo concluída!")


if __name__ == "__main__":
    import re
    main()