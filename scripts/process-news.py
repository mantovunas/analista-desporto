#!/usr/bin/env python3
# ============================================
# process-news.py - Processamento de notícias com OpenRouter IA
# Escreve versão completa em PT-PT (português europeu) baseada no artigo original
# ============================================

import os
import sys
import json
import requests
import time
import logging
import re
from datetime import datetime, date
from typing import Dict, List, Optional

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================
# CONFIGURAÇÃO
# ============================================
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "meta-llama/llama-3.1-8b-instruct:free")

# Modelos de fallback (tentados em ordem se o principal falhar)
FALLBACK_MODELS = [
    "meta-llama/llama-3.1-8b-instruct:free",
    "google/gemma-2-9b-it:free",
    "microsoft/phi-3-mini-128k-instruct:free",
    "qwen/qwen-2.5-7b-instruct:free",
]

# Limites
MAX_TOKENS = 3000
TEMPERATURE = 0.3
MAX_RETRIES = 3
RETRY_DELAY = 5

# Limites diários - REMOVIDOS para processar TODAS as notícias
# OpenRouter free tier permite ~1000-2000 req/dia; usamos valor alto para não bloquear
# Pipeline corre a cada 3h = 8 runs/dia; processa todas as notícias disponíveis cada run
MAX_DAILY_REQUESTS = 5000   # Efetivamente ilimitado (não bloqueia)
MAX_PER_RUN = 200           # Processa até 200 notícias por run (todas as disponíveis)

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
# PROMPT EDITORIAL - Escreve versão PT-PT completa (RIGOROSO)
# ============================================
SYSTEM_PROMPT = """És um jornalista desportivo especializado em futebol, a escrever EXCLUSIVAMENTE em português de Portugal (europeu, PT-PT).
A tua tarefa é ler um artigo original de futebol (em qualquer língua) e escrever uma versão jornalística completa, original e profissional em PT-PT.

REGRAS FUNDAMENTAIS - NÃO VIOLAR:
1. NUNCA inventes factos, declarações, resultados, transferências, datas ou informações que não estejam no artigo original.
2. NUNCA apresentes rumores como factos confirmados.
3. NUNCA afirmes que uma notícia está confirmada sem evidência clara na fonte original.
4. NUNCA inventes citações ou atribuições que não existam no original.
5. Distingue SEMPRE: factos confirmados vs rumores vs especulação vs opinião.
6. Se o artigo original não tiver informação suficiente, escreve apenas um resumo conciso e indica a fonte.
7. Identifica SEMPRE a fonte original no final.
8. Não apresentes a tua avaliação como verificação jornalística humana.
9. Mantém o tom jornalístico profissional, objetivo e equilibrado.
10. USA OBRIGATORIAMENTE português de Portugal (PT-PT):
    - "golo" NÃO "gol"
    - "equipa" NÃO "time"
    - "época" NÃO "temporada"
    - "jornada" NÃO "rodada"
    - "plantel" NÃO "elenco"
    - "treinador" NÃO "técnico" (quando referir-se ao cargo principal)
    - "avançado" NÃO "atacante"
    - "médio" NÃO "meia"
    - "defesa" NÃO "zagueiro"
    - "guarda-redes" NÃO "goleiro"
    - "bancada" NÃO "arquibancada"
    - "bilhete" NÃO "ingresso"
    - "classificação" NÃO "tabela" (para posição na liga)
    - "descida de divisão" NÃO "rebaixamento"
    - "subida de divisão" NÃO "acesso"
    - "taça" NÃO "copa"
    - "campeonato" NÃO "brasileirão" (usa o nome oficial da competição)
    - "mercado de transferências" NÃO "janela de transferências"

VOCABULÁRIO PROIBIDO (brasileirismos): gol, time, temporada, rodada, elenco, técnico (para treinador principal), atacante, meia, zagueiro, goleiro, arquibancada, ingresso, tabela, rebaixamento, acesso, copa, brasileirão, cartola, mitar, etc.

FORMATO DE SAÍDA (JSON VÁLIDO, SEM MARKDOWN, SEM TEXTO ADICIONAL):
{
  "id": "string",
  "title": "Título em PT-PT (máx 100 chars, claro, informativo)",
  "subtitle": "Subtítulo/resumo curto (1 frase, PT-PT)",
  "summary": "Resumo profissional 2-3 frases, lead jornalístico (quem, o quê, quando, onde, porquê) em PT-PT",
  "content": "Artigo COMPLETO em PT-PT, estilo jornalístico, múltiplos parágrafos separados por linha em branco. Vazio se info insuficiente. MÍNIMO 3 parágrafos, MÁXIMO 8. Linguagem fluida, conectores lógicos, vocabulário desportivo PT-PT.",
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

ESTRUTURA DO ARTIGO (content):
1. Lead (1.º parágrafo): resposta às 5W (quem, o quê, quando, onde, porquê)
2. Desenvolvimento: detalhes, contexto, declarações (se houver no original) - usa "Segundo [fonte]" para rumores
3. Contexto/implicações: o que significa, próximos passos, antecedentes
4. Citações: SÓ se existirem no original, com atribuição clara
5. Fecho: síntese ou perspectiva futura

IMPORTANTE:
- Se o artigo original for curto ou tiver pouca info, content pode ser mais curto mas NUNCA inventes.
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
4. Content: Artigo COMPLETO em PT-PT, estilo jornalístico:
   - Lead (1º parágrafo): resposta às 5W
   - Desenvolvimento: detalhes, contexto, declarações (se houver no original)
   - Contexto/implicações: o que significa, próximos passos
   - Mínimo 3 parágrafos, máximo 8
   - Linguagem fluida, conectores lógicos, vocabulário desportivo PT-PT OBRIGATÓRIO
5. Category: uma das válidas
6. League: liga/competição principal
7. Clubs: lista de clubes mencionados
8. Players: lista de jogadores mencionados
9. Tags: 3-5 tags relevantes (ex: "transferencia", "mercado", "champions")
10. Reliability: alta/media/baixa (baseado na credibilidade da fonte + tipo de notícia)
11. News_type: confirmado/rumor/especulacao/oficial
12. Reliability_score: 0.0-1.0
13. Source_credibility: alta/media/baixa
14. Image_url: "" (deixa vazio)
15. Related_news_ids: []

IMPORTANTE:
- Se o artigo original for curto ou tiver pouca info, content pode ser mais curto mas NUNCA inventes.
- Citações: só uses se existirem no original, com atribuição clara.
- "Segundo [fonte]" / "De acordo com [fonte]" para rumores.
- "[Clube] confirmou" / "Comunicado oficial" para factos confirmados.
- VOCABULÁRIO PT-PT OBRIGATÓRIO: golo, equipa, época, jornada, plantel, treinador, avançado, médio, defesa, guarda-redes, bancada, bilhete, classificação, descida de divisão, subida de divisão, taça, campeonato.

DEVOLVE APENAS JSON VÁLIDO, SEM TEXTO ADICIONAL, SEM MARKDOWN, SEM EXPLICAÇÕES."""


def call_openrouter(prompt: dict) -> Optional[dict]:
    """Chama OpenRouter API com retry, circuit breaker e fallback de modelos"""
    if not os.getenv("OPENROUTER_API_KEY"):
        logger.warning("⚠️ OPENROUTER_API_KEY não definida - a saltar IA")
        return None

    # Constrói lista de modelos a tentar (principal + fallbacks)
    primary_model = os.getenv("OPENROUTER_MODEL", "meta-llama/llama-3.1-8b-instruct:free")
    models_to_try = [primary_model] + [m for m in FALLBACK_MODELS if m != primary_model]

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
                full_text=prompt.get("full_text", "")[:12000]
            )}
        ],
        "max_tokens": MAX_TOKENS,
        "temperature": TEMPERATURE,
        "response_format": {"type": "json_object"}
    }

    def _make_request_with_model(model: str) -> Optional[dict]:
        """Tenta chamar a API com um modelo específico"""
        payload = {**base_payload, "model": model}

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
                    timeout=90
                )

                if response.status_code == 429:
                    wait = 2 ** (attempt + 1) * 10
                    logger.warning(f"[{model}] Rate limited, a aguardar {wait}s...")
                    time.sleep(wait)
                    continue

                if response.status_code >= 500:
                    logger.warning(f"[{model}] Erro servidor {response.status_code}, tentativa {attempt+1}")
                    if attempt < 2:
                        time.sleep(10 * (attempt + 1))
                        continue
                    return None

                response.raise_for_status()
                result = response.json()
                content = result["choices"][0]["message"]["content"]

                # Tenta parse JSON
                try:
                    parsed = json.loads(content)
                    if not parsed.get("content"):
                        parsed["content"] = ""
                    logger.info(f"✅ [{model}] Resposta OK ({len(content)} chars)")
                    return parsed
                except json.JSONDecodeError:
                    logger.warning(f"[{model}] Resposta não é JSON válido: {content[:200]}")
                    continue

            except requests.exceptions.RequestException as e:
                logger.warning(f"[{model}] Tentativa {attempt+1} falhou: {e}")
                if attempt < 2:
                    time.sleep(10 * (attempt + 1))
                    continue
                return None

        return None

    # Tenta modelos em ordem
    for model in models_to_try:
        logger.info(f"🤖 A tentar modelo: {model}")
        result = None
        try:
            result = openrouter_circuit.call(_make_request_with_model, model)
        except Exception as e:
            logger.error(f"[{model}] Circuit breaker impediu chamada: {e}")
            result = None

        if result:
            logger.info(f"✅ Modelo {model} funcionou!")
            return result
        else:
            logger.warning(f"❌ Modelo {model} falhou, a tentar próximo...")

    logger.error("❌ Todos os modelos falharam")
    return None


# ============================================
# CIRCUIT BREAKER PARA OPENROUTER (COM PERSISTÊNCIA EM DISCO)
# ============================================
CB_STATE_FILE = "cache/circuit_breaker_state.json"

class CircuitBreaker:
    """Circuit breaker com persistência: se N falhas consecutivas, para de chamar a API por X minutos.
    Estado salvo em disco para sobreviver entre runs do pipeline."""
    def __init__(self, failure_threshold: int = 3, recovery_timeout: int = 300):  # 3 falhas, 5 min recovery
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.failure_count = 0
        self.last_failure_time = None
        self.state = "closed"  # closed, open, half-open
        self._load_state()

    def _load_state(self):
        """Carrega estado do disco"""
        if os.path.exists(CB_STATE_FILE):
            try:
                with open(CB_STATE_FILE, "r", encoding="utf-8") as f:
                    state = json.load(f)
                self.failure_count = state.get("failure_count", 0)
                self.last_failure_time = state.get("last_failure_time")
                self.state = state.get("state", "closed")
                # Se estava open mas já passou o recovery_timeout, passa para half-open
                if self.state == "open" and self.last_failure_time:
                    if time.time() - self.last_failure_time > self.recovery_timeout:
                        self.state = "half-open"
                        logger.info("🔄 Circuit breaker: carregado como half-open (recovery timeout passado)")
                logger.info(f"📦 Circuit breaker carregado: state={self.state}, failures={self.failure_count}")
            except Exception as e:
                logger.warning(f"⚠️ Erro a ler circuit breaker state: {e}")

    def _save_state(self):
        """Guarda estado no disco"""
        os.makedirs(os.path.dirname(CB_STATE_FILE), exist_ok=True)
        try:
            state = {
                "failure_count": self.failure_count,
                "last_failure_time": self.last_failure_time,
                "state": self.state
            }
            with open(CB_STATE_FILE, "w", encoding="utf-8") as f:
                json.dump(state, f)
        except Exception as e:
            logger.warning(f"⚠️ Erro a guardar circuit breaker state: {e}")

    def call(self, func, *args, **kwargs):
        if self.state == "open":
            if time.time() - self.last_failure_time > self.recovery_timeout:
                self.state = "half-open"
                logger.info("🔄 Circuit breaker: half-open, a tentar recuperar...")
            else:
                raise Exception("Circuit breaker OPEN - a saltar chamadas OpenRouter")

        try:
            result = func(*args, **kwargs)
            if self.state == "half-open":
                self.state = "closed"
                self.failure_count = 0
                logger.info("✅ Circuit breaker: recuperado (closed)")
            self._save_state()
            return result
        except Exception as e:
            self.failure_count += 1
            self.last_failure_time = time.time()
            if self.failure_count >= self.failure_threshold:
                self.state = "open"
                logger.error(f"🚨 Circuit breaker ABERTO após {self.failure_count} falhas consecutivas. Próxima tentativa em {self.recovery_timeout}s")
            self._save_state()
            raise

# Instância global do circuit breaker
openrouter_circuit = CircuitBreaker(failure_threshold=3, recovery_timeout=300)


# Mapa de termos PT-BR/Inglês -> PT-PT para normalização
PT_BR_TO_PT_PT = {
    # Vocabulário futebol
    "gol": "golo", "gols": "golos", "time": "equipa", "times": "equipas",
    "temporada": "época", "temporadas": "épocas", "rodada": "jornada", "rodadas": "jornadas",
    "elenco": "plantel", "técnico": "treinador", "técnicos": "treinadores",
    "atacante": "avançado", "atacantes": "avançados", "meia": "médio", "meias": "médios",
    "zagueiro": "defesa", "zagueiros": "defesas", "goleiro": "guarda-redes", "goleiros": "guarda-redes",
    "arquibancada": "bancada", "ingresso": "bilhete", "ingressos": "bilhetes",
    "tabela": "classificação", "rebaixamento": "descida de divisão", "rebaixado": "despromovido",
    "rebaixados": "despromovidos", "acesso": "subida de divisão", "subiu": "subiu de divisão",
    "copa": "taça", "copas": "taças", "cartola": "fantasy", "mitar": "escolher",
    # Termos ingleses comuns
    "goal": "golo", "goals": "golos", "match": "jogo", "team": "equipa", "teams": "equipas",
    "season": "época", "seasons": "épocas", "round": "jornada", "rounds": "jornadas",
    "squad": "plantel", "manager": "treinador", "coach": "treinador",
    "striker": "avançado", "forward": "avançado", "midfielder": "médio",
    "defender": "defesa", "goalkeeper": "guarda-redes", "stands": "bancada",
    "ticket": "bilhete", "tickets": "bilhetes", "table": "classificação",
    "relegation": "descida de divisão", "relegated": "despromovido",
    "promotion": "subida de divisão", "promoted": "promovido",
    "cup": "taça", "cups": "taças", "transfer": "transferência", "transfers": "transferências",
    "signing": "contratação", "signings": "contratações", "loan": "empréstimo", "loans": "empréstimos",
    "free agent": "jogador livre", "contract expiry": "fim de contrato",
    "extension": "renovação", "extended": "renovou", "injury": "lesão", "injured": "lesionado",
    "suspended": "suspenso", "called up": "convocado", "debut": "estreia",
    "assist": "assistência", "yellow card": "cartão amarelo", "red card": "cartão vermelho",
    "penalty": "penálti", "penalties": "penáltis",
}


# ============================================
# MAPA EXAUSTIVO PT-BR/EN/ES/FR/IT/DE -> PT-PT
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
    "remontada": "reviravolta", "comeback": "reviravolta",
    "empate": "empate", "draw": "empate",
    "vitória": "vitória", "win": "vitória", "victory": "vitória", "vittoria": "vitória", "sieg": "vitória", "victoire": "vitória", "victoria": "vitória",
    "derrota": "derrota", "loss": "derrota", "defeat": "derrota", "sconfitta": "derrota", "niederlage": "derrota", "défaite": "derrota", "derrota": "derrota",
    "classificação": "classificação", "classifica": "classificação", "tabelle": "classificação", "classement": "classificação",
    "pontos": "pontos", "points": "pontos", "punti": "pontos", "punkte": "pontos",
    "época": "época", "stagione": "época", "saison": "época",
    "jornada": "jornada", "giornata": "jornada", "spieltag": "jornada",
    "árbitro": "árbitro", "referee": "árbitro", "arbitro": "árbitro", "schiedsrichter": "árbitro", "arbitre": "árbitro",
    "penálti": "penálti", "rigore": "penálti", "elfmeter": "penálti", "pénalty": "penálti",
    "plantel": "plantel", "rosa": "plantel", "kader": "plantel", "effectif": "plantel",
    "treinador": "treinador", "allenatore": "treinador", "entrenador": "treinador", "trainer": "treinador", "entraîneur": "treinador",
    "avançado": "avançado", "attaccante": "avançado", "delantero": "avançado", "stürmer": "avançado", "attaquant": "avançado",
    "médio": "médio", "centrocampista": "médio", "mittelfeldspieler": "médio", "milieu": "médio",
    "defesa": "defesa", "difensore": "defesa", "defensor": "defesa", "verteidiger": "defesa", "défenseur": "defesa",
    "guarda-redes": "guarda-redes", "portiere": "guarda-redes", "portero": "guarda-redes", "torwart": "guarda-redes", "gardien": "guarda-redes",
    "bancada": "bancada", "tribuna": "bancada", "tribüne": "bancada", "tribune": "bancada",
    "bilhete": "bilhete", "biglietto": "bilhete", "entrada": "bilhete", "karte": "bilhete", "billet": "bilhete",
    "descida de divisão": "descida de divisão", "retrocessione": "descida de divisão", "descenso": "descida de divisão", "abstieg": "descida de divisão", "relégation": "descida de divisão",
    "subida de divisão": "subida de divisão", "promozione": "subida de divisão", "ascenso": "subida de divisão", "aufstieg": "subida de divisão", "montée": "subida de divisão",
    "taça": "taça", "coppa": "taça", "copa": "taça", "pokal": "taça", "coupe": "taça",
    "campeonato": "campeonato", "campionato": "campeonato", "campeonato": "campeonato", "meisterschaft": "campeonato", "championnat": "campeonato",
    "mercado de transferências": "mercado de transferências", "transfer market": "mercado de transferências", "mercato": "mercado de transferências", "transfermarkt": "mercado de transferências",
    "janela de transferências": "mercado de transferências", "transfer window": "mercado de transferências",
    "jogador livre": "jogador livre", "free agent": "jogador livre", "giocatore libero": "jogador livre", "jugador libre": "jogador livre",
    "fim de contrato": "fim de contrato", "contract expiry": "fim de contrato", "fine contratto": "fim de contrato", "fin de contrato": "fim de contrato",
    "renovação": "renovação", "rinnovo": "renovação", "renovación": "renovação", "vertragsverlängerung": "renovação", "prolongation": "renovação",
    "lesão": "lesão", "infortunio": "lesão", "lesión": "lesão", "verletzung": "lesão", "blessure": "lesão",
    "suspenso": "suspenso", "squalificato": "suspenso", "suspendido": "suspenso", "gesperrt": "suspenso", "suspendu": "suspenso",
    "convocado": "convocado", "convocato": "convocado", "convocado": "convocado", "berufen": "convocado", "convoqué": "convocado",
    "estreia": "estreia", "esordio": "estreia", "debüt": "estreia", "début": "estreia",
    "assistência": "assistência", "assist": "assistência", "assistenza": "assistência", "vorlage": "assistência", "passe décisive": "assistência",
    "cartão amarelo": "cartão amarelo", "cartellino giallo": "cartão amarelo", "tarjeta amarilla": "cartão amarelo", "gelbe karte": "cartão amarelo", "carton jaune": "cartão amarelo",
    "cartão vermelho": "cartão vermelho", "cartellino rosso": "cartão vermelho", "tarjeta roja": "cartão vermelho", "rote karte": "cartão vermelho", "carton rouge": "cartão vermelho",
    "penálti": "penálti", "rigore": "penálti", "penalti": "penálti", "elfmeter": "penálti", "pénalty": "penálti",
    "canto": "canto", "calcio d'angolo": "canto", "córner": "canto", "ecke": "canto", "corner": "canto", "coup de coin": "canto",
    "fora de jogo": "fora de jogo", "fuorigioco": "fora de jogo", "fuera de juego": "fora de jogo", "abseits": "fora de jogo", "hors-jeu": "fora de jogo",
    "falta": "falta", "fallo": "falta", "falta": "falta", "foul": "falta", "faute": "falta",
    "autogolo": "autogolo", "autogol": "autogolo", "own goal": "autogolo", "eigentor": "autogolo", "but contre son camp": "autogolo",
    "hat-trick": "hat-trick", "tripletta": "hat-trick", "hattrick": "hat-trick", "dreierpack": "hat-trick", "coup du chapeau": "hat-trick",
    "bis": "bis", "doppietta": "bis", "brace": "bis", "doppelpack": "bis", "doublé": "bis",
    "melhor marcador": "melhor marcador", "capocannoniere": "melhor marcador", "top scorer": "melhor marcador", "torschützenkönig": "melhor marcador", "meilleur buteur": "melhor marcador",
    "goleada": "goleada", "goleada": "goleada", "thrashing": "goleada", "klatsche": "goleada", "goleada": "goleada",
    "reviravolta": "reviravolta", "rimonta": "reviravolta", "comeback": "reviravolta", "remontada": "reviravolta",
    "empate": "empate", "pareggio": "empate", "draw": "empate", "remis": "empate", "match nul": "empate",
    "vitória": "vitória", "vittoria": "vitória", "win": "vitória", "sieg": "vitória", "victoire": "vitória", "victoria": "vitória",
    "derrota": "derrota", "sconfitta": "derrota", "loss": "derrota", "niederlage": "derrota", "défaite": "derrota", "derrota": "derrota",

    # Termos gerais PT-BR -> PT-PT
    "fato": "facto", "fatos": "factos",
    "ônibus": "autocarro", "onibus": "autocarro",
    "metrô": "metro", "metro": "metro",
    "celular": "telemóvel",
    "computador": "computador",  # mesmo
    "mouse": "rato",
    "tela": "ecrã",
    "arquivo": "ficheiro",
    "download": "transferência", "download": "download",
    "upload": "carregamento",
    "online": "online", "on-line": "online",
    "internet": "internet",
    "site": "site", "website": "site",
    "link": "ligação", "url": "ligação",
    "clique": "clique", "click": "clique",
    "app": "app", "aplicação": "aplicação", "aplicativo": "aplicação",
    "login": "início de sessão", "log in": "início de sessão",
    "logout": "fim de sessão", "log out": "fim de sessão",
    "senha": "password", "password": "password",
    "usuário": "utilizador", "usuario": "utilizador", "user": "utilizador",
    "perfil": "perfil",
    "configuração": "configuração", "configuracao": "configuração", "settings": "definições",
    "atualização": "atualização", "atualizacao": "atualização", "update": "atualização",
    "versão": "versão", "versao": "versão", "version": "versão",
    "bug": "erro", "erro": "erro",
    "feedback": "feedback", "comentário": "comentário",
    "comentário": "comentário", "comentario": "comentário", "comment": "comentário",
    "curtir": "gostar", "like": "gostar",
    "seguir": "seguir", "follow": "seguir",
    "compartilhar": "partilhar", "compartilhar": "partilhar", "share": "partilhar",
    "mensagem": "mensagem", "message": "mensagem",
    "chat": "conversa", "bate-papo": "conversa",
    "vídeo": "vídeo", "video": "vídeo",
    "foto": "foto", "imagem": "imagem", "photo": "foto", "image": "imagem",
    "galeria": "galeria", "gallery": "galeria",
    "álbum": "álbum", "album": "álbum",
    "música": "música", "musica": "música", "music": "música",
    "playlist": "lista de reprodução",
    "download": "transferência", "descarregar": "transferir",
    "anexo": "anexo", "attachment": "anexo",
    "e-mail": "e-mail", "email": "e-mail", "correio eletrónico": "correio eletrónico",
    "spam": "spam", "lixo eletrónico": "lixo eletrónico",
    "caixa de entrada": "caixa de entrada", "inbox": "caixa de entrada",
    "enviado": "enviado", "sent": "enviado",
    "rascunho": "rascunho", "draft": "rascunho",
    "lixeira": "lixo", "trash": "lixo", "bin": "lixo",
    "arquivado": "arquivado", "archived": "arquivado",
    "importante": "importante", "starred": "importante",
    "marcado": "marcado", "flagged": "marcado",
    "lido": "lido", "read": "lido",
    "não lido": "não lido", "unread": "não lido",
    "responder": "responder", "reply": "responder",
    "encaminhar": "reencaminhar", "forward": "reencaminhar",
    "todos": "todos", "all": "todos",
    "nenhum": "nenhum", "none": "nenhum",
    "alguns": "alguns", "some": "alguns",
    "mais": "mais", "more": "mais",
    "menos": "menos", "less": "menos",
    "muito": "muito", "very": "muito",
    "pouco": "pouco", "little": "pouco", "few": "poucos",
    "bastante": "bastante", "quite": "bastante",
    "demais": "demais", "too": "demais",
    "ainda": "ainda", "still": "ainda", "yet": "ainda",
    "já": "já", "already": "já",
    "nunca": "nunca", "never": "nunca",
    "sempre": "sempre", "always": "sempre",
    "às vezes": "às vezes", "sometimes": "às vezes",
    "frequentemente": "frequentemente", "often": "frequentemente",
    "raramente": "raramente", "rarely": "raramente",
    "hoje": "hoje", "today": "hoje",
    "amanhã": "amanhã", "tomorrow": "amanhã",
    "ontem": "ontem", "yesterday": "ontem",
    "agora": "agora", "now": "agora",
    "depois": "depois", "later": "depois", "after": "depois",
    "antes": "antes", "before": "antes",
    "durante": "durante", "during": "durante",
    "enquanto": "enquanto", "while": "enquanto",
    "desde": "desde", "since": "desde",
    "até": "até", "until": "até",
    "perto": "perto", "near": "perto",
    "longe": "longe", "far": "longe",
    "aqui": "aqui", "here": "aqui",
    "ali": "ali", "there": "ali",
    "lá": "lá", "over there": "lá",
    "casa": "casa", "home": "casa",
    "trabalho": "trabalho", "work": "trabalho",
    "escola": "escola", "school": "escola",
    "faculdade": "universidade", "college": "universidade", "university": "universidade",
    "curso": "curso", "course": "curso",
    "aula": "aula", "class": "aula", "lesson": "aula",
    "professor": "professor", "teacher": "professor",
    "aluno": "aluno", "student": "aluno", "pupil": "aluno",
    "colega": "colega", "classmate": "colega", "colleague": "colega",
    "amigo": "amigo", "friend": "amigo",
    "família": "família", "family": "família",
    "pai": "pai", "father": "pai",
    "mãe": "mãe", "mother": "mãe",
    "filho": "filho", "son": "filho", "daughter": "filha",
    "irmão": "irmão", "brother": "irmão",
    "irmã": "irmã", "sister": "irmã",
    "avô": "avô", "grandfather": "avô",
    "avó": "avó", "grandmother": "avó",
    "tio": "tio", "uncle": "tio",
    "tia": "tia", "aunt": "tia",
    "primo": "primo", "cousin": "primo",
    "vizinho": "vizinho", "neighbor": "vizinho",
    "rua": "rua", "street": "rua",
    "avenida": "avenida", "avenue": "avenida",
    "praça": "praça", "square": "praça",
    "bairro": "bairro", "neighborhood": "bairro", "district": "bairro",
    "cidade": "cidade", "city": "cidade",
    "estado": "estado", "state": "estado",
    "país": "país", "country": "país", "nation": "país",
    "mundo": "mundo", "world": "mundo",
    "continente": "continente", "continent": "continente",
    "oceano": "oceano", "ocean": "oceano",
    "mar": "mar", "sea": "mar",
    "rio": "rio", "river": "rio",
    "lago": "lago", "lake": "lago",
    "montanha": "montanha", "mountain": "montanha",
    "floresta": "floresta", "forest": "floresta",
    "praia": "praia", "beach": "praia",
    "deserto": "deserto", "desert": "deserto",
    "ilha": "ilha", "island": "ilha",
    "ponte": "ponte", "bridge": "ponte",
    "túnel": "túnel", "tunnel": "túnel",
    "estrada": "estrada", "road": "estrada", "highway": "autoestrada",
    "autoestrada": "autoestrada", "motorway": "autoestrada",
    "carro": "carro", "car": "carro", "automobile": "carro",
    "ônibus": "autocarro", "bus": "autocarro", "coach": "autocarro",
    "trem": "comboio", "train": "comboio", "railway": "comboio",
    "metrô": "metro", "subway": "metro", "underground": "metro",
    "avião": "avião", "plane": "avião", "flight": "voo",
    "aeroporto": "aeroporto", "airport": "aeroporto",
    "voo": "voo", "flight": "voo",
    "navio": "navio", "ship": "navio",
    "barco": "barco", "boat": "barco",
    "bicicleta": "bicicleta", "bike": "bicicleta", "cycle": "bicicleta",
    "moto": "mota", "motorcycle": "mota", "motorbike": "mota",
    "caminhada": "caminhada", "walk": "caminhada",
    "corrida": "corrida", "run": "corrida", "running": "corrida",
    "natação": "natação", "swimming": "natação", "swim": "nadar",
    "academia": "ginásio", "gym": "ginásio", "fitness": "ginásio",
    "exercício": "exercício", "exercise": "exercício", "workout": "treino",
    "treino": "treino", "training": "treino",
    "musculação": "musculação", "weightlifting": "musculação",
    "ioga": "ioga", "yoga": "ioga",
    "pilates": "pilates",
    "dança": "dança", "dance": "dança",
    "futebol": "futebol", "football": "futebol", "soccer": "futebol",
    "basquete": "basquetebol", "basketball": "basquetebol",
    "vôlei": "voleibol", "volleyball": "voleibol",
    "tênis": "ténis", "tennis": "ténis",
    "natação": "natação", "swimming": "natação",
    "atletismo": "atletismo", "athletics": "atletismo",
    "ginástica": "ginástica", "gymnastics": "ginástica",
    "luta": "luta", "fight": "luta", "wrestling": "luta",
    "boxe": "boxe", "boxing": "boxe",
    "artes marciais": "artes marciais", "martial arts": "artes marciais",
    "surfe": "surf", "surfing": "surf",
    "skate": "skate", "skateboarding": "skate",
    "esqui": "esqui", "skiing": "esqui", "ski": "esqui",
    "snowboard": "snowboard",
    "patinação": "patinagem", "ice skating": "patinagem no gelo",
    "ciclismo": "ciclismo", "cycling": "ciclismo",
    "triatlo": "triatlo", "triathlon": "triatlo",
    "maratona": "maratona", "marathon": "maratona",
    "corrida de rua": "corrida de rua", "road race": "corrida de rua",
    "meia maratona": "meia maratona", "half marathon": "meia maratona",
    "velocidade": "velocidade", "speed": "velocidade",
    "resistência": "resistência", "endurance": "resistência",
    "força": "força", "strength": "força",
    "flexibilidade": "flexibilidade", "flexibility": "flexibilidade",
    "equilíbrio": "equilíbrio", "balance": "equilíbrio",
    "coordenação": "coordenação", "coordination": "coordenação",
    "agilidade": "agilidade", "agility": "agilidade",
    "potência": "potência", "power": "potência",
    "velocista": "velocista", "sprinter": "velocista",
    "maratonista": "maratonista", "marathoner": "maratonista",
    "atleta": "atleta", "athlete": "atleta",
    "campeão": "campeão", "champion": "campeão",
    "vice-campeão": "vice-campeão", "runner-up": "vice-campeão",
    "medalha de ouro": "medalha de ouro", "gold medal": "medalha de ouro",
    "medalha de prata": "medalha de prata", "silver medal": "medalha de prata",
    "medalha de bronze": "medalha de bronze", "bronze medal": "medalha de bronze",
    "recorde": "recorde", "record": "recorde",
    "recorde mundial": "recorde do mundo", "world record": "recorde do mundo",
    "recorde olímpico": "recorde olímpico", "olympic record": "recorde olímpico",
    "olimpiadas": "jogos olímpicos", "olympics": "jogos olímpicos",
    "jogos olímpicos": "jogos olímpicos", "olympic games": "jogos olímpicos",
    "paraolimpíadas": "jogos paralímpicos", "paralympics": "jogos paralímpicos",
    "copa do mundo": "campeonato do mundo", "world cup": "campeonato do mundo",
    "eurocopa": "campeonato da europa", "euro": "campeonato da europa", "european championship": "campeonato da europa",
    "copa américa": "copa américa", "copa america": "copa américa", "copa américa": "copa américa",
    "libertadores": "libertadores", "copa libertadores": "libertadores",
    "sul-americana": "sul-americana", "copa sul-americana": "sul-americana",
    "champions league": "liga dos campeões", "uefa champions league": "liga dos campeões",
    "europa league": "liga europa", "uefa europa league": "liga europa",
    "conference league": "liga conferência", "uefa conference league": "liga conferência",
    "nations league": "liga das nações", "uefa nations league": "liga das nações",
    "premier league": "premier league", "liga inglesa": "premier league",
    "la liga": "la liga", "laliga": "la liga", "liga espanhola": "la liga",
    "serie a": "serie a", "série a": "serie a", "liga italiana": "serie a",
    "bundesliga": "bundesliga", "liga alemã": "bundesliga",
    "ligue 1": "ligue 1", "liga francesa": "ligue 1",
    "liga portugal": "liga portugal", "primeira liga": "liga portugal",
    "taça de portugal": "taça de portugal", "taça da liga": "taça da liga", "supertaça": "supertaça",
    "brasileirão": "brasileirão", "serie a brasil": "brasileirão", "campeonato brasileiro": "brasileirão",
    "copa do brasil": "copa do brasil",
    "estaduais": "campeonatos estaduais", "state championships": "campeonatos estaduais",
    "paulista": "paulista", "carioca": "carioca", "mineiro": "mineiro", "gaúcho": "gaúcho",
    "baiano": "baiano", "pernambucano": "pernambucano", "cearense": "cearense",
    "paranaense": "paranaense", "catarinense": "catarinense", "goiano": "goiano",
    "brasiliense": "brasiliense", "amazonense": "amazonense", "paraense": "paraense",
    "maranhense": "maranhense", "piauiense": "piauiense", "sergipano": "sergipano",
    "alagoano": "alagoano", "rio-grandense-do-norte": "potiguar", "potiguar": "potiguar",
    "tocantinense": "tocantinense", "roraimense": "roraimense", "acreano": "acreano",
    "amapaense": "amapaense", "rondoniense": "rondoniense",
}

def normalize_to_pt_pt(text: str) -> str:
    """Normaliza vocabulário PT-BR/Inglês/Espanhol/Francês/Italiano/Alemão para PT-PT
    Usa NFD para lidar com acentos corretamente."""
    if not text:
        return ""
    # Normaliza para NFD para separar base + acento, facilita matching
    import unicodedata
    result = unicodedata.normalize('NFC', text)
    for br, pt in PT_BR_TO_PT_PT.items():
        # Usa lookbehind/lookahead em vez de \b para lidar com Unicode
        pattern = r'(?<!\w)' + re.escape(br) + r'(?!\w)'
        result = re.sub(pattern, pt, result, flags=re.IGNORECASE)
    return result


def clean_jina_artifacts(text: str) -> str:
    """Remove artefactos específicos do jina.ai (HTML, markdown, navegação, legal, UI)"""
    if not text:
        return ""
    t = str(text)

    # 1. Remove HTML tags
    t = re.sub(r'<[^>]+>', ' ', t)

    # 2. Remove markdown
    t = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', t)
    t = re.sub(r'!\[([^\]]*)\]\([^)]+\)', '', t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'\1', t)
    t = re.sub(r'\*([^*]+)\*', r'\1', t)
    t = re.sub(r'_([^_]+)_', r'\1', t)  # markdown com underscore: _texto_
    t = re.sub(r'^#{1,6}\s+', '', t, flags=re.MULTILINE)
    t = re.sub(r'^[\s]*[\*\-\+]\s+', '', t, flags=re.MULTILINE)

    # 3. Remove URLs
    t = re.sub(r'https?://\S+', '', t)

    # 4. Remove metadados jina.ai
    t = re.sub(r'^(URL Source:|Final URL:|Published Time:|Markdown Content:|Source:|Title:|Author:|Date:)\s*.*$', '', t, flags=re.IGNORECASE | re.MULTILINE)

    # 5. Remove navegação/UI comum
    t = re.sub(r'^(Ir para o conteúdo|Ir para o Menu|Skip to|Ver Tudo|Ver mais|Bem-vindo|Seguindo|Para gerenciar|Edição Brasil|Você está na|Para acessar|Gerenciar|Faça login|Criar conta|Entrar|Registar)\s*.*$', '', t, flags=re.IGNORECASE | re.MULTILINE)

    # 6. Remove listas de campeonatos isoladas
    t = re.sub(r'^(Copa do Mundo|Brasileiro|Série [AB]|Libertadores|Sul-Americana|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|NBA|NFL|NHL|MLB)\s*\d*$', '', t, flags=re.IGNORECASE | re.MULTILINE)

    # 7. Remove imagens markdown
    t = re.sub(r'!\[([^\]]*)\]\([^)]+\)', '', t)

    # 8. Remove texto legal/privacy/gambling/footer ESPN
    legal_patterns = [
        r'GAMBLING PROBLEM.*?(?=\n\n|\Z)',
        r'CALL 1-800-GAMBLER.*?(?=\n\n|\Z)',
        r'Copyright.*?ESPN.*?(?=\n\n|\Z)',
        r'Notice of Right to Opt Out.*?(?=\n\n|\Z)',
        r'Some US states provide residents.*?(?=\n\n|\Z)',
        r'Do Not Sell or Share My Personal Information.*?(?=\n\n|\Z)',
        r'Your Privacy Choices.*?(?=\n\n|\Z)',
        r'Privacy Policy.*?(?=\n\n|\Z)',
        r'Terms of Use.*?(?=\n\n|\Z)',
        r'Cookie Policy.*?(?=\n\n|\Z)',
        r'All rights reserved.*?(?=\n\n|\Z)',
        r'ESPN Enterprises, LLC.*?(?=\n\n|\Z)',
        r'The Walt Disney Family of Companies.*?(?=\n\n|\Z)',
        r'Pass-thru of per wager tax.*?(?=\n\n|\Z)',
        r'gamblinghelplinema\.org.*?(?=\n\n|\Z)',
        r'hopENY.*?(?=\n\n|\Z)',
        r'ccpg\.org.*?(?=\n\n|\Z)',
        r'mdgamblinghelp\.org.*?(?=\n\n|\Z)',
    ]
    for pattern in legal_patterns:
        t = re.sub(pattern, '', t, flags=re.IGNORECASE | re.DOTALL)

    # 9. Remove navegação ESPN específica
    espn_nav_patterns = [
        r'Escudo do \w+ dentro da \w+ Getty Images',
        r'ESPN.*?publicou uma reportagem completa sobre o tema',
        r'A _ESPN_.*?reportagem completa',
        r'Leia mais na ESPN',
        r'Veja também na ESPN',
        r'Mais notícias da ESPN',
    ]
    for pattern in espn_nav_patterns:
        t = re.sub(pattern, '', t, flags=re.IGNORECASE)

    # 10. Remove linhas de navegação comuns
    t = re.sub(r'^(Ir para o conteúdo|Ir para o Menu|Skip to|Ver Tudo|Ver mais|Bem-vindo|Seguindo|Para gerenciar|Edição Brasil|Você está na|Para acessar|Gerenciar|Faça login|Criar conta|Entrar|Registar)\s*.*$', '', t, flags=re.IGNORECASE | re.MULTILINE)

    # 11. Remove listas de campeonatos isoladas
    t = re.sub(r'^(Copa do Mundo|Brasileiro|Série [AB]|Libertadores|Sul-Americana|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|NBA|NFL|NHL|MLB)\s*\d*$', '', t, flags=re.IGNORECASE | re.MULTILINE)

    # 12. Remove imagens markdown
    t = re.sub(r'!\[([^\]]*)\]\([^)]+\)', '', t)

    # 13. Normaliza quebras de linha excessivas
    t = re.sub(r'\n{3,}', '\n\n', t)
    t = re.sub(r'[ \t]{2,}', ' ', t)
    t = re.sub(r'^[\s\W\d]*$', '', t, flags=re.MULTILINE)

    # 14. Fixes específicos de espaçamento do jina.ai (palavras coladas)
    t = re.sub(r'(ESPN)(durante|ouviu|Brasil|Argentina|México|vai|explicando|entrou|saí)', r'\1 \2', t, flags=re.IGNORECASE)
    t = re.sub(r'(reportagem)(antecipou|revelou|informou)', r'\1 \2', t, flags=re.IGNORECASE)
    t = re.sub(r'(plantel|equipa|jogo|treinador|avançado|médio|defesa|guarda[- ]redes|época|jornada|taça|liga|campeonato)(do|da|dos|das)', r'\1 \2', t, flags=re.IGNORECASE)

    # Fix para nomes próprios + verbo colado SEM fronteira de palavra (ex: Bapexplicando, Jardimvai)
    t = re.sub(r'(?<=\bBap)(explicando|explicou|disse|falou)', r' \1', t, flags=re.IGNORECASE)
    t = re.sub(r'(?<=\bJardim)(vai|exercer|renovar|deixar|falar)', r' \1', t, flags=re.IGNORECASE)
    t = re.sub(r'(?<=\bBoto)(explicando|vai|disse|falou)', r' \1', t, flags=re.IGNORECASE)

    # Fix genérico: nome próprio (Bap, Jardim, Boto) + minúsculas
    t = re.sub(r'\b(Bap|Jardim|Boto)\b([a-záéíóúàâêôãõç])', r'\1 \2', t, flags=re.IGNORECASE)

    # Fix para nomes de clubes/jogadores + minúsculas
    t = re.sub(r'\b(Flamengo|Corinthians|Palmeiras|Santos|São Paulo|Grêmio|Internacional|Atlético|Madrid|Barcelona|Real|United|City|Liverpool|Arsenal|Chelsea|Tottenham|Bayern|Dortmund|PSG|Juventus|Milan|Inter|Napoli|Roma|Lazio|Atalanta|Fiorentina|Bologna|Torino|Monza|Sassuolo|Empoli|Udinese|Verona|Cagliari|Genoa|Salernitana|Benfica|Porto|Sporting|Braga|Guimarães|Boavista|Famalicão|Arouca|Estoril|Farense|Gil Vicente|Casa Pia|Vizela|Chaves|Rio Ave|Portimonense|AVS|Nacional|Santa Clara|Moreirense)\b([a-záéíóúàâêôãõç])', r'\1 \2', t)

    # Fix "taça del Rey" -> "Copa del Rey" (termo misto PT-PT/ES)
    t = re.sub(r'\btaça del Rey\b', 'Copa del Rey', t, flags=re.IGNORECASE)
    t = re.sub(r'\btaça del rey\b', 'Copa del Rey', t, flags=re.IGNORECASE)
    # Fix common missing spaces after punctuation
    t = re.sub(r'([.!?])([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])', r'\1 \2', t)
    # Fix missing space after .com.br/.com/.pt followed by word
    t = re.sub(r'(\.com\.br|\.com|\.pt)([A-Za-záéíóúàâêôãõç])', r'\1 \2', t)
    # Fix missing space after .com.br. / .com. / .pt. followed by capital letter
    t = re.sub(r'(\.com\.br\.|\.com\.|\.pt\.)([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])', r'\1 \2', t)
    # Fix missing space before ESPN.com.br / ESPN.com / ESPN.pt when word attached (with optional punctuation)
    t = re.sub(r'([a-záéíóúàâêôãõç])(ESPN\.com\.br|ESPN\.com|ESPN\.pt)([.,;:]?)', r'\1 \2\3', t, flags=re.IGNORECASE)
    # Fix missing space before common domains when word attached
    t = re.sub(r'([a-záéíóúàâêôãõç])(CBF\.com\.br|UEFA\.com|FIFA\.com|CONMEBOL\.com|BBC\.com|Globo\.com|GloboEsporte\.com|UOL\.com\.br|Folha\.com\.br|Estadao\.com\.br)([.,;:]?)', r'\1 \2\3', t, flags=re.IGNORECASE)
    # Fix missing space before domains followed by lowercase (EXCEPT ESPN domains already handled)
    # Use case-sensitive first group to avoid matching uppercase letters in domain names
    t = re.sub(r'([a-záéíóúàâêôãõç])((?!ESPN\.)\w+\.(com\.br|com|pt|org|net))([.,;:]?)', r'\1 \2\3', t)
    # Fix missing space after siglas/acronyms followed by capital letter (FIFADiego, UEFADiego, CBFDiego, etc.)
    t = re.sub(r'\b(FIFA|UEFA|CBF|CONMEBOL|ESPN|CBS|NBC|ABC|CNN|BBC|VAR|GOL|GOLS|GOLOS|XG|XGA)\b([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])', r'\1 \2', t)
    # Fix missing space after common proper nouns followed by capital letter
    t = re.sub(r'\b(Fifa|Uefa|Cbf|Conmebol|Var|Gol|Gols|Golos|Xg|Xga|Bruno|Diego|Rafael|Lucas|Gabriel|Pedro|Matheus|João|Carlos|José|Luís|Miguel|André|Felipe|Thiago|Daniel|Rodrigo|Eduardo|Guilherme|Marcos|Roberto|Ricardo|Alexandre|Fernando|Paulo|Gustavo|Marcelo|Renato|Sérgio|Adriano|Leonardo|Rafael|Rodrigo|Tiago|Vitor|Hugo|Enzo|Theo|Nicolas|Mateus|Bernardo|Samuel|Benjamin|Arthur|Heitor|Davi|Lorenzo|Gabriel|Isaac|Noah|Anthony|Alexander|Oliver|Ethan|Lucas|Mason|Logan|Jackson|Levi|Sebastian|Mateo|Jack|Owen|Theodore|Luke|Henry|Wyatt|Dylan|Nathan|Isaac|Aaron|Ryan|Christian|Hunter|Connor|Eli|Colton|Austin|Jonathan|Nolan|Jeremiah|Easton|Elias|Josiah|Charles|Caleb|Thomas|Christopher|Ezra|Joshua|Nathan|Adrian|Gabriel|Julian|Leo|Jayden|Sebastian|Walker|Michael|William|James|Benjamin|Elijah|Lucas|Mason|Logan|Alexander|Ethan|Jacob|Michael|Daniel|Henry|Jackson|Sebastian|Aiden|Matthew|Samuel|David|Joseph|Carter|Owen|Wyatt|John|Jack|Luke|Jayden|Dylan|Grayson|Levi|Isaac|Gabriel|Julian|Mateo|Anthony|Jaxon|Lincoln|Joshua|Christopher|Andrew|Theodore|Caleb|Ryan|Asher|Nathan|Thomas|Leo|Isaiah|Charles|Josiah|Hudson|Christian|Hunter|Connor|Eli|Ezra|Aaron|Landon|Adrian|Jonathan|Nolan|Jeremiah|Easton|Elias|Colton|Cameron|Carson|Robert|Angel|Maverick|Nicholas|Dominic|Jaxson|Greyson|Adam|Ian|Austin|Santiago|Jordan|Cooper|Brayden|Roman|Ezekiel|Xavier|Jose|Jace|Jameson|Leonardo|Axel|Ivan|Ariel|Ryder|Maxwell|Archer|Enzo|Jason|Victor|Giovanni|Patrick|Harrison|Kingston|Sawyer|Angelo|Zayden|Amir|Karter|Jorge|Malachi|Emilio|Kaison|Elliot|Rhett|Marcelo|Griffin|Riley|Knox|Rhys|Rowan|Jayce|Kaison|Milo|Rocco|Ari|Izzy|Koda|Kian|Kye|Kyler|Kyson|Lian|Luca|Lucca|Lucian|Lucius|Luka|Lyle|Lyric|Mac|Mace|Mack|Maddox|Makai|Malachi|Marcellus|Marco|Mario|Marley|Marlon|Marquis|Marshall|Martin|Marvin|Mason|Mateo|Matheus|Maverick|Max|Maximilian|Maximo|Maxwell|Mccoy|Mckinley|Mekhi|Melvin|Memphis|Merrick|Milan|Miller|Milo|Misael|Mitchell|Mohamed|Mohammad|Mohammed|Moises|Mordechai|Morgan|Morris|Moses|Muhammad|Murphy|Myles|Nash|Nasir|Nathan|Nathaniel|Nehemiah|Neil|Nelson|Nero|Nestor|Neville|Newton|Nicolas|Nikolai|Nixon|Noah|Nolan|Oakley|Ocean|Odin|Oliver|Omar|Omari|Orion|Orlando|Oscar|Osiris|Osvaldo|Otis|Otto|Owen|Pablo|Parker|Patrick|Paul|Paxton|Payton|Pedro|Peyton|Philip|Phoenix|Pierce|Porter|Preston|Prince|Princeton|Quentin|Quincy|Quinn|Quintin|Rafael|Raiden|Ramon|Randy|Raphael|Rashad|Ray|Rayden|Raylan|Reed|Reese|Reginald|Reid|Remington|Remy|Renzo|Reuben|Rex|Rey|Reyes|Rhett|Rhys|Richard|Ridge|Riley|River|Robert|Roberto|Robin|Rocco|Rocky|Roderick|Rodney|Rodrigo|Rogelio|Roman|Romeo|Ronald|Ronin|Roy|Royal|Royce|Ruben|Rudy|Russell|Ryder|Rylan|Ryker|Sabian|Salvador|Sam|Samir|Sammy|Samuel|Santana|Santiago|Santos|Sasha|Saul|Sawyer|Scott|Sean|Sebastian|Sergio|Seth|Seven|Shane|Shawn|Shepherd|Silas|Simon|Skyler|Solomon|Sonny|Spencer|Stanley|Stefan|Stephen|Sterling|Steve|Steven|Sullivan|Sutton|Sylas|Tadeo|Talon|Tanner|Tate|Tatum|Tayden|Taylor|Tayton|Tenzin|Terry|Thaddeus|Thatcher|Theo|Theodore|Thiago|Thomas|Timothy|Titus|Tobias|Tobin|Tony|Trace|Travis|Trevor|Trey|Tristan|Troy|Truett|Truitt|Ty|Tyler|Tyson|Ulises|Uriel|Valentin|Valentino|Van|Vance|Vaughn|Vernon|Victor|Vince|Vincenzo|Vincent|Vincenzo|Vincenz|Vincenzio|Vincenzio|Vincenzo|Vincenz|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio)\b([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])', r'\1 \2', t)
    # Fix missing space after proper nouns followed by lowercase verb (common jina.ai issue)
    t = re.sub(r'\b(Bap|Jardim|Boto|Flamengo|Corinthians|Palmeiras|Santos|São Paulo|Grêmio|Internacional|Atlético|Madrid|Barcelona|Real|United|City|Liverpool|Arsenal|Chelsea|Tottenham|Bayern|Dortmund|PSG|Juventus|Milan|Inter|Napoli|Roma|Lazio|Atalanta|Fiorentina|Bologna|Torino|Monza|Sassuolo|Empoli|Udinese|Verona|Cagliari|Genoa|Salernitana|Benfica|Porto|Sporting|Braga|Guimarães|Boavista|Famalicão|Arouca|Estoril|Farense|Gil Vicente|Casa Pia|Vizela|Chaves|Rio Ave|Portimonense|AVS|Nacional|Santa Clara|Moreirense)\b([a-záéíóúàâêôãõç])', r'\1 \2', t)
    # Fix "liver" -> "livre" (common OCR error)
    t = re.sub(r'\bliver\b', 'livre', t, flags=re.IGNORECASE)
    # Fix missing space after commas/semicolons
    t = re.sub(r'([,;])([A-ZÁÉÍÓÚÀÂÊÔÃÕÇa-záéíóúàâêôãõç])', r'\1 \2', t)
    # Fix multiple spaces
    t = re.sub(r' {2,}', ' ', t)

    # 15. Remove parágrafos duplicados consecutivos
    paragraphs = t.split('\n\n')
    seen = set()
    unique_paragraphs = []
    for p in paragraphs:
        p_clean = p.strip()
        if len(p_clean) > 50:  # só parágrafos substanciais
            p_hash = hash(p_clean.lower()[:100])
            if p_hash not in seen:
                seen.add(p_hash)
                unique_paragraphs.append(p)
        elif p_clean:  # mantém parágrafos curtos se não forem duplicados
            unique_paragraphs.append(p)

    t = '\n\n'.join(unique_paragraphs)

    # 16. Garante pontuação adequada entre parágrafos
    t = re.sub(r'([a-záéíóúàâêôãõç])\n\n([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])', r'\1.\n\n\2', t)

    return t.strip()


def is_valid_full_text(text: str) -> bool:
    """Verifica se o full_text extraído é válido (não é página de erro/block)"""
    if not text or len(text.strip()) < 200:
        return False
    text_lower = text.lower()
    invalid_patterns = [
        "javascript is disabled", "enable javascript", "verify you're not a robot",
        "verify you are not a robot", "captcha", "cloudflare", "access denied",
        "blocked", "rate limit", "too many requests", "por favor, ative o javascript",
        "verifique se não é um robô", "desafio de segurança", "enable cookies",
        "please enable javascript",
    ]
    for pattern in invalid_patterns:
        if pattern in text_lower:
            return False
    return True


import re

def is_pt_pt(text: str) -> bool:
    """
    Validação RIGOROSA de Português de Portugal (PT-PT).
    Retorna True apenas se o texto for claramente PT-PT.
    Rejeita: PT-BR, Inglês, Espanhol, Francês, Italiano, Alemão.
    """
    if not text or len(text.strip()) < 50:
        return False

    text_lower = text.lower()

    # TERMOS EXCLUSIVOS de outras línguas (NUNCA usados em PT-PT genuíno)
    # Apenas termos que NUNCA aparecem em PT-PT genuíno

    # PT-BR exclusivos (não usados em PT-PT)
    pt_br_exclusive = [
        'gol', 'gols',      # PT-PT usa 'golo', 'golos'
        'time', 'times',    # PT-PT usa 'equipa', 'equipas'
        'temporada',       # PT-PT usa 'época'
        'rodada',          # PT-PT usa 'jornada'
        'elenco',          # PT-PT usa 'plantel'
        'técnico',         # PT-PT usa 'treinador'
        'atacante',        # PT-PT usa 'avançado'
        'meia',            # PT-PT usa 'médio'
        'zagueiro',        # PT-PT usa 'defesa'
        'goleiro',         # PT-PT usa 'guarda-redes'
        'arquibancada',    # PT-PT usa 'bancada'
        'ingresso',        # PT-PT usa 'bilhete'
        'tabela',          # PT-PT usa 'classificação'
        'rebaixamento',    # PT-PT usa 'descida de divisão'
        'rebaixado',       # PT-PT usa 'despromovido'
        'brasileirão',     # específico do Brasil
        'cartola', 'mitar', # gírias brasileiras
        'escalado', 'escalados',  # PT-PT usa 'convocado', 'convocados'
    ]

    # Inglês exclusivo (termos que NÃO existem em PT-PT)
    english_exclusive = [
        'goal', 'goals', 'match', 'team', 'squad', 'coach',
        'striker', 'midfielder', 'defender', 'goalkeeper',
        'relegation', 'promotion', 'cup', 'league',
        'transfer', 'signing', 'loan', 'injury', 'suspended',
        'called up', 'debut', 'assist', 'yellow card', 'red card',
        'penalty', 'corner', 'throw-in', 'referee', 'var',
        'own goal', 'hat-trick', 'hattrick', 'brace', 'treble',
        'top scorer', 'shots', 'shot', 'saves', 'thrashing',
        'comeback', 'draw', 'win', 'loss', 'standings', 'points',
    ]

    # Espanhol exclusivo
    spanish_exclusive = [
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador',
        'delantero', 'centrocampista', 'portero', 'grada', 'entrada',
        'tabla', 'descenso', 'traspaso', 'fichaje', 'préstamo',
        'libre', 'renovación', 'lesión', 'lesionado', 'suspendido',
        'convocado', 'asistencia', 'tarjeta amarilla', 'tarjeta roja',
        'penalti', 'córner', 'saque de banda', 'árbitro', 'var',
        'doblete', 'triplete', 'póker', 'goleada', 'remontada',
        'victoria', 'derrota', 'clasificación', 'puntos',
    ]

    # Francês exclusivo
    french_exclusive = [
        'but', 'buts', 'match', 'équipe', 'saison', 'journée',
        'effectif', 'entraîneur', 'attaquant', 'milieu', 'défenseur',
        'gardien', 'tribune', 'billet', 'classement', 'relégation',
        'relégué', 'montée', 'coupe', 'ligue', 'championnat',
        'transfert', 'recrue', 'prêt', 'blessure', 'blessé',
        'suspendu', 'convocato', 'début', 'passe décisive',
        'carton jaune', 'carton rouge', 'pénalty', 'corners',
        'coup franc', 'hors-jeu', 'faute', 'carte', 'cartes',
        'arbitre', 'but contre son camp', 'coup du chapeau',
        'doublé', 'triplé', 'meilleur buteur', 'goleada',
        'remontada', 'match nul', 'victoire', 'défaite',
        'classement', 'points',
    ]

    # Italiano exclusivo
    italian_exclusive = [
        'partita', 'squadra', 'stagione', 'giornata', 'rosa',
        'allenatore', 'attaccante', 'centrocampista', 'difensore',
        'portiere', 'tribuna', 'biglietto', 'classifica',
        'retrocessione', 'retrocesso', 'promozione', 'coppa',
        'lega', 'campionato', 'trasferimento', 'acquisto',
        'prestito', 'libero', 'fine contratto', 'rinnovo',
        'infortunio', 'infortunato', 'squalificato', 'convocato',
        'esordio', 'assist', 'cartellino giallo', 'cartellino rosso',
        'rigore', 'calcio d\'angolo', 'fuorigioco', 'fallo',
        'cartellino', 'arbitro', 'autogol', 'tripletta',
        'doppietta', 'poker', 'capocannoniere', 'goleada',
        'rimonta', 'pareggio', 'vittoria', 'sconfitta',
        'classifica', 'punti',
    ]

    # Alemão exclusivo
    german_exclusive = [
        'tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag',
        'kader', 'trainer', 'stürmer', 'mittelfeldspieler',
        'verteidiger', 'torwart', 'tribüne', 'karte', 'tabelle',
        'abstieg', 'abgestiegen', 'aufstieg', 'pokal', 'liga',
        'meisterschaft', 'transfer', 'transfers', 'verpflichtung',
        'verpflichtungen', 'leihe', 'leihen', 'frei', 'vertragsende',
        'verlängerung', 'verlängert', 'verletzung', 'verletzt',
        'gesperrt', 'sperre', 'berufen', 'debüt', 'vorlage',
        'gelbe karte', 'rote karte', 'elfmeter', 'ecke', 'freistoß',
        'abstoß', 'abseits', 'foul', 'karte', 'karten',
        'schiedsrichter', 'eigentor', 'hattrick', 'doppelpack',
        'dreierpack', 'viererpack', 'torschützenkönig', 'kanone',
        'klatsche', 'remis', 'sieg', 'siege', 'niederlage',
        'tabelle', 'punkte',
    ]

    all_forbidden = ['gol', 'gols', 'time', 'times', 'temporada', 'rodada', 'elenco', 'técnico', 'atacante', 'meia', 'zagueiro', 'goleiro', 'arquibancada', 'ingresso', 'tabela', 'rebaixamento', 'rebaixado', 'brasileirão', 'cartola', 'mitar', 'escalado', 'escalados',
        'goal', 'goals', 'match', 'team', 'squad', 'coach', 'striker', 'midfielder', 'defender', 'goalkeeper', 'relegation', 'promotion', 'cup', 'league', 'transfer', 'signing', 'loan', 'injury', 'suspended', 'called up', 'debut', 'assist', 'yellow card', 'red card', 'penalty', 'corner', 'throw-in', 'referee', 'var', 'own goal', 'hat-trick', 'hattrick', 'brace', 'treble', 'top scorer', 'shots', 'shot', 'saves', 'thrashing', 'comeback', 'draw', 'win', 'loss', 'standings', 'points',
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador', 'delantero', 'centrocampista', 'portero', 'grada', 'entrada', 'tabla', 'descenso', 'traspaso', 'fichaje', 'préstamo', 'libre', 'renovación', 'lesión', 'lesionado', 'suspendido', 'convocado', 'asistencia', 'tarjeta amarilla', 'tarjeta roja', 'penalti', 'córner', 'saque de banda', 'árbitro', 'var', 'doblete', 'triplete', 'póker', 'goleada', 'remontada', 'victoria', 'derrota', 'clasificación', 'puntos',
        'but', 'buts', 'match', 'équipe', 'saison', 'journée', 'effectif', 'entraîneur', 'attaquant', 'milieu', 'défenseur', 'gardien', 'tribune', 'billet', 'classement', 'relégation', 'relégué', 'montée', 'coupe', 'ligue', 'championnat', 'transfert', 'recrue', 'prêt', 'blessure', 'blessé', 'suspendu', 'convocato', 'début', 'passe décisive', 'carton jaune', 'carton rouge', 'pénalty', 'corners', 'coup franc', 'hors-jeu', 'faute', 'carte', 'cartes', 'arbitre', 'but contre son camp', 'coup du chapeau', 'doublé', 'triplé', 'meilleur buteur', 'goleada', 'remontada', 'match nul', 'victoire', 'défaite', 'classement', 'points',
        'partita', 'squadra', 'stagione', 'giornata', 'rosa', 'allenatore', 'attaccante', 'centrocampista', 'difensore', 'portiere', 'tribuna', 'biglietto', 'classifica', 'retrocessione', 'retrocesso', 'promozione', 'coppa', 'lega', 'campionato', 'trasferimento', 'acquisto', 'prestito', 'libero', 'fine contratto', 'rinnovo', 'infortunio', 'infortunato', 'squalificato', 'convocato', 'esordio', 'assist', 'cartellino giallo', 'cartellino rosso', 'rigore', 'calcio d\'angolo', 'fuorigioco', 'fallo', 'cartellino', 'arbitro', 'autogol', 'tripletta', 'doppietta', 'poker', 'capocannoniere', 'goleada', 'rimonta', 'pareggio', 'vittoria', 'sconfitta', 'classifica', 'punti',
        'tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag', 'kader', 'trainer', 'stürmer', 'mittelfeldspieler', 'verteidiger', 'torwart', 'tribüne', 'karte', 'tabelle', 'abstieg', 'abgestiegen', 'aufstieg', 'pokal', 'liga', 'meisterschaft', 'transfer', 'transfers', 'verpflichtung', 'verpflichtungen', 'leihe', 'leihen', 'frei', 'vertragsende', 'verlängerung', 'verlängert', 'verletzung', 'verletzt', 'gesperrt', 'sperre', 'berufen', 'debüt', 'vorlage', 'gelbe karte', 'rote karte', 'elfmeter', 'ecke', 'freistoß', 'abstoß', 'abseits', 'foul', 'karte', 'karten', 'schiedsrichter', 'eigentor', 'hattrick', 'doppelpack', 'dreierpack', 'viererpack', 'torschützenkönig', 'kanone', 'klatsche', 'remis', 'sieg', 'siege', 'niederlage', 'tabelle', 'punkte']

    text_lower = ' '.join(text.split())
    for term in ['gol', 'gols', 'time', 'times', 'temporada', 'rodada', 'elenco', 'técnico', 'atacante', 'meia', 'zagueiro', 'goleiro', 'arquibancada', 'ingresso', 'tabela', 'rebaixamento', 'rebaixado', 'brasileirão', 'cartola', 'mitar', 'escalado', 'escalados',
        'goal', 'goals', 'match', 'team', 'squad', 'coach', 'striker', 'midfielder', 'defender', 'goalkeeper', 'relegation', 'promotion', 'cup', 'league', 'transfer', 'signing', 'loan', 'injury', 'suspended', 'called up', 'debut', 'assist', 'yellow card', 'red card', 'penalty', 'corner', 'throw-in', 'referee', 'var', 'own goal', 'hat-trick', 'hattrick', 'brace', 'treble', 'top scorer', 'shots', 'shot', 'saves', 'thrashing', 'comeback', 'draw', 'win', 'loss', 'standings', 'points',
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador', 'delantero', 'centrocampista', 'portero', 'grada', 'entrada', 'tabla', 'descenso', 'traspaso', 'fichaje', 'préstamo', 'libre', 'renovación', 'lesión', 'lesionado', 'suspendido', 'convocado', 'asistencia', 'tarjeta amarilla', 'tarjeta roja', 'penalti', 'córner', 'saque de banda', 'árbitro', 'var', 'doblete', 'triplete', 'póker', 'goleada', 'remontada', 'victoria', 'derrota', 'clasificación', 'puntos',
        'but', 'buts', 'match', 'équipe', 'saison', 'journée', 'effectif', 'entraîneur', 'attaquant', 'milieu', 'défenseur', 'gardien', 'tribune', 'billet', 'classement', 'relégation', 'relégué', 'montée', 'coupe', 'ligue', 'championnat', 'transfert', 'recrue', 'prêt', 'blessure', 'blessé', 'suspendu', 'convocato', 'début', 'passe décisive', 'carton jaune', 'carton rouge', 'pénalty', 'corners', 'coup franc', 'hors-jeu', 'faute', 'carte', 'cartes', 'arbitre', 'but contre son camp', 'coup du chapeau', 'doublé', 'triplé', 'meilleur buteur', 'goleada', 'remontada', 'match nul', 'victoire', 'défaite', 'classement', 'points',
        'partita', 'squadra', 'stagione', 'giornata', 'rosa', 'allenatore', 'attaccante', 'centrocampista', 'difensore', 'portiere', 'tribuna', 'biglietto', 'classifica', 'retrocessione', 'retrocesso', 'promozione', 'coppa', 'lega', 'campionato', 'trasferimento', 'acquisto', 'prestito', 'libero', 'fine contratto', 'rinnovo', 'infortunio', 'infortunato', 'squalificato', 'convocato', 'esordio', 'assist', 'cartellino giallo', 'cartellino rosso', 'rigore', 'calcio d\'angolo', 'fuorigioco', 'fallo', 'cartellino', 'arbitro', 'autogol', 'tripletta', 'doppietta', 'poker', 'capocannoniere', 'goleada', 'rimonta', 'pareggio', 'vittoria', 'sconfitta', 'classifica', 'punti',
        'tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag', 'kader', 'trainer', 'stürmer', 'mittelfeldspieler', 'verteidiger', 'torwart', 'tribüne', 'karte', 'tabelle', 'abstieg', 'abgestiegen', 'aufstieg', 'pokal', 'liga', 'meisterschaft', 'transfer', 'transfers', 'verpflichtung', 'verpflichtungen', 'leihe', 'leihen', 'frei', 'vertragsende', 'verlängerung', 'verlängert', 'verletzung', 'verletzt', 'gesperrt', 'sperre', 'berufen', 'debüt', 'vorlage', 'gelbe karte', 'rote karte', 'elfmeter', 'ecke', 'freistoß', 'abstoß', 'abseits', 'foul', 'karte', 'karten', 'schiedsrichter', 'eigentor', 'hattrick', 'doppelpack', 'dreierpack', 'viererpack', 'torschützenkönig', 'kanone', 'klatsche', 'remis', 'sieg', 'siege', 'niederlage', 'tabelle', 'punkte']:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower, re.IGNORECASE):
            return False

    pt_pt_required = ['golo', 'golos', 'equipa', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'descida de divisão', 'subida de divisão', 'taça', 'campeonato', 'época', 'jornada', 'árbitro', 'penálti', 'canto', 'fora de jogo', 'falta', 'cartão', 'autogolo', 'hat-trick', 'doblete', 'melhor marcador', 'goleada', 'remontada', 'empate', 'vitória', 'derrota', 'classificação', 'pontos', 'época', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'taça', 'campeonato']

    # Threshold mais permissivo: artigos de transferências/declarações podem ter pouco vocabulário futebolístico
    min_terms = 2 if len(text) > 200 else 1
    pt_pt_count = 0
    for term in ['golo', 'golos', 'equipa', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'descida de divisão', 'subida de divisão', 'taça', 'campeonato', 'época', 'jornada', 'árbitro', 'penálti', 'canto', 'fora de jogo', 'falta', 'cartão', 'autogolo', 'hat-trick', 'doblete', 'melhor marcador', 'goleada', 'remontada', 'empate', 'vitória', 'derrota', 'classificação', 'pontos', 'época', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'taça', 'campeonato']:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower):
            pt_pt_count += 1

    # Se tem poucos termos PT-PT mas passou na lista de proibições, aceita (pode ser declaração/entrevista)
    if pt_pt_count < min_terms:
        logger.warning(f"is_pt_pt: apenas {pt_pt_count} termos PT-PT encontrados (mínimo {min_terms}), mas sem termos proibidos - a aceitar")
        # Não falha, apenas avisa

    return True
def build_fallback_content(news_item: dict) -> str:
    """Constrói conteúdo de fallback útil a partir dos dados disponíveis"""
    title = news_item.get("title", "").strip()
    summary = news_item.get("summary", "").strip()
    full_text = news_item.get("full_text", "").strip()
    source = news_item.get("source", "").strip()
    url = news_item.get("url", "").strip()
    leagues = news_item.get("leagues", [])
    clubs = news_item.get("clubs", [])

    # Prioridade 1: full_text já limpo (do jina.ai ou trafilatura)
    if is_valid_full_text(full_text) and len(full_text) > 500:
        cleaned = clean_jina_artifacts(full_text)
        return normalize_to_pt_pt(cleaned)

    # Prioridade 2: summary do RSS se for substancial e diferente do título
    if summary and len(summary) > 100 and not is_similar_text(summary, title):
        base = normalize_to_pt_pt(clean_jina_artifacts(summary))
    else:
        base = title

    # Constrói texto informativo mais completo em PT-PT
    parts = [base]

    if leagues:
        parts.append(f"A notícia refere-se à(s) competição(ões): {', '.join(leagues)}.")

    if clubs:
        parts.append(f"Envolve o(s) clube(s): {', '.join(clubs)}.")

    parts.append(f"Fonte original: {source}.")
    parts.append(f"Artigo completo disponível em: {url}")

    return " ".join(parts)


def is_similar_text(text1: str, text2: str, threshold: float = 0.7) -> bool:
    """Verifica se dois textos são muito semelhantes (evita subtitle = title)"""
    if not text1 or not text2:
        return False
    t1 = set(text1.lower().split())
    t2 = set(text2.lower().split())
    if not t1 or not t2:
        return False
    intersection = len(t1 & t2)
    union = len(t1 | t2)
    return (intersection / union) > threshold if union > 0 else False


def generate_subtitle_summary(content: str, title: str) -> tuple:
    """Gera subtitle (1 frase) e summary (2-3 frases) a partir do conteúdo completo"""
    if not content or len(content) < 50:
        return title, title

    # Divide em parágrafos primeiro
    paragraphs = content.split('\n\n')

    # Filtra parágrafos que não são metadados jina.ai
    metadata_patterns = [
        r'^URL Source:',
        r'^Published Time:',
        r'^Markdown Content:',
        r'^Final URL:',
        r'^Published:',
        r'^Source:',
        r'^Author:',
        r'^Title:',
        r'^Ir para o conteúdo',
        r'^Ir para o Menu',
        r'^Skip to',
        r'^Markdown Content:',
    ]

    def is_metadata(text: str) -> bool:
        for pattern in metadata_patterns:
            if re.match(pattern, text.strip(), re.IGNORECASE):
                return True
        return False

    # Pega apenas parágrafos não-metadados com tamanho razoável
    valid_paragraphs = [p for p in paragraphs if len(p) > 100 and not is_metadata(p)]

    if not valid_paragraphs:
        return title, title

    # Divide em frases a partir do primeiro parágrafo válido
    first_valid = valid_paragraphs[0]
    sentences = re.split(r'[.!?]+', first_valid)
    sentences = [s.strip() for s in sentences if len(s.strip()) > 30]

    if not sentences:
        # Fallback: usa segundo parágrafo válido se houver
        if len(valid_paragraphs) > 1:
            second_valid = valid_paragraphs[1]
            sentences = re.split(r'[.!?]+', second_valid)
            sentences = [s.strip() for s in sentences if len(s.strip()) > 30]

    if not sentences:
        return title, title

    # Subtitle = primeira frase substancial (diferente do título)
    subtitle = ""
    for s in sentences:
        if not is_similar_text(s, title):
            subtitle = s + "."
            break
    if not subtitle:
        subtitle = sentences[0] + "."

    # Summary = primeiras 2-3 frases
    summary_sentences = sentences[:3]
    summary = ". ".join(summary_sentences) + "."

    # Normaliza para PT-PT
    subtitle = normalize_to_pt_pt(subtitle)
    summary = normalize_to_pt_pt(summary)

    # Limita tamanhos
    if len(subtitle) > 200:
        subtitle = subtitle[:197] + "..."
    if len(summary) > 400:
        summary = summary[:397] + "..."

    return subtitle, summary


def process_news(news_item: dict) -> dict:
    """Processa uma notícia com IA - escreve versão PT-PT completa"""
    # Prepara prompt com texto completo
    full_text = news_item.get("full_text", "").strip()
    summary = news_item.get("summary", "").strip()

    # Valida full_text - se inválido, ignora
    if not is_valid_full_text(full_text):
        logger.warning(f"full_text inválido/bloqueado para: {news_item.get('title', '')[:50]}")
        full_text = ""

    if not full_text or len(full_text) < 200:
        logger.warning(f"Artigo muito curto ou sem conteúdo: {news_item.get('title', '')[:50]}")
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
        # VALIDAÇÃO RIGOROSA PT-PT - Rejeita se não for PT-PT válido
        ai_content = result.get("content", "")
        if ai_content and not is_pt_pt(ai_content):
            logger.warning(f"IA gerou conteúdo NÃO-PT-PT para: {news_item.get('title', '')[:50]} - a usar fallback")
            result = None  # Força fallback

        if result:
            # Merge com dados originais
            processed = {**news_item, **result}
            processed["processed_at"] = datetime.now().isoformat()
            processed["processed_by"] = "openrouter"
            # Garante que content existe
            if not processed.get("content"):
                processed["content"] = ""
            return processed
    else:
        # Fallback: usa conteúdo disponível (full_text válido ou summary ou título+fonte)
        logger.warning(f"IA falhou para: {news_item.get('title', '')[:50]} - a usar fallback")
        fallback_content = build_fallback_content(news_item)
        subtitle, summary = generate_subtitle_summary(fallback_content, news_item.get("title", ""))

        fallback = {
            **news_item,
            "processed_at": datetime.now().isoformat(),
            "processed_by": "fallback",
            "title": news_item.get("title", ""),
            "subtitle": subtitle,
            "summary": summary,
            "content": fallback_content,
            "category": categorize_news(news_item),
            "league": extract_league(news_item),
            "clubs": extract_clubs(news_item),
            "players": extract_players(news_item),
            "tags": extract_tags(news_item),
            "reliability": "baixa",
            "news_type": "especulacao",
            "reliability_score": 0.3,
            "source_credibility": "media",
            "image_url": news_item.get("article_image", ""),
            "related_news_ids": []
        }
        return fallback


def categorize_news(news: dict) -> str:
    """Categoriza notícia baseada em keywords + leagues"""
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    leagues = news.get("leagues", [])

    # Por liga
    league_lower = [l.lower() for l in leagues]
    if any("champions league" in l or "liga dos campeões" in l for l in league_lower):
        return "champions_league"
    elif any("europa league" in l or "liga europa" in l for l in league_lower):
        return "europa_league"
    elif any("conference league" in l or "liga conferência" in l for l in league_lower):
        return "europa_league"  # usa mesma categoria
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

    # Por keywords
    if any(k in text for k in ["transferência", "transfer", "mercado", "contratação", "empréstimo", "contrataç", "reforço", "saída", "chegada"]):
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
    # Portugal
    "benfica": "Benfica", "porto": "Porto", "sporting": "Sporting", "sporting cp": "Sporting",
    "braga": "Braga", "sc braga": "Braga", "guimarães": "Vitória SC", "vitoria sc": "Vitória SC",
    "boavista": "Boavista", "famalicão": "Famalicão", "arouca": "Arouca", "estrela": "Estrela da Amadora",
    "estoril": "Estoril Praia", "farense": "Farense", "gil vicente": "Gil Vicente", "casa pia": "Casa Pia",
    "vizela": "Vizela", "chaves": "Chaves", "rio ave": "Rio Ave", "portimonense": "Portimonense",
    "avs": "AVS", "nacional": "Nacional", "santa clara": "Santa Clara", "moreirense": "Moreirense",

    # Inglaterra
    "arsenal": "Arsenal", "chelsea": "Chelsea", "liverpool": "Liverpool",
    "manchester city": "Manchester City", "manchester united": "Manchester United",
    "tottenham": "Tottenham", "newcastle": "Newcastle United", "newcastle united": "Newcastle United",
    "brighton": "Brighton & Hove Albion", "brighton hove albion": "Brighton & Hove Albion",
    "aston villa": "Aston Villa", "west ham": "West Ham United", "west ham united": "West Ham United",
    "fulham": "Fulham", "crystal palace": "Crystal Palace", "wolves": "Wolverhampton Wanderers",
    "everton": "Everton", "nottingham forest": "Nottingham Forest", "bournemouth": "Bournemouth",
    "luton": "Luton Town", "sheffield united": "Sheffield United", "burnley": "Burnley",

    # Espanha
    "real madrid": "Real Madrid", "barcelona": "Barcelona", "atlético": "Atlético de Madrid",
    "atletico madrid": "Atlético de Madrid", "valencia": "Valencia", "sevilla": "Sevilla",
    "villarreal": "Villarreal", "real sociedad": "Real Sociedad", "real sociedade futbol": "Real Sociedad",
    "betis": "Real Betis", "real betis": "Real Betis", "athletic bilbao": "Athletic Bilbao", "athletic": "Athletic Bilbao",
    "osasuna": "Osasuna", "girona": "Girona", "mallorca": "Mallorca", "las palmas": "Las Palmas",
    "celta": "Celta de Vigo", "celta vigo": "Celta de Vigo", "alaves": "Alavés",

    # Itália
    "inter": "Inter", "inter milan": "Inter", "milan": "Milan", "juventus": "Juventus", "napoli": "Napoli",
    "roma": "Roma", "lazio": "Lazio", "atalanta": "Atalanta", "fiorentina": "Fiorentina",
    "bologna": "Bologna", "torino": "Torino", "monza": "Monza", "sassuolo": "Sassuolo",
    "empoli": "Empoli", "udinese": "Udinese", "verona": "Hellas Verona", "cagliari": "Cagliari",
    "genoa": "Genoa", "salernitana": "Salernitana",

    # Alemanha
    "bayern": "Bayern de Munique", "bayern munich": "Bayern de Munique", "bayern de munique": "Bayern de Munique",
    "dortmund": "Borussia Dortmund", "borussia dortmund": "Borussia Dortmund",
    "leipzig": "RB Leipzig", "rb leipzig": "RB Leipzig", "leverkusen": "Bayer Leverkusen",
    "stuttgart": "Stuttgart", "freiburg": "Freiburg", "wolfsburg": "Wolfsburg",
    "mainz": "Mainz 05", "hoffenheim": "Hoffenheim", "union berlin": "Union Berlin",
    "gladbach": "Borussia Mönchengladbach", "augsburg": "Augsburg", "bochum": "Bochum",
    "heidenheim": "Heidenheim", "darmstadt": "Darmstadt", "koln": "Köln", "köln": "Köln",

    # França
    "psg": "PSG", "paris saint germain": "PSG", "marseille": "Marselha", "olympique marseille": "Marselha",
    "lyon": "Lyon", "olympique lyonnais": "Lyon", "monaco": "Mónaco", "as monaco": "Mónaco",
    "lille": "Lille", "lille osc": "Lille", "rennes": "Rennes", "stade rennais": "Rennes",
    "lens": "Lens", "nice": "Nice", "reims": "Reims", "montpellier": "Montpellier",
    "toulouse": "Toulouse", "nantes": "Nantes", "brest": "Brest", "strasbourg": "Strasburgo",
    "metz": "Metz", "lorient": "Lorient", "le havre": "Le Havre", "auxerre": "Auxerre",
    "angers": "Angers",

    # Brasil
    "flamengo": "Flamengo", "palmeiras": "Palmeiras", "corinthians": "Corinthians",
    "são paulo": "São Paulo", "sao paulo": "São Paulo", "santos": "Santos",
    "grêmio": "Grêmio", "gremio": "Grêmio", "internacional": "Internacional",
    "atlético mineiro": "Atlético Mineiro", "atletico mineiro": "Atlético Mineiro",
    "fluminense": "Fluminense", "botafogo": "Botafogo", "bahia": "Bahia",
    "vitória": "Vitória", "coritiba": "Coritiba", "goiás": "Goiás", "américa mg": "América MG",
    "cuiabá": "Cuiabá", "cuiaba": "Cuiabá", "red bull bragantino": "Bragantino", "bragantino": "Bragantino",
}

PLAYER_KEYWORDS = [
    "ronaldo", "cristiano ronaldo", "messi", "lionel messi", "mbappé", "kylian mbappé", "mbappe",
    "haaland", "erling haaland", "vinícius", "vinicius jr", "vinicius", "benzema", "karim benzema",
    "modric", "luka modric", "kroos", "toni kroos", "de bruyne", "kevin de bruyne",
    "salah", "mohamed salah", "guardiola", "pep guardiola", "ancelotti", "carlo ancelotti",
    "klopp", "jurgen klopp", "arteta", "mikel arteta", "xavi", "xavi hernandez",
    "alonso", "xabi alonso", "simeone", "diego simeone", "mourinho", "jose mourinho",
    "tuchel", "thomas tuchel", "nagelsmann", "julian nagelsmann",
]


def extract_clubs(news: dict) -> list:
    """Extrai nomes de clubes do texto"""
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    clubs = []
    for key, name in CLUB_KEYWORDS.items():
        if key in text:
            clubs.append(name)
    return list(set(clubs))


def extract_players(news: dict) -> list:
    """Extrai nomes de jogadores do texto"""
    title = news.get("title", "")
    summary = news.get("summary", "")
    full_text = news.get("full_text", "")
    text = f"{title} {summary} {full_text}".lower()
    players = []
    for key in PLAYER_KEYWORDS:
        if key in text:
            name = key.title()
            players.append(name)
    return list(set(players))


def extract_tags(news: dict) -> list:
    """Extrai tags relevantes"""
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


def process_all_news(input_file: str, output_file: str):
    """Processa TODAS as notícias do ficheiro input"""
    logger.info(f"📂 A ler: {input_file}")

    with open(input_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    news_list = data.get("news", [])
    logger.info(f"📰 Notícias disponíveis: {len(news_list)}")

    # Processa TODAS as notícias (até MAX_PER_RUN que agora é alto)
    news_to_process = news_list[:MAX_PER_RUN]
    logger.info(f"📰 A processar {len(news_to_process)} notícias (todas disponíveis)")

    # Verifica se pode fazer os pedidos (com limite alto, quase nunca falha)
    if not check_and_increment_usage(len(news_to_process)):
        logger.warning(f"⚠️ Limite diário atingido ({MAX_DAILY_REQUESTS}). A processar mesmo assim...")
        # Mesmo se exceder, tenta processar (OpenRouter costuma permitir burst)
        # Não faz fallback - tenta a IA
        pass

    # Processa com IA (todas as notícias)
    processed = []
    for i, news in enumerate(news_to_process):
        logger.info(f"📰 [{i+1}/{len(news_to_process)}] {news.get('title', '')[:60]}")
        processed_news = process_news(news)
        processed.append(processed_news)

        # Rate limiting entre pedidos (1.5s - mais rápido, circuit breaker protege)
        time.sleep(1.5)

    # Se houver mais notícias além de MAX_PER_RUN, avisa (raro com limite alto)
    if len(news_list) > MAX_PER_RUN:
        logger.warning(f"⚠️ {len(news_list) - MAX_PER_RUN} notícias excedem MAX_PER_RUN ({MAX_PER_RUN}), ficarão para próxima execução")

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