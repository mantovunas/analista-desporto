---
name: fantasy-new-architecture
description: Arquitetura proposta para o novo centro Fantasy unificado
metadata:
  type: project
---

# Nova Arquitetura Fantasy - Radar do Golo

## Princípios
1. **Uma única entrada na navegação principal**: "FANTASY"
2. **Navegação secundária elegante** dentro da secção Fantasy
3. **Reutilização máxima** de código e dados existentes
4. **Compatibilidade total** com GitHub Pages, Supabase, Cloudflare Workers
5. **Design editorial** mantido (bege/creme, preto, vermelho, tipografia Playfair+Archivo)

## Estrutura de Navegação

### Navegação Principal (mantém-se)
- Hoje | Ao vivo | A minha equipa | Época | Team DNA | **FANTASY** | Notícias | Como funciona
- **Removidos**: "Jornadas", "Amigos" (entram dentro do Fantasy)

### Navegação Secundária (dentro da secção Fantasy)
```
┌─────────────────────────────────────────────────────────────┐
│ FANTASY                    [Visão Geral] [A Minha Equipa] [Ligas] [Amigos] [Classificações] │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Conteúdo da sub-secção ativa                              │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Sub-seções:**
1. **Visão Geral** - Dashboard/resumo (pontuação, classificação, próximas jornadas, ligas ativas, ações rápidas)
2. **A Minha Equipa** - Gestão da equipa (jogadores, plantel, orçamento, capitão, estatísticas)
3. **Ligas** - Ligas públicas (classificações gerais, por jornada, descoberta)
4. **Amigos** - Ligas privadas (criar, entrar por código, gerir, classificação participantes)
5. **Classificações** - Rankings consolidados (geral, por jornada, por liga privada)

## Arquitetura Técnica

### Estado Global (JavaScript)
```javascript
const FANTASY_STATE = {
  // Dados carregados
  allPlayers: [],           // Todos os jogadores de todas as ligas
  allTeams: [],             // Todas as equipas de todas as ligas
  allLeagues: [],           // Configuração das ligas (do ligas.json)
  
  // Estado do utilizador
  myTeam: null,             // {players: [], captainId, budget, league, matchdayHistory}
  myLeagues: {},            // Ligas privadas {code: {name, code, teams, currentLeague}}
  currentSubTab: 'overview', // 'overview' | 'my-team' | 'leagues' | 'friends' | 'standings'
  
  // Filtros
  filters: {
    league: 'all',
    position: 'all',
    team: 'all',
    search: '',
    showAvailable: false
  }
};
```

### Funções Principais (Reutilização)

**Carregamento de Dados (existente, com correções):**
- `loadLeaguesFromJSON()` ✓
- `loadTeamsFromJSON(leagueId)` ✓ (corrigir mapeamento de campos)
- `loadPlayersFromJSON(leagueId)` ✓ (corrigir mapeamento de campos)
- `loadAllLeagueTeams()` ✓ (corrigir acesso a propriedades)
- `loadAllLeaguePlayers()` ✓ (corrigir acesso a propriedades)

**Gestão de Equipa (existente):**
- `loadFantasyTeam()` / `saveFantasyTeam()` ✓
- `fantasyAddPlayer()` / `fantasyRemovePlayer()` / `fantasySetCaptain()` ✓
- `calculatePlayerPrice()` ✓

**Pontuação (existente):**
- `calculateMatchdayPoints()` ✓
- `calculateTeamMatchdayPoints()` ✓
- `getMatchdayHistory()` / `saveMatchdayResult()` ✓
- `calculateAllMatchdays()` ✓

**Ligas Privadas / Amigos (existente):**
- `amigosApi()` ✓ (Worker endpoints)
- `amigosCreateLeague()` / `amigosJoinLeague()` / `amigosSwitchLeague()` / `amigosLeaveLeague()` ✓
- `loadAmigosData()` / `saveAmigosData()` ✓
- `renderAmigosLeagueDetail()` ✓

**Supabase Sync (existente):**
- `syncTeamToSupabase()` / `loadTeamFromSupabase()` ✓
- `ensureProfile()` / `loadUserNickname()` ✓

### Novas Funções Necessárias

**Renderização Principal:**
- `renderFantasyHub()` - Ponto de entrada único, renderiza navegação secundária + sub-secção ativa
- `renderFantasyOverview()` - Visão Geral (dashboard)
- `renderFantasyMyTeam()` - A Minha Equipa (reutiliza lógica de `renderFantasy()`)
- `renderFantasyLeagues()` - Ligas Públicas (rankings gerais)
- `renderFantasyFriends()` - Amigos/Ligas Privadas (reutiliza `renderAmigosTab()`)
- `renderFantasyStandings()` - Classificações (consolidado)

**Navegação:**
- `switchFantasySubTab(tabName)` - Muda sub-seção, atualiza URL hash
- `bindFantasySubNav()` - Event listeners para botões de navegação secundária

**Utilitários:**
- `getFantasySubTabFromHash()` - Lê sub-tab do URL (#fantasy/overview, #fantasy/my-team, etc.)
- `updateFantasySubNavUI()` - Atualiza estado visual dos botões

## Estrutura de Dados Corrigida

### Equipas (equipas.json)
```json
{
  "id_bzzoiro": 18,
  "nome": "Arsenal",
  "nome_normalizado": "arsenal",
  "liga_id": 1,
  "short_name": "Arsenal"
}
```
**Mapeamento no código:**
- `team.id` → `team.id_bzzoiro`
- `team.name` → `team.nome`
- `team.shortName` → `team.short_name`

### Jogadores (jogadores.json)
```json
{
  "id_bzzoiro": 3460,
  "nome": "William Saliba",
  "posicao": "DEF",
  "posicao_bz": "D",
  "equipa": "Arsenal",
  "equipa_id": 18,
  "liga_id": 1,
  "camisola": 2,
  "nacionalidade": "France",
  "rating": null,
  "valor_mercado": null,
  "tem_foto": true
}
```
**Mapeamento no código:**
- `player.id` → `player.id_bzzoiro`
- `player.name` → `player.nome`
- `player.position` → `player.posicao` (já mapeado via POS_MAP)
- `player.teamId` → `player.equipa_id`
- `player.teamName` → `player.equipa`
- `player.leagueId` → `player.liga_id`
- `player.jersey` → `player.camisola`
- `player.nationality` → `player.nacionalidade`
- `player.photo` → `player.tem_foto ? url : null`
- `player.temFoto` → `player.tem_foto`

### Ligas (ligas.json)
```json
{
  "id_bzzoiro": 1,
  "nome": "Premier League",
  "pais": "England",
  "epoca_atual": 1058,
  "fantasy_id": 39,
  "fantasy_short": "PL"
}
```
**Mapeamento no código (já tem fallbacks):**
- `league.id` → `league.id_bzzoiro`
- `league.name` → `league.nome`
- `league.short` → `league.fantasy_short`

## Design - Navegação Secundária

### Desktop
```css
.fantasy-subnav {
  display: flex;
  gap: 0;
  border-bottom: 2px solid var(--ink);
  margin: 0 -16px;
  padding: 0 16px;
  overflow-x: auto;
  scrollbar-width: none;
}
.fantasy-subnav button {
  flex: 0 0 auto;
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  font-family: var(--sans);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: .12em;
  text-transform: uppercase;
  padding: 12px 16px;
  margin-bottom: -2px;
  color: var(--muted);
  cursor: pointer;
  transition: color .15s, border-color .15s;
}
.fantasy-subnav button:hover { color: var(--ink); }
.fantasy-subnav button[aria-selected="true"] {
  color: var(--accent);
  border-bottom-color: var(--accent);
}
```

### Mobile
- Scroll horizontal suave (sem setas, sem tabs cortadas)
- `scroll-snap-type: x mandatory` nos botões
- `scroll-snap-align: center` em cada botão
- Padding lateral para mostrar que há mais conteúdo
- Indicador visual sutil (scroll shadow ou dots)

## Integração com Código Existente

### Ponto de Entrada Único
Substituir as 3 funções atuais:
- `renderFantasyTab()` → `renderFantasyHub()` (com sub-tab 'my-team' por defeito)
- `renderFantasyMatchdayTab()` → sub-tab 'standings' (ou nova 'overview')
- `renderAmigosTab()` → sub-tab 'friends'

### Event Handlers Atualizados
```javascript
// Nav principal
document.querySelectorAll("nav button").forEach(btn => btn.onclick = () => {
  // ... código existente ...
  if (btn.dataset.t === "fantasy") {
    renderFantasyHub(); // Novo ponto de entrada
  }
});

// Hash routing para sub-tabs
// #fantasy/overview, #fantasy/my-team, #fantasy/leagues, #fantasy/friends, #fantasy/standings
```

## Correção do Bug "undefined"

**Problema:** Código acede a `team.name`, `team.id`, `team.shortName` mas os campos JSON são `nome`, `id_bzzoiro`, `short_name`.

**Solução:** Criar funções normalizadoras ou corrigir todos os acessos:
```javascript
function normalizeTeam(t) {
  return {
    id: t.id_bzzoiro,
    name: t.nome,
    shortName: t.short_name,
    leagueId: t.liga_id,
    normalizedName: t.nome_normalizado
  };
}

function normalizePlayer(p, team) {
  return {
    id: p.id_bzzoiro,
    name: p.nome,
    position: POS_MAP[p.posicao_bz] || "MED",
    bzPosition: p.posicao_bz,
    teamId: p.equipa_id,
    teamName: p.equipa,
    teamShort: team?.short_name || "",
    leagueId: p.liga_id,
    jersey: p.camisola,
    nationality: p.nacionalidade,
    photo: p.tem_foto ? `https://sports.bzzoiro.com/img/player/${p.id_bzzoiro}/` : null,
    temFoto: p.tem_foto
  };
}
```

## Ficheiros a Modificar

1. **index.html** - Principal (navegação, renderização, estado)
2. **workers/fantasy-leagues.js** - Manter (já funciona)
3. **scripts/fantasy_points.py** - Manter (GitHub Actions)
4. **config.js** - Manter (URLs)
5. **jogadores/ligas.json** - Manter (dados)

## Testes Necessários

1. ✅ Carregamento de dados (ligas, equipas, jogadores) sem "undefined"
2. ✅ Navegação principal → Fantasy → sub-navegação funcional
3. ✅ Cada sub-tab renderiza corretamente
4. ✅ A Minha Equipa: adicionar/remover/capitão, orçamento, persistência
5. ✅ Amigos: criar liga, entrar por código, sair, copiar código
6. ✅ Classificações: geral, por jornada, ligas privadas
7. ✅ Supabase sync (login, sincronizar, logout)
8. ✅ Mobile: scroll horizontal, tabs visíveis, touch friendly
9. ✅ Outras secções do site continuam a funcionar

## Fases de Implementação

**FASE 1** - Análise completa ✓ (esta memória)
**FASE 2** - Apresentar arquitetura (esta memória)
**FASE 3** - Corrigir bug "undefined" + implementar nova navegação + reorganizar páginas
**FASE 4** - Adaptar design mobile/desktop
**FASE 5** - Testes completos
**FASE 6** - Verificar regressões