#!/usr/bin/env python3
"""
Fetch correct club badges from TheSportsDB and ESPN APIs.
Replaces incorrect emblems in icons/clubs/ with correct ones.
"""
import os
import sys
import json
import requests
from pathlib import Path
from urllib.parse import quote

CLUBS_DIR = Path("icons/clubs")
OUTPUT_CORRECTED = "emblemas_corrigidos.txt"
OUTPUT_STILL_WRONG = "emblemas_ainda_errados.txt"

# List of incorrect files from the task
INCORRECT_FILES = [
    "ajax.png",
    "alaves.png",
    "asteras_tripolis.png",
    "athletic_bilbao.png",
    "atlanta united.png",
    "az_alkmaar.png",
    "benfica.png",
    "birmingham.png",
    "blackburn.png",
    "bologna.png",
    "brest.png",
    "celta.png",
    "cf montreal.png",
    "chicago fire.png",
    "derby.png",
    "dynamo kyiv.png",
    "espanol.png",
    "espanyol barcelona.png",
    "farul constanta.png",
    "fc cincinnati.png",
    "fc_barcelona.png",
    "feyenoord_rotterdam.png",
    "fiorentina.png",
    "getafe_cf.png",
    "hoffenheim.png",
    "inter milan.png",
    "inter.png",
    "jagiellonia_bialystok.png",
    "lask linz.png",
    "lausanne.png",
    "lazio.png",
    "leixoes.png",
    "leverkusen.png",
    "levski sofia.png",
    "lyon.png",
    "m'gladbach.png",
    "mainz.png",
    "marseille.png",
    "nacional.png",
    "norwich.png",
    "ofi_crete.png",
    "olympique marseille.png",
    "oud heverlee leuven.png",
    "preston.png",
    "real salt lake.png",
    "real_sociedad.png",
    "rennes.png",
    "sevilla_fc.png",
    "sheffield weds.png",
    "slavia_prague.png",
    "sp braga.png",
    "sporting kansas city.png",
    "st_gallen.png",
    "stoke.png",
    "swansea.png",
    "union berlin.png",
    "union saint gilloise.png",
    "valencia_cf.png",
    "vancouver whitecaps.png",
    "vitoria_guimaraes.png",
    "voluntari.png",
    "west brom.png",
    "young_boys.png",
    "zenit.png",
]

# Mapping of filename to club name for TheSportsDB/ESPN search
CLUB_SEARCH_NAMES = {
    "ajax.png": "AFC Ajax",
    "alaves.png": "Deportivo Alavés",
    "asteras_tripolis.png": "Asteras Tripolis",
    "athletic_bilbao.png": "Athletic Bilbao",
    "atlanta united.png": "Atlanta United FC",
    "az_alkmaar.png": "AZ Alkmaar",
    "benfica.png": "SL Benfica",
    "birmingham.png": "Birmingham City",
    "blackburn.png": "Blackburn Rovers",
    "bologna.png": "Bologna FC 1909",
    "brest.png": "Stade Brestois 29",
    "celta.png": "Celta de Vigo",
    "cf montreal.png": "CF Montréal",
    "chicago fire.png": "Chicago Fire FC",
    "derby.png": "Derby County",
    "dynamo kyiv.png": "Dynamo Kyiv",
    "espanol.png": "RCD Espanyol",
    "espanyol barcelona.png": "RCD Espanyol",
    "farul constanta.png": "Farul Constanța",
    "fc cincinnati.png": "FC Cincinnati",
    "fc_barcelona.png": "FC Barcelona",
    "feyenoord_rotterdam.png": "Feyenoord Rotterdam",
    "fiorentina.png": "ACF Fiorentina",
    "getafe_cf.png": "Getafe CF",
    "hoffenheim.png": "TSG Hoffenheim",
    "inter milan.png": "Inter Milan",
    "inter.png": "Inter Milan",
    "jagiellonia_bialystok.png": "Jagiellonia Białystok",
    "lask linz.png": "LASK Linz",
    "lausanne.png": "FC Lausanne-Sport",
    "lazio.png": "SS Lazio",
    "leixoes.png": "Leixões SC",
    "leverkusen.png": "Bayer Leverkusen",
    "levski sofia.png": "Levski Sofia",
    "lyon.png": "Olympique Lyonnais",
    "m'gladbach.png": "Borussia Mönchengladbach",
    "mainz.png": "1. FSV Mainz 05",
    "marseille.png": "Olympique de Marseille",
    "nacional.png": "CD Nacional",
    "norwich.png": "Norwich City",
    "ofi_crete.png": "OFI Crete",
    "olympique marseille.png": "Olympique de Marseille",
    "oud heverlee leuven.png": "Oud-Heverlee Leuven",
    "preston.png": "Preston North End",
    "real salt lake.png": "Real Salt Lake",
    "real_sociedad.png": "Real Sociedad",
    "rennes.png": "Stade Rennais FC",
    "sevilla_fc.png": "Sevilla FC",
    "sheffield weds.png": "Sheffield Wednesday",
    "slavia_prague.png": "SK Slavia Prague",
    "sp braga.png": "SC Braga",
    "sporting kansas city.png": "Sporting Kansas City",
    "st_gallen.png": "FC St. Gallen",
    "stoke.png": "Stoke City",
    "swansea.png": "Swansea City",
    "union berlin.png": "1. FC Union Berlin",
    "union saint gilloise.png": "Union Saint-Gilloise",
    "valencia_cf.png": "Valencia CF",
    "vancouver whitecaps.png": "Vancouver Whitecaps FC",
    "vitoria_guimaraes.png": "Vitória de Guimarães",
    "voluntari.png": "FC Voluntari",
    "west brom.png": "West Bromwich Albion",
    "young_boys.png": "BSC Young Boys",
    "zenit.png": "Zenit Saint Petersburg",
}

# ESPN league mappings for team lookup - using correct ESPN league IDs
ESPN_LEAGUES = {
    "AFC Ajax": ["ned.1"],
    "Deportivo Alavés": ["esp.1"],
    "Asteras Tripolis": ["gre.1"],
    "Athletic Bilbao": ["esp.1"],
    "Atlanta United FC": ["usa.1"],
    "AZ Alkmaar": ["ned.1"],
    "SL Benfica": ["por.1"],
    "Birmingham City": ["eng.1", "eng.2"],
    "Blackburn Rovers": ["eng.1", "eng.2"],
    "Bologna FC 1909": ["ita.1"],
    "Stade Brestois 29": ["fra.1"],
    "Celta de Vigo": ["esp.1"],
    "CF Montréal": ["usa.1"],
    "Chicago Fire FC": ["usa.1"],
    "Derby County": ["eng.1", "eng.2"],
    "Dynamo Kyiv": [],  # No UKR league in ESPN
    "RCD Espanyol": ["esp.1"],
    "Farul Constanța": [],  # No ROM league in ESPN
    "FC Cincinnati": ["usa.1"],
    "FC Barcelona": ["esp.1"],
    "Feyenoord Rotterdam": ["ned.1"],
    "ACF Fiorentina": ["ita.1"],
    "Getafe CF": ["esp.1"],
    "TSG Hoffenheim": ["ger.1"],
    "Inter Milan": ["ita.1"],
    "Jagiellonia Białystok": [],  # No POL league in ESPN
    "LASK Linz": ["aut.1"],
    "FC Lausanne-Sport": ["sui.1"],
    "SS Lazio": ["ita.1"],
    "Leixões SC": ["por.1"],
    "Bayer Leverkusen": ["ger.1"],
    "Levski Sofia": ["bul.1"],  # May not work
    "Olympique Lyonnais": ["fra.1"],
    "Borussia Mönchengladbach": ["ger.1"],
    "1. FSV Mainz 05": ["ger.1"],
    "Olympique de Marseille": ["fra.1"],
    "CD Nacional": ["por.1"],
    "Norwich City": ["eng.1", "eng.2"],
    "OFI Crete": ["gre.1"],
    "Oud-Heverlee Leuven": ["bel.1"],
    "Preston North End": ["eng.1", "eng.2"],
    "Real Salt Lake": ["usa.1"],
    "Real Sociedad": ["esp.1"],
    "Stade Rennais FC": ["fra.1"],
    "Sevilla FC": ["esp.1"],
    "Sheffield Wednesday": ["eng.1", "eng.2"],
    "SK Slavia Prague": ["cze.1"],
    "SC Braga": ["por.1"],
    "Sporting Kansas City": ["usa.1"],
    "FC St. Gallen": ["sui.1"],
    "Stoke City": ["eng.1", "eng.2"],
    "Swansea City": ["eng.1", "eng.2"],
    "1. FC Union Berlin": ["ger.1"],
    "Union Saint-Gilloise": ["bel.1"],
    "Valencia CF": ["esp.1"],
    "Vancouver Whitecaps FC": ["usa.1"],
    "Vitória de Guimarães": ["por.1"],
    "FC Voluntari": [],  # No ROM league in ESPN
    "West Bromwich Albion": ["eng.1", "eng.2"],
    "BSC Young Boys": ["sui.1"],
    "Zenit Saint Petersburg": ["rus.1"],
}

# Alternative names for ESPN search
ESPN_ALT_NAMES = {
    "AFC Ajax": ["Ajax", "Ajax Amsterdam"],
    "Deportivo Alavés": ["Alaves", "Deportivo Alaves"],
    "Athletic Bilbao": ["Athletic Club", "Athletic"],
    "AZ Alkmaar": ["AZ"],
    "SL Benfica": ["Benfica"],
    "Birmingham City": ["Birmingham"],
    "Blackburn Rovers": ["Blackburn"],
    "Bologna FC 1909": ["Bologna"],
    "Stade Brestois 29": ["Brest"],
    "Celta de Vigo": ["Celta Vigo", "Celta"],
    "CF Montréal": ["Montreal", "CF Montreal"],
    "Chicago Fire FC": ["Chicago Fire"],
    "Derby County": ["Derby"],
    "Dynamo Kyiv": ["Dynamo Kiev"],
    "RCD Espanyol": ["Espanyol", "RCD Espanyol Barcelona"],
    "Farul Constanța": ["Farul Constanta"],
    "FC Barcelona": ["Barcelona", "Barca"],
    "Feyenoord Rotterdam": ["Feyenoord"],
    "ACF Fiorentina": ["Fiorentina"],
    "Getafe CF": ["Getafe"],
    "TSG Hoffenheim": ["Hoffenheim"],
    "Inter Milan": ["Inter", "Internazionale"],
    "LASK Linz": ["LASK"],
    "FC Lausanne-Sport": ["Lausanne", "Lausanne-Sport"],
    "SS Lazio": ["Lazio"],
    "Leixões SC": ["Leixoes"],
    "Bayer Leverkusen": ["Leverkusen"],
    "Levski Sofia": ["Levski"],
    "Olympique Lyonnais": ["Lyon", "OL"],
    "Borussia Mönchengladbach": ["Monchengladbach", "Gladbach"],
    "1. FSV Mainz 05": ["Mainz", "FSV Mainz"],
    "Olympique de Marseille": ["Marseille", "OM"],
    "CD Nacional": ["Nacional", "Nacional Madeira"],
    "Norwich City": ["Norwich"],
    "OFI Crete": ["OFI"],
    "Oud-Heverlee Leuven": ["OH Leuven", "Leuven"],
    "Preston North End": ["Preston", "PNE"],
    "Real Sociedad": ["Sociedad"],
    "Stade Rennais FC": ["Rennes", "Stade Rennais"],
    "Sevilla FC": ["Sevilla"],
    "Sheffield Wednesday": ["Sheffield Wed", "Wednesday"],
    "SK Slavia Prague": ["Slavia Prague", "Slavia"],
    "SC Braga": ["Braga", "SC Braga"],
    "Sporting Kansas City": ["SKC", "Sporting KC"],
    "FC St. Gallen": ["St. Gallen", "St Gallen"],
    "Stoke City": ["Stoke"],
    "Swansea City": ["Swansea"],
    "1. FC Union Berlin": ["Union Berlin"],
    "Union Saint-Gilloise": ["Union SG", "Union Saint Gilloise"],
    "Valencia CF": ["Valencia"],
    "Vancouver Whitecaps FC": ["Whitecaps", "Vancouver"],
    "Vitória de Guimarães": ["Vitoria Guimaraes", "Guimaraes", "Vitoria SC"],
    "FC Voluntari": ["Voluntari"],
    "West Bromwich Albion": ["West Brom", "WBA"],
    "BSC Young Boys": ["Young Boys", "YB"],
    "Zenit Saint Petersburg": ["Zenit", "Zenit St Petersburg"],
}

def fetch_from_thesportsdb(club_name):
    """Fetch badge from TheSportsDB API."""
    url = f"https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t={quote(club_name)}"
    try:
        response = requests.get(url, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("teams") and len(data["teams"]) > 0:
                team = data["teams"][0]
                badge_url = team.get("strBadge")
                if badge_url:
                    return badge_url, team.get("strTeam", "")
    except Exception as e:
        print(f"  TheSportsDB error for {club_name}: {e}")
    return None, ""

def fetch_from_espn(club_name):
    """Fetch badge from ESPN API."""
    leagues = ESPN_LEAGUES.get(club_name, [])
    alt_names = ESPN_ALT_NAMES.get(club_name, [club_name])
    all_names = [club_name] + alt_names

    for league in leagues:
        url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league}/teams"
        try:
            response = requests.get(url, timeout=10)
            if response.status_code == 200:
                data = response.json()
                if "sports" in data and len(data["sports"]) > 0:
                    for league_data in data["sports"][0].get("leagues", []):
                        for team in league_data.get("teams", []):
                            team_info = team.get("team", {})
                            display_name = team_info.get("displayName", "").lower()
                            name = team_info.get("name", "").lower()
                            short_name = team_info.get("shortDisplayName", "").lower()
                            abbreviation = team_info.get("abbreviation", "").lower()

                            for search_name in all_names:
                                search_lower = search_name.lower()
                                if (search_lower == display_name or search_lower == name or
                                    search_lower == short_name or search_lower == abbreviation or
                                    search_lower in display_name or display_name in search_lower):
                                    team_id = team_info.get("id")
                                    if team_id:
                                        badge_url = f"https://a.espncdn.com/i/teamlogos/soccer/500/{team_id}.png"
                                        return badge_url, team_info.get("displayName", "")
        except Exception as e:
            print(f"  ESPN error for {club_name} in {league}: {e}")
    return None, ""

def download_image(url, filepath):
    """Download image from URL and save to filepath."""
    try:
        response = requests.get(url, timeout=15, headers={"User-Agent": "Mozilla/5.0"})
        if response.status_code == 200:
            # Verify it's an image
            content_type = response.headers.get("Content-Type", "")
            if "image" in content_type or url.endswith(".png") or url.endswith(".jpg"):
                with open(filepath, "wb") as f:
                    f.write(response.content)
                return True
    except Exception as e:
        print(f"  Download error: {e}")
    return False

def verify_badge(filepath, expected_club):
    """Basic verification - check file exists and has reasonable size."""
    if os.path.exists(filepath):
        size = os.path.getsize(filepath)
        # PNG badges should be at least a few KB
        if size > 1000:
            return True
    return False

def main():
    corrected = []
    still_wrong = []

    for filename in INCORRECT_FILES:
        club_name = CLUB_SEARCH_NAMES.get(filename)
        if not club_name:
            print(f"⚠ No search name for {filename}")
            still_wrong.append(filename)
            continue

        print(f"\n{'='*60}")
        print(f"Processing: {filename} -> {club_name}")

        filepath = CLUBS_DIR / filename

        # Try ESPN first (more reliable for correct badges)
        badge_url, found_name = fetch_from_espn(club_name)
        source = "ESPN"

        if not badge_url:
            # Try TheSportsDB as fallback
            badge_url, found_name = fetch_from_thesportsdb(club_name)
            source = "TheSportsDB"

        if badge_url:
            print(f"  Found badge from {source}: {badge_url}")
            print(f"  Found name: {found_name}")

            # Verify the found name matches expected
            # (case-insensitive, allow partial matches)
            expected_lower = club_name.lower()
            found_lower = found_name.lower() if found_name else ""

            # Special cases where names differ slightly but are the same club
            special_matches = {
                "celta de vigo": ["gran peña", "celta vigo", "celta"],
                "rcd espanyol": ["barcelona", "espanyol", "rcd espanyol barcelona"],
                "fc lausanne-sport": ["lausanne sports", "lausanne"],
                "sk slavia prague": ["slavia prague", "slavia"],
                "sc braga": ["braga"],
                "vitoria de guimarães": ["vitoria guimaraes", "guimaraes", "vitoria sc"],
                "cd nacional": ["nacional", "c.d. nacional"],
                "fc lyon": ["lyon", "olympique lyonnais"],
            }

            name_match = False
            # Check special cases
            for key, variations in special_matches.items():
                if key in expected_lower:
                    if any(v in found_lower for v in variations):
                        name_match = True
                        break

            if not name_match:
                # Standard matching
                name_match = (expected_lower in found_lower or found_lower in expected_lower or
                             any(word in found_lower for word in expected_lower.split() if len(word) > 3))

            if name_match or not found_name:
                # Download the badge
                if download_image(badge_url, filepath):
                    if verify_badge(filepath, club_name):
                        print(f"  ✓ Successfully downloaded and saved")
                        corrected.append(f"{filename} ({club_name}) from {source}")
                    else:
                        print(f"  ✗ Downloaded file too small/corrupt")
                        still_wrong.append(f"{filename} ({club_name}) - download corrupt")
                else:
                    print(f"  ✗ Failed to download")
                    still_wrong.append(f"{filename} ({club_name}) - download failed")
            else:
                print(f"  ✗ Name mismatch: expected '{club_name}', got '{found_name}'")
                still_wrong.append(f"{filename} ({club_name}) - name mismatch: {found_name}")
        else:
            print(f"  ✗ No badge found from either source")
            still_wrong.append(f"{filename} ({club_name}) - not found")

    # Write results
    with open(OUTPUT_CORRECTED, "w", encoding="utf-8") as f:
        f.write("\n".join(corrected))

    with open(OUTPUT_STILL_WRONG, "w", encoding="utf-8") as f:
        f.write("\n".join(still_wrong))

    print(f"\n{'='*60}")
    print(f"SUMMARY:")
    print(f"  Corrected: {len(corrected)}")
    print(f"  Still wrong: {len(still_wrong)}")
    print(f"\nCorrected list saved to {OUTPUT_CORRECTED}")
    print(f"Still wrong list saved to {OUTPUT_STILL_WRONG}")

if __name__ == "__main__":
    main()