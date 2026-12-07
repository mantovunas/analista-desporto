---
name: fantasy-refactor-analysis
description: Análise completa da estrutura Fantasy/Amigos/Ligas existente
metadata:
  type: project
---

## Análise do Projeto Radar do Golo - Fantasy

### Estrutura Atual

**Navegação Principal (index.html linhas 590-600):**
- Hoje, Ao vivo, A minha equipa, Época, Team DNA, **Fantasy**, **Jornadas**, **Amigos**, Como funciona, Notícias

**Secções Fantasy Existentes:**
1. **Fantasy** (`#fantasy`) - Montar equipa, gerir orçamento, capitão (linhas 3048-3232)
2. **Jornadas** (`#fantasy-matchday`) - Histórico de pontos por jornada (linhas 3391-3489)
3. **Amigos** (`#amigos`) - Ligas privadas por código 6 chars (linhas 3713-3937)

### Armazenamento e Dados

**localStorage:**
- `radar_fantasy` - Equipa do utilizador (jogadores, capitão, orçamento)
- `radar_amigos` - Ligas privadas (código, nome, equipas, pontuações)

**Supabase (Cloud):**
- `equipas_fantasy` - Equipas por utilizador/jornada
- `pontos_jornada` - Pontuações calculadas
- `perfis` - Alcunhas dos utilizadores
- `membros_liga` - Ligações utilizador-liga

**Cloudflare Worker (`workers/fantasy-leagues.js`):**
- API para ligas privadas (criar, entrar, classificação, submeter equipa)
- KV storage: `league:{code}`, `team:{teamId}`
- Sem emails/contas - só alcunha + código 6 caracteres

**Dados JSON (GitHub Actions):**
- `jogadores/ligas.json` - Ligas disponíveis (id_bzzoiro, nome, fantasy_id, fantasy_short)
- `jogadores/{leagueId}_players.json` - Jogadores por liga
- `jogadores/{leagueId}_teams.json` - Equipas por liga

### Funcionalidades Implementadas

**Fantasy (Equipa):**
- Seleção de jogadores de 8 ligas (PL, La Liga, Serie A, Bundesliga, Ligue 1, Liga Portugal, Eredivisie, Champions)
- Orçamento 100M, máx 11 jogadores, regras de formação (1 GR, 3-5 DEF, 2-5 MED, 1-3 AVA), máx 3 por clube
- Capitão (pontos ×2)
- Filtros por liga, posição, equipa, busca
- Persistência localStorage + sync Supabase

**Jornadas:**
- Cálculo de pontos por jornada (aparição, golos, assistências, clean sheets, defesas, cartões, auto-golos, penáltis)
- Histórico guardado em `matchdayHistory` no localStorage
- Capitão multiplicador ×2

**Amigos/Ligas Privadas:**
- Criar liga (nome) → código 6 chars (A-Z, 0-9 sem I,O,0,1)
- Entrar na liga (código + alcunha 2-20 chars)
- Classificação por pontos totais
- Sair da liga
- Copiar código
- Worker API: `/api/leagues/create`, `/join`, `/:code`, `/:code/standings`, `/:code/team`

### Bug Identificado: "undefined"

Possíveis origens:
1. `league.nome || league.name` - se liga não tem nenhum dos campos
2. `team.name` / `team.short_name` - se equipa não carregada corretamente
3. `player.name` / `player.teamName` - se jogador sem dados
4. `currentUser.email` - se utilizador não tem email
5. `p.photo` / `p.temFoto` - propriedades inexistentes no objeto jogador

### Ficheiros Relacionados

- `index.html` - Principal (3955 linhas)
- `workers/fantasy-leagues.js` - Worker ligas privadas
- `scripts/fantasy_points.py` - Cálculo pontos pós-jornada (GitHub Actions)
- `jogadores/ligas.json` - Configuração ligas
- `config.js` - URLs Supabase/Worker
- `dna/style.css` - Estilos adicionais

### Próximos Passos

1. Identificar e corrigir bug "undefined"
2. Desenhar nova arquitetura Fantasy unificada
3. Implementar navegação secundária dentro do Fantasy
4. Reorganizar páginas: Visão Geral, A Minha Equipa, Ligas, Amigos, Classificações
5. Testar todas as funcionalidades