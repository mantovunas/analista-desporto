import json

data = json.load(open('site/data/news.json'))
print('Total:', data['total'])
print('Updated:', data['updated_at'])

sources = {}
countries = {}
leagues = {}
for n in data['news']:
    sources[n.get('source', '')] = sources.get(n.get('source', ''), 0) + 1
    countries[n.get('source_country', '')] = countries.get(n.get('source_country', ''), 0) + 1
    for l in n.get('leagues', []):
        leagues[l] = leagues.get(l, 0) + 1

print('Sources:', sources)
print('Countries:', countries)
print('Leagues:', leagues)