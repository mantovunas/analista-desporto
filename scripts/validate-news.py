#!/usr/bin/env python3
# ============================================
# validate-news.py - Validação + Deduplicação de notícias
# Lê de --input, escreve em --output (site/data/news_validated.json)
# ============================================

import os
import sys
import json
import logging
import argparse
from datetime import datetime, timezone, timedelta
from difflib import SequenceMatcher

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================
# THRESHOLDS
# ============================================
SIMILARITY_THRESHOLD = 0.85
TIME_WINDOW_HOURS = 24
MIN_SIMILARITY_TITLE = 0.75
MIN_SIMILARITY_CONTENT = 0.70

VALID_CATEGORIES_SET = {
    "ultimas_noticias", "portugal", "transferencias", "internacional",
    "champions_league", "europa_league", "premier_league", "la_liga",
    "serie_a", "bundesliga", "ligue_1", "selecoes", "futebol_feminino"
}

VALID_NEWS_TYPES_SET = {"confirmado", "rumor", "especulacao", "oficial"}
VALID_RELIABILITY_SET = {"alta", "media", "baixa"}
VALID_SOURCE_CREDIBILITY_SET = {"alta", "media", "baixa"}


def parse_datetime_aware(dt_str: str):
    """Parseia data ISO e devolve datetime com timezone (UTC se não tiver)"""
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


def similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def normalize_title(title: str) -> str:
    import re
    text = title.lower()
    text = re.sub(r'\d+', '', text)
    text = re.sub(r'[^\w\s]', ' ', text)
    stopwords = {'o','a','os','as','um','uma','uns','umas','de','da','do','das','dos','e','em','no','na','nos','nas',
                 'para','por','com','sem','sob','sobre','entre','após','antes','depois','durante','contra','desde','até'}
    text = re.sub(r'\b(' + '|'.join(stopwords) + r')\b', ' ', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text


def titles_similar(a: str, b: str) -> bool:
    a_norm = normalize_title(a)
    b_norm = normalize_title(b)
    sim = SequenceMatcher(None, a, b).ratio()
    if sim >= 0.85:
        return True
    words_a = set(a_norm.split())
    words_b = set(b_norm.split())
    if not words_a or not words_b:
        return False
    intersection = words_a & words_b
    union = words_a | words_b
    jaccard = len(intersection) / len(union) if union else 0
    return jaccard >= 0.6


def time_diff_hours(dt1: str, dt2: str) -> float:
    dt1_parsed = parse_datetime_aware(dt1)
    dt2_parsed = parse_datetime_aware(dt2)
    if not dt1_parsed or not dt2_parsed:
        return float('inf')
    return abs((dt1_parsed - dt2_parsed).total_seconds()) / 3600


def are_duplicates(news1: dict, news2: dict) -> bool:
    if similarity(news1.get("title", ""), news2.get("title", "")) >= SIMILARITY_THRESHOLD:
        return True
    if news1.get("url") == news2.get("url"):
        return True
    if similarity(news1.get("title", ""), news2.get("title", "")) >= MIN_SIMILARITY_TITLE:
        dt1 = news1.get("published_at") or news1.get("processed_at")
        dt2 = news2.get("published_at") or news2.get("processed_at")
        if time_diff_hours(dt1, dt2) <= TIME_WINDOW_HOURS:
            return True
    return False


def group_duplicates(news_list: list) -> list:
    groups = []
    used = set()
    for i, news1 in enumerate(news_list):
        if i in used:
            continue
        group = [news1]
        used.add(i)
        for j, news2 in enumerate(news_list):
            if j in used or j <= i:
                continue
            if are_duplicates(news1, news2):
                group.append(news2)
                used.add(j)
        groups.append(group)
    return groups


def merge_duplicate_group(group: list) -> dict:
    if len(group) == 1:
        return group[0]
    group.sort(key=lambda x: x.get("published_at") or x.get("processed_at", ""), reverse=True)
    base = max(group, key=lambda x: len(x.get("summary", "")) + len(x.get("subtitle", "")))
    sources = []
    urls = []
    for news in group:
        if news.get("source"):
            sources.append(news.get("source", ""))
        if news.get("url"):
            urls.append(news.get("url"))
    merged = group[0].copy()
    merged["sources"] = list(set(sources))
    merged["urls"] = list(set(urls))
    merged["merged_from"] = len(group)
    merged["merged_at"] = datetime.now(timezone.utc).isoformat()
    return merged


def validate_news(news: dict) -> tuple:
    """Valida notícia individual - retorna (is_valid, errors)"""
    errors = []

    # Ignora None ou não-dict
    if news is None or not isinstance(news, dict):
        return False, ["Item é None ou não é dict"]

    # Campos obrigatórios
    for field in ["title", "url", "source"]:
        if not news.get(field):
            errors.append(f"Campo obrigatório em falta: {field}")

    if not news.get("title", "").strip():
        errors.append("Título vazio")

    url = news.get("url", "")
    if url and not (url.startswith("http://") or url.startswith("https://")):
        errors.append("URL inválida")

    category = news.get("category", "")
    if category and category not in VALID_CATEGORIES_SET:
        errors.append(f"Categoria inválida: {category}")

    news_type = news.get("news_type", "")
    if news_type and news_type not in VALID_NEWS_TYPES_SET:
        errors.append(f"Tipo de notícia inválido: {news_type}")

    reliability = news.get("reliability", "")
    if reliability and reliability not in VALID_RELIABILITY_SET:
        errors.append(f"Confiabilidade inválida: {reliability}")

    source_cred = news.get("source_credibility", "")
    if source_cred and source_cred not in VALID_SOURCE_CREDIBILITY_SET:
        errors.append(f"Credibilidade da fonte inválida: {source_cred}")

    # Datas válidas
    for date_field in ["published_at", "processed_at"]:
        dt_str = news.get(date_field)
        if dt_str:
            if parse_datetime_aware(dt_str) is None:
                errors.append(f"Data inválida: {date_field}={dt_str}")

    # Score confiabilidade - protegido contra null/texto
    score = news.get("reliability_score")
    if score is not None:
        try:
            score_val = float(score)
            if not (0 <= score_val <= 1):
                errors.append("reliability_score deve estar entre 0 e 1")
        except (ValueError, TypeError):
            errors.append("reliability_score deve ser número")

    return len(errors) == 0, errors


def deduplicate_news(news_list: list) -> list:
    groups = group_duplicates(news_list)
    deduplicated = []
    for group in groups:
        if len(group) == 1:
            deduplicated.append(group[0])
        else:
            deduplicated.append(merge_duplicate_group(group))
    return deduplicated


def filter_recent_news(news_list: list, hours: int = 168) -> list:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    recent = []
    for news in news_list:
        dt_str = news.get("published_at") or news.get("processed_at")
        dt = parse_datetime_aware(dt_str)
        if dt and dt >= cutoff:
            recent.append(news)
        elif not dt:
            recent.append(news)
    return recent


def sort_by_relevance(news_list: list) -> list:
    def relevance_score(news):
        score = 0
        try:
            reliability = float(news.get("reliability_score", 0))
            score += reliability * 30
        except (ValueError, TypeError):
            pass

        news_type = news.get("news_type", "")
        type_scores = {"oficial": 30, "confirmado": 25, "rumor": 15, "especulacao": 10}
        score += type_scores.get(news_type, 0)

        source_cred = news.get("source_credibility", "")
        cred_scores = {"alta": 20, "media": 10, "baixa": 5}
        score += cred_scores.get(source_cred, 0)

        dt = parse_datetime_aware(news.get("published_at") or news.get("processed_at", ""))
        if dt:
            hours_ago = (datetime.now(timezone.utc) - dt).total_seconds() / 3600
            if hours_ago < 1:
                score += 20
            elif hours_ago < 6:
                score += 15
            elif hours_ago < 24:
                score += 10
            elif hours_ago < 72:
                score += 5

        sources = news.get("sources", [])
        score += min(len(sources) * 5, 20)
        return score

    return sorted(news_list, key=relevance_score, reverse=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="site/data/news_processed.json")
    parser.add_argument("--output", default="site/data/news_validated.json")
    args = parser.parse_args()

    logger.info(f"📂 A ler: {args.input}")

    with open(args.input, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 A validar {len(news_list)} notícias...")

    # 1. Validação item a item com try/except
    valid_news = []
    for i, news in enumerate(news_list):
        try:
            is_valid, errors = validate_news(news)
            if not news or not isinstance(news, dict):
                logger.warning(f"⚠️ Item {i} ignorado: não é dict válido")
                continue
            if not news.get("title") or not news.get("url"):
                logger.warning(f"⚠️ Item {i} ignorado: sem título ou URL")
                continue
            if is_valid:
                valid_news.append(news)
            else:
                logger.warning(f"⚠️ {news.get('title', '')[:50]}: {errors}")
        except Exception as e:
            logger.warning(f"⚠️ Erro a validar item {i}: {e} - item ignorado")
            continue

    logger.info(f"✅ Válidas: {len(valid_news)}/{len(news_list)}")

    # 2. Filtra recentes (últimos 7 dias)
    recent = filter_recent_news(valid_news, hours=168)
    logger.info(f"📅 Recentes (7 dias): {len(recent)}")

    # 3. Deduplicação
    deduplicated = deduplicate_news(recent)
    logger.info(f"🔄 Após deduplicação: {len(recent)} -> {len(deduplicated)}")

    # 4. Ordena por relevância
    sorted_news = sort_by_relevance(deduplicated)

    # Guarda resultado em news_validated.json
    output = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "total": len(sorted_news),
        "news": sorted_news
    }

    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info(f"✅ Validação concluída: {len(sorted_news)} notícias finais")
    logger.info(f"💾 Guardado em: {args.output}")


if __name__ == "__main__":
    main()