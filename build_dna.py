#!/usr/bin/env python3
"""
build_dna.py — Calcula "Team DNA" (features táticas) a partir de CSVs de match stats
e gera historico/team_dna.json para o frontend.

Fontes:
- dados/*.csv (football-data.co.uk) — épocas anteriores
- historico/previsoes.csv — match stats da época atual (xG, posse, remates, etc.)

Output: historico/team_dna.json com estrutura:
{
  "teams": [
    {
      "name": "Benfica",
      "league": "Liga Portugal",
      "season": "2025/26",
      "home_away": "overall",
      "features": [...15-20 floats...],
      "meta": {"games": 28, "avg_xg": 1.85, "elo": 1850}
    },
    ...
  ],
  "feature_names": [...],
  "generated_at": "2026-11-29T12:00:00Z",
  "version": 1
}
"""

import os
import sys
import csv
import json
import glob
import math
from datetime import datetime
from collections import defaultdict
from pathlib import Path

# Config
DATA_DIR = Path("dados")
HIST_DIR = Path("historico")
OUTPUT_FILE = HIST_DIR / "team_dna.json"
MIN_GAMES = 8  # mínimo de jogos para calcular features fiáveis

# Mapeamento códigos football-data.co.uk -> nome da liga
LEAGUE_NAMES = {
    "E0": "Premier League",
    "E1": "Championship",
    "SP1": "La Liga",
    "SP2": "La Liga 2",
    "I1": "Serie A",
    "I2": "Serie B",
    "D1": "Bundesliga",
    "D2": "Bundesliga 2",
    "F1": "Ligue 1",
    "F2": "Ligue 2",
    "P1": "Liga Portugal",
    "N1": "Eredivisie",
    "B1": "Liga Bélgica",
    "SC0": "Liga Escócia",
    "T1": "Liga Turquia",
}

# Nomes das features (ordem fixa!)
FEATURE_NAMES = [
    # Posse / Controlo
    "possession_pct",
    "passes_per_possession",
    "progressive_passes_per_90",
    "progressive_carries_per_90",

    # Verticalidade / Pressing
    "ppda",                          # Passes Per Defensive Action (pressing intensity)
    "field_tilt",                    # % posse no terço final
    "final_third_entries_per_90",
    "passes_into_box_per_90",

    # Finalização
    "xg_per_shot",
    "shots_per_90",
    "shots_on_target_pct",
    "goals_per_shot",                # conversão bruta
    "xg_per_90",

    # Transições
    "counter_attacks_per_90",
    "directness",                    # velocidade de progressão (m/seg)
    "transition_goals_pct",          # % golos em transição

    # Bola parada
    "set_piece_xg_per_90",
    "corners_per_90",
    "aerial_duels_won_pct",

    # Defesa
    "interceptions_per_90",
    "tackles_in_first_third_per_90",
    "offsides_induced_per_90",       # linha alta
    "fouls_per_90",

    # Disciplina / Intensidade
    "yellow_cards_per_90",
    "red_cards_per_90",
    "aerial_duels_per_90",
]

# Normalização: para cada feature, (valor - média_liga) / std_liga
# Features onde MENOR é melhor (inverter sinal depois de normalizar)
INVERT_FEATURES = {
    "ppda",                          # PPDA baixo = pressing alto
    "fouls_per_90",
    "yellow_cards_per_90",
    "red_cards_per_90",
    "goals_per_shot",                # já é ratio, mas se for muito alto pode ser outlier
}


def parse_float(s, default=0.0):
    try:
        return float(s)
    except (ValueError, TypeError):
        return default


def parse_int(s, default=0):
    try:
        return int(float(s))
    except (ValueError, TypeError):
        return default


def load_co_uk_csvs(data_dir: Path, max_seasons: int = 3):
    """Lê todos os CSVs football-data.co.uk em dados/"""
    matches = []
    for csv_file in data_dir.glob("*.csv"):
        code = csv_file.stem.split("_")[0]  # ex: "E0_2025.csv" -> "E0"
        league = LEAGUE_NAMES.get(code, code)
        season = csv_file.stem.split("_")[-1] if "_" in csv_file.stem else "unknown"

        with open(csv_file, newline="", encoding="utf-8-sig", errors="replace") as f:
            reader = csv.DictReader(f)
            for row in reader:
                # Só jogos terminados com dados básicos
                if not row.get("FTHG") or not row.get("FTAG"):
                    continue
                try:
                    hg = int(row["FTHG"])
                    ag = int(row["FTAG"])
                except (KeyError, ValueError):
                    continue

                matches.append({
                    "league": league,
                    "league_code": code,
                    "season": season,
                    "date": row.get("Date", ""),
                    "home": row.get("HomeTeam", "").strip(),
                    "away": row.get("AwayTeam", "").strip(),
                    "hg": hg,
                    "ag": ag,
                    # Stats disponíveis nos CSVs co.uk (variam por época)
                    "hs": parse_int(row.get("HS")),      # home shots
                    "as": parse_int(row.get("AS")),      # away shots
                    "hst": parse_int(row.get("HST")),    # home shots on target
                    "ast": parse_int(row.get("AST")),    # away shots on target
                    "hc": parse_int(row.get("HC")),      # home corners
                    "ac": parse_int(row.get("AC")),      # away corners
                    "hf": parse_int(row.get("HF")),      # home fouls
                    "af": parse_int(row.get("AF")),      # away fouls
                    "hy": parse_int(row.get("HY")),      # home yellow
                    "ay": parse_int(row.get("AY")),      # away yellow
                    "hr": parse_int(row.get("HR")),      # home red
                    "ar": parse_int(row.get("AR")),      # away red
                })
    return matches


def load_previsoes_csv(hist_dir: Path):
    """Lê historico/previsoes.csv para stats da época atual (xG, posse, etc.)"""
    file = hist_dir / "previsoes.csv"
    if not file.exists():
        return []

    matches = []
    with open(file, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # Só jogos resolvidos (têm resultado)
            if row.get("estado") != "resolvida":
                continue
            try:
                hg = int(row.get("golos_casa", 0))
                ag = int(row.get("golos_fora", 0))
            except (ValueError, TypeError):
                continue

            matches.append({
                "league": row.get("liga", ""),
                "season": "current",
                "date": row.get("inicio_utc", ""),
                "home": row.get("casa", ""),
                "away": row.get("fora", ""),
                "hg": hg,
                "ag": ag,
                # Stats avançadas (podem não existir em épocas antigas)
                "xg_h": parse_float(row.get("xg_casa")),
                "xg_a": parse_float(row.get("xg_fora")),
                "possession_h": parse_float(row.get("possession_h")),
                "possession_a": parse_float(row.get("possession_a")),
                "shots_h": parse_int(row.get("shots_h")),
                "shots_a": parse_int(row.get("shots_a")),
                "shots_on_target_h": parse_int(row.get("shots_on_target_h")),
                "shots_on_target_a": parse_int(row.get("shots_on_target_a")),
                "passes_h": parse_int(row.get("passes_h")),
                "passes_a": parse_int(row.get("passes_a")),
                "progressive_passes_h": parse_int(row.get("progressive_passes_h")),
                "progressive_passes_a": parse_int(row.get("progressive_passes_a")),
                "interceptions_h": parse_int(row.get("interceptions_h")),
                "interceptions_a": parse_int(row.get("interceptions_a")),
                "tackles_h": parse_int(row.get("tackles_h")),
                "tackles_a": parse_int(row.get("tackles_a")),
                "fouls_h": parse_int(row.get("fouls_h")),
                "fouls_a": parse_int(row.get("fouls_a")),
                "corners_h": parse_int(row.get("corners_h")),
                "corners_a": parse_int(row.get("corners_a")),
                "yellow_h": parse_int(row.get("yellow_h")),
                "yellow_a": parse_int(row.get("yellow_a")),
                "red_h": parse_int(row.get("red_h")),
                "red_a": parse_int(row.get("red_a")),
            })
    return matches


def normalize_team_name(name: str) -> str:
    """Normaliza nome para matching entre fontes"""
    import unicodedata
    import re
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s.replace("'", ""))
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and)\b", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def compute_team_features(matches, team_name, league, season, home_away="overall"):
    """Calcula features táticas para uma equipa num conjunto de jogos"""
    # Filtra jogos da equipa
    team_matches = []
    for m in matches:
        if m["league"] != league or m["season"] != season:
            continue
        if home_away == "home" and m["home"] != team_name:
            continue
        if home_away == "away" and m["away"] != team_name:
            continue
        if home_away == "overall" and m["home"] != team_name and m["away"] != team_name:
            continue
        team_matches.append(m)

    if len(team_matches) < MIN_GAMES:
        return None

    n = len(team_matches)
    totals = defaultdict(float)

    for m in team_matches:
        is_home = (m["home"] == team_name)
        # Prefixo correto
        pf = "" if is_home else "a"  # vazio para home, 'a' para away? Não, nos nossos dados usamos _h/_a
        # Nos previsoes.csv usamos _h/_a; nos co.uk usamos h_/a_
        # Vamos padronizar: para cada stat, somamos home + away da equipa

    # Re-calcula de forma mais simples: itera e soma stats da equipa
    stats = defaultdict(float)
    for m in team_matches:
        is_home = (m["home"] == team_name)

        # Mapeia campos consoante a fonte
        if "xg_h" in m:  # previsoes.csv
            stats["xg"] += m["xg_h"] if is_home else m["xg_a"]
            stats["possession"] += m["possession_h"] if is_home else m["possession_a"]
            stats["shots"] += m["shots_h"] if is_home else m["shots_a"]
            stats["shots_on_target"] += m["shots_on_target_h"] if is_home else m["shots_on_target_a"]
            stats["passes"] += m["passes_h"] if is_home else m["passes_a"]
            stats["progressive_passes"] += m["progressive_passes_h"] if is_home else m["progressive_passes_a"]
            stats["interceptions"] += m["interceptions_h"] if is_home else m["interceptions_a"]
            stats["tackles"] += m["tackles_h"] if is_home else m["tackles_a"]
            stats["fouls"] += m["fouls_h"] if is_home else m["fouls_a"]
            stats["corners"] += m["corners_h"] if is_home else m["corners_a"]
            stats["yellow"] += m["yellow_h"] if is_home else m["yellow_a"]
            stats["red"] += m["red_h"] if is_home else m["red_a"]
        else:  # football-data.co.uk
            stats["shots"] += m["hs"] if is_home else m["as"]
            stats["shots_on_target"] += m["hst"] if is_home else m["ast"]
            stats["corners"] += m["hc"] if is_home else m["ac"]
            stats["fouls"] += m["hf"] if is_home else m["af"]
            stats["yellow"] += m["hy"] if is_home else m["ay"]
            stats["red"] += m["hr"] if is_home else m["ar"]
            # xG não disponível nos CSVs antigos — estimamos
            stats["xg"] += (m["hg"] if is_home else m["ag"]) * 0.95  # proxy grosseiro

        stats["goals"] += m["hg"] if is_home else m["ag"]
        stats["goals_conceded"] += m["ag"] if is_home else m["hg"]
        stats["games"] += 1

    # Médias por 90 min
    for k in list(stats.keys()):
        if k != "games":
            stats[k] = stats[k] / stats["games"]

    # Features derivadas
    feats = {}
    # Posse / Controlo
    feats["possession_pct"] = stats.get("possession", 50.0)
    feats["passes_per_possession"] = stats.get("passes", 400) / max(1, stats.get("possession", 50)) * 100
    feats["progressive_passes_per_90"] = stats.get("progressive_passes", 50)
    feats["progressive_carries_per_90"] = stats.get("progressive_passes", 50) * 0.3  # proxy

    # Verticalidade / Pressing
    # PPDA ≈ (passes permitidos + passes feitos) / (tackles + intercepções) no terço defensivo
    # Simplificado: passes adversário / (tackles + intercepções)
    opp_passes = 400 - stats.get("passes", 200)  # muito grosseiro
    def_actions = stats.get("tackles", 15) + stats.get("interceptions", 10)
    feats["ppda"] = opp_passes / max(1, def_actions)
    feats["field_tilt"] = stats.get("possession", 50) * 0.6 + stats.get("shots", 12) * 1.5  # proxy
    feats["final_third_entries_per_90"] = stats.get("progressive_passes", 50) * 0.4 + stats.get("corners", 5) * 2
    feats["passes_into_box_per_90"] = stats.get("shots", 12) * 0.8  # proxy

    # Finalização
    shots = max(1, stats.get("shots", 10))
    feats["xg_per_shot"] = stats.get("xg", 1.2) / shots
    feats["shots_per_90"] = shots
    feats["shots_on_target_pct"] = stats.get("shots_on_target", 4) / shots * 100
    feats["goals_per_shot"] = stats.get("goals", 1.3) / shots
    feats["xg_per_90"] = stats.get("xg", 1.2)

    # Transições
    feats["counter_attacks_per_90"] = stats.get("progressive_passes", 50) * 0.15  # proxy
    feats["directness"] = stats.get("progressive_passes", 50) / max(1, stats.get("passes", 300)) * 100
    feats["transition_goals_pct"] = 0.25  # placeholder

    # Bola parada
    feats["set_piece_xg_per_90"] = stats.get("corners", 5) * 0.03  # ~0.03 xG/canto
    feats["corners_per_90"] = stats.get("corners", 5)
    # Duels aéreos ganhos — proxy: corners + gols de cabeça estimados
    feats["aerial_duels_won_pct"] = 50.0  # placeholder

    # Defesa
    feats["interceptions_per_90"] = stats.get("interceptions", 10)
    feats["tackles_in_first_third_per_90"] = stats.get("tackles", 15) * 0.3  # ~30% no 1º terço
    feats["offsides_induced_per_90"] = 1.5  # placeholder
    feats["fouls_per_90"] = stats.get("fouls", 12)

    # Disciplina
    feats["yellow_cards_per_90"] = stats.get("yellow", 1.5)
    feats["red_cards_per_90"] = stats.get("red", 0.05)
    feats["aerial_duels_per_90"] = stats.get("corners", 5) * 2  # proxy

    # Inverte features onde menor é melhor
    for f in INVERT_FEATURES:
        if f in feats:
            feats[f] = -feats[f]

    return feats, stats["games"], stats.get("xg", 0)


def build_all_dna():
    print("A carregar dados...")

    # 1. Carrega CSVs football-data.co.uk (épocas anteriores)
    co_uk_matches = load_co_uk_csvs(DATA_DIR)
    print(f"  football-data.co.uk: {len(co_uk_matches)} jogos")

    # 2. Carrega previsoes.csv (época atual com stats avançadas)
    prev_matches = load_previsoes_csv(HIST_DIR)
    print(f"  previsoes.csv: {len(prev_matches)} jogos resolvidos")

    all_matches = co_uk_matches + prev_matches

    # 3. Identifica equipas únicas por liga/época
    teams_by_league_season = defaultdict(lambda: defaultdict(set))
    for m in all_matches:
        teams_by_league_season[m["league"]][m["season"]].add(m["home"])
        teams_by_league_season[m["league"]][m["season"]].add(m["away"])

    # 4. Calcula features para cada equipa
    all_dna = []
    feature_stats = defaultdict(list)  # para normalização posterior

    for league, seasons in teams_by_league_season.items():
        for season, teams in seasons.items():
            print(f"  Processando {league} {season} ({len(teams)} equipas)...")

            # Filtra jogos desta liga/época
            lg_matches = [m for m in all_matches if m["league"] == league and m["season"] == season]

            for team in sorted(teams):
                # overall
                result = compute_team_features(lg_matches, team, league, season, "overall")
                if result:
                    feats, games, avg_xg = result
                    # Guarda para normalização
                    for fname, val in feats.items():
                        feature_stats[fname].append(val)

                    all_dna.append({
                        "name": team,
                        "league": league,
                        "season": season,
                        "home_away": "overall",
                        "features": [feats.get(f, 0.0) for f in FEATURE_NAMES],
                        "meta": {"games": games, "avg_xg": avg_xg, "elo": None}
                    })

                # home
                result = compute_team_features(lg_matches, team, league, season, "home")
                if result:
                    feats, games, avg_xg = result
                    all_dna.append({
                        "name": team,
                        "league": league,
                        "season": season,
                        "home_away": "home",
                        "features": [feats.get(f, 0.0) for f in FEATURE_NAMES],
                        "meta": {"games": games, "avg_xg": avg_xg, "elo": None}
                    })

                # away
                result = compute_team_features(lg_matches, team, league, season, "away")
                if result:
                    feats, games, avg_xg = result
                    all_dna.append({
                        "name": team,
                        "league": league,
                        "season": season,
                        "home_away": "away",
                        "features": [feats.get(f, 0.0) for f in FEATURE_NAMES],
                        "meta": {"games": games, "avg_xg": avg_xg, "elo": None}
                    })

    print(f"\nTotal TeamDNA entries: {len(all_dna)}")

    # 5. Normalização por liga (z-score dentro de cada liga)
    # Agrupa índices por liga
    league_indices = defaultdict(list)
    for i, dna in enumerate(all_dna):
        league_indices[dna["league"]].append(i)

    n_features = len(FEATURE_NAMES)
    for league, indices in league_indices.items():
        if len(indices) < 2:
            continue
        # Média e std por feature
        means = [0.0] * n_features
        stds = [0.0] * n_features
        for i in indices:
            for j, val in enumerate(all_dna[i]["features"]):
                means[j] += val
        for j in range(n_features):
            means[j] /= len(indices)
        for i in indices:
            for j, val in enumerate(all_dna[i]["features"]):
                diff = val - means[j]
                stds[j] += diff * diff
        for j in range(n_features):
            stds[j] = math.sqrt(stds[j] / len(indices))
            if stds[j] < 1e-6:
                stds[j] = 1.0
        # Normaliza
        for i in indices:
            for j in range(n_features):
                all_dna[i]["features"][j] = (all_dna[i]["features"][j] - means[j]) / stds[j]

    # 6. Output
    output = {
        "teams": all_dna,
        "feature_names": FEATURE_NAMES,
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "version": 1,
        "min_games": MIN_GAMES,
    }

    HIST_DIR.mkdir(exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, separators=(",", ":"))
    print(f"\n✅ Gerado: {OUTPUT_FILE} ({len(all_dna)} equipas, {n_features} features)")
    print(f"   Tamanho: {OUTPUT_FILE.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    build_all_dna()