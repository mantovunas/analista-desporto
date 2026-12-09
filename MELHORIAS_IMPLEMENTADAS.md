# Melhorias Implementadas - Radar do Golo

## 1. Aba "Hoje" - Apenas jogos de hoje (não dos próximos dias)
**Arquivo:** `index.html` - função `renderHoje()`

### Alterações:
- Removido o filtro de "próximos 7 dias" que trazia jogos futuros
- Agora mostra **apenas jogos do dia atual** (fuso horário Lisboa)
- Adicionado suporte para jogos de outras ligas (DATA.X - Brasileirão, etc.)
- Mantém o "Jogo do dia" apenas para jogos de hoje com probabilidades
- Previsões estatísticas aplicadas a todos os jogos de hoje sem previsão do bot

### Fontes de dados combinadas para "Hoje":
1. **DATA.P** - Jogos analisados pelo bot (previsoes.csv)
2. **DATA.J** - Competições europeias (Champions, Europa, Conference) - apenas hoje
3. **DATA.G** - Fixtures completos (fixtures.csv) - apenas hoje
4. **DATA.X** - Outras ligas (outras_ligas.csv - Brasileirão, etc.) - apenas hoje agendados

---

## 2. Aba "Ligas" - Calendário completo por liga
**Arquivo:** `index.html` - função `renderLigas()` e `renderJogoLigas()`

### Alterações:
- **Corrigido bug** nas competições europeias: o jogo não tem campo `liga`, agora usa `comp.competicao`
- **Reorganizado para agrupar por Liga** (em vez de apenas por jornada)
- Quando "Todas" selecionado, ordena ligas por número de jogos (mais jogos primeiro)
- Dentro de cada liga, agrupa por jornada ordenada numericamente/por data
- Mostra jogos **terminados** com placar e jogos **futuros** com horário
- Labels indicando fonte: (analisado), (calendário), (europa)
- Mensagem amigável quando não há jogos para a liga selecionada

### Fontes de dados:
1. **DATA.P** - Jogos analisados
2. **DATA.X** - Outras ligas (resultados + agendados)
3. **DATA.G** - Fixtures completos da época
4. **DATA.J** - Competições europeias (Champions, Europa, Conference, Liga 2, Liga 3)

---

## 3. Máximo de Ligas e Jogos Gratuitos
**Arquivo:** `bot.py` - constantes `LEAGUES`, `EXTRA_LEAGUES`, `AF_LEAGUES`, `LEAGUE_ICON`

### Novas ligas adicionadas (todas gratuitas no football-data.org):

| Código | Liga | Odds API Key | API-Football ID |
|--------|------|--------------|-----------------|
| **SCO** | Scottish Premiership | soccer_scotland_prem | 179 |
| **EL1** | Liga 1 Roménia | soccer_romania_liga_1 | 107 |
| **PL1** | Polish Ekstraklasa | soccer_poland_ekstraklasa | 186 |
| **CL1** | Liga 1 Colômbia | soccer_colombia_primera_a | 144 |
| **ARG** | Liga Profissional Argentina | soccer_argentina_primera_division | 128 |
| **MLS** | Major League Soccer | soccer_usa_mls | 253 |

### Total de ligas agora: **16 ligas** (antes 10)
- **Com modelo + mercado:** Liga Portugal, Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Championship, Eredivisie, Scottish Premiership, Liga 1 Roménia, Polish Ekstraklasa, Liga 1 Colômbia, Liga Argentina, MLS
- **Apenas mercado (sem modelo):** Champions League, Liga das Nações
- **Apenas resultados (site):** Brasileirão + todas acima

### Ícones adicionados para as novas ligas:
- 🏴 Scottish Premiership
- 🇷🇴 Liga 1 Roménia
- 🇵🇱 Polish Ekstraklasa
- 🇨🇴 Liga 1 Colômbia
- 🇦🇷 Liga Profissional Argentina
- 🇺🇸 Major League Soccer

---

## 4. Correções Técnicas

### Aba "Hoje":
- `dayKey()` usado consistentemente para comparação de datas (fuso Lisboa)
- Deduplicação de jogos entre fontes usando Set
- Ordenação cronológica única

### Aba "Ligas":
- Corrigido acesso a `comp.competicao` em vez de `j.liga` (inexistente)
- Campo `data` vs `data_utc` tratado corretamente por fonte
- Filtro por liga funcional com chips interativos

---

## Resumo de Arquivos Modificados

1. **index.html**
   - `renderHoje()` - apenas jogos de hoje
   - `renderLigas()` - agrupamento por liga, correção competições europeias
   - `renderJogoLigas()` - mostra resultados terminados + futuros

2. **bot.py**
   - `LEAGUES` - +6 ligas gratuitas
   - `H2H_ONLY` - novas ligas sem histórico
   - `EXTRA_LEAGUES` - novas ligas apenas resultados
   - `AF_LEAGUES` - IDs API-Football para lesões
   - `LEAGUE_ICON` - emojis para novas ligas

---

## Próximos Passos Sugeridos

1. **Testar** as novas ligas no bot (verificar se Odds API tem cobertura)
2. **Adicionar** CO_UK codes se houver CSVs históricos para as novas ligas
3. **Monitorar** rate limits com mais ligas (ODDS_API_KEY: 500/dia)
4. **Considerar** cache mais agressivo para fixtures.csv (já tem época completa)