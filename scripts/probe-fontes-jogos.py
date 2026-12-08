#!/usr/bin/env python3
"""
Probe de fontes de jogos para 5 competições novas:
- UEFA Champions League
- UEFA Europa League
- UEFA Conference League
- Liga Portugal 2 (Segunda Liga)
- Liga 3

Fontes testadas:
1. TheSportsDB (chave pública 123, 30 req/min)
2. API-Football (opcional, precisa APIFOOTBALL_KEY, 100 req/dia)
3. football-data.org (só Champions no grátis)
4. ESPN (não oficial, sem chave)

Uso: python scripts/probe-fontes-jogos.py
Gera sumário no GITHUB_STEP_SUMMARY se correr no Actions.
"""

import os
import sys
import json
import time
import requests
from datetime import datetime, date, timezone
from typing import Dict, List, Any, Optional

# ─── Config ──────────────────────────────────────────────────────
COMPETITIONS = {
    "champions": {
        "nome_pt": "Liga dos Campeões",
        "thesportsdb_id": 4480,
        "apifootball_id": 2,
        "footballdata_code": "CL",
        "espn_slug": "uefa.champions",
    },
    "europa": {
        "nome_pt": "Liga Europa",
        "thesportsdb_id": 4481,
        "apifootball_id": 3,  # verificar
        "footballdata_code": None,  # não tem no grátis
        "espn_slug": "uefa.europa",
    },
    "conference": {
        "nome_pt": "Liga Conferência",
        "thesportsdb_id": 5071,
        "apifootball_id": 848,  # verificar
        "footballdata_code": None,
        "espn_slug": "uefa.europa.conf",  # por confirmar
    },
    "liga2": {
        "nome_pt": "Liga Portugal 2",
        "thesportsdb_id": 4662,  # "Portuguese LigaPro"
        "apifootball_id": 384,  # verificar
        "footballdata_code": None,
        "espn_slugs": ["por.2", "portugal.2", "liga-2", "portugal-liga-2", "segunda-liga"],  # testar vários
    },
    "liga3": {
        "nome_pt": "Liga 3",
        "thesportsdb_id": 5216,
        "apifootball_id": 5662,  # verificar se existe (comum para Liga 3)
        "footballdata_code": None,
        "espn_slugs": ["por.3", "portugal.3", "liga-3", "portugal-liga-3", "terceira-liga"],  # testar vários
    },
    "conference": {
        "nome_pt": "Liga Conferência",
        "thesportsdb_id": 5071,
        "apifootball_id": 848,  # verificar
        "footballdata_code": None,
        "espn_slug": "uefa.europa.conf",
        "espn_slugs": ["uefa.europa.conf", "uefa.conference", "europa-conference-league"],  # testar vários
    },
}

THESPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/123"
APIFOOTBALL_BASE = "https://v3.football.api-sports.io"
FOOTBALLDATA_BASE = "https://api.football-data.org/v4"
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"

AF_KEY = os.getenv("APIFOOTBALL_KEY")
FD_KEY = os.getenv("FOOTBALL_DATA_KEY")

# ─── Helpers ─────────────────────────────────────────────────────
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def http_get(url: str, headers: Dict = None, params: Dict = None, timeout: int = 30) -> requests.Response:
    try:
        return requests.get(url, headers=headers, params=params, timeout=timeout)
    except Exception as e:
        # Return a mock response with error
        class MockResp:
            status_code = 0
            text = str(e)
            def json(self): return {"error": str(e)}
        return MockResp()

def safe_json(resp: requests.Response) -> Dict:
    try:
        return resp.json()
    except Exception:
        return {"raw_text": resp.text[:500]}

def count_requests() -> int:
    """Incrementa contador global de pedidos"""
    if not hasattr(count_requests, "n"):
        count_requests.n = 0
    count_requests.n += 1
    return count_requests.n

def get_request_count() -> int:
    return getattr(count_requests, "n", 0)

# ─── TheSportsDB ─────────────────────────────────────────────────
def probe_thesportsdb(comp_key: str, comp: Dict) -> List[Dict]:
    """Testa vários endpoints da TheSportsDB para uma competição"""
    results = []
    league_id = comp["thesportsdb_id"]
    season = "2026-2027"  # época atual

    endpoints = [
        ("eventsnextleague", f"{THESPORTSDB_BASE}/eventsnextleague.php", {"id": league_id}),
        ("eventspastleague", f"{THESPORTSDB_BASE}/eventspastleague.php", {"id": league_id}),
        ("eventsseason", f"{THESPORTSDB_BASE}/eventsseason.php", {"id": league_id, "s": season}),
        ("lookuptable", f"{THESPORTSDB_BASE}/lookuptable.php", {"l": league_id, "s": season}),
    ]

    for name, url, params in endpoints:
        count_requests()
        resp = http_get(url, params=params)
        data = safe_json(resp)

        events = data.get("events") or data.get("table") or []
        n = len(events) if isinstance(events, list) else 0

        # Analisa primeiro evento se houver
        sample = events[0] if events and isinstance(events, list) else {}

        result = {
            "fonte": "TheSportsDB",
            "competicao": comp["nome_pt"],
            "endpoint": name,
            "http_status": resp.status_code,
            "n_jogos": n,
            "tem_resultado": any("intHomeScore" in str(e) for e in events[:3]) if events else False,
            "tem_hora_utc": "dateEvent" in str(sample) and "strTime" in str(sample),
            "tem_casa_fora": "strHomeTeam" in str(sample) and "strAwayTeam" in str(sample),
            "tem_ronda": "intRound" in str(sample) or "strRound" in str(sample),
            "tem_estado": "strStatus" in str(sample),
            "tem_logos": "strHomeTeamBadge" in str(sample) or "strAwayTeamBadge" in str(sample),
            "data_mais_recente": None,
            "proximo_jogo": None,
            "epoca_devolvida": season,
            "rate_limit_headers": dict(resp.headers) if hasattr(resp, 'headers') else {},
            "erro": None if resp.status_code == 200 else data.get("error", str(resp.text)[:200]),
        }

        # Tenta extrair datas
        if events and isinstance(events, list):
            dates = []
            for e in events:
                if isinstance(e, dict) and e.get("dateEvent"):
                    dates.append(e["dateEvent"])
            if dates:
                dates.sort()
                result["data_mais_recente"] = dates[-1]
                # Próximo jogo futuro
                today = date.today().isoformat()
                future = [d for d in dates if d >= today]
                if future:
                    result["proximo_jogo"] = future[0]

        results.append(result)
        time.sleep(0.1)  # be nice

    # eventsround - testar jornadas 1-3 para competições que deram rate limit
    # (contorna limite do eventsseason)
    eventsseason_worked = any(r["endpoint"] == "eventsseason" and r["http_status"] == 200 and r["n_jogos"] > 0 for r in results)

    # Se eventsseason falhou (rate limit ou 0 jogos), testar eventsround
    if not eventsseason_worked:
        print(f"    → {comp['nome_pt']}: eventsseason falhou, a testar eventsround...")
        for round_num in [1, 2, 3, 4, 5]:  # testar primeiras 5 jornadas
            count_requests()
            resp = http_get(f"{THESPORTSDB_BASE}/eventsround.php", params={"id": league_id, "r": str(round_num), "s": season})
            data = safe_json(resp)

            events = data.get("events") or []
            n = len(events) if isinstance(events, list) else 0

            sample = events[0] if events and isinstance(events, list) else {}

            result = {
                "fonte": "TheSportsDB",
                "competicao": comp["nome_pt"],
                "endpoint": f"eventsround (r={round_num})",
                "http_status": resp.status_code,
                "n_jogos": n,
                "tem_resultado": any("intHomeScore" in str(e) for e in events[:3]) if events else False,
                "tem_hora_utc": "dateEvent" in str(sample) and "strTime" in str(sample),
                "tem_casa_fora": "strHomeTeam" in str(sample) and "strAwayTeam" in str(sample),
                "tem_ronda": "intRound" in str(sample) or "strRound" in str(sample),
                "tem_estado": "strStatus" in str(sample),
                "tem_logos": "strHomeTeamBadge" in str(sample) or "strAwayTeamBadge" in str(sample),
                "data_mais_recente": None,
                "proximo_jogo": None,
                "epoca_devolvida": season,
                "rate_limit_headers": dict(resp.headers) if hasattr(resp, 'headers') else {},
                "erro": None if resp.status_code == 200 else data.get("error", str(resp.text)[:200]),
            }

            if events and isinstance(events, list):
                dates = []
                for e in events:
                    if isinstance(e, dict) and e.get("dateEvent"):
                        dates.append(e["dateEvent"])
                if dates:
                    dates.sort()
                    result["data_mais_recente"] = dates[-1]
                    today = date.today().isoformat()
                    future = [d for d in dates if d >= today]
                    if future:
                        result["proximo_jogo"] = future[0]

            results.append(result)

            # Se deu rate limit, para
            if resp.status_code == 429:
                print(f"      eventsround r={round_num}: 429 rate limit")
                break

            # Se não há jogos nesta jornada, pode ser fim da época ou jornada vazia
            if n == 0:
                print(f"      eventsround r={round_num}: 0 jogos")
                # Continua para próxima jornada (pode haver jornadas vazias)

            time.sleep(0.1)

    return results

# ─── API-Football ────────────────────────────────────────────────
def probe_apifootball(comp_key: str, comp: Dict) -> List[Dict]:
    if not AF_KEY:
        return [{
            "fonte": "API-Football",
            "competicao": comp["nome_pt"],
            "endpoint": "N/A",
            "http_status": 0,
            "n_jogos": 0,
            "ignorado": True,
            "motivo": "Sem APIFOOTBALL_KEY",
        }]

    results = []
    league_id = comp.get("apifootball_id")
    if not league_id:
        return [{
            "fonte": "API-Football",
            "competicao": comp["nome_pt"],
            "endpoint": "N/A",
            "http_status": 0,
            "n_jogos": 0,
            "ignorado": True,
            "motivo": "ID da competição não conhecido",
        }]

    season = date.today().year if date.today().month >= 8 else date.today().year - 1
    headers = {"x-apisports-key": AF_KEY}

    # 1. Leagues endpoint - verifica se a liga existe e que épocas tem
    count_requests()
    resp = http_get(f"{APIFOOTBALL_BASE}/leagues", headers=headers, params={"id": league_id})
    data = safe_json(resp)
    leagues = data.get("response", [])

    result_leagues = {
        "fonte": "API-Football",
        "competicao": comp["nome_pt"],
        "endpoint": "leagues",
        "http_status": resp.status_code,
        "n_jogos": 0,
        "ligas_encontradas": len(leagues),
        "epocas_disponiveis": [],
        "cobertura_atual": False,
        "rate_limit_headers": {k: v for k, v in resp.headers.items() if "rate" in k.lower() or "limit" in k.lower()},
    }

    if leagues:
        lg = leagues[0].get("league", {})
        seasons = leagues[0].get("seasons", [])
        result_leagues["epocas_disponiveis"] = [s.get("year") for s in seasons if s.get("year")]
        result_leagues["cobertura_atual"] = any(s.get("year") == season for s in seasons)
        result_leagues["nome_api"] = lg.get("name")
        result_leagues["tipo"] = lg.get("type")
        result_leagues["logo"] = lg.get("logo")

    results.append(result_leagues)
    time.sleep(0.2)

    # 2. Fixtures - últimos 14 dias + próximos 14 dias
    from_date = (date.today() - __import__('datetime').timedelta(days=14)).isoformat()
    to_date = (date.today() + __import__('datetime').timedelta(days=14)).isoformat()

    count_requests()
    resp = http_get(f"{APIFOOTBALL_BASE}/fixtures", headers=headers, params={
        "league": league_id,
        "season": season,
        "from": from_date,
        "to": to_date,
    })
    data = safe_json(resp)
    fixtures = data.get("response", [])

    sample = fixtures[0] if fixtures else {}
    fixture_data = sample.get("fixture", {})
    teams = sample.get("teams", {})
    league = sample.get("league", {})
    goals = sample.get("goals", {})
    score = sample.get("score", {})

    result_fixtures = {
        "fonte": "API-Football",
        "competicao": comp["nome_pt"],
        "endpoint": "fixtures",
        "http_status": resp.status_code,
        "n_jogos": len(fixtures),
        "tem_resultado": goals.get("home") is not None if goals else False,
        "tem_hora_utc": "date" in fixture_data,
        "tem_casa_fora": "name" in teams.get("home", {}) and "name" in teams.get("away", {}),
        "tem_ronda": "round" in league,
        "tem_estado": "short" in fixture_data.get("status", {}),
        "tem_logos": "logo" in teams.get("home", {}) and "logo" in teams.get("away", {}),
        "data_mais_recente": None,
        "proximo_jogo": None,
        "epoca_devolvida": str(season),
        "rate_limit_headers": {k: v for k, v in resp.headers.items() if "rate" in k.lower() or "limit" in k.lower()},
        "erro": data.get("errors") if data.get("errors") else None,
    }

    if fixtures:
        dates = []
        for fx in fixtures:
            fd = fx.get("fixture", {}).get("date")
            if fd:
                dates.append(fd[:10])
        if dates:
            dates.sort()
            result_fixtures["data_mais_recente"] = dates[-1]
            today = date.today().isoformat()
            future = [d for d in dates if d >= today]
            if future:
                result_fixtures["proximo_jogo"] = future[0]

    results.append(result_fixtures)
    time.sleep(0.2)

    return results

# ─── football-data.org ───────────────────────────────────────────
def probe_footballdata(comp_key: str, comp: Dict) -> List[Dict]:
    if not FD_KEY or not comp.get("footballdata_code"):
        return [{
            "fonte": "football-data.org",
            "competicao": comp["nome_pt"],
            "endpoint": "N/A",
            "http_status": 0,
            "n_jogos": 0,
            "ignorado": True,
            "motivo": "Sem FOOTBALL_DATA_KEY ou código de competição não disponível no plano grátis",
        }]

    code = comp["footballdata_code"]
    headers = {"X-Auth-Token": FD_KEY}

    count_requests()
    resp = http_get(f"{FOOTBALLDATA_BASE}/competitions/{code}/matches", headers=headers, params={
        "dateFrom": (date.today() - __import__('datetime').timedelta(days=14)).isoformat(),
        "dateTo": (date.today() + __import__('datetime').timedelta(days=14)).isoformat(),
    })
    data = safe_json(resp)
    matches = data.get("matches", [])

    sample = matches[0] if matches else {}

    return [{
        "fonte": "football-data.org",
        "competicao": comp["nome_pt"],
        "endpoint": "matches",
        "http_status": resp.status_code,
        "n_jogos": len(matches),
        "tem_resultado": sample.get("score", {}).get("fullTime", {}).get("home") is not None,
        "tem_hora_utc": "utcDate" in sample,
        "tem_casa_fora": "name" in sample.get("homeTeam", {}) and "name" in sample.get("awayTeam", {}),
        "tem_ronda": "matchday" in sample,
        "tem_estado": "status" in sample,
        "tem_logos": "crest" in sample.get("homeTeam", {}) and "crest" in sample.get("awayTeam", {}),
        "data_mais_recente": None,
        "proximo_jogo": None,
        "epoca_devolvida": sample.get("season", {}).get("startDate", "")[:4] if sample.get("season") else "",
        "rate_limit_headers": {k: v for k, v in resp.headers.items() if "rate" in k.lower() or "limit" in k.lower()},
        "erro": data.get("error") if isinstance(data, dict) and data.get("error") else None,
    }]

# ─── ESPN ────────────────────────────────────────────────────────
def probe_espn(comp_key: str, comp: Dict) -> List[Dict]:
    slugs = comp.get("espn_slugs", [comp.get("espn_slug")])
    if not slugs or not slugs[0]:
        return [{
            "fonte": "ESPN (não oficial)",
            "competicao": comp["nome_pt"],
            "endpoint": "N/A",
            "http_status": 0,
            "n_jogos": 0,
            "ignorado": True,
            "motivo": "Slugs ESPN não conhecidos",
        }]

    results = []
    for slug in slugs:
        count_requests()
        resp = http_get(f"{ESPN_BASE}/{slug}/scoreboard")
        data = safe_json(resp)

        if resp.status_code == 400 or resp.status_code == 404:
            results.append({
                "fonte": "ESPN (não oficial)",
                "competicao": comp["nome_pt"],
                "endpoint": f"scoreboard ({slug})",
                "http_status": resp.status_code,
                "n_jogos": 0,
                "slug_testado": slug,
                "erro": str(resp.text)[:200],
            })
            continue

        events = data.get("events", [])
        sample = events[0] if events else {}
        competitions = sample.get("competitions", [{}])[0]
        competitors = competitions.get("competitors", [])
        home = next((c for c in competitors if c.get("homeAway") == "home"), {})
        away = next((c for c in competitors if c.get("homeAway") == "away"), {})
        status = competitions.get("status", {})
        state = status.get("type", {})

        results.append({
            "fonte": "ESPN (não oficial)",
            "competicao": comp["nome_pt"],
            "endpoint": f"scoreboard ({slug})",
            "http_status": resp.status_code,
            "n_jogos": len(events),
            "slug_testado": slug,
            "tem_resultado": "score" in home and home["score"] is not None,
            "tem_hora_utc": "date" in sample,
            "tem_casa_fora": "displayName" in home and "displayName" in away,
            "tem_ronda": False,
            "tem_estado": "state" in state,
            "tem_logos": "logo" in home.get("team", {}) and "logo" in away.get("team", {}),
            "data_mais_recente": None,
            "proximo_jogo": None,
            "epoca_devolvida": "",
            "rate_limit_headers": {},
            "erro": None if resp.status_code == 200 else str(resp.text)[:200],
        })

        # Se funcionou, para aqui (encontrou slug válido)
        if resp.status_code == 200 and events:
            break
        time.sleep(0.1)

    return results

# ─── Minuto em direto ────────────────────────────────────────────
def probe_live_minute() -> Dict:
    """Testa se há fonte gratuita fiável para minuto de jogo"""
    results = {"fontes_testadas": [], "conclusao": ""}

    # ESPN - testa se dá minuto (displayClock) - usa Champions que sabemos que funciona
    resp = http_get(f"{ESPN_BASE}/uefa.champions/scoreboard")
    data = safe_json(resp)
    events = data.get("events", [])
    live_events = [e for e in events if e.get("status", {}).get("type", {}).get("state") == "in"]
    if live_events:
        comp = live_events[0].get("competitions", [{}])[0]
        clock = comp.get("status", {}).get("displayClock")
        detail = comp.get("status", {}).get("type", {}).get("shortDetail")
        results["fontes_testadas"].append({
            "fonte": "ESPN",
            "tem_jogos_ao_vivo": True,
            "n_ao_vivo": len(live_events),
            "tem_relogio": bool(clock),
            "relogio_exemplo": clock,
            "detail_exemplo": detail,
        })
    else:
        results["fontes_testadas"].append({
            "fonte": "ESPN",
            "tem_jogos_ao_vivo": False,
            "nota": "Nenhum jogo ao vivo no momento do teste",
        })

    # API-Football - fixtures com status "live" (premium no plano grátis?)
    if AF_KEY:
        headers = {"x-apisports-key": AF_KEY}
        resp = http_get(f"{APIFOOTBALL_BASE}/fixtures", headers=headers, params={"live": "all"})
        data = safe_json(resp)
        fixtures = data.get("response", [])
        results["fontes_testadas"].append({
            "fonte": "API-Football",
            "tem_live_endpoint": True,
            "n_ao_vivo": len(fixtures),
            "nota": "Endpoint 'live=all' pode ser premium",
        })

    # TheSportsDB - livescore é premium
    results["fontes_testadas"].append({
        "fonte": "TheSportsDB",
        "tem_livescore": False,
        "nota": "Livescore é funcionalidade premium (pago)",
    })

    # Conclusão
    tem_fonte_gratuita = any(
        f.get("tem_relogio") or f.get("n_ao_vivo", 0) > 0
        for f in results["fontes_testadas"]
    )

    if tem_fonte_gratuita:
        results["conclusao"] = "EXISTE fonte gratuita para minuto (ESPN displayClock) - mas não oficial, pode mudar sem aviso"
    else:
        results["conclusao"] = "NÃO HÁ fonte gratuita fiável para minuto de jogo. ESPN não oficial é a única opção mas sem garantias."

    return results

# ─── Main ────────────────────────────────────────────────────────
def main():
    all_results = {
        "timestamp": now_iso(),
        "competicoes_testadas": list(COMPETITIONS.keys()),
        "resultados_por_fonte": {},
        "minuto_em_direto": {},
        "total_pedidos": 0,
    }

    print("🔍 A testar fontes para 5 competições novas...\n")

    # TheSportsDB
    print("📡 TheSportsDB (chave pública 123)...")
    tsdb_results = []
    for comp_key, comp in COMPETITIONS.items():
        print(f"  → {comp['nome_pt']} (ID={comp['thesportsdb_id']})")
        tsdb_results.extend(probe_thesportsdb(comp_key, comp))
    all_results["resultados_por_fonte"]["TheSportsDB"] = tsdb_results

    # API-Football
    print("\n📡 API-Football...")
    af_results = []
    for comp_key, comp in COMPETITIONS.items():
        print(f"  → {comp['nome_pt']} (ID={comp.get('apifootball_id', 'N/A')})")
        af_results.extend(probe_apifootball(comp_key, comp))
    all_results["resultados_por_fonte"]["API-Football"] = af_results

    # football-data.org
    print("\n📡 football-data.org...")
    fd_results = []
    for comp_key, comp in COMPETITIONS.items():
        print(f"  → {comp['nome_pt']} (código={comp.get('footballdata_code', 'N/A')})")
        fd_results.extend(probe_footballdata(comp_key, comp))
    all_results["resultados_por_fonte"]["football-data.org"] = fd_results

    # ESPN
    print("\n📡 ESPN (não oficial)...")
    espn_results = []
    for comp_key, comp in COMPETITIONS.items():
        print(f"  → {comp['nome_pt']} (slug={comp.get('espn_slug', 'N/A')})")
        espn_results.extend(probe_espn(comp_key, comp))
    all_results["resultados_por_fonte"]["ESPN"] = espn_results

    # Minuto em direto
    print("\n🕐 A testar minuto em direto...")
    all_results["minuto_em_direto"] = probe_live_minute()

    # Total pedidos
    all_results["total_pedidos"] = get_request_count()

    # ─── Gera Markdown para GITHUB_STEP_SUMMARY ──────────────────
    md = ["# 🔍 Probe de Fontes - 5 Competições Novas\n"]
    md.append(f"**Timestamp:** {all_results['timestamp']}  ")
    md.append(f"**Total de pedidos HTTP:** {all_results['total_pedidos']}\n")

    # Tabela por fonte × competição
    for fonte_name, resultados in all_results["resultados_por_fonte"].items():
        md.append(f"## {fonte_name}\n")
        md.append("| Competição | Endpoint | HTTP | Jogos | Resultado | Hora UTC | Casa/Fora | Ronda | Estado | Logos | Último jogo | Próximo | Época | Erro |")
        md.append("|---|---|---|---:|:---:|:---:|:---:|:---:|:---:|:---:|---|---|---|---|")

        for r in resultados:
            comp = r.get("competicao", "")
            ep = r.get("endpoint", "")
            http = r.get("http_status", 0)
            jogos = r.get("n_jogos", 0)
            res = "✅" if r.get("tem_resultado") else "❌"
            hora = "✅" if r.get("tem_hora_utc") else "❌"
            casa = "✅" if r.get("tem_casa_fora") else "❌"
            ronda = "✅" if r.get("tem_ronda") else "❌"
            estado = "✅" if r.get("tem_estado") else "❌"
            logos = "✅" if r.get("tem_logos") else "❌"
            ult = r.get("data_mais_recente") or "—"
            prox = r.get("proximo_jogo") or "—"
            epoca = r.get("epoca_devolvida") or "—"
            erro = r.get("erro") or (r.get("motivo") if r.get("ignorado") else "—")
            if len(erro) > 50: erro = erro[:47] + "..."

            md.append(f"| {comp} | {ep} | {http} | {jogos} | {res} | {hora} | {casa} | {ronda} | {estado} | {logos} | {ult} | {prox} | {epoca} | {erro} |")

        md.append("")

    # Minuto em direto
    md.append("## ⏱️ Minuto em Direto\n")
    for f in all_results["minuto_em_direto"]["fontes_testadas"]:
        md.append(f"**{f['fonte']}:**")
        for k, v in f.items():
            if k != "fonte":
                md.append(f"  - {k}: {v}")
        md.append("")
    md.append(f"**Conclusão:** {all_results['minuto_em_direto']['conclusao']}\n")

    # Rate limits
    md.append("## 📊 Rate Limits Observados\n")
    for fonte_name, resultados in all_results["resultados_por_fonte"].items():
        for r in resultados:
            rl = r.get("rate_limit_headers", {})
            if rl:
                md.append(f"- **{fonte_name}** ({r.get('competicao','')}/{r.get('endpoint','')}): {rl}")

    # Output
    summary_md = "\n".join(md)

    # Escreve para GITHUB_STEP_SUMMARY se existir
    github_summary = os.getenv("GITHUB_STEP_SUMMARY")
    if github_summary:
        with open(github_summary, "w", encoding="utf-8") as f:
            f.write(summary_md)
        print(f"\n✅ Sumário escrito em {github_summary}")
    else:
        # Local: imprime no stdout
        print("\n" + "="*80)
        print(summary_md)
        print("="*80)

    # Também guarda JSON para debug
    with open("probe-results.json", "w", encoding="utf-8") as f:
        json.dump(all_results, f, ensure_ascii=False, indent=2)
    print("📄 JSON completo guardado em probe-results.json")

if __name__ == "__main__":
    main()