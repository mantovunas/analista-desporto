#!/usr/bin/env python3
# ============================================
# validate-news.py - Validação + Deduplicação de notícias
# ============================================

import os
import sys
import json
import logging
from datetime import datetime, timedelta
from difflib import SequenceMatcher
from collections import defaultdict

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

INPUT_FILE = "site/data/news_processed.json"
OUTPUT_FILE = "site/data/news_final.json"

# ============================================
# THRESHOLDS
# ============================================
SIMILARITY_THRESHOLD = 0.85      # Similaridade título para duplicados
TIME_WINDOW_HOURS = 24           # Janela temporal para considerar mesmo evento
MIN_SIMILARITY_TITLE = 0.75      # Similaridade mínima título
MIN_SIMILARITY_CONTENT = 0.70    # Similaridade conteúdo

# Categorias válidas
VALID_CATEGORIES = {
    "ultimas_noticias", "portugal", "transferencias", "internacional",
    "champions_league", "europa_league", "premier_league", "la_liga",
    "serie_a", "bundesliga", "selecoes", "futebol_feminino", "transferencias"
}

VALID_NEWS_TYPES = {"confirmado", "rumor", "especulacao", "oficial"}
VALID_CATEGORIES_SET = {
    "ultimas_noticias", "portugal", "transferencias", "internacional",
    "champions_league", "europa_league", "premier_league", "la_liga",
    "serie_a", "bundesliga", "selecoes", "futebol_feminino", "transferencias"
}

VALID_NEWS_TYPES_SET = {"confirmado", "rumor", "especulacao", "oficial"}


def similarity(a: str, b: str) -> float:
    """Calcula similaridade entre duas strings (0-1)"""
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def normalize_text(text: str) -> str:
    """Normaliza texto para comparação"""
    import unicodedata
    text = text.lower()
    text = text.replace("ã", "a").replace("á", "a").replace("à", "a")
    text = text.replace("é", "e").replace("é", "e").replace("ê", "e")
    text = text.replace("í", "i").replace("ó", "o").replace("ô", "o")
    text = text.replace("õ", "o").replace("ú", "u").replace("ç", "c")
    text = text.replace("ñ", "n")
    return text


def parse_datetime(dt_str: str):
    """Parseia data ISO"""
    if not dt_str:
        return None
    try:
        # Remove Z e parseia
        dt_str = dt_str.replace("Z", "+00:00")
        return datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
    except:
        return None


def normalize_title(title: str) -> str:
    """Normaliza título para comparação"""
    import re
    text = title.lower()
    # Remove pontuação, números, palavras comuns
    text = re.sub(r'\d+', '', text)
    text = re.sub(r'[^\w\s]', ' ', text)
    text = re.sub(r'\b(o|a|os|as|um|uma|uns|umas|de|da|do|das|dos|e|em|no|na|nos|nas|para|por|com|sem|sob|sobre|entre|após|antes|depois|durante|contra|desde|até|perto|longe|perto|perto)\b', ' ', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text


def titles_similar(a: str, b: str, threshold=0.75) -> bool:
    """Verifica se dois títulos são similares"""
    a_norm = normalize_title(a)
    b_norm = normalize_title(b)

    # Similaridade geral
    sim = SequenceMatcher(None, a, b).ratio()
    if sim >= 0.85:
        return True

    # Palavras-chave em comum
    words_a = set(normalize_title(a).split())
    words_b = set(normalize_title(b).split())
    if not words_a or not words_b:
        return False

    intersection = words_a & words_b
    union = words_a | words_b
    jaccard = len(intersection) / len(union) if union else 0

    return jaccard >= 0.6


def time_diff_hours(dt1: str, dt2: str) -> float:
    """Diferença em horas entre duas datas ISO"""
    dt1_parsed = parse_datetime(dt1)
    dt2_parsed = parse_datetime(dt2)
    if not dt1_parsed or not dt2_parsed:
        return float('inf')
    return abs((dt1_parsed - dt2_parsed).total_seconds()) / 3600


def parse_datetime(dt_str):
    if not dt_str:
        return None
    try:
        return datetime.fromisoformat(dt_str.replace("Z", "+00:00").replace("Z", "+00:00"))
    except:
        return None


def extract_clubs(text: str) -> set:
    """Extrai nomes de clubes do texto"""
    clubs = set()
    text_lower = text.lower()

    club_keywords = {
        "benfica": "Benfica", "porto": "Porto", "sporting": "Sporting",
        "braga": "Braga", "guimaraes": "Vitória SC", "boavista": "Boavista",
        "arsenal": "Arsenal", "chelsea": "Chelsea", "liverpool": "Liverpool",
        "manchester city": "Manchester City", "manchester united": "Manchester United",
        "tottenham": "Tottenham", "newcastle": "Newcastle United",
        "liverpool": "Liverpool", "arsenal": "Arsenal", "chelsea": "Chelsea",
        "everton": "Everton", "newcastle": "Newcastle United",
        "brighton": "Brighton", "fulham": "Fulham", "west ham": "West Ham",
        "newcastle": "Newcastle United", "nottm forest": "Nottingham Forest",
        "leicester": "Leicester", "wolves": "Wolves", "palace": "Crystal Palace",
        "villa": "Aston Villa", "bournemouth": "Bournemouth", "brentford": "Brentford",
        "burnley": "Burnley", "sheffield": "Sheffield United", "luton": "Luton",
        "real madrid": "Real Madrid", "barcelona": "Barcelona", "atletico": "Atlético Madrid",
        "sevilla": "Sevilla", "valencia": "Valencia", "villarreal": "Villarreal",
        "sociedad": "Real Sociedad", "betis": "Betis", "athletic": "Athletic",
        "bayern": "Bayern Munich", "dortmund": "Borussia Dortmund",
        "leverkusen": "Bayer Leverkusen", "leipzig": "RB Leipzig",
        "frankfurt": "Eintracht Frankfurt", "wolfsburg": "Wolfsburg",
        "stuttgart": "Stuttgart", "freiburg": "SC Freiburg",
        "psg": "PSG", "paris": "PSG", "marseille": "Marseille",
        "lyon": "Lyon", "monaco": "Monaco", "nice": "Nice", "lille": "Lille",
        "lens": "Lens", "rennes": "Rennes", "reims": "Reims",
        "benfica": "Benfica", "porto": "Porto", "sporting": "Sporting",
        "braga": "Braga", "guimaraes": "Vitória SC", "boavista": "Boavista",
        "casa pia": "Casa Pia", "estoril": "Estoril", "famalicao": "Famalicão",
        "farense": "Farense", "gil vicente": "Gil Vicente", "rio ave": "Rio Ave",
        "santa clara": "Santa Clara", "tondela": "Tondela",
        "portimonense": "Portimonense", "bragantino": "Bragantino",
        "palmeiras": "Palmeiras", "corinthians": "Corinthians",
        "flamengo": "Flamengo", "fluminense": "Fluminense",
        "santos": "Santos", "sao paulo": "São Paulo", "vasco": "Vasco",
        "internacional": "Internacional", "gremio": "Grêmio",
        "atletico mineiro": "Atlético Mineiro", "atletico paranaense": "Athletico Paranaense",
        "bahia": "Bahia", "ceara": "Ceará", "fortaleza": "Fortaleza",
        "goias": "Goiás", "america mg": "América MG", "avai": "Avaí",
        "juventude": "Juventude", "coritiba": "Coritiba", "chapecoense": "Chapecoense",
        "sport": "Sport", "vitoria": "Vitória", "atletico goianiense": "Atlético GO",
        "juventude": "Juventude", "cuiaba": "Cuiabá"
    }

    found = set()
    text_lower = text.lower()
    for key, name in club_keywords.items():
        if key in text.lower():
            clubs.add(name)
    return clubs


def parse_datetime(dt_str: str):
    if not dt_str:
        return None
    try:
        dt_str = dt_str.replace("Z", "+00:00")
        return datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
    except:
        return None


def similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def are_duplicates(news1: dict, news2: dict) -> bool:
    """Verifica se duas notícias são duplicatas (mesmo evento)"""
    # Mesmo título (muito similar)
    if similarity(news1.get("title", ""), news2.get("title", "")) >= SIMILARITY_THRESHOLD:
        return True

    # Mesmo URL
    if news1.get("url") == news2.get("url"):
        return True

    # Mesmo título normalizado + tempo próximo
    title1 = news1.get("title", "")
    title2 = news2.get("title", "")
    if similarity(news1.get("title", ""), news2.get("title", "")) >= MIN_SIMILARITY_TITLE:
        # Verifica janela temporal
        dt1 = news1.get("published_at") or news1.get("processed_at")
        dt2 = news2.get("published_at") or news2.get("processed_at")
        if time_diff_hours(
            news1.get("published_at") or news1.get("processed_at", ""),
            news2.get("published_at") or news2.get("processed_at", "")
        ) <= TIME_WINDOW_HOURS:
            return True

    return False


def group_duplicates(news_list: list) -> list:
    """Agrupa notícias duplicadas em clusters"""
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
    """Funde grupo de duplicatas numa única notícia"""
    if len(group) == 1:
        return group[0]

    # Ordena por data (mais recente primeiro)
    group.sort(key=lambda x: x.get("published_at") or x.get("processed_at", ""), reverse=True)

    # Base = notícia mais completa/receente
    base = max(group, key=lambda x: len(x.get("content", "")) + len(x.get("summary", "")))

    # Fundir fontes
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
    merged["merged_at"] = datetime.now().isoformat()

    return merged


def validate_news(news: dict) -> tuple:
    """Valida notícia e retorna (is_valid, errors)"""
    errors = []

    # Campos obrigatórios
    required = ["title", "url", "source"]
    for field in ["title", "url", "source"]:
        if not news.get(field):
            errors.append(f"Campo obrigatório em falta: {field}")

    # Título não vazio
    if not news.get("title", "").strip():
        errors.append("Título vazio")

    # URL válida
    url = news.get("url", "")
    if url and not (url.startswith("http://") or url.startswith("https://")):
        errors.append("URL inválida")

    # Categoria válida
    category = news.get("category", "")
    if category and category not in VALID_CATEGORIES_SET:
        errors.append(f"Categoria inválida: {category}")

    # News type válido
    news_type = news.get("news_type", "")
    if news_type and news_type not in VALID_NEWS_TYPES_SET:
        errors.append(f"Tipo de notícia inválido: {news_type}")

    # Datas válidas
    for date_field in ["published_at", "processed_at"]:
        dt_str = news.get(date_field)
        if dt_str:
            try:
                datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
            except:
                errors.append(f"Data inválida: {date_field}={dt_str}")

    # Confiabilidade
    reliability = news.get("reliability", "")
    if reliability and reliability not in ["alta", "media", "baixa"]:
        errors.append(f"Confiabilidade inválida: {reliability}")

    # News type válido
    news_type = news.get("news_type", "")
    if news_type and news_type not in ["confirmado", "rumor", "especulacao", "oficial"]:
        errors.append(f"News type inválido: {news_type}")

    # Score confiabilidade
    score = news.get("reliability_score")
    if score is not None:
        try:
            score_val = float(score)
            if not (0 <= score_val <= 1):
                errors.append("reliability_score deve estar entre 0 e 1")
        except:
            errors.append("reliability_score deve ser número")

    return len(errors) == 0, errors


def deduplicate_news(news_list: list) -> list:
    """Remove duplicatas e funde grupos"""
    # Agrupa duplicatas
    groups = group_duplicates(news_list)

    # Funde cada grupo
    deduplicated = []
    for group in groups:
        if len(group) == 1:
            deduplicated.append(group[0])
        else:
            merged = merge_duplicate_group(group)
            deduplicated.append(merged)

    return deduplicated


def filter_recent_news(news_list: list, hours: int = 168) -> list:
    """Filtra notícias das últimas N horas (padrão 7 dias)"""
    cutoff = datetime.now() - timedelta(hours=hours)
    recent = []

    for news in news_list:
        dt_str = news.get("published_at") or news.get("processed_at")
        dt = parse_datetime(news.get("published_at") or news.get("processed_at", ""))
        if dt and dt >= cutoff:
            recent.append(news)
        elif not dt:
            # Sem data - inclui por segurança
            recent.append(news)

    return recent


def sort_by_relevance(news_list: list) -> list:
    """Ordena por relevância (score + data)"""
    def relevance_score(news):
        score = 0
        # Score de confiabilidade
        reliability = news.get("reliability_score", 0)
        score += reliability * 30

        # Tipo de notícia
        news_type = news.get("news_type", "")
        type_scores = {"oficial": 30, "confirmado": 25, "rumor": 15, "especulacao": 10}
        score += type_scores.get(news.get("news_type", ""), 0)

        # Fonte credível
        source_cred = news.get("source_credibility", "")
        cred_scores = {"alta": 20, "media": 10, "baixa": 5}
        score += cred_scores.get(news.get("source_credibility", ""), 0)

        # Recência
        dt = parse_datetime(news.get("published_at") or news.get("processed_at", ""))
        if dt:
            hours_ago = (datetime.now() - dt).total_seconds() / 3600
            if hours_ago < 1:
                score += 20
            elif hours_ago < 6:
                score += 15
            elif hours_ago < 24:
                score += 10
            elif hours_ago < 72:
                score += 5

        # Número de fontes
        sources = news.get("sources", [])
        score += min(len(sources) * 5, 20)

        return score

    return sorted(news_list, key=relevance_score, reverse=True)


def main(input_file="site/data/news_processed.json", output_file="site/data/news_final.json"):
    logger.info(f"📂 A ler: {input_file}")

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 A validar {len(news_list)} notícias...")

    # 1. Validação
    valid_news = []
    for news in news_list:
        is_valid, errors = validate_news(news)
        if not news.get("title"):
            continue
        if not news.get("url"):
            continue
        valid_news.append(news)
        if errors:
            logger.warning(f"⚠️ {news.get('title', '')[:50]}: {errors}")

    logger.info(f"✅ Válidas: {len(valid_news)}/{len(news_list)}")

    # 2. Filtra recentes (últimos 7 dias)
    recent = filter_recent_news(valid_news, hours=168)  # 7 dias
    logger.info(f"📅 Recentes (7 dias): {len(recent)}")

    # 3. Deduplicação
    deduplicated = deduplicate_news(recent)
    logger.info(f"🔄 Após deduplicação: {len(recent)} -> {len(deduplicated)}")

    # 3. Ordena por relevância
    sorted_news = sort_by_relevance(deduplicated)

    # Guarda resultado
    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(deduplicated),
        "news": deduplicated
    }

    with open("site/data/news_final.json", "w", encoding="utf-8") as f:
        json.dump({"updated_at": datetime.now().isoformat(), "total": len(deduplicated), "news": deduplicated}, f, ensure_ascii=False, indent=2)

    logger.info(f"✅ Validação concluída: {len(deduplicated)} notícias finais")
    logger.info(f"💾 Guardado em: site/data/news_final.json")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
    main()