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
- **Agrupa por Liga** e dentro de cada liga por **Jornada**
- Mostra jogos **terminados** com placar e jogos **futuros** com horário

---

## 5. Novo Sistema de Fixtures Automatizado (atualizado a cada 2 dias)

### Workflow GitHub Actions: `.github/workflows/fixtures.yml`
- Executa **todos os dias às 02:00 UTC** (madrugada em Lisboa)
- **Rotação de grupos** para não exceder limite de 100 requests/dia do plano grátis API-Football:
  - **Seg, Qua, Sex, Dom**: Grupos 1+2 (Top 5 ligas + 2nd divisions = ~10 requests)
  - **Ter, Qui, Sáb**: Grupos 3+4 (Outras europeias + Internacionais/Competições = ~20 requests)
  - Total/dia: ~30 requests (bem abaixo do limite 100)

### Script: `scripts/fetch_fixtures_scheduled.py`
- **Grupo 1**: Top 5 European Leagues (Premier League, La Liga, Serie A, Bundesliga, Ligue 1)
- **Grupo 2**: 2nd Divisions (Championship, La Liga 2, Serie B, 2. Bundesliga, Ligue 2)
- **Grupo 3**: Other Major European Leagues (Eredivisie, Liga Portugal, Scottish, Belgium, Turkey, Austria, Switzerland, Denmark, Greece, Portugal 2)
- **Grupo 4**: International + European Competitions (Brazil, Argentina, MLS, Japan, Mexico, Russia, CL, EL, ECL)

### Dados salvos:
- `historico/fixtures.csv` - Formato compatível com index.html (liga, data_utc, casa, fora, jornada, estadio, arbitro)
- `historico/fixtures.json` - Metadados (época, data atualização, ligas buscadas)

---

## 6. Integração Completa entre Abas

Todos os jogos agora aparecem nas 4 abas principais com seus parâmetros específicos:

| Aba | Conteúdo | Atualização |
|-----|----------|-------------|
| **Hoje** | Apenas jogos de HOJE (todas as fontes) com previsões | Carregamento inicial + refresh live |
| **Ao vivo** | Jogos em direto (ESPN) + terminados hoje + Competições Europeias de hoje | A cada 8s (ESPN) / 10min (placar.json) |
| **Época** | Simulação de probabilidades por liga (campeão, Champions, descida) | Semanal (bot.py) |
| **Ligas** | Calendário COMPLETO até fim da época (maio), agrupado por Liga → Jornada | A cada 2 dias (fixtures.yml) |

### Fontes de dados unificadas:
1. **DATA.P** (previsoes.csv) - Jogos analisados com previsões do bot
2. **DATA.G** (fixtures.csv) - Calendário completo da época (API-Football, atualizado 2 em 2 dias)
3. **DATA.X** (outras_ligas.csv) - Resultados/agendados de ligas extra (football-data.org)
4. **DATA.J** (jogos_competicoes.json) - Competições europeias
5. **DATA.L/PL** - Placar ao vivo (ESPN)

---

## Resumo de Arquivos Modificados

1. **index.html**
   - `renderHoje()` - apenas jogos de hoje
   - `renderLigas()` - agrupamento por liga, correção competições europeias
   - `renderJogoLigas()` - mostra resultados terminados + futuros
   - `renderAoVivo()` - jogos europeus de hoje

2. **bot.py**
   - `LEAGUES` - +6 ligas gratuitas
   - `H2H_ONLY` - novas ligas sem histórico
   - `EXTRA_LEAGUES` - novas ligas apenas resultados
   - `AF_LEAGUES` - IDs API-Football para lesões
   - `LEAGUE_ICON` - emojis para novas ligas

3. **Novos arquivos:**
   - `.github/workflows/fixtures.yml` - Workflow agendado
   - `scripts/fetch_fixtures_scheduled.py` - Script com rotação de grupos

---

## Próximos Passos Sugeridos

1. **Testar** as novas ligas no bot (verificar se Odds API tem cobertura)
2. **Adicionar** CO_UK codes se houver CSVs históricos para as novas ligas
3. **Monitorar** rate limits com mais ligas (ODDS_API_KEY: 500/dia)
4. **Configurar** secret `APIFOOTBALL_KEY` no GitHub para o workflow fixtures.yml funcionar
5. **Verificar** se os fixtures.csv são gerados corretamente na primeira execução do workflow