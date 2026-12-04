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
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "meta-llama/llama-3.1-8b-instruct:free")

# Limites reais por execução
MAX_TOKENS = 1500
TEMPERATURE = 0.3
MAX_RETRIES = 3
RETRY_DELAY = 5
MAX_PER_RUN = 30          # Máximo 30 notícias por execução
MAX_CONSECUTIVE_FAILURES = 3  # Para após 3 falhas seguidas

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
"""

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
    """Chama OpenRouter API com retry e fallback de modelos"""
    if not os.getenv("OPENROUTER_API_KEY"):
        logger.warning("⚠️ OPENROUTER_API_KEY não definida - a saltar IA")
        return None

    primary_model = os.getenv("OPENROUTER_MODEL", "meta-llama/llama-3.1-8b-instruct:free")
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
        "response_format": {"type": "json_object"}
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
                    # Rate limit - não espera 80s, falha rápido para usar fallback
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
                content = result["choices"][0]["message"]["content"]

                # Handle None/empty content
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
    Validação de Português de Portugal (PT-PT).
    Retorna True se o texto for PT-PT válido.
    """
    if not text or len(text.strip()) < 30:
        return False

    text_lower = text.lower()

    # Termos que NUNCA aparecem em PT-PT genuíno
    forbidden_terms = [
        'gol', 'gols', 'time', 'times', 'temporada', 'rodada', 'elenco', 'técnico',
        'atacante', 'meia', 'zagueiro', 'goleiro', 'arquibancada', 'ingresso',
        'tabela', 'rebaixamento', 'rebaixado', 'brasileirão', 'cartola', 'mitar',
        'escalado', 'escalados',
        'goal', 'goals', 'match', 'team', 'squad', 'coach', 'striker', 'midfielder',
        'defender', 'goalkeeper', 'relegation', 'promotion', 'cup', 'league',
        'transfer', 'signing', 'loan', 'injury', 'suspended', 'called up', 'debut',
        'assist', 'yellow card', 'red card', 'penalty', 'corner', 'throw-in',
        'referee', 'var', 'own goal', 'hat-trick', 'hattrick', 'brace', 'treble',
        'top scorer', 'shots', 'shot', 'saves', 'thrashing', 'comeback', 'draw',
        'win', 'loss', 'standings', 'points',
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador', 'delantero',
        'centrocampista', 'portero', 'grada', 'entrada', 'tabla', 'descenso',
        'traspaso', 'fichaje', 'préstamo', 'libre', 'renovación', 'lesión',
        'lesionado', 'suspendido', 'convocado', 'asistencia', 'tarjeta amarilla',
        'tarjeta roja', 'penalti', 'córner', 'saque de banda', 'árbitro', 'var',
        'doblete', 'triplete', 'póker', 'goleada', 'remontada', 'victoria',
        'derrota', 'clasificación', 'puntos',
        'but', 'buts', 'match', 'équipe', 'saison', 'journée', 'effectif',
        'entraîneur', 'attaquant', 'milieu', 'défenseur', 'gardien', 'tribune',
        'billet', 'classement', 'relégation', 'relégué', 'montée', 'coupe',
        'ligue', 'championnat', 'transfert', 'recrue', 'prêt', 'blessure',
        'blessé', 'suspendu', 'convocato', 'début', 'passe décisive',
        'carton jaune', 'carton rouge', 'pénalty', 'corners', 'coup franc',
        'hors-jeu', 'faute', 'arbitre', 'but contre son camp', 'coup du chapeau',
        'doublé', 'triplé', 'meilleur buteur', 'goleada', 'remontada',
        'match nul', 'victoire', 'défaite', 'classement', 'points',
    ]

    for term in forbidden_terms:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower, re.IGNORECASE):
            return False

    # Verifica se tem pelo menos alguns termos PT-PT
    pt_pt_terms = ['golo', 'golos', 'equipa', 'plantel', 'treinador', 'avançado',
                   'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete',
                   'classificação', 'descida de divisão', 'subida de divisão',
                   'taça', 'campeonato', 'época', 'jornada', 'árbitro', 'penálti',
                   'canto', 'fora de jogo', 'falta', 'cartão', 'autogolo',
                   'hat-trick', 'doblete', 'melhor marcador', 'goleada',
                   'reviravolta', 'empate', 'vitória', 'derrota', 'pontos']

    pt_pt_count = 0
    for term in pt_pt_terms:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower):
            pt_pt_count += 1

    # Artigos curtos podem ter poucos termos - mais permissivo
    min_terms = 1 if len(text) < 200 else 2
    if pt_pt_count < min_terms:
        logger.warning(f"is_pt_pt: apenas {pt_pt_count} termos PT-PT (mín {min_terms}), mas sem termos proibidos")
        # Não falha - avisa apenas

    return True


def is_likely_portuguese(text: str) -> bool:
    """
    Detecção simples de português (PT-PT ou PT-BR) vs outras línguas.
    Usa palavras comuns de português + termos futebolísticos PT-PT com word boundaries.
    """
    if not text or len(text.strip()) < 10:
        return False

    text_lower = text.lower()

    # Palavras muito comuns em português (artigos, preposições, conjunções)
    # NOTA: "el" (espanhol) NÃO está aqui para evitar false positives
    pt_common = [
        ' a ', ' o ', ' as ', ' os ', ' um ', ' uma ', ' uns ', ' umas ',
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
        ' teu ', ' tua ', ' seu ', ' sua ', ' nosso ', ' nossa '
    ]

    # Termos futebolísticos PT-PT que indicam português (com word boundaries)
    pt_futebol = [
        r'\bgolo\b', r'\bgolos\b', r'\bequipa\b', r'\bequipas\b', r'\bplantel\b', r'\btreinador\b',
        r'\bavançado\b', r'\bmédio\b', r'\bdefesa\b', r'\bguarda[- ]redes\b', r'\bbancada\b',
        r'\bbilhete\b', r'\bclassifica[cç][aã]o\b', r'\bjornada\b', r'\bépoca\b', r'\btaça\b',
        r'\bcampeonato\b', r'\bpenálti\b', r'\bcanto\b', r'\bfora de jogo\b', r'\bcartão\b',
        r'\bautogolo\b', r'\bhat[- ]trick\b', r'\bdoblete\b', r'\bgoleada\b', r'\breviravolta\b',
        r'\bvitória\b', r'\bderrota\b', r'\bempate\b', r'\bbenfica\b', r'\bporto\b', r'\bsporting\b',
        r'\bbraga\b', r'\bguimarães\b', r'\blisboa\b', r'\baveiro\b', r'\bcoimbra\b'
    ]

    # Termos que indicam ESPANHOL (para evitar false positives)
    es_indicators = [
        r'\bel\b', r'\bla\b', r'\blos\b', r'\blas\b', r'\bun\b', r'\buna\b', r'\bunos\b', r'\bunas\b',
        r'\bde\b', r'\bdel\b', r'\by\b', r'\ben\b', r'\bque\b', r'\bno\b', r'\bcon\b', r'\bpor\b',
        r'\bpara\b', r'\bque\b', r'\bcomo\b', r'\bcuando\b', r'\bdonde\b', r'\bporque\b',
        r'\bpero\b', r'\bo\b', r'\bno\b', r'\bsí\b', r'\bmás\b', r'\bmenos\b', r'\bmuy\b', r'\bpoco\b',
        r'\bya\b', r'\baún\b', r'\bsiempre\b', r'\bnunca\b', r'\bhoy\b', r'\bayer\b',
        r'\bmañana\b', r'\bahora\b', r'\baquí\b', r'\ballí\b', r'\ballá\b', r'\best\b',
        r'\besa\b', r'\beso\b', r'\baquél\b', r'\baquélla\b', r'\bmi\b', r'\btu\b', r'\bsu\b',
        r'\bnuest\b', r'\bvuest\b', r'\bser\b', r'\bestá\b', r'\btiene\b', r'\bhace\b',
        r'\bpartido\b', r'\bequipo\b', r'\btemporada\b', r'\bjugador\b', r'\bentrenador\b',
        r'\bdelanter\b', r'\bcentrocampista\b', r'\bporter\b', r'\bdefensa\b', r'\bgrada\b',
        r'\bboleto\b', r'\bclasificación\b', r'\bjornada\b', r'\btemporada\b', r'\bcopa\b',
        r'\bcampeonato\b', r'\bpenalti\b', r'\bcórner\b', r'\bfuera de juego\b', r'\btarjeta\b',
        r'\bautogol\b', r'\bhat[- ]trick\b', r'\bdoblete\b', r'\bgoleada\b', r'\bremontada\b',
        r'\bvictoria\b', r'\bderrota\b', r'\bempate\b'
    ]

    pt_count = sum(1 for w in pt_common if w in f' {text_lower} ')
    pt_fut_count = sum(1 for w in pt_futebol if re.search(w, text_lower))
    es_count = sum(1 for w in es_indicators if re.search(w, text_lower))

    # Se tem indicadores de espanhol, NÃO é português
    if es_count >= 3:
        return False

    # Se tem várias palavras comuns portuguesas OU termos futebolísticos PT-PT, provavelmente é português
    return pt_count >= 2 or pt_fut_count >= 1


def build_fallback(news_item: dict) -> dict:
    """Constrói fallback a partir dos dados disponíveis - SEMPRE devolve dict com PT-PT"""
    title = news_item.get("title", "").strip()
    summary = news_item.get("summary", "").strip()
    full_text = news_item.get("full_text", "").strip()
    source = news_item.get("source", "").strip()
    url = news_item.get("url", "").strip()
    leagues = news_item.get("leagues", [])
    clubs = news_item.get("clubs", [])

    # Usa full_text se válido, senão summary, senão title
    base = ""
    if full_text and len(full_text) > 200:
        base = full_text[:1000]
    elif summary and len(summary) > 100:
        base = summary
    else:
        base = title

    # Verifica se o conteúdo base é provavelmente português
    if not is_likely_portuguese(base):
        # Conteúdo em língua estrangeira - gera resumo PT-PT genérico
        league_str = leagues[0] if leagues else "futebol"
        clubs_str = ", ".join(clubs[:2]) if clubs else "clubes não especificados"
        base = f"Notícia sobre {league_str} envolvendo {clubs_str}. Fonte: {source}. Artigo completo em: {url}"
    else:
        base = normalize_to_pt_pt(base)

    # Gera subtitle e summary simples
    sentences = re.split(r'[.!?]+', base)
    sentences = [s.strip() for s in sentences if len(s.strip()) > 20]

    if sentences:
        subtitle = sentences[0] + "."
        summary_out = ". ".join(sentences[:3]) + "."
    else:
        subtitle = normalize_to_pt_pt(title)
        summary_out = normalize_to_pt_pt(title)

    subtitle = normalize_to_pt_pt(subtitle)[:200]
    summary_out = normalize_to_pt_pt(summary_out)[:400]

    return {
        **news_item,
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "processed_by": "fallback",
        "title": normalize_to_pt_pt(title),
        "subtitle": subtitle,
        "summary": summary_out,
        "category": categorize_news(news_item),
        "league": extract_league(news_item),
        "clubs": extract_clubs(news_item),
        "players": extract_players(news_item),
        "tags": extract_tags(news_item),
        "reliability": "baixa",
        "news_type": "especulacao",
        "reliability_score": 0.3,
        "source_credibility": "media",
        "image_url": news_item.get("image_url", ""),
        "related_news_ids": []
    }


def categorize_news(news: dict) -> str:
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    leagues = news.get("leagues", [])

    league_lower = [l.lower() for l in leagues]
    if any("champions league" in l or "liga dos campeões" in l for l in league_lower):
        return "champions_league"
    elif any("europa league" in l or "liga europa" in l for l in league_lower):
        return "europa_league"
    elif any("premier league" in l for l in league_lower):
        return "premier_league"
    elif any("la liga" in l or "laliga" in l for l in league_lower):
        return "la_liga"
    elif any("serie a" in l for l in league_lower):
        return "serie_a"
    elif any("bundesliga" in l for l in league_lower):
        return "bundesliga"
    elif any("ligue 1" in l for l in league_lower):
        return "ligue_1"
    elif any("liga portugal" in l or "primeira liga" in l or "taça de portugal" in l or "taça da liga" in l for l in league_lower):
        return "portugal"

    if any(k in text for k in ["transferência", "transfer", "mercado", "contratação", "empréstimo", "reforço", "saída", "chegada"]):
        return "transferencias"
    elif any(k in text for k in ["seleção", "seleções", "euro", "mundial", "world cup", "nations league", "liga das nações"]):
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


CLUB_KEYWORDS = {
    "benfica": "Benfica", "porto": "Porto", "sporting": "Sporting", "sporting cp": "Sporting",
    "braga": "Braga", "sc braga": "Braga", "guimarães": "Vitória SC", "vitoria sc": "Vitória SC",
    "boavista": "Boavista", "famalicão": "Famalicão", "arouca": "Arouca", "estrela": "Estrela da Amadora",
    "estoril": "Estoril Praia", "farense": "Farense", "gil vicente": "Gil Vicente", "casa pia": "Casa Pia",
    "vizela": "Vizela", "chaves": "Chaves", "rio ave": "Rio Ave", "portimonense": "Portimonense",
    "avs": "AVS", "nacional": "Nacional", "santa clara": "Santa Clara", "moreirense": "Moreirense",
    "arsenal": "Arsenal", "chelsea": "Chelsea", "liverpool": "Liverpool",
    "manchester city": "Manchester City", "manchester united": "Manchester United",
    "tottenham": "Tottenham", "newcastle": "Newcastle United", "newcastle united": "Newcastle United",
    "brighton": "Brighton & Hove Albion", "aston villa": "Aston Villa", "west ham": "West Ham United",
    "fulham": "Fulham", "crystal palace": "Crystal Palace", "wolves": "Wolverhampton Wanderers",
    "everton": "Everton", "nottingham forest": "Nottingham Forest", "bournemouth": "Bournemouth",
    "real madrid": "Real Madrid", "barcelona": "Barcelona", "atlético": "Atlético de Madrid",
    "atletico madrid": "Atlético de Madrid", "valencia": "Valencia", "sevilla": "Sevilla",
    "villarreal": "Villarreal", "real sociedad": "Real Sociedad", "betis": "Real Betis",
    "athletic bilbao": "Athletic Bilbao", "athletic": "Athletic Bilbao",
    "bayern": "Bayern de Munique", "bayern munich": "Bayern de Munique",
    "dortmund": "Borussia Dortmund", "borussia dortmund": "Borussia Dortmund",
    "leipzig": "RB Leipzig", "leverkusen": "Bayer Leverkusen",
    "psg": "PSG", "paris saint germain": "PSG", "marseille": "Marselha",
    "lyon": "Lyon", "monaco": "Mónaco", "lille": "Lille", "rennes": "Rennes",
    "flamengo": "Flamengo", "palmeiras": "Palmeiras", "corinthians": "Corinthians",
    "são paulo": "São Paulo", "santos": "Santos", "grêmio": "Grêmio",
    "internacional": "Internacional", "fluminense": "Fluminense", "botafogo": "Botafogo",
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
    "ronaldo", "cristiano ronaldo", "messi", "lionel messi", "mbappé", "kylian mbappé", "mbappe",
    "haaland", "erling haaland", "vinícius", "vinicius jr", "vinicius", "benzema", "karim benzema",
    "modric", "luka modric", "kroos", "toni kroos", "de bruyne", "kevin de bruyne",
    "salah", "mohamed salah", "guardiola", "pep guardiola", "ancelotti", "carlo ancelotti",
    "klopp", "jurgen klopp", "arteta", "mikel arteta", "xavi", "xavi hernandez",
    "alonso", "xabi alonso", "simeone", "diego simeone", "mourinho", "jose mourinho",
    "tuchel", "thomas tuchel", "nagelsmann", "julian nagelsmann",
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
    """Processa uma notícia com IA - SEMPRE devolve dict"""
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

    # Chama IA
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
        # Fallback - SEMPRE devolve dict
        logger.warning(f"IA falhou para: {news_item.get('title', '')[:50]} - a usar fallback")
        return build_fallback(news_item)


def process_all_news(input_file: str, output_file: str):
    logger.info(f"📂 A ler: {input_file}")

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 Notícias disponíveis: {len(news_list)}")

    # Limite real por execução
    news_to_process = news_list[:MAX_PER_RUN]
    logger.info(f"📰 A processar {len(news_to_process)} notícias (máx {MAX_PER_RUN})")

    if not check_and_increment_usage(len(news_to_process)):
        logger.warning("⚠️ Contador não incrementado, mas continua...")

    processed = []
    consecutive_failures = 0

    for i, news in enumerate(news_to_process):
        logger.info(f"📰 [{i+1}/{len(news_to_process)}] {news.get('title', '')[:60]}")
        processed_news = process_news(news)
        processed.append(processed_news)

        # Verifica se foi fallback (IA falhou)
        if processed_news.get("processed_by") == "fallback":
            consecutive_failures += 1
            logger.warning(f"⚠️ Falha consecutiva #{consecutive_failures}")
            if consecutive_failures >= MAX_CONSECUTIVE_FAILURES:
                logger.error(f"🚨 {MAX_CONSECUTIVE_FAILURES} falhas seguidas - a parar processamento")
                # Processa restantes com fallback
                for remaining in news_to_process[i+1:]:
                    processed.append(build_fallback(remaining))
                break
        else:
            consecutive_failures = 0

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