#!/usr/bin/env python3
# ============================================
# process-news.py - Processamento de notícias com OpenRouter IA
# ============================================

import os
import sys
import json
import requests
import time
import logging
from datetime import datetime, date
from typing import Dict, List, Optional

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================
# CONFIGURAÇÃO
# ============================================
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "google/gemma-2-9b-it:free")

# Limites
MAX_TOKENS = 2000
TEMPERATURE = 0.3
MAX_RETRIES = 3
RETRY_DELAY = 5

# Limites diários
MAX_DAILY_REQUESTS = 30
MAX_PER_RUN = 5

INPUT_FILE = "site/data/news.json"
OUTPUT_FILE = "site/data/news_processed.json"
USAGE_FILE = "site/data/openrouter_usage.json"

# ============================================
# CONTADOR DIÁRIO
# ============================================
def load_usage() -> dict:
    """Carrega contador de uso do OpenRouter"""
    if os.path.exists(USAGE_FILE):
        try:
            with open(USAGE_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"date": "", "count": 0}

def save_usage(usage: dict):
    """Guarda contador de uso"""
    os.makedirs(os.path.dirname(USAGE_FILE), exist_ok=True)
    with open(USAGE_FILE, "w", encoding="utf-8") as f:
        json.dump(usage, f, ensure_ascii=False, indent=2)

def check_and_increment_usage(n: int = 1) -> bool:
    """Verifica se pode fazer n pedidos, incrementa contador. Retorna True se OK."""
    today = date.today().isoformat()
    usage = load_usage()

    # Reset se novo dia
    if usage.get("date") != today:
        usage = {"date": today, "count": 0}

    if usage["count"] + n > MAX_DAILY_REQUESTS:
        logger.warning(f"⚠️ Limite diário atingido: {usage['count']}/{MAX_DAILY_REQUESTS} (novo dia = reset)")
        return False

    usage["count"] += n
    save_usage(usage)
    logger.info(f"📊 Uso OpenRouter hoje: {usage['count']}/{MAX_DAILY_REQUESTS}")
    return True

# ============================================
# PROMPT EDITORIAL
# ============================================
SYSTEM_PROMPT = """És um editor de desporto especializado em futebol, a escrever em português de Portugal (europeu).
A tua tarefa é processar notícias brutas de futebol e transformá-las em artigos editoriais profissionais.

REGRAS FUNDAMENTAIS:
1. NUNCA inventes factos, declarações, resultados, transferências, datas ou informações.
2. NUNCA apresentes rumores como factos.
3. NUNCA afirmes que uma notícia está confirmada sem evidência clara na fonte.
4. NUNCA inventes citações ou atribuições.
5. Distingue SEMPRE: factos confirmados vs rumores vs especulação.
6. Se a fonte não fornecer informação suficiente, gera apenas um pequeno resumo e indica a fonte original.
7. Identifica SEMPRE a fonte original em cada notícia.
8. Não apresentes a avaliação automática como verificação jornalística humana.
9. Quando existirem fontes contraditórias, assinala a divergência.

FORMATO DE SAÍDA (JSON):
{
  "id": "string",
  "title": "Título original em PT-PT",
  "subtitle": "Subtítulo/resumo curto",
  "summary": "Resumo claro e profissional (2-3 frases)",
  "content": "Artigo completo se houver info suficiente, senão string vazia",
  "category": "categoria",
  "league": "liga/competição",
  "clubs": ["clube1", "clube2"],
  "players": ["jogador1", "jogador2"],
  "tags": ["tag1", "tag2"],
  "reliability": "alta|media|baixa",
  "news_type": "confirmado|rumor|especulacao|oficial",
  "reliability_score": 0.0-1.0,
  "source_credibility": "alta|media|baixa",
  "image_url": "url_da_imagem_se_disponivel",
  "related_news_ids": ["id1", "id2"]
}

CATEGORIAS VÁLIDAS:
- "ultimas_noticias"
- "portugal"
- "transferencias"
- "internacional"
- "champions_league"
- "europa_league"
- "premier_league"
- "la_liga"
- "serie_a"
- "bundesliga"
- "selecoes"
- "futebol_feminino"

TIPOS DE NOTÍCIA VÁLIDOS:
- "confirmado" - facto verificado, oficial
- "rumor" - não confirmado, fonte não oficial
- "especulacao" - análise/opinião sem confirmação
- "oficial" - comunicado oficial do clube/entidade
"""

USER_PROMPT_TEMPLATE = """Processa a seguinte notícia bruta de futebol e devolve APENAS o JSON estruturado conforme especificado.

NOTÍCIA BRUTA:
Título: {title}
Resumo: {summary}
Fonte: {source}
URL: {url}
Publicada: {published_at}
Liga(s): {leagues}
País: {country}

REGRAS:
1. Título em português de Portugal (PT-PT)
2. Subtítulo: 1 frase resumo
3. Summary: 2-3 frases, linguagem jornalística PT-PT
4. Content: artigo completo se info suficiente, senão ""
5. Category: uma das categorias válidas
6. League: liga/competição principal
7. Clubs: lista de clubes mencionados
8. Players: lista de jogadores mencionados
9. Tags: 3-5 tags relevantes
10. Reliability: alta/media/baixa
11. News_type: confirmado/rumor/especulacao/oficial
12. Reliability_score: 0.0-1.0
13. Source_credibility: alta/media/baixa
14. Image_url: "" (vazio por agora)
15. Related_news_ids: []

DEVOLVE APENAS JSON VÁLIDO, SEM TEXTO ADICIONAL."""


def call_openrouter(prompt: dict) -> Optional[dict]:
    """Chama OpenRouter API com retry"""
    if not os.getenv("OPENROUTER_API_KEY"):
        logger.warning("⚠️ OPENROUTER_API_KEY não definida - a saltar IA")
        return None

    payload = {
        "model": os.getenv("OPENROUTER_MODEL", "google/gemma-2-9b-it:free"),
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": USER_PROMPT_TEMPLATE.format(
                title=prompt.get("title", ""),
                summary=prompt.get("summary", ""),
                source=prompt.get("source", ""),
                url=prompt.get("url", ""),
                published_at=prompt.get("published_at", ""),
                leagues=", ".join(prompt.get("leagues", [])),
                country=prompt.get("country", "")
            )}
        ],
        "max_tokens": 2000,
        "temperature": 0.3,
        "response_format": {"type": "json_object"}
    }

    for attempt in range(3):
        try:
            response = requests.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {os.getenv('OPENROUTER_API_KEY')}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://github.com/mantovunas/analista-desporto",
                    "X-Title": "Analista Desporto News Processor"
                },
                json=payload,
                timeout=60
            )

            if response.status_code == 429:
                wait = 2 ** (attempt + 1) * 5
                logger.warning(f"Rate limited, a aguardar {wait}s...")
                time.sleep(wait)
                continue

            response.raise_for_status()
            result = response.json()
            content = result["choices"][0]["message"]["content"]

            # Tenta parse JSON
            try:
                return json.loads(content)
            except json.JSONDecodeError:
                logger.warning(f"Resposta não é JSON válido: {content[:200]}")
                continue

        except requests.exceptions.RequestException as e:
            logger.warning(f"Tentativa {attempt+1} falhou: {e}")
            if attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            return None

    return None


def process_news(news_item: dict) -> dict:
    """Processa uma notícia com IA"""
    # Prepara prompt
    prompt_data = {
        "title": news_item.get("title", ""),
        "summary": news_item.get("summary", ""),
        "source": news_item.get("source", ""),
        "url": news_item.get("url", ""),
        "published_at": news_item.get("published_at", ""),
        "leagues": news_item.get("leagues", []),
        "country": news_item.get("source_country", "")
    }

    # Chama IA
    result = call_openrouter(prompt_data)

    if result:
        # Merge com dados originais
        processed = {**news_item, **result}
        processed["processed_at"] = datetime.now().isoformat()
        processed["processed_by"] = "openrouter"
        return processed
    else:
        # Fallback: dados básicos sem IA
        logger.warning(f"IA falhou para: {news_item.get('title', '')[:50]}")
        fallback = {
            **news_item,
            "processed_at": datetime.now().isoformat(),
            "processed_by": "fallback",
            "title": news_item.get("title", ""),
            "subtitle": news_item.get("summary", "")[:100],
            "summary": news_item.get("summary", "")[:200],
            "content": "",
            "category": categorize_news(news_item),
            "league": extract_league(news_item),
            "clubs": extract_clubs(news_item),
            "players": [],
            "tags": [],
            "reliability": "baixa",
            "news_type": "especulacao",
            "reliability_score": 0.3,
            "source_credibility": "media",
            "tags": [],
            "related_news_ids": []
        }
        return fallback


def categorize_news(news: dict) -> str:
    """Categoriza notícia baseada em keywords"""
    text = f"{news.get('title', '')} {news.get('summary', '')}".lower()

    if any(k in text for k in ["transferência", "transfer", "mercado", "contratação", "empréstimo", "contrataç"]):
        return "transferencias"
    elif any("champions league" in l.lower() for l in news.get("leagues", [])):
        return "champions_league"
    elif any("europa league" in l.lower() for l in news.get("leagues", [])):
        return "europa_league"
    elif any("premier league" in l.lower() for l in news.get("leagues", [])):
        return "premier_league"
    elif any("la liga" in l.lower() or "laliga" in l.lower() for l in news.get("leagues", [])):
        return "la_liga"
    elif any("serie a" in l.lower() for l in news.get("leagues", [])):
        return "serie_a"
    elif any("bundesliga" in l.lower() for l in news.get("leagues", [])):
        return "bundesliga"
    elif any("liga portugal" in l.lower() or "primeira liga" in l.lower() for l in news.get("leagues", [])):
        return "portugal"
    elif any(k in text for k in ["seleção", "seleções", "euro", "mundial", "world cup"]):
        return "selecoes"
    elif "feminino" in text or "feminina" in text:
        return "futebol_feminino"
    else:
        return "ultimas_noticias"


def extract_league(news: dict) -> str:
    leagues = news.get("leagues", [])
    if leagues:
        return leagues[0]
    return ""


def extract_clubs(news: dict) -> list:
    """Extrai nomes de clubes do texto"""
    text = f"{news.get('title', '')} {news.get('summary', '')}".lower()
    clubs = []
    club_keywords = {
        "benfica": "Benfica", "porto": "Porto", "sporting": "Sporting",
        "braga": "Braga", "guimaraes": "Vitória SC", "boavista": "Boavista",
        "arsenal": "Arsenal", "chelsea": "Chelsea", "liverpool": "Liverpool",
        "manchester city": "Manchester City", "manchester united": "Manchester United",
        "tottenham": "Tottenham", "newcastle": "Newcastle",
        "real madrid": "Real Madrid", "barcelona": "Barcelona", "atletico": "Atlético",
        "bayern": "Bayern", "dortmund": "Dortmund", "psg": "PSG",
        "inter": "Inter", "milan": "Milan", "juventus": "Juventus", "napoli": "Napoli",
        "roma": "Roma", "lazio": "Lazio", "atalanta": "Atalanta"
    }
    for key, name in club_keywords.items():
        if key in text:
            clubs.append(name)
    return list(set(clubs))


def process_all_news(input_file: str, output_file: str):
    """Processa todas as notícias do ficheiro input"""
    logger.info(f"📂 A ler: {input_file}")

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 Notícias disponíveis: {len(news_list)}")

    # Limita a MAX_PER_RUN notícias por execução
    news_to_process = news_list[:MAX_PER_RUN]
    logger.info(f"📰 A processar {len(news_to_process)} notícias (máx {MAX_PER_RUN} por run)")

    # Verifica se pode fazer os pedidos
    if not check_and_increment_usage(len(news_to_process)):
        logger.error("❌ Limite diário excedido. A saltar processamento.")
        # Guarda as não processadas para próxima run
        remaining = news_list[MAX_PER_RUN:]
        if remaining:
            logger.info(f"⏳ {len(remaining)} notícias ficam para próxima execução")
        # Escreve ficheiro vazio ou só com fallback
        processed = []
        for news in news_to_process:
            fallback = {
                **news,
                "processed_at": datetime.now().isoformat(),
                "processed_by": "fallback_quota",
                "title": news.get("title", ""),
                "subtitle": news.get("summary", "")[:100],
                "summary": news.get("summary", "")[:200],
                "content": "",
                "category": categorize_news(news),
                "league": extract_league(news),
                "clubs": extract_clubs(news),
                "players": [],
                "tags": [],
                "reliability": "baixa",
                "news_type": "especulacao",
                "reliability_score": 0.3,
                "source_credibility": "media",
                "tags": [],
                "related_news_ids": []
            }
            processed.append(fallback)
    else:
        # Processa com IA
        processed = []
        for i, news in enumerate(news_to_process):
            logger.info(f"📰 [{i+1}/{len(news_to_process)}] {news.get('title', '')[:60]}")
            processed_news = process_news(news)
            processed.append(processed_news)

            # Rate limiting entre pedidos
            time.sleep(2)

    # Guarda resultado
    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(processed),
        "news": processed
    }

    os.makedirs(os.path.dirname(output_file), exist_ok=True)
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    logger.info(f"✅ Processadas {len(processed)} notícias -> {output_file}")


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="site/data/news.json")
    parser.add_argument("--output", default="site/data/news_processed.json")
    args = parser.parse_args()

    logger.info("🤖 A iniciar processamento IA...")
    process_all_news(args.input, args.output)
    logger.info("✅ Processamento concluído!")


if __name__ == "__main__":
    main()