#!/usr/bin/env python3
"""
Fetch MÁXIMO de jogos para competições europeias/portuguesas - TODAS as fontes gratuitas.

Competições: Champions, Europa League, Conference League, Liga Portugal 2, Liga 3,
             Bundesliga, 2. Bundesliga, DFB-Pokal (via OpenLigaDB)

Fontes (ordem de prioridade/confiabilidade):
1. API-Football (api-sports.io) - 100 req/dia, época completa, key necessária
2. football-data.org - 10 req/min, época completa, só Champions no free, key necessária
3. OpenLigaDB - GRATUITO, ILIMITADO, só ligas alemãs (BL1, BL2, DFB-Pokal)
4. TheSportsDB (chave pública 123) - rate limit 30/min, free tier ~15 jogos/liga, mas tenta TODAS as jornadas
4. ESPN (não oficial) - sem limite oficial, instável, só jogos atuais
5. Cache acumulativo local - nunca apaga, acumula dados entre runs

ESTRATÉGIA MÁXIMA:
- Cache persistente NUNCA apagado, apenas atualizado
- Fetch agressivo: tenta TODAS as jornadas (1-49) no TheSportsDB
- Merge inteligente: combina fontes, deduplica, prefere dados mais completos
- Cache NUNCA apagado em falha, apenas marcado como desatualizado
- Rate limiting inteligente com retry exponencial
- Workflow diário (06:00 UTC) para acumular dados ao longo do tempo
"""

import os
import sys
import json
import time
import requests
from datetime import datetime, date, timezone, timedelta
from typing import Dict, List, Any, Optional, Set
from pathlib import Path
from dataclasses import dataclass
from enum import Enum

# ─── Config ──────────────────────────────────────────────────────
class Source(Enum):
    API_FOOTBALL = "API-Football"
    FOOTBALL_DATA = "football-data.org"
    OPENLIGADB = "OpenLigaDB"
    THESPORTSDB = "TheSportsDB"
    ESPN = "ESPN"
    CACHE = "CACHE"

@dataclass
class CompetitionConfig:
    key: str
    nome_pt: str
    nome_curto: str
    apifootball_id: Optional[int] = None
    footballdata_code: Optional[str] = None
    thesportsdb_id: Optional[int] = None
    openligadb_league: Optional[str] = None
    espn_slug: Optional[str] = None
    cache_file: str = ""
    source_priority: List = None

COMPETITIONS = {
    "champions": CompetitionConfig(
        key="champions", nome_pt="Liga dos Campeões", nome_curto="Champions",
        apifootball_id=2, footballdata_code="CL", thesportsdb_id=4480,
        espn_slug="uefa.champions",
        cache_file="site/data/jogos_champions.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "europa": CompetitionConfig(
        key="europa", nome_pt="Liga Europa", nome_curto="Europa League",
        apifootball_id=3, footballdata_code=None, thesportsdb_id=4481,
        espn_slug="uefa.europa", cache_file="site/data/jogos_europa.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "conference": CompetitionConfig(
        key="conference", nome_pt="Liga Conferência", nome_curto="Conference League",
        apifootball_id=848, footballdata_code=None, thesportsdb_id=5071,
        espn_slug="uefa.europa.conf", cache_file="site/data/jogos_conference.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "liga2": CompetitionConfig(
        key="liga2", nome_pt="Liga Portugal 2", nome_curto="Liga Portugal 2",
        apifootball_id=384, footballdata_code=None, thesportsdb_id=4662,
        espn_slug=None, cache_file="site/data/jogos_liga2.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "liga3": CompetitionConfig(
        key="liga3", nome_pt="Liga 3", nome_curto="Liga 3",
        apifootball_id=5662, footballdata_code=None, thesportsdb_id=5216,
        espn_slug=None, cache_file="site/data/jogos_liga3.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "bundesliga": CompetitionConfig(
        key="bundesliga", nome_pt="Bundesliga", nome_curto="Bundesliga",
        apifootball_id=78, footballdata_code="BL1", thesportsdb_id=4335,
        openligadb_league="bl1", espn_slug="ger.1",
        cache_file="site/data/jogos_bundesliga.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "bundesliga2": CompetitionConfig(
        key="bundesliga2", nome_pt="2. Bundesliga", nome_curto="2. Bundesliga",
        apifootball_id=79, footballdata_code="BL2", thesportsdb_id=4336,
        openligadb_league="bl2", espn_slug="ger.2",
        cache_file="site/data/jogos_bundesliga2.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "dfb_pokal": CompetitionConfig(
        key="dfb_pokal", nome_pt="Taça da Alemanha", nome_curto="DFB-Pokal",
        apifootball_id=80, footballdata_code="DFB", openligadb_league="dfb",
        cache_file="site/data/jogos_dfb_pokal.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.FOOTBALL_DATA],
    ),
    "primeira_liga": CompetitionConfig(
        key="primeira_liga", nome_pt="Liga Portugal", nome_curto="Liga Portugal",
        apifootball_id=94, footballdata_code="PPL", thesportsdb_id=4661,
        espn_slug="por.1",
        cache_file="site/data/jogos_primeira_liga.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "premier_league": CompetitionConfig(
        key="premier_league", nome_pt="Premier League", nome_curto="Premier League",
        apifootball_id=39, footballdata_code="PL", thesportsdb_id=4328,
        espn_slug="eng.1",
        cache_file="site/data/jogos_premier_league.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "championship": CompetitionConfig(
        key="championship", nome_pt="Championship", nome_curto="Championship",
        apifootball_id=40, footballdata_code="ELC", thesportsdb_id=4329,
        espn_slug="eng.2",
        cache_file="site/data/jogos_championship.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "league_one": CompetitionConfig(
        key="league_one", nome_pt="League One", nome_curto="League One",
        apifootball_id=41, footballdata_code="EL1", thesportsdb_id=4330,
        espn_slug="eng.3",
        cache_file="site/data/jogos_league_one.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "league_two": CompetitionConfig(
        key="league_two", nome_pt="League Two", nome_curto="League Two",
        apifootball_id=42, footballdata_code="EL2", thesportsdb_id=4331,
        espn_slug="eng.4",
        cache_file="site/data/jogos_league_two.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "la_liga": CompetitionConfig(
        key="la_liga", nome_pt="La Liga", nome_curto="La Liga",
        apifootball_id=140, footballdata_code="PD", thesportsdb_id=4335,
        espn_slug="esp.1",
        cache_file="site/data/jogos_la_liga.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "segunda_division": CompetitionConfig(
        key="segunda_division", nome_pt="Segunda División", nome_curto="La Liga 2",
        apifootball_id=141, footballdata_code="SD", thesportsdb_id=4336,
        espn_slug="esp.2",
        cache_file="site/data/jogos_segunda_division.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "serie_a": CompetitionConfig(
        key="serie_a", nome_pt="Serie A", nome_curto="Serie A",
        apifootball_id=135, footballdata_code="SA", thesportsdb_id=4335,
        espn_slug="ita.1",
        cache_file="site/data/jogos_serie_a.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "serie_b": CompetitionConfig(
        key="serie_b", nome_pt="Serie B", nome_curto="Serie B",
        apifootball_id=136, footballdata_code="SB", thesportsdb_id=4336,
        espn_slug="ita.2",
        cache_file="site/data/jogos_serie_b.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "ligue_1": CompetitionConfig(
        key="ligue_1", nome_pt="Ligue 1", nome_curto="Ligue 1",
        apifootball_id=61, footballdata_code="FL1", thesportsdb_id=4337,
        espn_slug="fra.1",
        cache_file="site/data/jogos_ligue_1.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "ligue_2": CompetitionConfig(
        key="ligue_2", nome_pt="Ligue 2", nome_curto="Ligue 2",
        apifootball_id=62, footballdata_code="FL2", thesportsdb_id=4338,
        espn_slug="fra.2",
        cache_file="site/data/jogos_ligue_2.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "eredivisie": CompetitionConfig(
        key="eredivisie", nome_pt="Eredivisie", nome_curto="Eredivisie",
        apifootball_id=88, footballdata_code="DED", thesportsdb_id=4339,
        espn_slug="ned.1",
        cache_file="site/data/jogos_eredivisie.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "primeira_divisao": CompetitionConfig(
        key="primeira_divisao", nome_pt="Primeira Liga", nome_curto="Liga Portugal",
        apifootball_id=94, footballdata_code="PPL", thesportsdb_id=4661,
        espn_slug="por.1",
        cache_file="site/data/jogos_primeira_liga.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "liga2": CompetitionConfig(
        key="liga2", nome_pt="Liga Portugal 2", nome_curto="Liga Portugal 2",
        apifootball_id=384, footballdata_code=None, thesportsdb_id=4662,
        espn_slug=None, cache_file="site/data/jogos_liga2.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "liga3": CompetitionConfig(
        key="liga3", nome_pt="Liga 3", nome_curto="Liga 3",
        apifootball_id=5662, footballdata_code=None, thesportsdb_id=5216,
        espn_slug=None, cache_file="site/data/jogos_liga3.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "coppa_italia": CompetitionConfig(
        key="coppa_italia", nome_pt="Taça de Itália", nome_curto="Coppa Italia",
        apifootball_id=137, footballdata_code="CI", thesportsdb_id=4337,
        espn_slug=None,
        cache_file="site/data/jogos_coppa_italia.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "coupe_france": CompetitionConfig(
        key="coupe_france", nome_pt="Taça de França", nome_curto="Coupe France",
        apifootball_id=63, footballdata_code="CF", thesportsdb_id=4338,
        espn_slug=None,
        cache_file="site/data/jogos_coupe_france.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "supercoppa": CompetitionConfig(
        key="supercoppa", nome_pt="Supertaça Itália", nome_curto="Supercoppa",
        apifootball_id=138, footballdata_code=None, thesportsdb_id=4339,
        espn_slug=None,
        cache_file="site/data/jogos_supercoppa.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "supercup_france": CompetitionConfig(
        key="supercup_france", nome_pt="Supertaça França", nome_curto="Trophée Champions",
        apifootball_id=64, footballdata_code=None, thesportsdb_id=4340,
        espn_slug=None,
        cache_file="site/data/jogos_supercup_france.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "supercup_germany": CompetitionConfig(
        key="supercup_germany", nome_pt="Supertaça Alemanha", nome_curto="DFL-Supercup",
        apifootball_id=81, footballdata_code=None, thesportsdb_id=4341,
        openligadb_league="dfb_supercup",
        espn_slug=None,
        cache_file="site/data/jogos_supercup_germany.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "supercup_spain": CompetitionConfig(
        key="supercup_spain", nome_pt="Supertaça Espanha", nome_curto="Supercopa",
        apifootball_id=142, footballdata_code=None, thesportsdb_id=4342,
        espn_slug=None,
        cache_file="site/data/jogos_supercup_spain.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "supercup_france": CompetitionConfig(
        key="supercup_france", nome_pt="Supertaça França", nome_curto="Trophée Champions",
        apifootball_id=64, footballdata_code=None, thesportsdb_id=4343,
        espn_slug=None,
        cache_file="site/data/jogos_supercup_france.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "supercup_portugal": CompetitionConfig(
        key="supercup_portugal", nome_pt="Supertaça Portugal", nome_curto="Supertaça Portugal",
        apifootball_id=95, footballdata_code=None, thesportsdb_id=4663,
        espn_slug=None,
        cache_file="site/data/jogos_supercup_portugal.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
}

# ─── Imports & Globals ───────────────────────────────────────────
import os, sys, json, time, requests
from datetime import datetime, date, timezone, timedelta
from typing import Dict, List, Any, Optional, Set
from pathlib import Path
from dataclasses import dataclass
from enum import Enum

from enum import Enum
from typing import Dict, List, Any, Optional, Set
from pathlib import Path
from dataclasses import dataclass
from datetime import datetime, date, timezone, timedelta
import os, sys, json, time, requests
from datetime import datetime, date, timezone, timedelta
from typing import Dict, List, Any, Optional, Set
from pathlib import Path
from dataclasses import dataclass
from enum import Enum

class Source(Enum):
    API_FOOTBALL = "API-Football"
    FOOTBALL_DATA = "football-data.org"
    OPENLIGADB = "OpenLigaDB"
    THESPORTSDB = "TheSportsDB"
    ESPN = "ESPN"
    CACHE = "CACHE"

@dataclass
class CompetitionConfig:
    key: str
    nome_pt: str
    nome_curto: str
    apifootball_id: Optional[int] = None
    footballdata_code: Optional[str] = None
    thesportsdb_id: Optional[int] = None
    openligadb_league: Optional[str] = None
    espn_slug: Optional[str] = None
    cache_file: str = ""
    source_priority: List = None

COMPETITIONS = {
    "champions": CompetitionConfig(
        key="champions", nome_pt="Liga dos Campeões", nome_curto="Champions",
        apifootball_id=2, footballdata_code="CL", thesportsdb_id=4480,
        espn_slug="uefa.champions",
        cache_file="site/data/jogos_champions.json",
        source_priority=[Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "europa": CompetitionConfig(
        key="europa", nome_pt="Liga Europa", nome_curto="Europa League",
        apifootball_id=3, footballdata_code=None, thesportsdb_id=4481,
        espn_slug="uefa.europa", cache_file="site/data/jogos_europa.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "conference": CompetitionConfig(
        key="conference", nome_pt="Liga Conferência", nome_curto="Conference League",
        apifootball_id=848, footballdata_code=None, thesportsdb_id=5071,
        espn_slug="uefa.europa.conf", cache_file="site/data/jogos_conference.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB, Source.ESPN],
    ),
    "liga2": CompetitionConfig(
        key="liga2", nome_pt="Liga Portugal 2", nome_curto="Liga Portugal 2",
        apifootball_id=384, footballdata_code=None, thesportsdb_id=4662,
        espn_slug=None, cache_file="site/data/jogos_liga2.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "liga3": CompetitionConfig(
        key="liga3", nome_pt="Liga 3", nome_curto="Liga 3",
        apifootball_id=5662, footballdata_code=None, thesportsdb_id=5216,
        espn_slug=None, cache_file="site/data/jogos_liga3.json",
        source_priority=[Source.API_FOOTBALL, Source.THESPORTSDB],
    ),
    "bundesliga": CompetitionConfig(
        key="bundesliga", nome_pt="Bundesliga", nome_curto="Bundesliga",
        apifootball_id=78, footballdata_code="BL1", thesportsdb_id=4335,
        openligadb_league="bl1", espn_slug="ger.1",
        cache_file="site/data/jogos_bundesliga.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "bundesliga2": CompetitionConfig(
        key="bundesliga2", nome_pt="2. Bundesliga", nome_curto="2. Bundesliga",
        apifootball_id=79, footballdata_code="BL2", thesportsdb_id=4336,
        openligadb_league="bl2", espn_slug="ger.2",
        cache_file="site/data/jogos_bundesliga2.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.FOOTBALL_DATA, Source.THESPORTSDB, Source.ESPN],
    ),
    "dfb_pokal": CompetitionConfig(
        key="dfb_pokal", nome_pt="Taça da Alemanha", nome_curto="DFB-Pokal",
        apifootball_id=80, footballdata_code="DFB", openligadb_league="dfb",
        cache_file="site/data/jogos_dfb_pokal.json",
        source_priority=[Source.OPENLIGADB, Source.API_FOOTBALL, Source.FOOTBALL_DATA],
    ),
}

THESPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/123"
APIFOOTBALL_BASE = "https://v3.football.api-sports.io"
FOOTBALLDATA_BASE = "https://api.football-data.org/v4"
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
OPENLIGADB_BASE = "https://api.openligadb.de"

AF_KEY = os.getenv("APIFOOTBALL_KEY")
FD_KEY = os.getenv("FOOTBALL_DATA_KEY")

CACHE_DIR = Path("site/data")
CACHE_DIR.mkdir(parents=True, exist_ok=True)

MAX_CACHE_AGE_HOURS = 48
REQUEST_DELAY = 0.3
MAX_RETRIES = 5

class Source(Enum):
    API_FOOTBALL = "API-Football"
    FOOTBALL_DATA = "football-data.org"
    OPENLIGADB = "OpenLigaDB"
    THESPORTSDB = "TheSportsDB"
    ESPN = "ESPN"
    CACHE = "CACHE"

@dataclass
class CompetitionConfig:
    key: str
    nome_pt: str
    nome_curto: str
    apifootball_id: Optional[int] = None
    footballdata_code: Optional[str] = None
    thesportsdb_id: Optional[int] = None
    openligadb_league: Optional[str] = None
    espn_slug: Optional[str] = None
    cache_file: str = ""
    source_priority: List = None

RATE_LIMITS = {
    Source.API_FOOTBALL: {"calls": 0, "reset": 0, "max_per_day": 100, "max_per_minute": 10},
    Source.FOOTBALL_DATA: {"calls": 0, "reset": 0, "max_per_day": 1000, "max_per_minute": 10},
    Source.THESPORTSDB: {"calls": 0, "reset": 0, "max_per_day": 1000, "max_per_minute": 30},
    Source.OPENLIGADB: {"calls": 0, "reset": 0, "max_per_day": 10000, "max_per_minute": 60},
    Source.ESPN: {"calls": 0, "reset": 0, "max_per_day": 10000, "max_per_minute": 60},
}

THESPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/123"
APIFOOTBALL_BASE = "https://v3.football.api-sports.io"
FOOTBALLDATA_BASE = "https://api.football-data.org/v4"
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
OPENLIGADB_BASE = "https://api.openligadb.de"

AF_KEY = os.getenv("APIFOOTBALL_KEY")
FD_KEY = os.getenv("FOOTBALL_DATA_KEY")

CACHE_DIR = Path("site/data")
CACHE_DIR.mkdir(parents=True, exist_ok=True)

MAX_CACHE_AGE_HOURS = 48
REQUEST_DELAY = 0.3
MAX_RETRIES = 5

# ─── Imports ─────────────────────────────────────────────────────
import os, sys, json, time, requests
from datetime import datetime, date, timezone, timedelta
from typing import Dict, List, Any, Optional, Set
from pathlib import Path
from dataclasses import dataclass
from enum import Enum

# ─── Helpers ─────────────────────────────────────────────────────
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def http_get(url: str, headers: Dict = None, params: Dict = None, timeout: int = 30) -> requests.Response:
    try:
        return requests.get(url, headers=headers, params=params, timeout=timeout)
    except Exception as e:
        class MockResp:
            status_code = 0
            text = str(e)
            def json(self): return {"error": str(e)}
        return MockResp()

def check_rate_limit(source) -> bool:
    rl = RATE_LIMITS.get(source)
    if not rl: return True
    now = time.time()
    if now > rl["reset"]:
        rl["calls"] = 0
        rl["reset"] = time.time() + 86400
    if rl["calls"] >= rl["max_per_minute"]:
        wait = 60 - (time.time() % 60)
        print(f"  ⏳ Rate limit {source.value}: a aguardar {wait:.0f}s...")
        time.sleep(wait)
        rl["calls"] = 0
    rl["calls"] += 1
    return True

def http_get_with_retry(url: str, headers: Dict = None, params: Dict = None, timeout: int = 30, source=None) -> requests.Response:
    if source: check_rate_limit(source)
    for attempt in range(1, MAX_RETRIES + 1):
        if source: check_rate_limit(source)
        try:
            resp = requests.get(url, headers=headers, params=params, timeout=timeout)
            if resp.status_code == 429:
                retry_after = int(resp.headers.get("Retry-After", 60))
                print(f"  ⏳ Rate limit 429: a aguardar {retry_after}s...")
                time.sleep(retry_after)
                continue
            if resp.status_code >= 500:
                wait = 2 ** attempt
                print(f"  ⚠️ HTTP {resp.status_code}: retry em {2**attempt}s...")
                time.sleep(2 ** attempt)
                continue
            return resp
        except Exception as e:
            if attempt == MAX_RETRIES:
                class MockResp:
                    status_code = 0; text = str(e)
                    def json(self): return {"error": str(e)}
                return MockResp()
            wait = 2 ** attempt
            time.sleep(wait)
    class MockResp:
        status_code = 0; text = "Max retries exceeded"
        def json(self): return {"error": "Max retries"}
    return MockResp()

def safe_json(resp: requests.Response) -> Dict:
    try: return resp.json()
    except Exception: return {"raw_text": resp.text[:500]}

def load_cache(cache_file: str) -> Dict:
    path = Path(cache_file)
    if path.exists():
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"atualizado_em": None, "competicao": "", "epoca": "", "fonte": "", "jogos": [], "desatualizado": False}

def save_cache_atomic(cache_file: str, data: Dict) -> bool:
    path = Path(cache_file)
    tmp_path = path.with_suffix(".tmp")
    try:
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        tmp_path.replace(path)
        return True
    except Exception as e:
        print(f"❌ Erro a gravar cache {cache_file}: {e}", file=sys.stderr)
        if tmp_path.exists(): tmp_path.unlink()
        return False

def is_cache_fresh(cache: Dict, max_hours: int = 48) -> bool:
    atualizado = cache.get("atualizado_em")
    if not atualizado: return False
    try:
        dt = datetime.fromisoformat(atualizado.replace("Z", "+00:00"))
        age = datetime.now(timezone.utc) - dt
        return age < timedelta(hours=48)
    except Exception:
        return False

def current_season() -> int:
    today = date.today()
    return today.year if today.month >= 8 else today.year - 1

def season_str() -> str:
    s = current_season()
    return f"{s}-{s+1}"

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

# ─── Normalização ───────────────────────────────────────────────
TEAM_ALIASES = {
    "Bayern München": "Bayern Munique", "Bayern Munich": "Bayern Munique",
    "Borussia Dortmund": "Borussia Dortmund", "BVB": "Borussia Dortmund",
    "RB Leipzig": "RB Leipzig", "RasenBallsport Leipzig": "RB Leipzig",
    "Borussia Mönchengladbach": "Borussia Monchengladbach",
    "Eintracht Frankfurt": "Eintracht Frankfurt",
    "VfB Stuttgart": "VfB Stuttgart", "VfL Wolfsburg": "VfL Wolfsburg",
    "Bayer 04 Leverkusen": "Bayer Leverkusen", "Bayer Leverkusen": "Bayer Leverkusen",
    "FC Köln": "FC Koln", "1. FC Köln": "FC Koln", "1. FC Koln": "FC Koln",
    "TSG Hoffenheim": "TSG Hoffenheim", "1899 Hoffenheim": "TSG Hoffenheim",
    "Union Berlin": "Union Berlin", "1. FC Union Berlin": "Union Berlin",
    "SC Freiburg": "SC Freiburg", "FSV Mainz 05": "FSV Mainz 05",
    "VfL Bochum": "VfL Bochum", "VfL Bochum 1848": "VfL Bochum",
    "FC Augsburg": "FC Augsburg", "Mainz 05": "FSV Mainz 05",
    "Darmstadt 98": "SV Darmstadt 98", "Heidenheim": "1. FC Heidenheim",
    "St. Pauli": "FC St. Pauli", "Holstein Kiel": "Holstein Kiel",
    "Benfica B": "Benfica B", "Sporting CP B": "Sporting CP B", "FC Porto B": "FC Porto B",
    "Braga B": "Braga B", "Vitória SC B": "Vitória SC B", "Gil Vicente B": "Gil Vicente B",
    "Famalicão B": "Famalicão B", "Estoril Praia B": "Estoril Praia B",
    "Casa Pia B": "Casa Pia B", "Rio Ave B": "Rio Ave B", "Arouca B": "Arouca B",
    "Chaves B": "Chaves B", "Vizela B": "Vizela B",
    "Manchester United": "Man. United", "Man Utd": "Man. United",
    "Manchester City": "Man. City", "Man City": "Man. City",
    "Tottenham Hotspur": "Tottenham", "Spurs": "Tottenham",
    "Newcastle United": "Newcastle", "Nottingham Forest": "Nott'm Forest",
    "Real Madrid": "Real Madrid", "FC Barcelona": "Barcelona", "Barcelona": "Barcelona",
    "Atlético Madrid": "Atlético Madrid", "Atletico Madrid": "Atlético Madrid",
    "Athletic Bilbao": "Athletic", "Athletic Club": "Athletic",
    "Sevilla FC": "Sevilla", "Real Betis": "Real Betis", "Real Sociedad": "Real Sociedad",
    "Inter Milan": "Inter", "AC Milan": "Milan", "Juventus FC": "Juventus",
    "AS Roma": "Roma", "SS Lazio": "Lazio", "SSC Napoli": "Napoli",
    "Inter Milan": "Inter", "AC Milan": "Milan", "Juventus FC": "Juventus",
    "AS Roma": "Roma", "SS Lazio": "Lazio", "SSC Napoli": "Napoli",
    "Atalanta BC": "Atalanta", "ACF Fiorentina": "Fiorentina",
    "Paris Saint-Germain": "PSG", "Paris SG": "PSG", "Olympique Marseille": "Marselha",
    "Olympique Lyonnais": "Lyon", "AS Monaco": "Mônaco", "AS Monaco": "Mônaco",
    "LOSC Lille": "Lille", "RC Lens": "Lens", "OGC Nice": "Nice",
    "Benfica B": "Benfica B", "Sporting CP B": "Sporting CP B", "FC Porto B": "FC Porto B",
    "Braga B": "Braga B", "Vitória SC B": "Vitória SC B", "Gil Vicente B": "Gil Vicente B",
    "Famalicão B": "Famalicão B", "Estoril Praia B": "Estoril Praia B",
    "Casa Pia B": "Casa Pia B", "Rio Ave B": "Rio Ave B", "Arouca B": "Arouca B",
    "Chaves B": "Chaves B", "Vizela B": "Vizela B",
    "Manchester United": "Man. United", "Man Utd": "Man. United",
    "Manchester City": "Man. City", "Man City": "Man. City",
    "Tottenham Hotspur": "Tottenham", "Spurs": "Tottenham",
    "Newcastle United": "Newcastle", "Nottingham Forest": "Nott'm Forest",
    "Real Madrid": "Real Madrid", "FC Barcelona": "Barcelona", "Barcelona": "Barcelona",
    "Atlético Madrid": "Atlético Madrid", "Atletico Madrid": "Atlético Madrid",
    "Athletic Bilbao": "Athletic", "Athletic Club": "Athletic",
    "Sevilla FC": "Sevilla", "Real Betis": "Real Betis", "Real Sociedad": "Real Sociedad",
    "Inter Milan": "Inter", "AC Milan": "Milan", "Juventus FC": "Juventus",
    "AS Roma": "Roma", "SS Lazio": "Lazio", "SSC Napoli": "Napoli",
    "Inter Milan": "Inter", "AC Milan": "Milan", "Juventus FC": "Juventus",
    "AS Roma": "Roma", "SS Lazio": "Lazio", "SSC Napoli": "Napoli",
    "Atalanta BC": "Atalanta", "ACF Fiorentina": "Fiorentina",
    "Paris Saint-Germain": "PSG", "Paris SG": "PSG", "Olympique Marseille": "Marselha",
    "Olympique Lyonnais": "Lyon", "AS Monaco": "Mônaco", "AS Monaco": "Mônaco",
    "LOSC Lille": "Lille", "RC Lens": "Lens", "OGC Nice": "Nice",
}

def normalize_team(name: str) -> str:
    name = name.strip()
    return TEAM_ALIASES.get(name, name)

def parse_utc_date(date_str: str) -> Optional[str]:
    if not date_str: return None
    try:
        dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        pass
    return None

def current_season() -> int:
    today = date.today()
    return today.year if today.month >= 8 else today.year - 1

def season_str() -> str:
    s = current_season()
    return f"{s}-{s+1}"

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

# ─── OpenLigaDB (Grátis, Ilimitado, Ligas Alemãs) ──────────────────
OPENLIGADB_BASE = "https://api.openligadb.de"

def fetch_openligadb(comp: Dict, season: int) -> List[Dict]:
    league = comp.get("openligadb_league")
    if not league: return []
    all_games = []
    for s in [season, season - 1]:
        url = f"{OPENLIGADB_BASE}/getmatchdata/{comp['openligadb_league']}/{s}"
        resp = http_get_with_retry(f"{OPENLIGADB_BASE}/getmatchdata/{comp['openligadb_league']}/{s}", source=Source.OPENLIGADB)
        if resp.status_code != 200: continue
        data = safe_json(resp)
        if not isinstance(data, list): continue
        for match in data:
            game = parse_openligadb_match(match)
            if game: all_games.append(game)
    print(f"  OpenLigaDB: {len(all_games)} jogos")
    return all_games

def parse_openligadb_match(m: Dict) -> Optional[Dict]:
    try:
        match_id = m.get("MatchID") or m.get("MatchId")
        if not match_id: return None
        team1 = m.get("Team1", {}).get("TeamName", "")
        team2 = m.get("Team2", {}).get("TeamName", "")
        casa = normalize_team(team1); fora = normalize_team(team2)
        if not casa or not fora: return None
        date_str = m.get("MatchDateTime") or m.get("MatchDateTimeUTC")
        inicio_utc = parse_utc_date(date_str)
        if not inicio_utc: return None
        finished = m.get("MatchIsFinished", False)
        if finished: estado_norm = "terminado"
        else:
            match_time = datetime.fromisoformat(m.get("MatchDateTimeUTC", "").replace("Z", "+00:00")) if m.get("MatchDateTimeUTC") else None
            estado_norm = "em_direto" if match_time and match_time < datetime.now(timezone.utc) else "agendado"
        goals1 = m.get("GoalsTeam1"); goals2 = m.get("GoalsTeam2")
        if isinstance(goals1, list): goals1 = sum(g.get("GoalCount", 0) for g in goals1)
        if isinstance(goals2, list): goals2 = sum(g.get("GoalCount", 0) for g in goals2)
        golos_casa = goals1 if isinstance(goals1, int) else None
        golos_fora = goals2 if isinstance(goals2, int) else None
        if m.get("MatchIsFinished", False) == False: golos_casa = golos_fora = None
        ronda = m.get("Group") or m.get("GroupName") or m.get("Matchday")
        try: ronda = int(ronda) if ronda and str(ronda).isdigit() else ronda
        except: ronda = None
        logo_casa = m.get("Team1", {}).get("TeamIconUrl", "")
        logo_fora = m.get("Team2", {}).get("TeamIconUrl", "")
        return {"id": f"oldb_{match_id}", "inicio_utc": inicio_utc, "estado": estado_norm,
                "casa": casa, "fora": fora, "golos_casa": golos_casa, "golos_fora": golos_fora,
                "ronda": ronda, "logo_casa": logo_casa, "logo_fora": logo_fora}
    except Exception as ex:
        print(f"    ⚠️ Erro OpenLigaDB: {ex}", file=sys.stderr)
        return None

# ─── TheSportsDB (AGRESSIVO - TENTA TODAS AS JORNADAS) ────────────────
THESPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/123"

def fetch_thesportsdb(comp: Dict, season: str) -> List[Dict]:
    league_id = comp.get("thesportsdb_id")
    if not league_id: return []
    all_games = []
    # 1. eventsseason
    resp = http_get_with_retry(f"{THESPORTSDB_BASE}/eventsseason.php", params={"id": league_id, "s": season}, source=Source.THESPORTSDB)
    time.sleep(REQUEST_DELAY)
    if resp.status_code == 200:
        data = safe_json(resp)
        for e in data.get("events") or []:
            game = parse_thesportsdb_event(e)
            if game: all_games.append(game)
        print(f"  TheSportsDB eventsseason: {len(all_games)} jogos")
    # eventsround AGRESSIVO - tenta TODAS as 49 jornadas
    if len(all_games) < 300:  # se tem poucos, tenta rounds
        for round_num in range(1, 50):
            if len(all_games) >= 500: break
            resp = http_get_with_retry(f"{THESPORTSDB_BASE}/eventsround.php", params={"id": league_id, "r": str(round_num), "s": season}, source=Source.THESPORTSDB)
            time.sleep(REQUEST_DELAY)
            if resp.status_code == 429: break
            if resp.status_code == 200:
                data = safe_json(resp)
                events = data.get("events") or []
                if not events: continue
                added = 0
                for e in events:
                    game = parse_thesportsdb_event(e)
                    if game: all_games.append(game); added += 1
                print(f"  TheSportsDB round {round_num}: +{added} jogos")
                if added == 0: continue
            else: break
    # Deduplicar
    seen = set(); unique = []
    for g in all_games:
        gid = g.get("id")
        if gid and gid not in seen: seen.add(gid); unique.append(g)
    return unique

def parse_thesportsdb_event(e: Dict) -> Optional[Dict]:
    try:
        date_event = e.get("dateEvent", ""); str_time = e.get("strTime", "00:00:00")
        inicio_utc = parse_utc_date(f"{date_event}T{str_time}")
        if not inicio_utc: return None
        casa = normalize_team(e.get("strHomeTeam", ""))
        fora = normalize_team(e.get("strAwayTeam", ""))
        if not casa or not fora: return None
        estado = e.get("strStatus", "").lower()
        if "finished" in estado or "ft" in estado: estado_norm = "terminado"
        elif "postponed" in estado or "cancelled" in estado: estado_norm = "adiado"
        elif "live" in estado or "in play" in estado or "ht" in estado: estado_norm = "em_direto"
        else: estado_norm = "agendado"
        golos_casa = int(e.get("intHomeScore", 0)) if e.get("intHomeScore") else None
        golos_fora = int(e.get("intAwayScore", 0)) if e.get("intAwayScore") else None
        if estado_norm == "agendado": golos_casa = golos_fora = None
        ronda = e.get("intRound") or e.get("strRound")
        try: ronda = int(ronda) if ronda else None
        except: ronda = None
        return {"id": f"tsdb_{e.get('idEvent', '')}", "inicio_utc": inicio_utc, "estado": estado_norm,
                "casa": casa, "fora": fora, "golos_casa": golos_casa, "golos_fora": golos_fora,
                "ronda": ronda, "logo_casa": e.get("strHomeTeamBadge", ""), "logo_fora": e.get("strAwayTeamBadge", "")}
    except Exception as ex:
        print(f"    ⚠️ Erro TheSportsDB: {ex}", file=sys.stderr); return None

# ─── API-Football ────────────────────────────────────────────────
APIFOOTBALL_BASE = "https://v3.football.api-sports.io"
AF_KEY = os.getenv("APIFOOTBALL_KEY")

def fetch_apifootball(comp: Dict, season: int) -> List[Dict]:
    if not AF_KEY: return []
    league_id = comp.get("apifootball_id")
    if not league_id: return []
    headers = {"x-apisports-key": AF_KEY}
    params = {"league": comp["apifootball_id"], "season": season, "from": date(season, 8, 1).isoformat(), "to": date(season+1, 5, 31).isoformat()}
    all_games = []; page = 1
    while True:
        params = {"league": league_id, "season": season, "page": page, "from": date(season, 8, 1).isoformat(), "to": date(season+1, 5, 31).isoformat()}
        resp = http_get_with_retry(f"{APIFOOTBALL_BASE}/fixtures", headers=headers, params=params, source=Source.API_FOOTBALL)
        time.sleep(REQUEST_DELAY)
        if resp.status_code != 200: break
        data = safe_json(resp)
        if data.get("errors"): print(f"    API-Football erro: {data['errors']}"); break
        fixtures = data.get("response", [])
        if not fixtures: break
        for fx in fixtures:
            game = parse_apifootball_fixture(fx)
            if game: all_games.append(game)
        paging = data.get("paging", {})
        if page >= paging.get("total", 1): break
        page += 1
    print(f"  API-Football: {len(all_games)} jogos")
    return all_games

def parse_apifootball_fixture(fx: Dict) -> Optional[Dict]:
    try:
        fixture = fx.get("fixture", {}); teams = fx.get("teams", {}); goals = fx.get("goals", {}); league = fx.get("league", {})
        date_str = fixture.get("date"); inicio_utc = parse_utc_date(date_str)
        if not inicio_utc: return None
        casa = normalize_team(teams.get("home", {}).get("name", ""))
        fora = normalize_team(teams.get("away", {}).get("name", ""))
        if not casa or not fora: return None
        status = fixture.get("status", {}); estado_short = status.get("short", "").lower()
        if estado_short in ("ft", "aet", "pen"): estado_norm = "terminado"
        elif estado_short in ("pst", "can", "awd"): estado_norm = "adiado"
        elif estado_short in ("ht", "1h", "2h", "et", "bt", "live"): estado_norm = "em_direto"
        else: estado_norm = "agendado"
        golos_casa = goals.get("home"); golos_fora = goals.get("away")
        if estado_norm == "agendado": golos_casa = golos_fora = None
        ronda = league.get("round")
        try: ronda = int(ronda.split("-")[-1]) if ronda and "-" in ronda else int(ronda) if ronda and ronda.isdigit() else None
        except: ronda = None
        logo_casa = teams.get("home", {}).get("logo", ""); logo_fora = teams.get("away", {}).get("logo", "")
        return {"id": f"af_{fixture.get('id', '')}", "inicio_utc": inicio_utc, "estado": estado_norm,
                "casa": casa, "fora": fora, "golos_casa": golos_casa, "golos_fora": golos_fora,
                "ronda": ronda, "logo_casa": logo_casa, "logo_fora": logo_fora}
    except Exception as ex:
        print(f"    ⚠️ Erro API-Football: {ex}", file=sys.stderr); return None

# ─── football-data.org ───────────────────────────────────────────
FOOTBALLDATA_BASE = "https://api.football-data.org/v4"
FD_KEY = os.getenv("FOOTBALL_DATA_KEY")

def fetch_footballdata(comp: Dict) -> List[Dict]:
    if not FD_KEY: return []
    code = comp.get("footballdata_code")
    if not code: return []
    headers = {"X-Auth-Token": FD_KEY}
    season = current_season()
    url = f"{FOOTBALLDATA_BASE}/competitions/{comp['footballdata_code']}/matches"
    params = {"dateFrom": date(season, 8, 1).isoformat(), "dateTo": date(season+1, 5, 31).isoformat()}
    resp = http_get_with_retry(url, headers=headers, params=params, source=Source.FOOTBALL_DATA)
    time.sleep(REQUEST_DELAY)
    if resp.status_code != 200: return []
    data = safe_json(resp)
    all_games = []
    for m in data.get("matches", []):
        game = parse_footballdata_match(m)
        if game: all_games.append(game)
    print(f"  football-data.org: {len(all_games)} jogos")
    return all_games

def parse_footballdata_match(m: Dict) -> Optional[Dict]:
    try:
        utc_date = m.get("utcDate"); inicio_utc = parse_utc_date(utc_date)
        if not inicio_utc: return None
        casa = normalize_team(m.get("homeTeam", {}).get("name", ""))
        fora = normalize_team(m.get("awayTeam", {}).get("name", ""))
        if not casa or not fora: return None
        status = m.get("status", "").lower()
        if status == "finished": estado_norm = "terminado"
        elif status == "postponed": estado_norm = "adiado"
        elif status in ("in_play", "paused", "half_time"): estado_norm = "em_direto"
        else: estado_norm = "agendado"
        score = m.get("score", {}).get("fullTime", {})
        golos_casa = score.get("home"); golos_fora = score.get("away")
        if estado_norm == "agendado": golos_casa = golos_fora = None
        ronda = m.get("matchday")
        logo_casa = m.get("homeTeam", {}).get("crest", ""); logo_fora = m.get("awayTeam", {}).get("crest", "")
        return {"id": f"fd_{m.get('id', '')}", "inicio_utc": inicio_utc, "estado": estado_norm,
                "casa": casa, "fora": fora, "golos_casa": golos_casa, "golos_fora": golos_fora,
                "ronda": ronda, "logo_casa": logo_casa, "logo_fora": logo_fora}
    except Exception as ex:
        print(f"    ⚠️ Erro football-data: {ex}", file=sys.stderr); return None

# ─── ESPN ────────────────────────────────────────────────────────
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"

def fetch_espn(comp: Dict) -> List[Dict]:
    slug = comp.get("espn_slug")
    if not slug: return []
    url = f"{ESPN_BASE}/{slug}/scoreboard"
    resp = http_get_with_retry(url, source=Source.ESPN)
    time.sleep(REQUEST_DELAY)
    if resp.status_code != 200: return []
    data = safe_json(resp)
    all_games = []
    for e in data.get("events", []):
        game = parse_espn_event(e)
        if game: all_games.append(game)
    print(f"  ESPN ({comp.get('espn_slug')}): {len(all_games)} jogos")
    return all_games

def parse_espn_event(e: Dict) -> Optional[Dict]:
    try:
        competitions = e.get("competitions", [{}])[0]
        competitors = competitions.get("competitors", [])
        home = next((c for c in competitors if c.get("homeAway") == "home"), {})
        away = next((c for c in competitors if c.get("homeAway") == "away"), {})
        status = competitions.get("status", {}); state = status.get("type", {})
        date_str = e.get("date"); inicio_utc = parse_utc_date(date_str)
        if not inicio_utc: return None
        casa = normalize_team(home.get("team", {}).get("displayName", ""))
        fora = normalize_team(away.get("team", {}).get("displayName", ""))
        if not casa or not fora: return None
        state_name = state.get("name", "").lower()
        if "final" in state_name or "completed" in state_name: estado_norm = "terminado"
        elif "postponed" in state_name or "cancelled" in state_name: estado_norm = "adiado"
        elif "in progress" in state_name or "half" in state_name or "live" in state_name: estado_norm = "em_direto"
        else: estado_norm = "agendado"
        golos_casa = int(home.get("score", 0)) if home.get("score") else None
        golos_fora = int(away.get("score", 0)) if away.get("score") else None
        if estado_norm == "agendado": golos_casa = golos_fora = None
        logo_casa = home.get("team", {}).get("logo", ""); logo_fora = away.get("team", {}).get("logo", "")
        return {"id": f"espn_{e.get('id', '')}", "inicio_utc": inicio_utc, "estado": estado_norm,
                "casa": casa, "fora": fora, "golos_casa": golos_casa, "golos_fora": golos_fora,
                "ronda": None, "logo_casa": logo_casa, "logo_fora": logo_fora}
    except Exception as ex:
        print(f"    ⚠️ Erro ESPN: {ex}", file=sys.stderr); return None

# ─── Validação ───────────────────────────────────────────────────
def validate_games(games: List[Dict]) -> List[Dict]:
    valid = []; seen = set()
    for g in games:
        if not all(k in g for k in ("id", "inicio_utc", "estado", "casa", "fora")): continue
        try: datetime.fromisoformat(g["inicio_utc"].replace("Z", "+00:00"))
        except: continue
        estado = g["estado"]
        if estado not in ("agendado", "em_direto", "terminado", "adiado", "cancelado"): continue
        if estado == "terminado" and (g.get("golos_casa") is None or g.get("golos_fora") is None): continue
        if estado == "agendado": g["golos_casa"] = g["golos_fora"] = None
        key = (g["casa"].lower(), g["fora"].lower(), g["inicio_utc"][:10])
        if key in seen: continue
        seen.add(key); valid.append(g)
    valid.sort(key=lambda x: x["inicio_utc"])
    return valid

# ─── Merge Inteligente ───────────────────────────────────────────
def merge_game_data(primary: List[Dict], *fallbacks: List[Dict]) -> List[Dict]:
    all_games = primary + [g for fb in fallbacks for g in fb]
    by_key = {}
    for g in all_games:
        key = (g["casa"].lower(), g["fora"].lower(), g["inicio_utc"][:10])
        if key not in by_key:
            by_key[key] = g
        else:
            existing = by_key[key]
            score_new = sum(1 for v in g.values() if v not in (None, "", 0))
            score_old = sum(1 for v in existing.values() if v not in (None, "", 0))
            if score_new > score_old: by_key[key] = g
    merged = list(by_key.values())
    merged.sort(key=lambda x: x["inicio_utc"])
    return merged

# ─── Main por competição ─────────────────────────────────────────
def fetch_competition(comp_key: str) -> Dict:
    comp = COMPETITIONS[comp_key]
    print(f"\n📊 {comp.nome_pt} ({comp_key})")
    cache = load_cache(comp.cache_file)
    season = current_season()
    season_s = season_str()
    if is_cache_fresh(cache) and cache.get("jogos"):
        print(f"  ✅ Cache fresco ({len(cache['jogos'])} jogos)")
        return cache
    all_games_by_source = {}
    fontes_usadas = []
    for source in comp.source_priority:
        if source == Source.OPENLIGADB and comp.openligadb_league:
            games = fetch_openligadb(comp, current_season())
            if games: all_games_by_source[Source.OPENLIGADB] = games; fontes_usadas.append(Source.OPENLIGADB.value)
        elif source == Source.API_FOOTBALL and comp.apifootball_id:
            games = fetch_apifootball(comp, current_season())
            if games: all_games_by_source[Source.API_FOOTBALL] = games; fontes_usadas.append(Source.API_FOOTBALL.value)
        elif source == Source.FOOTBALL_DATA and comp.footballdata_code:
            games = fetch_footballdata(comp)
            if games: all_games_by_source[Source.FOOTBALL_DATA] = games; fontes_usadas.append(Source.FOOTBALL_DATA.value)
        elif source == Source.THESPORTSDB and comp.thesportsdb_id:
            games = fetch_thesportsdb(comp, season_str())
            if games: all_games_by_source[Source.THESPORTSDB] = games; fontes_usadas.append(Source.THESPORTSDB.value)
        elif source == Source.ESPN and comp.espn_slug:
            games = fetch_espn(comp)
            if games: all_games_by_source[Source.ESPN] = games; fontes_usadas.append(Source.ESPN.value)
    primary = all_games_by_source.get(list(all_games_by_source.keys())[0], []) if all_games_by_source else []
    fallbacks = [v for k, v in all_games_by_source.items() if k != list(all_games_by_source.keys())[0]]
    all_games = merge_game_data(primary, *fallbacks)
    all_games = validate_games(all_games)
    if not all_games:
        if cache.get("jogos"):
            print(f"  ⚠️ Falha total — a manter cache antigo ({len(cache['jogos'])} jogos)")
            cache["desatualizado"] = True
            cache["fonte"] = cache.get("fonte", "") + " (cache antigo)"
            return cache
        else:
            print(f"  ❌ Falha total e sem cache!")
            return {"atualizado_em": now_iso(), "competicao": comp["nome_pt"], "epoca": season_str(), "fonte": "ERRO", "jogos": [], "desatualizado": True}
    fonte_str = " + ".join(fontes_usadas) if fontes_usadas else "ERRO"
    print(f"  ✅ {len(all_games)} jogos válidos (fontes: {fonte_str})")
    return {"atualizado_em": now_iso(), "competicao": comp["nome_pt"], "epoca": season_str(), "fonte": fonte_str, "jogos": all_games, "desatualizado": False}

def main():
    print("🚀 A buscar jogos para todas as competições...")
    print(f"📅 Época: {current_season()}/{current_season()+1}")
    results = {}
    for comp_key in COMPETITIONS:
        try:
            results[comp_key] = fetch_competition(comp_key)
        except Exception as e:
            print(f"  ❌ Erro em {comp_key}: {e}", file=sys.stderr)
            comp = COMPETITIONS[comp_key]
            cache = load_cache(comp["cache_file"])
            results[comp_key] = cache if cache.get("jogos") else {"atualizado_em": now_iso(), "competicao": comp["nome_pt"], "epoca": season_str(), "fonte": "ERRO", "jogos": [], "desatualizado": True}
    for comp_key, data in results.items():
        comp = COMPETITIONS[comp_key]
        if save_cache_atomic(comp["cache_file"], data):
            print(f"  💾 Cache gravado: {comp['cache_file']} ({len(data['jogos'])} jogos)")
        else:
            print(f"  ❌ Falha a gravar cache: {comp['cache_file']}")
    consolidated = {"atualizado_em": now_iso(), "epoca": season_str(), "competicoes": results}
    consolidated_path = CACHE_DIR / "jogos_competicoes.json"
    if save_cache_atomic(str(consolidated_path), consolidated):
        print(f"💾 Consolidado gravado: {consolidated_path}")
    print("\n📈 Resumo:")
    for comp_key, data in results.items():
        comp = COMPETITIONS[comp_key]
        status = "⚠️ desatualizado" if data.get("desatualizado") else "✅"
        print(f"  {comp['nome_pt']}: {len(data['jogos'])} jogos ({data['fonte']}) {status}")

if __name__ == "__main__":
    main()