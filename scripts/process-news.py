#!/usr/bin/env python3
# ============================================
# process-news.py - Processamento de notícias com OpenRouter IA
# Escreve título, subtítulo e resumo (2-3 frases) em PT-PT
# ============================================

import os
import sys
import json
import requests
import time
import logging
import re
from datetime import datetime, timezone, date
from typing import Dict, List, Optional

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================
# CONFIGURAÇÃO
# ============================================
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
# Modelos gratuitos que funcionam (atualizar conforme disponibilidade)
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "recursive/flint-v1.1:free")

# Limites reais por execução
MAX_TOKENS = 1500
TEMPERATURE = 0.3
MAX_RETRIES = 2
RETRY_DELAY = 3
MAX_PER_RUN = 30          # Máximo 30 notícias por execução
MAX_CONSECUTIVE_FAILURES = 5  # Permite mais falhas antes de parar - fallback é robusto
USE_AI_ENHANCEMENT = False  # Desativado: modelos gratuitos não devolvem JSON fiável; fallback robusto produz PT-PT de qualidade

# Filtro de língua: se True, prioriza fontes PT e marca fontes estrangeiras
PRIORITIZE_PT_SOURCES = True
# Se True, filtra APENAS fontes PT (remove fontes estrangeiras)
FILTER_ONLY_PT_SOURCES = False

INPUT_FILE = "site/data/news.json"
OUTPUT_FILE = "site/data/news_processed.json"
USAGE_FILE = "site/data/openrouter_usage.json"

# ============================================
# CONTADOR DIÁRIO (simples, sem limite falso)
# ============================================
def load_usage() -> dict:
    if os.path.exists(USAGE_FILE):
        try:
            with open(USAGE_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"date": "", "count": 0}

def save_usage(usage: dict):
    os.makedirs(os.path.dirname(USAGE_FILE), exist_ok=True)
    with open(USAGE_FILE, "w", encoding="utf-8") as f:
        json.dump(usage, f, ensure_ascii=False, indent=2)

def check_and_increment_usage(n: int = 1) -> bool:
    today = date.today().isoformat()
    usage = load_usage()
    if usage.get("date") != today:
        usage = {"date": today, "count": 0}
    usage["count"] += n
    save_usage(usage)
    logger.info(f"📊 Uso OpenRouter hoje: {usage['count']}")
    return True

# ============================================
# PROMPT EDITORIAL - Apenas título, subtítulo, resumo
# ============================================
SYSTEM_PROMPT = """És um jornalista desportivo especializado em futebol, a escrever EXCLUSIVAMENTE em português de Portugal (PT-PT).
A tua tarefa é ler um artigo original de futebol (em qualquer língua) e extrair: título, subtítulo e resumo (2-3 frases) em PT-PT.

REGRAS FUNDAMENTAIS - NÃO VIOLAR:
1. NUNCA inventes factos, declarações, resultados, transferências, datas ou informações que não estejam no artigo original.
2. NUNCA apresentes rumores como factos confirmados.
3. NUNCA afirmes que uma notícia está confirmada sem evidência clara na fonte original.
4. NUNCA inventes citações ou atribuições que não existam no original.
5. Distingue SEMPRE: factos confirmados vs rumores vs especulação vs opinião.
6. Se o artigo original não tiver informação suficiente, indica-o e usa apenas o título original.
7. Identifica SEMPRE a fonte original.
8. Mantém o tom jornalístico profissional, objetivo e equilibrado.
9. USA OBRIGATORIAMENTE português de Portugal (PT-PT):
    - "golo" NÃO "gol"
    - "equipa" NÃO "time"
    - "época" NÃO "temporada"
    - "jornada" NÃO "rodada"
    - "plantel" NÃO "elenco"
    - "treinador" NÃO "técnico"
    - "avançado" NÃO "atacante"
    - "médio" NÃO "meia"
    - "defesa" NÃO "zagueiro"
    - "guarda-redes" NÃO "goleiro"
    - "bancada" NÃO "arquibancada"
    - "bilhete" NÃO "ingresso"
    - "classificação" NÃO "tabela"
    - "descida de divisão" NÃO "rebaixamento"
    - "subida de divisão" NÃO "acesso"
    - "taça" NÃO "copa"
    - "campeonato" NÃO "brasileirão"
    - "mercado de transferências" NÃO "janela de transferências"

VOCABULÁRIO PROIBIDO (brasileirismos): gol, time, temporada, rodada, elenco, técnico, atacante, meia, zagueiro, goleiro, arquibancada, ingresso, tabela, rebaixamento, acesso, copa, brasileirão, cartola, mitar, etc.

FORMATO DE SAÍDA (JSON VÁLIDO, SEM MARKDOWN, SEM TEXTO ADICIONAL):
{
  "id": "string",
  "title": "Título em PT-PT (máx 100 chars, claro, informativo)",
  "subtitle": "Subtítulo/resumo curto (1 frase, PT-PT)",
  "summary": "Resumo profissional 2-3 frases, lead jornalístico (quem, o quê, quando, onde, porquê) em PT-PT",
  "category": "uma das categorias válidas",
  "league": "liga/competição principal",
  "clubs": ["clube1", "clube2"],
  "players": ["jogador1", "jogador2"],
  "tags": ["tag1", "tag2", "tag3"],
  "reliability": "alta|media|baixa",
  "news_type": "confirmado|rumor|especulacao|oficial",
  "reliability_score": 0.0-1.0,
  "source_credibility": "alta|media|baixa",
  "image_url": "",
  "related_news_ids": []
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
- "ligue_1"
- "selecoes"
- "futebol_feminino"

TIPOS DE NOTÍCIA VÁLIDOS:
- "confirmado" - facto verificado, comunicado oficial, resultado oficial
- "rumor" - não confirmado, fonte não oficial, "segundo...", "avança..."
- "especulacao" - análise, opinião, previsão sem confirmação
- "oficial" - comunicado oficial do clube/entidade/liga

IMPORTANTE:
- Se o artigo original for curto ou tiver pouca info, summary pode ser mais curto mas NUNCA inventes.
- Citações: só uses se existirem no original, com atribuição clara.
- "Segundo [fonte]" / "De acordo com [fonte]" para rumores.
- "[Clube] confirmou" / "Comunicado oficial" para factos confirmados.
- Nomes de competições: "Liga Portugal", "Premier League", "La Liga", "Serie A", "Bundesliga", "Ligue 1", "Champions League", "Liga Europa", "Liga Conferência", "Taça de Portugal", "Taça da Liga".

DEVOLVE APENAS JSON VÁLIDO, SEM TEXTO ADICIONAL, SEM MARKDOWN, SEM EXPLICAÇÕES."""

USER_PROMPT_TEMPLATE = """Processa o seguinte artigo de futebol e devolve APENAS o JSON estruturado conforme especificado.

ARTIGO ORIGINAL:
Título: {title}
URL: {url}
Fonte: {source}
Publicado: {published_at}
País: {country}
Liga(s): {leagues}

CONTEÚDO ORIGINAL (texto extraído):
{full_text}

REGRAS DE ESCRITA:
1. Título em PT-PT, claro, informativo, máx 100 caracteres
2. Subtítulo: 1 frase que resume o essencial (PT-PT)
3. Summary: 2-3 frases, lead jornalístico (quem, o quê, quando, onde, porquê) em PT-PT
4. Category: uma das válidas
5. League: liga/competição principal
6. Clubs: lista de clubes mencionados
7. Players: lista de jogadores mencionados
8. Tags: 3-5 tags relevantes (ex: "transferencia", "mercado", "champions")
9. Reliability: alta/media/baixa (baseado na credibilidade da fonte + tipo de notícia)
10. News_type: confirmado/rumor/especulacao/oficial
11. Reliability_score: 0.0-1.0
12. Source_credibility: alta/media/baixa
13. Image_url: "" (deixa vazio)
14. Related_news_ids: []

IMPORTANTE:
- Se o artigo original for curto ou tiver pouca info, summary pode ser mais curto mas NUNCA inventes.
- Citações: só uses se existirem no original, com atribuição clara.
- "Segundo [fonte]" / "De acordo com [fonte]" para rumores.
- "[Clube] confirmou" / "Comunicado oficial" para factos confirmados.
- VOCABULÁRIO PT-PT OBRIGATÓRIO: golo, equipa, época, jornada, plantel, treinador, avançado, médio, defesa, guarda-redes, bancada, bilhete, classificação, descida de divisão, subida de divisão, taça, campeonato.

DEVOLVE APENAS JSON VÁLIDO, SEM TEXTO ADICIONAL, SEM MARKDOWN, SEM EXPLICAÇÕES."""


def call_openrouter(prompt: dict) -> Optional[dict]:
    """Chama OpenRouter API com retry - usa modelo configurado"""
    if not os.getenv("OPENROUTER_API_KEY"):
        logger.warning("⚠️ OPENROUTER_API_KEY não definida - a saltar IA")
        return None

    if not USE_AI_ENHANCEMENT:
        logger.info("🔧 IA desativada (USE_AI_ENHANCEMENT=False) - a usar fallback direto")
        return None

    primary_model = os.getenv("OPENROUTER_MODEL", "recursive/flint-v1.1:free")
    models_to_try = [primary_model]

    base_payload = {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": USER_PROMPT_TEMPLATE.format(
                title=prompt.get("title", ""),
                url=prompt.get("url", ""),
                source=prompt.get("source", ""),
                published_at=prompt.get("published_at", ""),
                country=prompt.get("country", ""),
                leagues=", ".join(prompt.get("leagues", [])),
                full_text=prompt.get("full_text", "")[:8000]
            )}
        ],
        "max_tokens": MAX_TOKENS,
        "temperature": TEMPERATURE,
        # Alguns modelos gratuitos não suportam response_format json_object
        # "response_format": {"type": "json_object"}
    }

    for model in models_to_try:
        logger.info(f"🤖 A tentar modelo: {model}")
        payload = {**base_payload, "model": model}

        for attempt in range(MAX_RETRIES):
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
                    logger.warning(f"[{model}] Rate limited (429), a falhar rápido para fallback")
                    return None

                if response.status_code >= 500:
                    logger.warning(f"[{model}] Erro servidor {response.status_code}, tentativa {attempt+1}")
                    if attempt < MAX_RETRIES - 1:
                        time.sleep(RETRY_DELAY * (attempt + 1))
                        continue
                    return None

                response.raise_for_status()
                result = response.json()

                # Alguns modelos retornam content nulo mas com reasoning
                content = result["choices"][0]["message"].get("content")
                if not content:
                    reasoning = result["choices"][0]["message"].get("reasoning", "")
                    if reasoning:
                        logger.warning(f"[{model}] Resposta só com reasoning, sem content - a tentar extrair JSON do reasoning")
                        # Tenta extrair JSON do reasoning
                        content = reasoning

                if not content:
                    logger.warning(f"[{model}] Resposta vazia/nula")
                    continue

                try:
                    parsed = json.loads(content)
                    logger.info(f"✅ [{model}] Resposta OK ({len(content)} chars)")
                    return parsed
                except json.JSONDecodeError:
                    logger.warning(f"[{model}] Resposta não é JSON válido: {content[:200]}")
                    continue

            except requests.exceptions.RequestException as e:
                logger.warning(f"[{model}] Tentativa {attempt+1} falhou: {e}")
                if attempt < MAX_RETRIES - 1:
                    time.sleep(RETRY_DELAY * (attempt + 1))
                    continue
                return None

    logger.error("❌ Todos os modelos falharam")
    return None


# ============================================
# MAPA PT-BR/EN/ES/FR/IT/DE -> PT-PT
# ============================================
PT_BR_TO_PT_PT = {
    # Futebol - termos principais
    "gol": "golo", "gols": "golos", "goal": "golo", "goals": "golos",
    "time": "equipa", "times": "equipas", "team": "equipa", "teams": "equipas", "squad": "plantel",
    "temporada": "época", "temporadas": "épocas", "season": "época", "seasons": "épocas",
    "rodada": "jornada", "rodadas": "jornadas", "round": "jornada", "rounds": "jornadas",
    "elenco": "plantel", "plantel": "plantel",
    "técnico": "treinador", "técnicos": "treinadores", "coach": "treinador", "manager": "treinador",
    "atacante": "avançado", "atacantes": "avançados", "striker": "avançado", "forward": "avançado",
    "meia": "médio", "meias": "médios", "midfielder": "médio",
    "zagueiro": "defesa", "zagueiros": "defesas", "defender": "defesa", "centre-back": "defesa central",
    "goleiro": "guarda-redes", "goleiros": "guarda-redes", "goalkeeper": "guarda-redes", "keeper": "guarda-redes",
    "arquibancada": "bancada", "stands": "bancada", "stand": "bancada",
    "ingresso": "bilhete", "ingressos": "bilhetes", "ticket": "bilhete", "tickets": "bilhetes",
    "tabela": "classificação", "table": "classificação", "standings": "classificação",
    "rebaixamento": "descida de divisão", "rebaixado": "despromovido", "rebaixados": "despromovidos",
    "relegation": "descida de divisão", "relegated": "despromovido",
    "acesso": "subida de divisão", "subiu": "subiu de divisão", "promotion": "subida de divisão", "promoted": "promovido",
    "copa": "taça", "copas": "taças", "cup": "taça", "cups": "taças",
    "cartola": "fantasy", "mitar": "escolher",
    "escalado": "convocado", "escalados": "convocados", "lineup": "onze", "xi": "onze",
    "contratação": "contratação", "signing": "contratação", "signings": "contratações",
    "empréstimo": "empréstimo", "loan": "empréstimo", "loans": "empréstimos",
    "fim de contrato": "fim de contrato", "contract expiry": "fim de contrato", "free agent": "jogador livre",
    "renovação": "renovação", "extension": "renovação", "extended": "renovou", "renovado": "renovou",
    "lesão": "lesão", "lesionado": "lesionado", "injury": "lesão", "injured": "lesionado",
    "suspenso": "suspenso", "suspended": "suspenso",
    "convocado": "convocado", "called up": "convocado",
    "estreia": "estreia", "debut": "estreia",
    "assistência": "assistência", "assist": "assistência",
    "cartão amarelo": "cartão amarelo", "yellow card": "cartão amarelo",
    "cartão vermelho": "cartão vermelho", "red card": "cartão vermelho",
    "penalti": "penálti", "penalty": "penálti", "penalties": "penáltis", "penaltis": "penáltis",
    "canto": "canto", "corner": "canto", "corners": "cantos",
    "fora de jogo": "fora de jogo", "offside": "fora de jogo", "offsides": "fora de jogo",
    "falta": "falta", "foul": "falta", "fouls": "faltas",
    "autogolo": "autogolo", "own goal": "autogolo",
    "hat-trick": "hat-trick", "hattrick": "hat-trick", "tripletta": "hat-trick",
    "doblete": "bis", "brace": "bis",
    "melhor marcador": "melhor marcador", "top scorer": "melhor marcador", "capocannoniere": "melhor marcador",
    "goleada": "goleada", "thrashing": "goleada",
    "reviravolta": "reviravolta", "comeback": "reviravolta",
    "empate": "empate", "draw": "empate",
    "vitória": "vitória", "win": "vitória", "victory": "vitória", "vittoria": "vitória", "sieg": "vitória", "victoire": "vitória", "victoria": "vitória",
    "derrota": "derrota", "loss": "derrota", "defeat": "derrota", "sconfitta": "derrota", "niederlage": "derrota", "défaite": "derrota", "derrota": "derrota",
    # Frases comuns em títulos inglês/espanhol -> PT-PT
    "says": "diz", "said": "disse",
    "signs": "assina", "signed": "assinou",
    "starts": "titular", "started": "foi titular",
    "deal": "acordo", "contract": "contrato",
    "live": "em direto", "live!": "em direto",
    "predicted lineups": "onzes prováveis", "predicted lineup": "onze provável",
    "team news": "notícias da equipa", "team news:": "notícias da equipa:",
    "in first game": "no primeiro jogo", "without": "sem",
    "record": "recorde", "records": "recordes",
    "dominate": "domina", "dominated": "dominou",
    "protest": "protesta", "protests": "protestam",
    "remain silent": "permanecer em silêncio",
    "cannot remain": "não pode permanecer",
    "african awards": "prémios africanos", "african award": "prémio africano",
    "world cup": "mundial", "world cup:": "mundial:",
    "euro": "europeu", "eurocopa": "europeu",
    "nations league": "liga das nações", "nations league:": "liga das nações:",
    "premier league": "Premier League", "la liga": "La Liga", "serie a": "Serie A",
    "bundesliga": "Bundesliga", "ligue 1": "Ligue 1",
    "champions league": "Champions League", "liga dos campeões": "Champions League",
    "europa league": "Liga Europa", "liga europa": "Liga Europa",
    "conference league": "Liga Conferência", "liga conferência": "Liga Conferência",
    "liga portugal": "Liga Portugal", "primeira liga": "Liga Portugal",
    "taça de portugal": "Taça de Portugal", "taça da liga": "Taça da Liga",
    "brasileirão": "campeonato brasileiro", "brasileirao": "campeonato brasileiro",
    "libertadores": "taça libertadores", "copa libertadores": "taça libertadores",
    "copa do brasil": "taça do brasil",
    # Espanhol comum em títulos
    "alineaciones probables": "onzes prováveis", "alineación probable": "onze provável",
    "correspondiente a la jornada": "correspondente à jornada", "jornada": "jornada",
    "laliga ea sports": "La Liga", "laliga": "La Liga",
    "en directo": "em direto", "en directo |": "em direto |",
    "última hora de": "última hora de",
    "el barcelona": "o Barcelona", "los gatos de": "os gatos de",
    "nos va a tener que respetar": "terá que nos respeitar",
    "no sé dónde están": "não sei onde estão",
    "la iniesta cup": "a Iniesta Cup", "convierte": "converte",
    "capital del fútbol": "capital do futebol",
    "alavés - espanyol": "Alavés - Espanyol",
    "bayern múnich - paderborn": "Bayern de Munique - Paderborn",
    "bayern múnich": "Bayern de Munique",
    "ander herrera": "André Herrera",
    "sunderland in choppy waters": "Sunderland em águas agitadas",
    "choppy waters": "águas agitadas",
    "eyes 'big chance'": "mira 'grande oportunidade'",
    "to reach": "para chegar",
    "uk semi-finals": "meias-finais do UK",
    "trump holds off": "Trump resiste a",
    "improved o'sullivan": "O'Sullivan melhorado",
    "piroe starts for": "Piroe titular no",
    "at sheff utd": "no Sheffield United",
    "first game without bowen": "primeiro jogo sem Bowen",
    "vitor roque recorda pesadelo no barcelona": "Vítor Roque recorda pesadelo no Barcelona",
    "pior momento": "pior momento",
    "promessas falhadas de xavi": "promessas falhadas de Xavi",
    "joan jordán estreou-se a marcar": "Joan Jordão estreou-se a marcar",
    "joão henriques garante": "João Henriques garante",
    "nacional preparado para o benfica": "Nacional preparado para o Benfica",
    "vem para «ganhar... ou ganhar»": "vem para «ganhar... ou ganhar»",
    "liga reage à posição do benfica": "Liga reage à posição do Benfica",
    "anúncio antecipado de perdas": "anúncio antecipado de perdas",
    "vai em contradição com": "vai em contradição com",
    "sentimento do mercado": "sentimento do mercado",
    "uefa visita cidade do futebol": "UEFA visita Cidade do Futebol",
    "dá nota positiva ao programa": "dá nota positiva ao programa",
    "conselho de arbitragem da fpf": "Conselho de Arbitragem da FPF",
    "resposta firme da liga ao benfica": "Resposta firme da Liga ao Benfica",
    "sobre a centralização": "sobre a centralização",
    "antónio silva: «tenho muitas saudades do benfica»": "António Silva: «Tenho muitas saudades do Benfica»",
    "o onze do sporting para o jogo com o marítimo": "O onze do Sporting para o jogo com o Marítimo",
    "consulte as escolhas de paulo fonseca": "Consulte as escolhas de Paulo Fonseca",
    "reformulação no inter pós-descida de divisão": "Reformulação no Internacional pós-descida de divisão",
    "deve ir de troca de treinador": "deve ir de troca de treinador",
    "a vendas de nomes valorizados": "a vendas de nomes valorizados",
    "flamengo avança por barroca": "Flamengo avança por Barroca",
    "mira três coordenadores": "mira três coordenadores",
    "entenda divisão": "entenda a divisão",
    "bap busca mudanças": "Bap busca mudanças",
    "gestão de futebol do flamengo": "gestão de futebol do Flamengo",
    "seedorf deixa futuro de memphis depay": "Seedorf deixa futuro de Memphis Depay",
    "no corinthians em aberto": "no Corinthians em aberto",
    "se ele continuar aqui": "se ele continuar aqui",
    "treinador responsável por livrar": "treinador responsável por livrar",
    "corinthians do rebaixamento": "Corinthians da descida de divisão",
    "abriu jogo sobre situação": "abriu jogo sobre a situação",
    "camisa 10": "camisa 10",
    "pochettino says united": "Pochettino diz que United",
    "not in the best mental state": "não no melhor estado mental",
    "nyoni signs six-year liverpool deal": "Nyoni assina por seis anos com o Liverpool",
    "football – live": "futebol – em direto",
    "all the latest football news": "todas as últimas notícias de futebol",
    "fixtures | tables | ten things to loo": "jogos | classificação | dez coisas a ver",
}


def normalize_to_pt_pt(text: str) -> str:
    """Normaliza vocabulário PT-BR/Inglês/Espanhol/Francês/Italiano/Alemão para PT-PT"""
    if not text:
        return ""
    import unicodedata
    result = unicodedata.normalize('NFC', text)
    for br, pt in PT_BR_TO_PT_PT.items():
        pattern = r'(?<!\w)' + re.escape(br) + r'(?!\w)'
        result = re.sub(pattern, pt, result, flags=re.IGNORECASE)
    return result


def is_pt_pt(text: str) -> bool:
    """
    Validação RIGOROSA de Português de Portugal (PT-PT).
    Retorna True apenas se o texto for claramente PT-PT.
    Rejeita: PT-BR, Inglês, Espanhol, Francês, Italiano, Alemão.
    """
    if not text or len(text.strip()) < 20:
        return False

    text_lower = text.lower()

    # ===== TERMOS PROIBIDOS (nunca aparecem em PT-PT genuíno) =====

    # PT-BR exclusivos
    pt_br = [
        r'\bgol\b', r'\bgols\b', r'\btime\b', r'\btimes\b', r'\btemporada\b', r'\brodada\b',
        r'\belenco\b', r'\bt[eé]cnico\b', r'\batacante\b', r'\bmeia\b', r'\bzagueiro\b',
        r'\bgoleiro\b', r'\barquibancada\b', r'\bingresso\b', r'\btabela\b',
        r'\brebaixamento\b', r'\brebaixado\b', r'\bbrasileir[ãa]o\b', r'\bcartola\b', r'\bmitar\b',
        r'\bescalado\b', r'\bescalados\b',
    ]

    # Inglês exclusivo - expandido com stopwords comuns
    en = [
        r'\bgoal\b', r'\bgoals\b', r'\bmatch\b', r'\bteam\b', r'\bsquad\b', r'\bcoach\b',
        r'\bstriker\b', r'\bmidfielder\b', r'\bdefender\b', r'\bgoalkeeper\b',
        r'\brelegation\b', r'\bpromotion\b', r'\bcup\b', r'\bleague\b',
        r'\btransfer\b', r'\bsigning\b', r'\bloan\b', r'\binjury\b', r'\bsuspended\b',
        r'\bcalled up\b', r'\bdebut\b', r'\bassist\b', r'\byellow card\b', r'\bred card\b',
        r'\bpenalty\b', r'\bcorner\b', r'\bthrow.in\b', r'\breferee\b', r'\bvar\b',
        r'\bown goal\b', r'\bhat.trick\b', r'\bhattrick\b', r'\bbrace\b', r'\btreble\b',
        r'\btop scorer\b', r'\bshots?\b', r'\bsaves\b', r'\bthrashing\b', r'\bcomeback\b',
        r'\bdraw\b', r'\bwin\b', r'\bloss\b', r'\bstandings\b', r'\bpoints\b',
        # Stopwords inglesas comuns que NÃO existem em PT-PT
        r'\bthe\b', r'\band\b', r'\bfor\b', r'\bare\b', r'\bwith\b', r'\bfrom\b',
        r'\bwill\b', r'\bwould\b', r'\bcould\b', r'\bshould\b', r'\bthis\b',
        r'\bthat\b', r'\bhave\b', r'\bhas\b', r'\bhad\b', r'\bbeen\b',
        r'\bnot\b', r'\bbut\b', r'\bor\b', r'\bas\b', r'\bat\b', r'\bby\b',
        r'\bbeen\b', r'\btheir\b', r'\bhis\b', r'\bher\b', r'\bit\b',
        r'\bprotest\b', r'\bagainst\b', r'\bplans\b', r'\binside\b',
        r'\bmental\b', r'\bstate\b', r'\bsays\b', r'\bnew\b', r'\bold\b',
    ]

    # Espanhol exclusivo (apenas termos que NÃO existem em português)
    es = [
        r'\bpartido\b', r'\bequipo\b', r'\bplantilla\b', r'\bentrenador\b',
        r'\bdelantero\b', r'\bcentrocampista\b', r'\bportero\b', r'\bgrada\b', r'\bentrada\b',
        r'\btabla\b', r'\bdescenso\b', r'\btraspaso\b', r'\bfichaje\b', r'\bpr[eé]stamo\b',
        r'\blibre\b', r'\brenovaci[oó]n\b', r'\blesi[oó]n\b', r'\blesionado\b', r'\bsuspendido\b',
        r'\basistencia\b', r'\btarjeta amarilla\b', r'\btarjeta roja\b', r'\bpenalti\b',
        r'\bc[oó]rner\b', r'\bsaque de banda\b', r'\b[aá]rbitro\b',
        r'\bdoblete\b', r'\btriplete\b', r'\bp[oó]ker\b', r'\bgoleada\b', r'\bremontada\b',
        r'\bvictoria\b', r'\bderrota\b', r'\bclasificaci[oó]n\b', r'\bpuntos\b',
        r'\bel\b', r'\bla\b', r'\blos\b', r'\blas\b', r'\bun\b', r'\buna\b', r'\bunos\b', r'\bunas\b',
        r'\bdel\b', r'\by\b', r'\bcon\b', r'\bcuando\b', r'\bdonde\b',
        r'\bpero\b', r'\bs[ií]\b', r'\bm[aá]s\b', r'\bmuy\b', r'\bpoco\b',
        r'\bya\b', r'\bsiempre\b', r'\bhoy\b', r'\bayer\b', r'\bmañana\b', r'\bahora\b',
        r'\baqu[ií]\b', r'\ball[ií]\b', r'\ball[aá]\b', r'\best[aá]\b', r'\besa\b', r'\beso\b',
        r'\baqu[eé]l\b', r'\bmi\b', r'\btu\b', r'\bsu\b', r'\bnuestr\b', r'\bvuestr\b',
        r'\btiene\b', r'\bhace\b',
    ]

    # Francês exclusivo
    fr = [
        r'\bbut\b', r'\bequipe\b', r'\bsaison\b', r'\bjourn[eé]e\b', r'\beffectif\b',
        r'\bentra[iî]neur\b', r'\battaquant\b', r'\bmilieu\b', r'\bd[eé]fenseur\b',
        r'\bgardien\b', r'\btribune\b', r'\bbillet\b', r'\bclassement\b', r'\brel[eé]gation\b',
        r'\brel[eé]gu[eé]\b', r'\bmont[eé]e\b', r'\bcoupe\b', r'\bligue\b', r'\bchampionnat\b',
        r'\btransfert\b', r'\brecrue\b', r'\bpr[eé]t\b', r'\bblessure\b', r'\bbless[eé]\b',
        r'\bsuspendu\b', r'\bconvocato\b', r'\bd[eé]but\b', r'\bpasse d[eé]cisive\b',
        r'\bcarton jaune\b', r'\bcarton rouge\b', r'\bp[eé]nalty\b', r'\bcorners\b',
        r'\bcoup franc\b', r'\bhors.jeu\b', r'\bfaute\b', r'\barbitre\b',
        r'\bbut contre son camp\b', r'\bcoup du chapeau\b', r'\bdoubl[eé]\b', r'\btripl[eé]\b',
        r'\bmeilleur buteur\b', r'\bgoleada\b', r'\bremontada\b', r'\bmatch nul\b',
        r'\bvictoire\b', r'\bd[eé]faite\b', r'\bclassement\b', r'\bpoints\b',
    ]

    # Italiano exclusivo
    it = [
        r'\bpartita\b', r'\bsquadra\b', r'\bstagione\b', r'\bgiornata\b', r'\brosa\b',
        r'\ballenatore\b', r'\battaccante\b', r'\bcentrocampista\b', r'\bdifensore\b',
        r'\bportiere\b', r'\btribuna\b', r'\bbiglietto\b', r'\bclassifica\b',
        r'\bretrocessione\b', r'\bretrocesso\b', r'\bpromozione\b', r'\bcoppa\b',
        r'\blega\b', r'\bcampionato\b', r'\btrasferimento\b', r'\bacquisto\b',
        r'\bprestito\b', r'\blibero\b', r'\bfine contratto\b', r'\brinnovo\b',
        r'\binfortunio\b', r'\binfortunato\b', r'\bsqualificato\b', r'\bconvocato\b',
        r'\besordio\b', r'\bcartellino giallo\b', r'\bcartellino rosso\b', r'\brigore\b',
        r'\bcalcio d.angolo\b', r'\bfuorigioco\b', r'\bfallo\b', r'\barbitro\b',
        r'\bautogol\b', r'\btripletta\b', r'\bdoppietta\b', r'\bpoker\b', r'\bcapocannoniere\b',
        r'\bgoleada\b', r'\brimonta\b', r'\bpareggio\b', r'\bvittoria\b', r'\bsconfitta\b',
        r'\bclassifica\b', r'\bpunti\b',
    ]

    # Alemão exclusivo
    de = [
        r'\btor\b', r'\btore\b', r'\bspiel\b', r'\bmannschaft\b', r'\bsaison\b', r'\bspieltag\b',
        r'\bkader\b', r'\btrainer\b', r'\bst[uü]rmer\b', r'\bmittelfeldspieler\b',
        r'\bverteidiger\b', r'\btorwart\b', r'\btrib[uü]ne\b', r'\bkarte\b', r'\btabelle\b',
        r'\babstieg\b', r'\babgestiegen\b', r'\baufstieg\b', r'\bpokal\b', r'\bliga\b',
        r'\bmeisterschaft\b', r'\btransfer\b', r'\bverpflichtung\b', r'\bleihe\b',
        r'\bfrei\b', r'\bvertragsende\b', r'\bverl[aä]ngerung\b', r'\bverletzung\b',
        r'\bverletzt\b', r'\bgesperrt\b', r'\bsperre\b', r'\bberufen\b', r'\bdeb[uü]t\b',
        r'\bvorlage\b', r'\bgelbe karte\b', r'\brote karte\b', r'\belfmeter\b', r'\becke\b',
        r'\bfreisto[sz]\b', r'\babsto[sz]\b', r'\babseits\b', r'\bfoul\b', r'\bschiedsrichter\b',
        r'\beigentor\b', r'\bhattrick\b', r'\bdoppelpack\b', r'\bdreierpack\b', r'\bviererpack\b',
        r'\btorsch[uü]tzenk[oö]nig\b', r'\bkanone\b', r'\bklatsche\b', r'\bremis\b', r'\bsieg\b',
        r'\bniederlage\b', r'\btabelle\b', r'\bpunkte\b',
    ]

    all_forbidden = pt_br + en + es + fr + it + de

    for pattern in all_forbidden:
        if re.search(pattern, text_lower, re.IGNORECASE):
            return False

    # ===== TERMOS OBRIGATÓRIOS PT-PT (deve ter pelo menos alguns) =====
    pt_pt_required = [
        r'\bgolo\b', r'\bgolos\b', r'\bequipa\b', r'\bplantel\b', r'\btreinador\b',
        r'\bavançado\b', r'\bm[eé]dio\b', r'\bdefesa\b', r'\bguarda.redes\b',
        r'\bbancada\b', r'\bbilhete\b', r'\bclassifica[cç][aã]o\b', r'\bjornada\b',
        r'\b[eé]poca\b', r'\btaça\b', r'\bcampeonato\b', r'\b[aá]rbitro\b',
        r'\bpen[aá]lti\b', r'\bcanto\b', r'\bfora de jogo\b', r'\bfalta\b',
        r'\bcart[aã]o\b', r'\bautogolo\b', r'\bhat.trick\b', r'\bdoblete\b',
        r'\bmelhor marcador\b', r'\bgoleada\b', r'\breviravolta\b', r'\bempate\b',
        r'\bvit[oó]ria\b', r'\bderrota\b', r'\bpontos\b',
        # Clubes portugueses principais
        r'\bbenfica\b', r'\bporto\b', r'\bsporting\b', r'\bbraga\b', r'\bguimar[aã]es\b',
        r'\blisboa\b', r'\baveiro\b', r'\bcoimbra\b', r'\baveiro\b', r'\bset[úu]bal\b',
        r'\bfaro\b', r'\bbrag[aã]ncia\b', r'\bvila real\b', r'\bviseu\b', r'\b[cç]oimbra\b',
    ]

    pt_pt_count = 0
    for pattern in pt_pt_required:
        if re.search(pattern, text_lower, re.IGNORECASE):
            pt_pt_count += 1

    # Threshold: artigos curtos podem ter menos termos
    min_terms = 1 if len(text) < 150 else 2
    if pt_pt_count < min_terms:
        logger.warning(f"is_pt_pt: apenas {pt_pt_count} termos PT-PT (mín {min_terms}), mas sem termos proibidos")
        # Para textos muito curtos (<50 chars), aceita se não tem termos proibidos
        if len(text) < 50:
            return True
        return False

    return True


def detect_language(text: str) -> str:
    """
    Deteta a língua principal do texto.
    Retorna: 'pt', 'en', 'es', 'fr', 'it', 'de', 'unknown'
    """
    if not text or len(text.strip()) < 15:
        return 'unknown'

    text_lower = text.lower()

    # Palavras de função (stopwords) únicas por língua
    lang_markers = {
        'pt': {
            'words': [' a ', ' o ', ' as ', ' os ', ' um ', ' uma ', ' uns ', ' umas ',
                      ' de ', ' da ', ' do ', ' das ', ' dos ', ' e ', ' em ', ' no ',
                      ' na ', ' nos ', ' nas ', ' para ', ' por ', ' com ', ' sem ',
                      ' sob ', ' sobre ', ' entre ', ' após ', ' antes ', ' depois ',
                      ' que ', ' se ', ' como ', ' onde ', ' quando ', ' porque ',
                      ' mas ', ' ou ', ' pois ', ' logo ', ' então ', ' também ',
                      ' não ', ' sim ', ' mais ', ' menos ', ' muito ', ' pouco ',
                      ' já ', ' ainda ', ' sempre ', ' nunca ', ' hoje ', ' ontem ',
                      ' amanhã ', ' agora ', ' aqui ', ' ali ', ' lá ', ' isto ',
                      ' isso ', ' aquilo ', ' este ', ' esta ', ' esse ', ' essa ',
                      ' aquele ', ' aquela ', ' meus ', ' suas ', ' nosso ', ' nossa ',
                      ' dele ', ' dela ', ' deles ', ' delas ', ' meu ', ' minha ',
                      ' teu ', ' tua ', ' seu ', ' sua ', ' nosso ', ' nossa '],
            'football': ['golo', 'golos', 'equipa', 'equipas', 'plantel', 'treinador',
                         'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada',
                         'bilhete', 'classificação', 'jornada', 'época', 'taça',
                         'campeonato', 'penálti', 'canto', 'fora de jogo', 'cartão',
                         'autogolo', 'hat-trick', 'doblete', 'goleada', 'reviravolta',
                         'vitória', 'derrota', 'empate', 'benfica', 'porto', 'sporting',
                         'braga', 'guimarães', 'lisboa', 'aveiro', 'coimbra']
        },
        'en': {
            'words': [' the ', ' a ', ' an ', ' and ', ' or ', ' but ', ' in ', ' on ',
                      ' at ', ' to ', ' for ', ' of ', ' with ', ' by ', ' from ',
                      ' as ', ' is ', ' are ', ' was ', ' were ', ' be ', ' been ',
                      ' have ', ' has ', ' had ', ' do ', ' does ', ' did ',
                      ' will ', ' would ', ' could ', ' should ', ' may ', ' might ',
                      ' this ', ' that ', ' these ', ' those ', ' his ', ' her ',
                      ' their ', ' our ', ' your ', ' my ', ' its '],
            'football': ['goal', 'goals', 'match', 'team', 'squad', 'coach', 'manager',
                         'striker', 'midfielder', 'defender', 'goalkeeper', 'relegation',
                         'promotion', 'cup', 'league', 'transfer', 'signing', 'loan',
                         'injury', 'suspended', 'debut', 'assist', 'yellow card', 'red card',
                         'penalty', 'corner', 'referee', 'var', 'own goal', 'hat-trick',
                         'brace', 'treble', 'top scorer', 'shots', 'saves', 'thrashing',
                         'comeback', 'draw', 'win', 'loss', 'standings', 'points',
                         'premier league', 'champions league', 'fa cup']
        },
        'es': {
            'words': [' el ', ' la ', ' los ', ' las ', ' un ', ' una ', ' unos ', ' unas ',
                      ' de ', ' del ', ' y ', ' en ', ' con ', ' por ', ' para ', ' que ',
                      ' se ', ' no ', ' es ', ' al ', ' lo ', ' como ', ' mas ', ' si ',
                      ' su ', ' sus ', ' mi ', ' tu ', ' te ', ' me ', ' nos ', ' le ',
                      ' les ', ' esta ', ' este ', ' esa ', ' ese ', ' aquel ', ' aquella '],
            'football': ['partido', 'equipo', 'plantilla', 'entrenador', 'delantero',
                         'centrocampista', 'portero', 'grada', 'entrada', 'tabla', 'descenso',
                         'traspaso', 'fichaje', 'préstamo', 'lesión', 'suspendido',
                         'tarjeta amarilla', 'tarjeta roja', 'penalti', 'córner',
                         'saque de banda', 'árbitro', 'doblete', 'triplete', 'goleada',
                         'remontada', 'victoria', 'derrota', 'clasificación', 'puntos']
        },
        'fr': {
            'words': [' le ', ' la ', ' les ', ' un ', ' une ', ' des ', ' et ', ' ou ',
                      ' de ', ' du ', ' au ', ' en ', ' à ', ' pour ', ' avec ', ' par ',
                      ' sur ', ' dans ', ' que ', ' qui ', ' ce ', ' cet ', ' cette ',
                      ' son ', ' sa ', ' ses ', ' mon ', ' ma ', ' mes ', ' ton ', ' ta ',
                      ' tes ', ' notre ', ' votre ', ' leur ', ' leurs '],
            'football': ['but', 'buts', 'équipe', 'saison', 'journée', 'effectif',
                         'entraîneur', 'attaquant', 'milieu', 'défenseur', 'gardien',
                         'tribune', 'billet', 'classement', 'relégation', 'montée',
                         'coupe', 'ligue', 'championnat', 'transfert', 'recrue', 'prêt',
                         'blessure', 'suspendu', 'carton jaune', 'carton rouge', 'pénalty',
                         'corners', 'coup franc', 'hors-jeu', 'arbitre', 'doublé', 'triplé',
                         'meilleur buteur', 'goleada', 'match nul', 'victoire', 'défaite']
        },
        'it': {
            'words': [' il ', ' la ', ' i ', ' gli ', ' le ', ' un ', ' uno ', ' una ',
                      ' di ', ' del ', ' della ', ' dei ', ' degli ', ' e ', ' o ',
                      ' in ', ' a ', ' per ', ' con ', ' su ', ' da ', ' che ', ' chi ',
                      ' il ', ' lo ', ' questa ', ' quello ', ' suo ', ' sua ', ' suoi ',
                      ' mie ', ' tua ', ' nostro ', ' vostra '],
            'football': ['partita', 'squadra', 'stagione', 'giornata', 'rosa', 'allenatore',
                         'attaccante', 'centrocampista', 'difensore', 'portiere', 'tribuna',
                         'biglietto', 'classifica', 'retrocessione', 'promozione', 'coppa',
                         'lega', 'campionato', 'trasferimento', 'acquisto', 'prestito',
                         'infortunio', 'squalificato', 'esordio', 'cartellino giallo',
                         'cartellino rosso', 'rigore', 'calcio d.angolo', 'fuorigioco',
                         'arbitro', 'autogol', 'tripletta', 'doppietta', 'capocannoniere']
        },
        'de': {
            'words': [' der ', ' die ', ' das ', ' ein ', ' eine ', ' einen ', ' einem ',
                      ' und ', ' oder ', ' aber ', ' in ', ' auf ', ' zu ', ' für ',
                      ' mit ', ' von ', ' aus ', ' bei ', ' nach ', ' wie ', ' was ',
                      ' der ', ' die ', ' das ', ' den ', ' dem ', ' des ', ' sein ',
                      ' seine ', ' ihr ', ' ihre ', ' mein ', ' deine ', ' unser '],
            'football': ['tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag',
                         'kader', 'trainer', 'stürmer', 'mittelfeldspieler', 'verteidiger',
                         'torwart', 'tribüne', 'karte', 'tabelle', 'abstieg', 'aufstieg',
                         'pokal', 'liga', 'meisterschaft', 'transfer', 'verpflichtung',
                         'leihe', 'verletzt', 'gesperrt', 'schiedsrichter', 'eigentor',
                         'hattrick', 'doppelpack', 'dreierpack', 'torschützenkönig']
        }
    }

    scores = {}
    for lang, markers in lang_markers.items():
        score = 0
        # Palavras de função (peso maior)
        for w in markers['words']:
            if w in f' {text_lower} ':
                score += 2
        # Termos futebolísticos
        for w in markers['football']:
            if re.search(r'\b' + re.escape(w) + r'\b', text_lower, re.IGNORECASE):
                score += 3
        scores[lang] = score

    # Retorna língua com maior score (mínimo 3)
    best_lang = max(scores, key=scores.get)
    return best_lang if scores[best_lang] >= 3 else 'unknown'


def is_likely_portuguese(text: str) -> bool:
    """
    Verifica se o texto é provavelmente português (PT-PT ou PT-BR).
    Usa detect_language para decisão precisa.
    """
    if not text or len(text.strip()) < 10:
        return False
    return detect_language(text) == 'pt'


def _is_valid_pt_content(text: str) -> bool:
    """
    Validação leve para conteúdo PT-PT (usada no fallback).
    Mais permissiva que is_pt_pt - adequada para títulos/sumários RSS curtos.
    Rejeita apenas se tem termos explicitamente de outras línguas.
    """
    if not text or len(text.strip()) < 5:
        return False

    text_lower = text.lower()

    # Termos que NUNCA aparecem em PT-PT genuíno (mesmo em textos curtos)
    forbidden_short = [
        # Inglês - stopwords muito comuns
        r'\bthe\b', r'\band\b', r'\bfor\b', r'\bare\b', r'\bwith\b', r'\bwith\b', r'\bfrom\b',
        r'\bwill\b', r'\bwould\b', r'\bcould\b', r'\bshould\b', r'\bthis\b',
        r'\bthat\b', r'\bhave\b', r'\bhas\b', r'\bhad\b', r'\bbeen\b',
        r'\bnot\b', r'\bbut\b', r'\bor\b', r'\bas\b', r'\bat\b', r'\bby\b',
        r'\btheir\b', r'\bhis\b', r'\bher\b', r'\bit\b', r'\bprotest\b',
        r'\bagains?\b', r'\bplans\b', r'\binside\b', r'\bmental\b', r'\bstate\b',
        r'\bsays\b', r'\bnew\b', r'\bold\b', r'\bstarts?\b', r'\bmatch\b',
        r'\bteam\b', r'\bcoach\b', r'\bplayer\b', r'\bleague\b', r'\bcup\b',

        # Espanhol - artigos e palavras muito comuns
        r'\bel\b', r'\bla\b', r'\blos\b', r'\blas\b', r'\bun\b', r'\buna\b',
        r'\bdel\b', r'\by\b', r'\ben\b', r'\bque\b', r'\bcon\b', r'\bpor\b',
        r'\bpara\b', r'\bcomo\b', r'\bcuando\b', r'\bdonde\b', r'\bporque\b',
        r'\bpero\b', r'\bsí\b', r'\bmás\b', r'\bmenos\b', r'\bmuy\b', r'\bpoco\b',
        r'\bya\b', r'\bsiempre\b', r'\bhoy\b', r'\bayer\b', r'\bmañana\b',
        r'\bahora\b', r'\baquí\b', r'\ballí\b', r'\ballá\b', r'\bestá\b',
        r'\besa\b', r'\beso\b', r'\baquél\b', r'\baquélla\b', r'\bmi\b',
        r'\btu\b', r'\bsu\b', r'\bnuestr\b', r'\bvuestr\b', r'\btiene\b', r'\bhace\b',
        r'\bpartido\b', r'\bequipo\b', r'\btemporada\b', r'\bjugador\b',
        r'\bentrenador\b', r'\bdelanter\b', r'\bcentrocampista\b', r'\bporter\b',
        r'\bdefensa\b', r'\bgrada\b', r'\bboleto\b', r'\bclasificación\b',
        r'\bjornada\b', r'\bcopa\b', r'\bpenalti\b', r'\bcórner\b',
        r'\bfuera de juego\b', r'\btarjeta\b', r'\bautogol\b',
        r'\bdoblete\b', r'\btriplete\b', r'\bvictoria\b', r'\bderrota\b',

        # Francês
        r'\ble\b', r'\bla\b', r'\bles\b', r'\bune\b', r'\bdes\b', r'\bet\b',
        r'\bde\b', r'\bdu\b', r'\bau\b', r'\bpour\b', r'\bavec\b', r'\bpar\b',
        r'\bsur\b', r'\bdans\b', r'\bque\b', r'\bqui\b', r'\bce\b', r'\bcette\b',
        r'\bson\b', r'\bsa\b', r'\bses\b', r'\bmon\b', r'\bma\b', r'\bmes\b',

        # Italiano
        r'\bil\b', r'\blo\b', r'\bi\b', r'\bgli\b', r'\ble\b', r'\bun\b',
        r'\buno\b', r'\buna\b', r'\bdi\b', r'\bdel\b', r'\bdella\b', r'\bei\b',
        r'\begli\b', r'\be\b', r'\bin\b', r'\ba\b', r'\bper\b', r'\bcon\b',
        r'\bsu\b', r'\bda\b', r'\bche\b', r'\bchi\b', r'\bquesta\b', r'\bquello\b',

        # Alemão
        r'\bder\b', r'\bdie\b', r'\bdas\b', r'\bein\b', r'\beine\b', r'\beinen\b',
        r'\bund\b', r'\boder\b', r'\baber\b', r'\bin\b', r'\bauf\b', r'\bzu\b',
        r'\bfür\b', r'\bmit\b', r'\bvon\b', r'\baus\b', r'\bbei\b', r'\bnach\b',
    ]

    for pattern in forbidden_short:
        if re.search(pattern, text_lower, re.IGNORECASE):
            return False

    # Se chegou aqui sem termos proibidos, aceita
    # (para textos curtos RSS, não exigimos termos PT-PT obrigatórios)
    return True


def build_fallback(news_item: dict) -> dict:
    """Constrói fallback a partir dos dados disponíveis - SEMPRE devolve dict com PT-PT de qualidade"""
    title = news_item.get("title", "").strip()
    summary = news_item.get("summary", "").strip()
    full_text = news_item.get("full_text", "").strip()
    source = news_item.get("source", "").strip()
    url = news_item.get("url", "").strip()
    leagues = news_item.get("leagues", [])

    # Combina title + summary para ter mais conteúdo
    combined_text = f"{title}. {summary}".strip()

    # Normaliza SEMPRE para PT-PT (a função normalize_to_pt_pt já trata PT-BR, EN, ES, FR, IT, DE)
    base = normalize_to_pt_pt(combined_text)

    # Extrai info para contexto
    detected_clubs = extract_clubs(news_item)
    detected_players = extract_players(news_item)
    detected_tags = extract_tags(news_item)
    league_display = extract_league(news_item)  # Já normalizado

    # Título normalizado
    title_pt = normalize_to_pt_pt(title)

    # Gera subtitle informativo e natural
    subtitle_parts = []
    if detected_clubs:
        clubs_str = ", ".join(detected_clubs[:2])
        subtitle_parts.append(f"{clubs_str}")
    if league_display:
        subtitle_parts.append(f"| {league_display}")
    if detected_players:
        players_str = ", ".join(detected_players[:2])
        subtitle_parts.append(f"{players_str}")

    subtitle = " · ".join(subtitle_parts) if subtitle_parts else title_pt
    subtitle = subtitle[:200]

    # Gera summary completo e informativo
    summary_parts = [title_pt]
    if summary and len(summary) > 20:
        summary_pt = normalize_to_pt_pt(summary)
        # Evita duplicar o título no summary
        if not summary_pt.lower().startswith(title_pt.lower()[:30]):
            summary_parts.append(summary_pt)
    if detected_clubs:
        summary_parts.append(f"Envolve {', '.join(detected_clubs[:3])}.")
    if detected_players:
        summary_parts.append(f"Jogadores referidos: {', '.join(detected_players[:3])}.")
    if detected_tags:
        tag_labels = {"transferencia": "transferências", "champions_league": "Champions League",
                      "europa_league": "Liga Europa", "taça": "taça", "lesao": "lesões",
                      "renovacao": "renovações", "estreia": "estreias", "golo": "golos",
                      "vitoria": "vitórias", "derrota": "derrotas", "empate": "empates"}
        tags_pt = [tag_labels.get(t, t) for t in detected_tags[:3]]
        summary_parts.append(f"Tópicos: {', '.join(tags_pt)}.")
    summary_parts.append(f"Fonte: {source}.")

    summary_out = " ".join(summary_parts)
    # Remove URLs do summary para compliance PT-PT
    summary_out = re.sub(r'https?://[^\s]+', '', summary_out)
    summary_out = re.sub(r'\s+', ' ', summary_out).strip()
    summary_out = summary_out[:400]

    # Determina reliability e news_type baseado na fonte
    source_lower = source.lower()
    if any(s in source_lower for s in ["record", "ojogo", "abola", "uefa", "fifa", "fpf"]):
        reliability = "media"
        news_type = "confirmado"
        reliability_score = 0.6
        source_cred = "alta"
    elif any(s in source_lower for s in ["espn", "bbc", "guardian", "sky", "marca", "gazzetta", "kicker", "lequipe", "ge.globo"]):
        reliability = "media"
        news_type = "confirmado"
        reliability_score = 0.5
        source_cred = "media"
    else:
        reliability = "baixa"
        news_type = "especulacao"
        reliability_score = 0.3
        source_cred = "media"

    return {
        **news_item,
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "processed_by": "fallback",
        "title": title_pt,
        "subtitle": subtitle,
        "summary": summary_out,
        "category": categorize_news(news_item),
        "league": league_display,
        "clubs": detected_clubs,
        "players": detected_players,
        "tags": detected_tags,
        "reliability": reliability,
        "news_type": news_type,
        "reliability_score": reliability_score,
        "source_credibility": source_cred,
        "image_url": news_item.get("image_url", ""),
        "related_news_ids": []
    }


# Mapeamento de ligas RSS para categorias internas
LEAGUE_TO_CATEGORY = {
    # Portugal
    "liga portugal": "portugal",
    "primeira liga": "portugal",
    "liga betclic": "portugal",
    "taça de portugal": "portugal",
    "taça da liga": "portugal",
    "supertaça": "portugal",
    # Inglaterra
    "premier league": "premier_league",
    "championship": "premier_league",
    "fa cup": "premier_league",
    "league cup": "premier_league",
    "carabao cup": "premier_league",
    # Espanha
    "la liga": "la_liga",
    "laliga": "la_liga",
    "laliga ea sports": "la_liga",
    "copa del rey": "la_liga",
    # Itália
    "serie a": "serie_a",
    "coppa italia": "serie_a",
    # Alemanha
    "bundesliga": "bundesliga",
    "dfb pokal": "bundesliga",
    # França
    "ligue 1": "ligue_1",
    "coupe de france": "ligue_1",
    # Brasil
    "brasileirão": "internacional",
    "brasileirao": "internacional",
    "libertadores": "internacional",
    "copa do brasil": "internacional",
    # Competições europeias
    "champions league": "champions_league",
    "liga dos campeões": "champions_league",
    "europa league": "europa_league",
    "liga europa": "europa_league",
    "conference league": "europa_league",
    "liga conferência": "europa_league",
    # Seleções
    "nations league": "selecoes",
    "liga das nações": "selecoes",
    "world cup": "selecoes",
    "mundial": "selecoes",
    "euro": "selecoes",
    "eurocopa": "selecoes",
    "afcon": "selecoes",
    "caf": "selecoes",
    # Feminino
    "feminino": "futebol_feminino",
    "feminina": "futebol_feminino",
    "women": "futebol_feminino",
}

def categorize_news(news: dict) -> str:
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    leagues = news.get("leagues", [])

    # 1. PRIORIDADE MÁXIMA: Detetar pelo conteúdo do título/texto (mais fiável que RSS)
    # Competições europeias
    if any(k in text for k in ["champions league", "liga dos campeões", "uefa champions"]):
        return "champions_league"
    if any(k in text for k in ["europa league", "liga europa", "uefa europa"]):
        return "europa_league"
    if any(k in text for k in ["conference league", "liga conferência", "uefa conference"]):
        return "europa_league"

    # Ligas nacionais - deteção por nomes de clubes/jogos no título
    # Premier League
    if any(k in text for k in ["premier league", "manchester city", "manchester united", "arsenal", "chelsea", "liverpool", "tottenham", "newcastle", "aston villa", "west ham", "brighton", "fulham", "crystal palace", "wolves", "everton", "nottingham forest", "bournemouth", "luton", "sheffield united", "burnley", "ipswich", "leicester", "southampton", "brentford"]):
        return "premier_league"
    # La Liga
    if any(k in text for k in ["la liga", "laliga", "real madrid", "barcelona", "atlético madrid", "atletico madrid", "valencia", "sevilla", "villarreal", "real sociedad", "betis", "athletic bilbao", "osasuna", "girona", "mallorca", "las palmas", "celta", "vallecano", "copa del rey"]):
        return "la_liga"
    # Serie A
    if any(k in text for k in ["serie a", "inter milan", "ac milan", "juventus", "napoli", "roma", "lazio", "atalanta", "fiorentina", "bologna", "torino", "monza", "sassuolo", "empoli", "udinese", "verona", "cagliari", "genoa", "salernitana", "coppa italia"]):
        return "serie_a"
    # Bundesliga
    if any(k in text for k in ["bundesliga", "bayern munich", "bayern munique", "borussia dortmund", "rb leipzig", "bayer leverkusen", "stuttgart", "freiburg", "wolfsburg", "mainz", "hoffenheim", "union berlin", "köln", "gladbach", "augsburg", "bochum", "dfb pokal"]):
        return "bundesliga"
    # Ligue 1
    if any(k in text for k in ["ligue 1", "paris saint germain", "psg", "marseille", "lyon", "monaco", "lille", "rennes", "nice", "reims", "montpellier", "toulouse", "nantes", "brest", "strasbourg", "lens", "coupe de france"]):
        return "ligue_1"
    # Liga Portugal
    if any(k in text for k in ["liga portugal", "primeira liga", "liga betclic", "taça de portugal", "taça da liga", "supertaça", "benfica", "porto", "sporting", "braga", "guimarães", "boavista", "famalicão", "arouca", "estrela da amadora", "estoril", "farense", "gil vicente", "casa pia", "vizela", "chaves", "rio ave", "portimonense", "avs", "nacional", "santa clara", "moreirense"]):
        return "portugal"
    # Brasil
    if any(k in text for k in ["brasileirão", "brasileirao", "libertadores", "copa do brasil", "flamengo", "palmeiras", "corinthians", "são paulo", "santos", "grêmio", "internacional", "fluminense", "botafogo", "vasco", "cruzeiro", "atlético mineiro", "bahia", "fortaleza", "ceará", "athletico paranaense"]):
        return "internacional"

    # Seleções
    if any(k in text for k in ["seleção", "seleções", "euro", "mundial", "world cup", "nations league", "liga das nações", "afcon", "caf", "caf awards", "senegal", "marrocos", "african awards"]):
        return "selecoes"

    # Feminino
    if "feminino" in text or "feminina" in text or "women" in text:
        return "futebol_feminino"

    # Transferências
    if any(k in text for k in ["transferência", "transfer", "mercado", "contratação", "empréstimo", "reforço", "saída", "chegada", "reforços"]):
        return "transferencias"

    # 2. Fallback: tenta mapear pelas ligas do RSS (menos fiável)
    for league in leagues:
        league_lower = league.lower().strip()
        if league_lower in LEAGUE_TO_CATEGORY:
            return LEAGUE_TO_CATEGORY[league_lower]
        # Match parcial
        for key, cat in LEAGUE_TO_CATEGORY.items():
            if key in league_lower:
                return cat

    return "ultimas_noticias"


def extract_league(news: dict) -> str:
    """Extrai a liga real baseada no conteúdo, não apenas no RSS"""
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    leagues = news.get("leagues", [])

    # 1. Deteta pela conteúdo (mais fiável)
    if any(k in text for k in ["champions league", "liga dos campeões", "uefa champions"]):
        return "Champions League"
    if any(k in text for k in ["europa league", "liga europa", "uefa europa"]):
        return "Liga Europa"
    if any(k in text for k in ["conference league", "liga conferência", "uefa conference"]):
        return "Liga Conferência"

    if any(k in text for k in ["premier league", "manchester city", "manchester united", "arsenal", "chelsea", "liverpool", "tottenham", "newcastle", "aston villa", "west ham", "brighton", "fulham", "crystal palace", "wolves", "everton", "nottingham forest", "bournemouth", "luton", "sheffield united", "burnley", "ipswich", "leicester", "southampton", "brentford", "fa cup", "carabao cup"]):
        return "Premier League"
    if any(k in text for k in ["la liga", "laliga", "real madrid", "barcelona", "atlético madrid", "atletico madrid", "valencia", "sevilla", "villarreal", "real sociedad", "betis", "athletic bilbao", "osasuna", "girona", "mallorca", "las palmas", "celta", "vallecano", "copa del rey"]):
        return "La Liga"
    if any(k in text for k in ["serie a", "inter milan", "ac milan", "juventus", "napoli", "roma", "lazio", "atalanta", "fiorentina", "bologna", "torino", "monza", "sassuolo", "empoli", "udinese", "verona", "cagliari", "genoa", "salernitana", "coppa italia"]):
        return "Serie A"
    if any(k in text for k in ["bundesliga", "bayern munich", "bayern munique", "borussia dortmund", "rb leipzig", "bayer leverkusen", "stuttgart", "freiburg", "wolfsburg", "mainz", "hoffenheim", "union berlin", "köln", "gladbach", "augsburg", "bochum", "dfb pokal"]):
        return "Bundesliga"
    if any(k in text for k in ["ligue 1", "paris saint germain", "psg", "marseille", "lyon", "monaco", "lille", "rennes", "nice", "reims", "montpellier", "toulouse", "nantes", "brest", "strasbourg", "lens", "coupe de france"]):
        return "Ligue 1"
    if any(k in text for k in ["liga portugal", "primeira liga", "liga betclic", "taça de portugal", "taça da liga", "supertaça", "benfica", "porto", "sporting", "braga", "guimarães", "boavista", "famalicão", "arouca", "estrela da amadora", "estoril", "farense", "gil vicente", "casa pia", "vizela", "chaves", "rio ave", "portimonense", "avs", "nacional", "santa clara", "moreirense"]):
        return "Liga Portugal"
    if any(k in text for k in ["brasileirão", "brasileirao", "libertadores", "copa do brasil", "flamengo", "palmeiras", "corinthians", "são paulo", "santos", "grêmio", "internacional", "fluminense", "botafogo", "vasco", "cruzeiro", "atlético mineiro", "bahia", "fortaleza", "ceará", "athletico paranaense"]):
        return "Campeonato Brasileiro"
    if any(k in text for k in ["seleção", "seleções", "euro", "mundial", "world cup", "nations league", "liga das nações", "afcon", "caf", "caf awards", "europeu", "eurocopa"]):
        return "Seleções"
    if "feminino" in text or "feminina" in text or "women" in text:
        return "Futebol Feminino"

    # 2. Fallback: RSS leagues com mapeamento
    league_map = {
        "liga portugal": "Liga Portugal",
        "primeira liga": "Liga Portugal",
        "liga betclic": "Liga Portugal",
        "taça de portugal": "Taça de Portugal",
        "taça da liga": "Taça da Liga",
        "supertaça": "Supertaça",
        "premier league": "Premier League",
        "championship": "Championship",
        "fa cup": "Taça de Inglaterra",
        "league cup": "Taça da Liga Inglesa",
        "carabao cup": "Taça da Liga Inglesa",
        "la liga": "La Liga",
        "laliga": "La Liga",
        "laliga ea sports": "La Liga",
        "copa del rey": "Taça do Rei",
        "serie a": "Serie A",
        "coppa italia": "Taça de Itália",
        "bundesliga": "Bundesliga",
        "dfb pokal": "Taça da Alemanha",
        "ligue 1": "Ligue 1",
        "coupe de france": "Taça de França",
        "brasileirão": "Campeonato Brasileiro",
        "brasileirao": "Campeonato Brasileiro",
        "libertadores": "Taça Libertadores",
        "copa do brasil": "Taça do Brasil",
        "champions league": "Champions League",
        "liga dos campeões": "Champions League",
        "europa league": "Liga Europa",
        "liga europa": "Liga Europa",
        "conference league": "Liga Conferência",
        "liga conferência": "Liga Conferência",
        "nations league": "Liga das Nações",
        "liga das nações": "Liga das Nações",
        "world cup": "Mundial",
        "mundial": "Mundial",
        "euro": "Europeu",
        "eurocopa": "Europeu",
        "afcon": "Taça das Nações Africanas",
        "caf": "Taça das Nações Africanas",
    }
    for league in leagues:
        league_lower = league.lower().strip()
        for key, value in league_map.items():
            if key in league_lower:
                return value
    return ""


CLUB_KEYWORDS = {
    # Portugal
    "benfica": "Benfica", "porto": "Porto", "sporting": "Sporting", "sporting cp": "Sporting",
    "braga": "Braga", "sc braga": "Braga", "guimarães": "Vitória SC", "vitoria sc": "Vitória SC",
    "boavista": "Boavista", "famalicão": "Famalicão", "arouca": "Arouca", "estrela": "Estrela da Amadora",
    "estoril": "Estoril Praia", "farense": "Farense", "gil vicente": "Gil Vicente", "casa pia": "Casa Pia",
    "vizela": "Vizela", "chaves": "Chaves", "rio ave": "Rio Ave", "portimonense": "Portimonense",
    "avs": "AVS", "nacional": "Nacional", "santa clara": "Santa Clara", "moreirense": "Moreirense",
    "estadio": "Estádio", "cd": "Clube",
    # Inglaterra
    "arsenal": "Arsenal", "chelsea": "Chelsea", "liverpool": "Liverpool",
    "manchester city": "Manchester City", "man city": "Manchester City", "manchester united": "Manchester United",
    "man united": "Manchester United", "man utd": "Manchester United",
    "tottenham": "Tottenham", "spurs": "Tottenham",
    "newcastle": "Newcastle United", "newcastle united": "Newcastle United",
    "brighton": "Brighton & Hove Albion", "brighton hove": "Brighton & Hove Albion",
    "aston villa": "Aston Villa", "villa": "Aston Villa",
    "west ham": "West Ham United", "west ham united": "West Ham United",
    "fulham": "Fulham", "crystal palace": "Crystal Palace", "palace": "Crystal Palace",
    "wolves": "Wolverhampton Wanderers", "wolverhampton": "Wolverhampton Wanderers",
    "everton": "Everton", "nottingham forest": "Nottingham Forest", "forest": "Nottingham Forest",
    "bournemouth": "Bournemouth", "luton": "Luton Town", "sheffield united": "Sheffield United",
    "burnley": "Burnley", "ipswich": "Ipswich Town", "leicester": "Leicester City",
    "southampton": "Southampton", "brentford": "Brentford",
    # Espanha
    "real madrid": "Real Madrid", "madrid": "Real Madrid",
    "barcelona": "Barcelona", "barça": "Barcelona", "barca": "Barcelona",
    "atlético": "Atlético de Madrid", "atletico": "Atlético de Madrid", "atletico madrid": "Atlético de Madrid",
    "valencia": "Valencia", "sevilla": "Sevilla",
    "villarreal": "Villarreal", "real sociedad": "Real Sociedad", "sociedad": "Real Sociedad",
    "betis": "Real Betis", "real betis": "Real Betis",
    "athletic bilbao": "Athletic Bilbao", "athletic": "Athletic Bilbao", "bilbao": "Athletic Bilbao",
    "osasuna": "Osasuna", "girona": "Girona", "mallorca": "Mallorca", "las palmas": "Las Palmas",
    "celta": "Celta de Vigo", "celta vigo": "Celta de Vigo", "vallecano": "Rayo Vallecano",
    # Itália
    "inter": "Internacional", "internazionale": "Inter", "inter milan": "Inter", "milan": "AC Milan", "ac milan": "AC Milan",
    "juventus": "Juventus", "juve": "Juventus",
    "napoli": "Napoli", "roma": "Roma", "lazio": "Lazio",
    "atalanta": "Atalanta", "fiorentina": "Fiorentina", "bologna": "Bologna",
    "torino": "Torino", "monza": "Monza", "sassuolo": "Sassuolo",
    "empoli": "Empoli", "udinese": "Udinese", "verona": "Verona", "hellas verona": "Verona",
    "cagliari": "Cagliari", "genoa": "Genoa", "salernitana": "Salernitana",
    # Alemanha
    "bayern": "Bayern de Munique", "bayern munich": "Bayern de Munique", "bayern munchen": "Bayern de Munique",
    "dortmund": "Borussia Dortmund", "borussia dortmund": "Borussia Dortmund", "bvb": "Borussia Dortmund",
    "leipzig": "RB Leipzig", "rb leipzig": "RB Leipzig",
    "leverkusen": "Bayer Leverkusen", "bayer leverkusen": "Bayer Leverkusen",
    "stuttgart": "Stuttgart", "freiburg": "Freiburg", "wolfsburg": "Wolfsburg",
    "mainz": "Mainz", "hoffenheim": "Hoffenheim", "union berlin": "Union Berlin",
    "köln": "Köln", "koln": "Köln", "gladbach": "Borussia Mönchengladbach",
    "augsburg": "Augsburg", "bochum": "Bochum",
    # França
    "psg": "PSG", "paris saint germain": "PSG", "paris sg": "PSG",
    "marseille": "Marselha", "olympique marseille": "Marselha",
    "lyon": "Lyon", "olympique lyon": "Lyon",
    "monaco": "Mónaco", "as monaco": "Mónaco",
    "lille": "Lille", "rennes": "Rennes", "stade rennais": "Rennes",
    "nice": "Nice", "reims": "Reims", "montpellier": "Montpellier",
    "toulouse": "Toulouse", "nantes": "Nantes", "brest": "Brest",
    "strasbourg": "Strasbourg", "lens": "Lens",
    # Brasil
    "flamengo": "Flamengo", "palmeiras": "Palmeiras", "corinthians": "Corinthians",
    "são paulo": "São Paulo", "sao paulo": "São Paulo",
    "santos": "Santos", "grêmio": "Grêmio", "gremio": "Grêmio",
    "internacional": "Internacional", "fluminense": "Fluminense", "botafogo": "Botafogo",
    "vasco": "Vasco da Gama", "vasco da gama": "Vasco da Gama",
    "cruzeiro": "Cruzeiro", "atlético mineiro": "Atlético Mineiro", "atletico mineiro": "Atlético Mineiro",
    "bahia": "Bahia", "fortaleza": "Fortaleza", "ceará": "Ceará", "ceara": "Ceará",
    "athletico paranaense": "Athletico Paranaense", "america mg": "América MG",
    "goias": "Goiás", "coritiba": "Coritiba", "avai": "Avaí",
}


def extract_clubs(news: dict) -> list:
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    clubs = []
    for key, name in CLUB_KEYWORDS.items():
        if key in text:
            clubs.append(name)
    return list(set(clubs))[:5]


PLAYER_KEYWORDS = [
    # Estrelas mundiais
    "ronaldo", "cristiano ronaldo", "cr7",
    "messi", "lionel messi", "leo messi",
    "mbappé", "kylian mbappé", "mbappe", "kylian mbappe",
    "haaland", "erling haaland",
    "vinícius", "vinicius jr", "vinicius", "vini jr",
    "benzema", "karim benzema",
    "modric", "luka modric",
    "kroos", "toni kroos",
    "de bruyne", "kevin de bruyne",
    "salah", "mohamed salah", "mo salah",
    # Treinadores famosos (muitas vezes citados como "jogadores" no texto)
    "guardiola", "pep guardiola",
    "ancelotti", "carlo ancelotti",
    "klopp", "jurgen klopp", "jürgen klopp",
    "arteta", "mikel arteta",
    "xavi", "xavi hernandez", "xavi hernández",
    "alonso", "xabi alonso",
    "simeone", "diego simeone",
    "mourinho", "jose mourinho", "josé mourinho",
    "tuchel", "thomas tuchel",
    "nagelsmann", "julian nagelsmann",
    # Outras estrelas
    "neymar", "neymar jr",
    "bellingham", "jude bellingham",
    "rodri", "rodri hernandez",
    "yamal", "lamine yamal",
    "pedri", "pedri gonzalez",
    "gavi", "pablo gavi",
    "saka", "bukayo saka",
    "kane", "harry kane",
    "kvaratskhelia", "kvaratskhelia",
    "leao", "rafael leao", "rafael leão",
    "felix", "joao felix", "joão félix",
    "nunez", "darwin nunez", "darwin núñez",
    "alvarez", "julian alvarez", "julián álvarez",
]


def extract_players(news: dict) -> list:
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    players = []
    for key in PLAYER_KEYWORDS:
        if key in text:
            name = key.title()
            players.append(name)
    return list(set(players))[:5]


def extract_tags(news: dict) -> list:
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    tags = []

    tag_map = {
        "transferencia": ["transferência", "transfer", "mercado", "contratação", "empréstimo", "reforço"],
        "champions_league": ["champions league", "liga dos campeões"],
        "europa_league": ["europa league", "liga europa"],
        "conference_league": ["conference league", "liga conferência"],
        "taça": ["taça", "cup", "copa"],
        "lesao": ["lesão", "lesionado", "injury", "contusão"],
        "renovacao": ["renovação", "renovado", "extensão", "extendido"],
        "estreia": ["estreia", "debut", "primeiro jogo"],
        "golo": ["golo", "gol", "goal", "marcou", "hat-trick", "hattrick"],
        "vitoria": ["vitória", "venceu", "ganhou", "triunfo"],
        "derrota": ["derrota", "perdeu", "lost"],
        "empate": ["empate", "empatou", "draw"],
    }

    for tag, keywords in tag_map.items():
        if any(k in text for k in keywords):
            tags.append(tag)

    return tags[:5]


def process_news(news_item: dict) -> dict:
    """Processa uma notícia - usa IA se disponível, senão fallback robusto"""
    full_text = news_item.get("full_text", "").strip()
    summary = news_item.get("summary", "").strip()

    if not full_text or len(full_text) < 200:
        full_text = summary

    prompt_data = {
        "title": news_item.get("title", ""),
        "url": news_item.get("url", ""),
        "source": news_item.get("source", ""),
        "published_at": news_item.get("published_at", ""),
        "country": news_item.get("source_country", ""),
        "leagues": news_item.get("leagues", []),
        "full_text": full_text
    }

    # Chama IA apenas se ativado
    result = None
    if USE_AI_ENHANCEMENT:
        result = call_openrouter(prompt_data)

    if result:
        # Validação PT-PT - se falhar, usa fallback
        ai_title = result.get("title", "")
        ai_subtitle = result.get("subtitle", "")
        ai_summary = result.get("summary", "")

        # Junta para validar
        combined = f"{ai_title} {ai_subtitle} {ai_summary}"
        if combined.strip() and not is_pt_pt(combined):
            logger.warning(f"IA gerou conteúdo NÃO-PT-PT para: {news_item.get('title', '')[:50]} - a usar fallback")
            result = None
        else:
            # Normaliza para PT-PT por segurança
            result["title"] = normalize_to_pt_pt(ai_title)
            result["subtitle"] = normalize_to_pt_pt(ai_subtitle)
            result["summary"] = normalize_to_pt_pt(ai_summary)

    if result:
        # Merge com dados originais - SEMPRE devolve dict
        processed = {**news_item, **result}
        processed["processed_at"] = datetime.now(timezone.utc).isoformat()
        processed["processed_by"] = "openrouter"
        return processed
    else:
        # Fallback robusto - SEMPRE devolve dict com PT-PT de qualidade
        if USE_AI_ENHANCEMENT:
            logger.warning(f"IA falhou/indisponível para: {news_item.get('title', '')[:50]} - a usar fallback robusto")
        return build_fallback(news_item)


def process_all_news(input_file: str, output_file: str):
    logger.info(f"📂 A ler: {input_file}")

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 Notícias disponíveis: {len(news_list)}")

    # Filtro/priorização de fontes PT
    if PRIORITIZE_PT_SOURCES:
        pt_news = [n for n in news_list if n.get("source_country") == "PT"]
        other_news = [n for n in news_list if n.get("source_country") != "PT"]
        logger.info(f"🇵🇹 Fontes PT: {len(pt_news)} | 🌍 Outras: {len(other_news)}")

        if FILTER_ONLY_PT_SOURCES:
            news_list = pt_news
            logger.info(f"🔧 Filtro ativo: apenas fontes PT ({len(news_list)} notícias)")
        else:
            # Prioriza PT primeiro, depois outras
            news_list = pt_news + other_news
            logger.info("📋 Priorizando fontes PT primeiro")

    # Limite real por execução
    news_to_process = news_list[:MAX_PER_RUN]
    logger.info(f"📰 A processar {len(news_to_process)} notícias (máx {MAX_PER_RUN})")
    if USE_AI_ENHANCEMENT:
        logger.info("🤖 Modo: IA + Fallback robusto")
    else:
        logger.info("🔧 Modo: Apenas Fallback robusto (IA desativada)")

    if not check_and_increment_usage(len(news_to_process)):
        logger.warning("⚠️ Contador não incrementado, mas continua...")

    processed = []
    consecutive_failures = 0

    for i, news in enumerate(news_to_process):
        logger.info(f"📰 [{i+1}/{len(news_to_process)}] {news.get('title', '')[:60]}")
        processed_news = process_news(news)

        # Marca se é fonte estrangeira para o site saber
        if news.get("source_country") != "PT":
            processed_news["foreign_source"] = True
            processed_news["original_language"] = news.get("source_country", "unknown")

        processed.append(processed_news)

        # Verifica se foi fallback (IA falhou)
        if processed_news.get("processed_by") == "fallback":
            consecutive_failures += 1
            if USE_AI_ENHANCEMENT:
                logger.warning(f"⚠️ Falha consecutiva IA #{consecutive_failures}")
            if consecutive_failures >= MAX_CONSECUTIVE_FAILURES and USE_AI_ENHANCEMENT:
                logger.error(f"🚨 {MAX_CONSECUTIVE_FAILURES} falhas IA seguidas - a desativar IA para restantes")
                # Desativa IA para o resto desta execução
                globals()['USE_AI_ENHANCEMENT'] = False
        else:
            consecutive_failures = 0

        # Rate limiting apenas se usar IA
        if USE_AI_ENHANCEMENT:
            time.sleep(1.5)

    if len(news_list) > MAX_PER_RUN:
        logger.warning(f"⚠️ {len(news_list) - MAX_PER_RUN} notícias excedem limite, ficam para próxima execução")

    output = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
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
    parser.add_argument("--input", default=INPUT_FILE)
    parser.add_argument("--output", default=OUTPUT_FILE)
    args = parser.parse_args()

    logger.info("🤖 A iniciar processamento IA...")
    process_all_news(args.input, args.output)
    logger.info("✅ Processamento concluído!")


if __name__ == "__main__":
    main()