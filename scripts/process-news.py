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
from datetime import datetime
from typing import Dict, List, Optional

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================
# CONFIGURAÇÃO
# ============================================
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "google/gemma-2-9b-it:free")
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

# Limites
MAX_TOKENS = 2000
TEMPERATURE = 0.3
MAX_RETRIES = 3
RETRY_DELAY = 5

INPUT_FILE = "site/data/news.json"
OUTPUT_FILE = "site/data/news_processed.json"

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
5. Se a fonte não fornecer informação suficiente, gera apenas um pequeno resumo e indica a fonte original.
6. Identifica SEMPRE a fonte original em cada notícia.
7. Não apresentes a avaliação automática como verificação jornalística humana.
8. Quando existirem fontes contraditórias, assinala a divergência.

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
  "tags": ["tag1", "tag2"],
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
- "transferencias"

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
9. Reliability: alta/media/baixa
9. News_type: confirmado/rumor/especulacao/oficial
10. Tags: 3-5 tags
10. Reliability_score: 0.0-1.0
11. Source_credibility: alta/media/baixa
11. Image_url: "" (vazio por agora)
12. Related_news_ids: []

DEVOLVE APENAS JSON VÁLIDO, SEM TEXTO ADICIONAL."""


def call_openrouter(prompt: str, max_retries=3) -> Optional[dict]:
    """Chama OpenRouter API com retry"""
    if not os.getenv("OPENROUTER_API_KEY"):
        logger.warning("⚠️ OPENROUTER_API_KEY não definida - a saltar IA")
        return None

    headers = {
        "Authorization": f"Bearer {os.getenv('OPENROUTER_API_KEY')}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/mantovunas/analista-desporto",
        "X-Title": "Analista Desporto News Processor"
    }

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
        "title": news.get("title", ""),
        "summary": news.get("summary", ""),
        "source": news.get("source", ""),
        "url": news.get("url", ""),
        "published_at": news.get("published_at", ""),
        "leagues": news.get("leagues", []),
        "country": news.get("source_country", "")
    }

    # Chama IA
    result = call_openrouter(news)

    if result:
        # Merge com dados originais
        processed = {**news, **result}
        processed["processed_at"] = datetime.now().isoformat()
        processed["processed_by"] = "openrouter"
        return processed
    else:
        # Fallback: dados básicos sem IA
        logger.warning(f"IA falhou para: {news.get('title', '')[:50]}")
        fallback = {
            **news,
            "processed_at": datetime.now().isoformat(),
            "processed_by": "fallback",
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
        return fallback


def categorize_news(news: dict) -> str:
    """Categoriza notícia baseada em keywords"""
    text = f"{news.get('title', '')} {news.get('summary', '')}".lower()

    if any(k in text.lower() for k in ["transferência", "transfer", "mercado", "contratação", "empréstimo", "contrataç"]):
        return "transferencias"
    elif any(k in news.get("leagues", []) for k in ["champions league", "champions league"]):
        return "champions_league"
    elif any(k in news.get("leagues", []) for k in ["europa league"]):
        return "europa_league"
    elif any(k in news.get("leagues", []) for k in ["premier league"]):
        return "premier_league"
    elif any(k in news.get("leagues", []) for k in ["la liga", "laliga"]):
        return "la_liga"
    elif any(k in news.get("leagues", []) for k in ["serie a"]):
        return "serie_a"
    elif any(k in news.get("leagues", []) for k in ["bundesliga"]):
        return "bundesliga"
    elif any(k in news.get("leagues", []) for k in ["liga portugal", "primeira liga"]):
        return "portugal"
    elif any(k in text for k in ["seleção", "seleções", "euro", "mundial", "world cup", "euro"]):
        return "selecoes"
    elif "feminino" in text or "feminina" in text:
        return "futebol_feminino"
    elif any(k in text for k in ["transferência", "transfer", "mercado", "contratação", "empréstimo"]):
        return "transferencias"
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
        "tottenham": "Tottenham", "newcastle": "Newcastle", "liverpool": "Liverpool",
        "real madrid": "Real Madrid", "barcelona": "Barcelona", "atletico": "Atlético",
        "bayern": "Bayern", "dortmund": "Dortmund", "psg": "PSG", "psg": "PSG",
        "psg": "PSG", "psg": "PSG"
    }
    for key, name in club_keywords.items():
        if key in text.lower():
            clubs.append(name)
    return list(set(clubs))


def process_all_news(input_file: str, output_file: str):
    """Processa todas as notícias do ficheiro input"""
    logger.info(f"📂 A ler: {input_file}")

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 A processar {len(news_list)} notícias...")

    processed = []
    for i, news in enumerate(news_list):
        logger.info(f"📰 [{i+1}/{len(news_list)}] {news.get('title', '')[:60]}")
        processed_news = process_news(news)
        processed.append(processed_news)

        # Rate limiting
        time.sleep(1)

    # Guarda resultado
    output = {
        "updated_at": datetime.now().isoformat(),
        "total": len(processed),
        "news": processed
    }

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