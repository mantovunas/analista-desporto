#!/usr/bin/env python3
"""Test Bzzoiro API connection"""
import os
import sys
import requests

# Load token from .env
token = None
with open(".env") as f:
    for line in f:
        if line.startswith("BZZOIRO_TOKEN="):
            token = line.strip().split("=", 1)[1]
            break

if not token:
    print("❌ BZZOIRO_TOKEN not found in .env")
    sys.exit(1)

print(f"✅ Token loaded: {token[:10]}...")

BASE_URL = "https://sports.bzzoiro.com/api/v2"
HEADERS = {"Authorization": f"Token {token}"}

# Test leagues endpoint
resp = requests.get(f"{BASE_URL}/leagues/", headers=HEADERS, timeout=30)
if resp.status_code != 200:
    print(f"❌ API error: {resp.status_code} - {resp.text[:200]}")
    sys.exit(1)

data = resp.json()
leagues = data.get("results", [])
print(f"✅ Leagues found: {len(leagues)}")

# Check our 7 target leagues
target_names = ['Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1', 'Liga Portugal', 'Eredivisie']
found = 0
for l in leagues:
    if l.get("name") in target_names and l.get("current_season"):
        print(f"  ✅ {l['name']} (id={l['id']}, country={l.get('country')}, season={l.get('current_season', {}).get('id')})")
        found += 1

if found == 0:
    print("⚠️ None of the 7 target leagues found with current season")
    # Show all leagues with seasons
    for l in leagues:
        if l.get("current_season"):
            print(f"  - {l['name']} (id={l['id']}, country={l.get('country')})")
else:
    print(f"\n🎯 Found {found}/7 target leagues")