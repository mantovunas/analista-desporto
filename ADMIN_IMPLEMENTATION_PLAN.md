# Plano de Implementação — Admin Dashboard Radar do Golo

## Análise do Estado Atual

### Arquitetura Existente
- **Frontend**: `index.html` (GitHub Pages) — vanilla HTML/CSS/JS, tema claro/escuro, PWA
- **Dados**: JSON em `site/data/` (jogos, notícias, calendários), CSV em `historico/`, catálogo Fantasy em `fantasy/`
- **Autenticação**: Supabase Auth (anon key público, RLS protege dados)
- **Backend**: Cloudflare Workers (notificações push, ligas privadas Fantasy), GitHub Actions (automatismos)
- **APIs Externas**: ESPN, TheSportsDB, OpenLigaDB, API-Football, The Odds API, football-data.org
- **Fantasy**: Supabase com tabelas `fg_jogadores`, `fg_rondas`, `fg_pontos`, `fg_equipas`, `fg_ligas`, `fg_perfis` + RPCs seguras
- **Testes**: Playwright configurado (chromium, firefox, webkit)

### Admin.html Atual
Painel de monitorização só-leitura com:
- KPIs de saúde (GitHub Actions, frescura dados, serviços, ficheiros site)
- Verificações manuais via botão "Atualizar agora"
- Cache localStorage (5 min GitHub, sem cache serviços)
- Sem autenticação, sem operações administrativas

---

## Plano Técnico

### FASE 1 — Fundação e Design System (Prioridade: Crítica)
1. **Novo admin.html** com design system profissional:
   - Tema escuro principal (--bg:#0f1318, --card:#181d24, --ink:#eef1f4)
   - Azul elétrico #6d4aff como accent (identidade Radar do Golo)
   - CSS custom properties organizadas, dark/light mode
   - Tipografia system-ui, spacing scale (4px base), border-radius 12px
   - Ícones SVG inline consistentes (lucide-style)

2. **Layout Responsivo**:
   - Sidebar colapsível (280px → 72px) com navegação por secções
   - Header fixo com pesquisa global, notificações, perfil admin
   - Breadcrumbs, área de conteúdo principal
   - Breakpoints: ≤480px (mobile drawer), 481-1024px (tablet), >1024px (desktop)
   - CSS Grid/Flexbox, container queries onde suportado

3. **Componentes Base Reutilizáveis**:
   - `AdminTable` (sort, filter, pagination, selection, column visibility)
   - `AdminModal` (accessible, focus trap, ESC close, backdrop)
   - `Toast` system (success, warning, error, info)
   - `Skeleton` loaders para cards, tabelas, gráficos
   - `ConfirmDialog` para ações destrutivas
   - `StatCard`, `ChartCard`, `StatusBadge`

### FASE 2 — Autenticação e Autorização (Prioridade: Crítica)
1. **Supabase Auth Integration**:
   - Login via Supabase (email/password, magic link, OAuth Google)
   - Sessão persistente, auto-refresh token
   - Verificação de role `admin` no `fg_perfis` ou `user_metadata.role`

2. **RBAC (Role-Based Access Control)**:
   - Roles: `super_admin`, `admin`, `editor`, `moderator`, `read_only`
   - Permissões por recurso/ação (matrix em Supabase ou Edge Function)
   - Middleware de verificação em cada operação sensível
   - Rate limiting em operações admin (Supabase Edge Function)

3. **Segurança**:
   - Service Role Key **nunca** no frontend
   - Operações privilegiadas via Supabase Edge Functions (Deno)
   - CSRF protection (double-submit cookie pattern)
   - XSS prevention (DOMPurify para HTML user-generated)
   - Audit log imutável (tabela `admin_audit_log` com RLS insert-only)

4. **Primeiro Administrador**:
   - Migration SQL para criar tabela `admin_roles` + policies
   - Script de bootstrap manual (documentado) para promover primeiro user
   - Não hardcode emails

### FASE 3 — Secções Funcionais Core (Prioridade: Alta)

#### A. OVERVIEW / Dashboard
- KPIs reais: utilizadores (Supabase auth), jogos (site/data), competições, equipas, notícias, Fantasy (rondas, equipas, ligas)
- Gráficos: Chart.js (leve, sem dependências pesadas)
  - Evolução utilizadores (últimos 30/90 dias)
  - Atividade diária (requests, page views se houver analytics)
  - Jogos por competição/estado
  - Distribuição Fantasy (utilizadores por ronda)
- Atividade recente: admin_audit_log + eventos Fantasy (rondas calculadas, ligas criadas)
- Health indicators: Supabase, Workers, APIs externas (reutiliza lógica admin.html atual)

#### B. GESTÃO DE UTILIZADORES
- Tabela paginada: email, alcunha, role, última atividade, data registo, estado
- Filtros: role, estado (ativo/suspenso), pesquisa (email, alcunha, id)
- Detalhes modal: perfil, equipas Fantasy, ligas, histórico pontos, ações admin
- Ações: alterar role (exceto próprio super_admin), suspender/reativar, eliminar (com confirmação dupla)
- Log de auditoria automático

#### C. GESTÃO DE JOGOS
- Tabela unificada: todas as competições (site/data/jogos_*.json)
- Filtros: competição, estado (agendado/ao vivo/terminado/adiado/cancelado), equipa, data
- Detalhes: resultado, eventos (golos, cartões), odds, previsões, fonte dados
- Edição: corrigir resultado/estado (com validação, log auditoria)
- **Não** interferir com sincronização automática (workers GitHub Actions)

#### D. GESTÃO DE COMPETIÇÕES
- Lista: nome, país, época, estado, nº equipas, próximo jogo
- Edição: metadados (nome, logo, país, época ativa)
- Calendário/classificação: só leitura (dados vêm de APIs externas)

#### E. GESTÃO DE EQUIPAS
- Lista: nome, país, competição, logo, estatísticas base
- Edição: logo, nome, metadados
- Logos: upload via Supabase Storage (se configurado) ou URL externa

#### F. NOTÍCIAS E CONTEÚDOS
- Se `site/data/news_proprias.json` vazio → preparar estrutura, documentar gap
- Listar: título, categoria, estado (rascunho/publicado), data, autor
- CRUD completo se backend existir; senão read-only + documentação

#### G. FANTASY ADMIN
- Utilizadores participantes, equipas por ronda, ligas privadas
- Classificações gerais e por liga
- Rondas: estado (aberta/bloqueada/calculada), forçar cálculo pontos
- Ligas privadas (Worker): listar, ver membros, fechar liga se necessário
- Catálogo jogadores: ver preços, forçar sync (trigger GitHub Action)

#### H. PREVISÕES E FUNCIONALIDADES
- Estado de cada feature: Homem do Jogo, A Minha Equipa, Favoritos, etc.
- Métricas de uso (se houver telemetria)
- Logs de erros por feature

### FASE 4 — ANALYTICS AVANÇADOS (Prioridade: Média)
- Filtros de período: Hoje, 7d, 30d, 90d, Custom
- Métricas: DAU/MAU, retenção, funcionalidades mais usadas, dispositivos
- **Sem tracking invasivo** — usar logs de acesso existentes ou Supabase logs
- Export CSV/JSON

### FASE 5 — MONITORIZAÇÃO TÉCNICA E LOGS (Prioridade: Alta)
- Dashboard saúde: Supabase, Auth, Edge Functions, Workers, APIs externas
- Indicadores visuais: 🟢 Operacional, 🟡 Degradado, 🔴 Indisponível, ⚪ Não verificado
- Verificações reais via endpoints `/health` seguros (Edge Functions)
- Logs técnicos: tabela `admin_logs` (nível, mensagem, contexto, timestamp)
- Filtros: nível, serviço, período, pesquisa texto
- **Nunca** expor secrets, tokens, variáveis de ambiente

### FASE 6 — AUDITORIA E HISTÓRICO (Prioridade: Média)
- Tabela `admin_audit_log`: id, admin_id, admin_email, acao, recurso, recurso_id, detalhes_json, ip, user_agent, timestamp, resultado
- RLS: insert via Edge Function apenas, select para admins
- Filtros UI: admin, ação, recurso, período, resultado
- Export para compliance

### FASE 7 — UX/UI Polish (Prioridade: Alta)
- Pesquisa global (Cmd+K) → navega secções, utilizadores, jogos, equipas
- Filtros avançados salvos por utilizador (localStorage)
- Paginação server-side onde possível
- Ordenação multi-coluna
- Estados vazios ilustrados
- Feedback imediato (optimistic UI + rollback em erro)
- Tooltips contextuais
- Keyboard navigation completa
- Acessibilidade: ARIA labels, focus management, contraste WCAG AA

### FASE 8 — Qualidade de Código e Testes (Prioridade: Alta)
- **Estrutura modular**: `admin/` pasta com `core/`, `sections/`, `components/`, `utils/`
- ES Modules (type=module), sem bundler (GitHub Pages)
- Lint: ESLint (config partilhada), Prettier
- Testes Playwright:
  - Auth: não-admin bloqueado, admin autorizado
  - RBAC: cada role só vê/edita o permitido
  - CRUD operações críticas
  - Responsividade (mobile, tablet, desktop)
  - Acessibilidade (axe-core)
- CI: GitHub Action para rodar testes em PR

### FASE 9 — Documentação e Deploy (Prioridade: Média)
- `ADMIN_SETUP.md`: configuração Supabase, Edge Functions, primeiro admin
- `ADMIN_ARCHITECTURE.md`: decisões técnicas, schema RBAC, API endpoints
- Migrações SQL versionadas
- Checklist de produção

---

## Ficheiros a Criar/Modificar

### Novos Ficheiros
```
admin.html                    # Novo dashboard (substitui atual)
admin/
  core/
    app.js                    # Bootstrap, routing, state
    auth.js                   # Supabase auth, session, RBAC
    api.js                    # Cliente API (Edge Functions, Supabase RPC)
    router.js                 # Hash-based routing
    store.js                  # Estado global (signals/observables simples)
  components/
    Sidebar.js
    Header.js
    AdminTable.js
    Modal.js
    Toast.js
    ConfirmDialog.js
    Skeleton.js
    StatCard.js
    ChartCard.js
    StatusBadge.js
    SearchGlobal.js
  sections/
    Overview.js
    Users.js
    Matches.js
    Competitions.js
    Teams.js
    News.js
    Fantasy.js
    Features.js
    Analytics.js
    Monitoring.js
    Logs.js
    Audit.js
  utils/
    date.js
    format.js
    validators.js
    chart-helpers.js
    export.js
  styles/
    design-tokens.css
    components.css
    sections.css
    responsive.css
```

### Ficheiros Existentes a Modificar
- `admin.html` → **substituir completamente** (backup do atual em `admin.legacy.html`)
- `.github/workflows/` → adicionar workflow para testes admin (opcional)
- `package.json` → adicionar scripts de dev/test/lint se necessário

### Base de Dados (Supabase) — Migrações SQL
1. `migrations/001_admin_roles.sql` — tabela `admin_roles`, policies, RLS
2. `migrations/002_admin_audit_log.sql` — tabela `admin_audit_log`, trigger insert-only
3. `migrations/003_admin_logs.sql` — tabela `admin_logs` (técnicos)
4. `migrations/004_edge_functions.sql` — criar Edge Functions para ops admin

### Edge Functions (Supabase/Deno)
```
supabase/functions/
  admin-users/
    index.ts              # CRUD utilizadores, roles, suspensão
  admin-matches/
    index.ts              # CRUD jogos, correção resultados
  admin-teams/
    index.ts              # CRUD equipas, logos
  admin-fantasy/
    index.ts              # Rondas, pontos, catálogo sync trigger
  admin-audit/
    index.ts              # Query audit log
  admin-monitoring/
    index.ts              # Health checks seguros
  admin-analytics/
    index.ts              # Aggregations analytics
```

---

## Critérios de Aceitação (Definition of Done)

### Funcionais
- [ ] Login Supabase funciona, redireciona para admin se role=admin
- [ ] Não-admin vê página "Acesso negado" (403)
- [ ] Todas as secções carregam dados reais (não mockados)
- [ ] Operações CRUD persistem no Supabase
- [ ] Audit log registra todas as ações admin
- [ ] Health checks mostram estado real dos serviços
- [ ] Fantasy admin mostra rondas, equipas, ligas, pontos
- [ ] Pesquisa global navega para resultados

### Não-Funcionais
- [ ] Lighthouse Performance > 90, Accessibility > 95, Best Practices > 90
- [ ] Zero erros console em uso normal
- [ ] Responsivo: 320px-1920px sem scroll horizontal
- [ ] Tema escuro/claro funcional e persistido
- [ ] Playwright tests passam (auth, RBAC, CRUD, responsive)
- [ ] Bundle JS < 200KB gzipped (sem framework pesado)

### Segurança
- [ ] Service Role Key nunca no frontend
- [ ] Todas as ops privilegiadas via Edge Function
- [ ] RLS ativo em todas as tabelas admin
- [ ] Rate limiting em endpoints sensíveis
- [ ] Logs de auditoria imutáveis

---

## Riscos e Mitigação

| Risco | Probabilidade | Impacto | Mitigação |
|-------|--------------|---------|-----------|
| Supabase Edge Functions não deployadas | Média | Alto | Documentar deploy manual; fallback: ops só-leitura no frontend |
| RLS policies complexas | Alta | Médio | Testar exaustivamente com utilizadores de teste; policies simples primeiro |
| Performance em tabelas grandes | Média | Médio | Paginação server-side, índices Supabase, query optimization |
| Conflito com GitHub Pages (sem server) | Baixa | Alto | Edge Functions no Supabase (não precisam de server próprio) |
| Dados Fantasy incompletos | Média | Baixo | Mostrar "indisponível" em vez de inventar; documentar gaps |

---

## Cronograma Estimado

| Fase | Duração | Entregável |
|------|---------|------------|
| 1. Fundação/Design | 2-3 dias | admin.html base, componentes, layout responsivo |
| 2. Auth/RBAC | 2-3 dias | Login, roles, Edge Functions, migrações SQL |
| 3. Secções Core | 4-5 dias | Overview, Users, Matches, Competitions, Teams, Fantasy |
| 4. Analytics | 1-2 dias | Gráficos, filtros período, export |
| 5. Monitoring/Logs | 2 dias | Health checks, logs técnicos, auditoria |
| 6. UX/Polish | 2 dias | Pesquisa global, estados vazios, acessibilidade |
| 7. Testes/CI | 1-2 dias | Playwright suite, GitHub Action |
| 8. Docs/Deploy | 1 dia | ADMIN_SETUP.md, migrações, checklist |
| **Total** | **~15-20 dias** | **Dashboard completo em produção** |

---

## Próximos Passos Imediatos

1. **Criar backup** do `admin.html` atual → `admin.legacy.html`
2. **Implementar FASE 1** — novo `admin.html` com design system e layout
3. **Validar visualmente** em mobile/tablet/desktop
4. **Prosseguir para FASE 2** — autenticação e RBAC

---

*Documento vivo — atualizar conforme implementação avança.*