/**
 * Admin Dashboard - Router
 * Hash-based routing for GitHub Pages compatibility
 */

import { uiStore, dataStore, resetAllStores, addToast } from './store.js';
import { isAdminUser, getAuthState, initAuth, onAuthChange } from './auth.js';
import { fetchAllMatches, fetchNewsData, fetchPropriasNews, fetchFantasyCatalogLocal, fetchCalendarStatus, fetchGitHubActions, checkServiceHealth } from './api.js';
import { formatRelativeTime, formatDateTime } from '../utils/helpers.js';
import { loadOverviewCharts } from '../sections/overviewCharts.js';

// Route definitions
export const ROUTES = {
  overview: { path: 'overview', title: 'Overview', requireAuth: true },
  analytics: { path: 'analytics', title: 'Analytics', requireAuth: true },
  users: { path: 'users', title: 'Utilizadores', requireAuth: true, permission: 'users:read' },
  matches: { path: 'matches', title: 'Jogos', requireAuth: true, permission: 'matches:read' },
  competitions: { path: 'competitions', title: 'Competições', requireAuth: true, permission: 'competitions:read' },
  teams: { path: 'teams', title: 'Equipas', requireAuth: true, permission: 'teams:read' },
  news: { path: 'news', title: 'Notícias', requireAuth: true, permission: 'news:read' },
  fantasy: { path: 'fantasy', title: 'Fantasy', requireAuth: true, permission: 'fantasy:read' },
  features: { path: 'features', title: 'Funcionalidades', requireAuth: true, permission: 'features:read' },
  monitoring: { path: 'monitoring', title: 'Monitorização', requireAuth: true, permission: 'monitoring:read' },
  logs: { path: 'logs', title: 'Logs Técnicos', requireAuth: true, permission: 'logs:read' },
  audit: { path: 'audit', title: 'Auditoria', requireAuth: true, permission: 'audit:read' }
};

const PUBLIC_ROUTES = ['unauthorized', 'reset-password'];

let routerInitialized = false;
let currentRoute = null;
const routeGuards = [];
const routeListeners = new Set();

/**
 * Initialize router
 */
export function initRouter() {
  if (routerInitialized) return;

  // Handle hash changes
  window.addEventListener('hashchange', handleHashChange);
  window.addEventListener('load', handleHashChange);

  // Add click handlers to nav items to prevent default and use navigateTo
  document.addEventListener('click', (e) => {
    const navItem = e.target.closest('.nav-item[data-section]');
    if (navItem) {
      e.preventDefault();
      const section = navItem.dataset.section;
      navigateTo(section);
    }
  });

  // Listen for auth changes
  onAuthChange(handleAuthChange);

  routerInitialized = true;
  handleHashChange();
}

function handleHashChange() {
  const hash = window.location.hash.slice(1) || 'overview';
  const [path, ...queryParts] = hash.split('?');
  const queryString = queryParts.join('?');
  const query = parseQueryString(queryString);

  navigateTo(path, query, false); // false = don't push to history
}

function handleAuthChange({ event, user }) {
  if (event === 'SIGNED_OUT') {
    resetAllStores();
    navigateTo('overview', {}, true);
  } else if (event === 'SIGNED_IN' && currentRoute === 'login') {
    navigateTo('overview', {}, true);
  }
}

/**
 * Navigate to a route
 */
export function navigateTo(path, query = {}, push = true) {
  const route = ROUTES[path];

  // Handle public routes
  if (PUBLIC_ROUTES.includes(path)) {
    if (push) updateHash(path, query);
    renderRoute(path, query);
    return;
  }

  // Default to overview if route doesn't exist
  if (!route) {
    if (push) updateHash('overview', {});
    renderRoute('overview', {});
    return;
  }

  // Check authentication
  const authState = getAuthState();
  const needsAuth = route.requireAuth && !authState.isAuthenticated;
  const needsPermission = route.permission && !isAdminUser();

  // Store intended destination for after login
  if (needsAuth) {
    sessionStorage.setItem('admin:redirectAfterLogin', JSON.stringify({ path, query }));
  }

  // Show login modal if needed (but still render the route)
  if (needsAuth) {
    window.dispatchEvent(new CustomEvent('admin:show-login', { detail: { redirect: path } }));
  }

  // Show unauthorized toast if needed (but still render the route)
  if (needsPermission) {
    window.dispatchEvent(new CustomEvent('admin:show-unauthorized', { detail: { requiredPermission: route.permission } }));
  }

  // Run route guards
  const canProceed = routeGuards.every(guard => guard(path, query, authState));
  if (!canProceed) return;

  currentRoute = { path, query, route };
  if (push) updateHash(path, query);

  // Update UI store
  uiStore.set('currentSection', path);
  uiStore.set('currentSubSection', query.tab || null);

  // Always render the route - login modal will be shown as overlay if needed
  renderRoute(path, query);
}

/**
 * Render route content
 */
async function renderRoute(path, query) {
  // Show section
  showSection(path, query);

  // Load data for section
  await loadSectionData(path, query);

  // Notify listeners
  routeListeners.forEach(cb => {
    try {
      cb({ path, query, route: ROUTES[path] });
    } catch (error) {
      console.error('[Router] Listener error:', error);
    }
  });
}

/**
 * Show/hide sections
 */
function showSection(activePath, query = {}) {
  const sections = document.querySelectorAll('.admin-section');
  sections.forEach(section => {
    const sectionId = section.id.replace('section-', '');
    const isActive = sectionId === activePath;
    section.style.display = isActive ? 'block' : 'none';
    section.setAttribute('aria-hidden', !isActive);

    // Update nav items
    const navItem = document.querySelector(`.nav-item[data-section="${sectionId}"]`);
    if (navItem) {
      navItem.classList.toggle('active', isActive);
      navItem.setAttribute('aria-selected', isActive);
    }
  });

  // Update breadcrumbs
  updateBreadcrumbs(activePath, query);

  // Update page title
  const route = ROUTES[activePath];
  if (route) {
    uiStore.set('pageTitle', route.title);
    document.getElementById('pageTitle').textContent = route.title;
  }
}

function updateBreadcrumbs(path, query) {
  const breadcrumbs = document.getElementById('breadcrumbs');
  if (!breadcrumbs) return;

  const route = ROUTES[path];
  if (!route) return;

  let html = '<ol class="breadcrumb-item">';
  html += `<li class="breadcrumb-link" data-nav="overview">Overview</li>`;
  html += `<li class="breadcrumb-separator" aria-hidden="true">/</li>`;
  html += `<li class="breadcrumb-current" id="breadcrumbCurrent">${route.title}</li>`;

  if (query.tab) {
    html += `<li class="breadcrumb-separator" aria-hidden="true">/</li>`;
    html += `<li class="breadcrumb-current">${capitalize(query.tab)}</li>`;
  }
  html += '</ol>';

  breadcrumbs.innerHTML = html;

  // Add click handlers for breadcrumb links
  breadcrumbs.querySelectorAll('[data-nav]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(link.dataset.nav);
    });
  });
}

/**
 * Load data for a section
 */
async function loadSectionData(path, query) {
  try {
    switch (path) {
      case 'overview':
        await loadOverviewData();
        break;
      case 'analytics':
        await loadAnalyticsData(query.period || '30d');
        break;
      case 'users':
        await loadUsersData(query);
        break;
      case 'matches':
        await loadMatchesData(query);
        break;
      case 'competitions':
        await loadCompetitionsData(query);
        break;
      case 'teams':
        await loadTeamsData(query);
        break;
      case 'news':
        await loadNewsData(query);
        break;
      case 'fantasy':
        await loadFantasyData(query);
        break;
      case 'features':
        await loadFeaturesData();
        break;
      case 'monitoring':
        await loadMonitoringData();
        break;
      case 'logs':
        await loadLogsData(query);
        break;
      case 'audit':
        await loadAuditData(query);
        break;
    }
  } catch (error) {
    console.error(`[Router] Failed to load data for ${path}:`, error);
    addToast({
      type: 'error',
      title: 'Erro ao carregar dados',
      message: error.message
    });
  }
}

// Data loading functions
async function loadOverviewData() {
  uiStore.set('loading', true);

  try {
    // Load stats in parallel
    const [
      matches,
      news,
      propriasNews,
      fantasyCatalog,
      calendarStatus,
      githubActions
    ] = await Promise.allSettled([
      fetchAllMatches(),
      fetchNewsData(),
      fetchPropriasNews(),
      fetchFantasyCatalogLocal(),
      fetchCalendarStatus(),
      fetchGitHubActions()
    ]);

    // Calculate stats
    const totalMatches = matches.status === 'fulfilled' ? matches.value.length : 0;
    const liveMatches = matches.status === 'fulfilled' ?
      matches.value.filter(m => m.estado === 'ao vivo' || m.estado === 'live').length : 0;
    const finishedMatches = matches.status === 'fulfilled' ?
      matches.value.filter(m => m.estado === 'terminado' || m.estado === 'finished').length : 0;
    const scheduledMatches = matches.status === 'fulfilled' ?
      matches.value.filter(m => m.estado === 'agendado' || m.estado === 'scheduled').length : 0;

    const totalNews = (news.status === 'fulfilled' ? news.value.length : 0) +
                      (propriasNews.status === 'fulfilled' ? propriasNews.value.length : 0);

    const fantasyPlayers = fantasyCatalog.status === 'fulfilled' && fantasyCatalog.value?.jogadores ?
      fantasyCatalog.value.jogadores.length : 0;
    const fantasyRounds = fantasyCatalog.status === 'fulfilled' && fantasyCatalog.value?.rondas ?
      fantasyCatalog.value.rondas.length : 0;

    // Render stats cards
    renderOverviewStats({
      totalMatches,
      liveMatches,
      finishedMatches,
      scheduledMatches,
      totalNews,
      fantasyPlayers,
      fantasyRounds,
      calendarStatus: calendarStatus.status === 'fulfilled' ? calendarStatus.value : null,
      githubActions: githubActions.status === 'fulfilled' ? githubActions.value : null
    });

    // Load charts
    await loadOverviewCharts();

    // Load recent activity
    await loadRecentActivity();

    // Load health checks
    await loadHealthChecks();

  } finally {
    uiStore.set('loading', false);
  }
}

async function loadAnalyticsData(period) {
  uiStore.set('loading', true);
  // Analytics would typically come from an Edge Function
  // For now, show placeholder
  uiStore.set('loading', false);
}

async function loadUsersData(query) {
  setDataLoading('users', true);
  // Users would come from Edge Function
  // Fallback: show empty state
  setDataItems('users', [], 0);
}

async function loadMatchesData(query) {
  setDataLoading('matches', true);
  try {
    const matches = await fetchAllMatches();

    // Apply filters
    let filtered = matches;
    if (query.competition) {
      filtered = filtered.filter(m => m._competition === query.competition);
    }
    if (query.status) {
      filtered = filtered.filter(m => m.estado === query.status);
    }
    if (query.date) {
      const filterDate = new Date(query.date);
      filtered = filtered.filter(m => {
        const matchDate = new Date(m.inicio_utc);
        return matchDate.toDateString() === filterDate.toDateString();
      });
    }

    // Sort
    filtered.sort((a, b) => new Date(a.inicio_utc) - new Date(b.inicio_utc));

    // Pagination
    const page = parseInt(query.page) || 1;
    const pageSize = 25;
    const start = (page - 1) * pageSize;
    const paginated = filtered.slice(start, start + pageSize);

    setDataItems('matches', paginated, filtered.length);
    renderMatchesTable(paginated);

    // Populate competition filter
    populateCompetitionFilter(matches);
  } finally {
    setDataLoading('matches', false);
  }
}

async function loadCompetitionsData(query) {
  setDataLoading('competitions', true);
  try {
    const matches = await fetchAllMatches();
    const calendarStatus = await fetchCalendarStatus();

    // Group by competition
    const compMap = new Map();
    matches.forEach(match => {
      const key = match._competition;
      if (!compMap.has(key)) {
        compMap.set(key, {
          name: key,
          matches: [],
          statuses: new Set(),
          teams: new Set(),
          nextMatch: null
        });
      }
      const comp = compMap.get(key);
      comp.matches.push(match);
      comp.statuses.add(match.estado);
      comp.teams.add(match.casa);
      comp.teams.add(match.fora);
    });

    // Convert to array and sort
    const competitions = Array.from(compMap.entries()).map(([key, comp]) => ({
      key,
      name: formatCompetitionName(key),
      totalMatches: comp.matches.length,
      teams: comp.teams.size,
      statuses: Array.from(comp.statuses),
      nextMatch: findNextMatch(comp.matches)
    })).sort((a, b) => a.name.localeCompare(b.name));

    setDataItems('competitions', competitions);
    renderCompetitionsTable(competitions);
    populateCountryFilter(competitions);
  } finally {
    setDataLoading('competitions', false);
  }
}

async function loadTeamsData(query) {
  setDataLoading('teams', true);
  try {
    const matches = await fetchAllMatches();
    const teamMap = new Map();

    matches.forEach(match => {
      [match.casa, match.fora].forEach(teamName => {
        if (!teamMap.has(teamName)) {
          teamMap.set(teamName, {
            name: teamName,
            matches: 0,
            competitions: new Set(),
            countries: new Set()
          });
        }
        const team = teamMap.get(teamName);
        team.matches++;
        team.competitions.add(match._competition);
      });
    });

    const teams = Array.from(teamMap.values())
      .map(team => ({
        ...team,
        competitions: Array.from(team.competitions),
        competitionsCount: team.competitions.size
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    setDataItems('teams', teams);
    renderTeamsTable(teams);
    populateTeamCompetitionFilter(teams);
  } finally {
    setDataLoading('teams', false);
  }
}

async function loadNewsData(query) {
  setDataLoading('news', true);
  try {
    const [news, propriasNews] = await Promise.allSettled([
      fetchNewsData(),
      fetchPropriasNews()
    ]);

    let allNews = [];
    if (news.status === 'fulfilled') allNews.push(...news.value.map(n => ({ ...n, _source: 'final' })));
    if (propriasNews.status === 'fulfilled') allNews.push(...propriasNews.value.map(n => ({ ...n, _source: 'proprias' })));

    // Sort by date
    allNews.sort((a, b) => new Date(b.updated_at || b.published_at || 0) - new Date(a.updated_at || a.published_at || 0));

    // Apply filters
    if (query.category) {
      allNews = allNews.filter(n => n.category === query.category);
    }
    if (query.status) {
      allNews = allNews.filter(n => n.status === query.status);
    }

    // Pagination
    const page = parseInt(query.page) || 1;
    const pageSize = 25;
    const start = (page - 1) * pageSize;
    const paginated = allNews.slice(start, start + pageSize);

    setDataItems('news', paginated, allNews.length);
    renderNewsTable(paginated);
    populateCategoryFilter(allNews);
  } finally {
    setDataLoading('news', false);
  }
}

async function loadFantasyData(query) {
  setDataLoading('fantasy', true);
  try {
    const [catalog, calendarStatus] = await Promise.allSettled([
      fetchFantasyCatalogLocal(),
      fetchCalendarStatus()
    ]);

    // Rounds
    const rounds = catalog.status === 'fulfilled' && catalog.value?.rondas ? catalog.value.rondas : [];
    renderFantasyRounds(rounds);

    // Leagues (would come from Edge Function)
    renderFantasyLeagues([]);

    // Catalog
    const players = catalog.status === 'fulfilled' && catalog.value?.jogadores ? catalog.value.jogadores : [];
    renderFantasyCatalog(players);

    // Standings
    renderFantasyStandings([]);
  } finally {
    setDataLoading('fantasy', false);
  }
}

async function loadFeaturesData() {
  // Features would come from Edge Function or config
  renderFeaturesTable([]);
}

async function loadMonitoringData() {
  uiStore.set('loading', true);
  try {
    const services = ['supabase', 'workerNotifications', 'espn', 'sportsdb', 'github', 'fantasyWorker'];
    const results = await Promise.allSettled(
      services.map(s => checkServiceHealth(s))
    );

    const serviceStatuses = {};
    results.forEach((result, index) => {
      const service = services[index];
      if (result.status === 'fulfilled') {
        serviceStatuses[service] = result.value;
      } else {
        serviceStatuses[service] = { status: 'down', details: result.reason?.message, error: true };
      }
    });

    renderServiceGrid(serviceStatuses);
    renderSyncTable(serviceStatuses);
  } finally {
    uiStore.set('loading', false);
  }
}

async function loadLogsData(query) {
  setDataLoading('logs', true);
  // Logs would come from Edge Function
  setDataItems('logs', [], 0);
}

async function loadAuditData(query) {
  setDataLoading('audit', true);
  // Audit would come from Edge Function
  setDataItems('audit', [], 0);
}

// Render functions (stubs - will be implemented in components)
function renderOverviewStats(stats) {
  const container = document.getElementById('overviewStats');
  if (!container) return;

  container.innerHTML = `
    <div class="card stat-card">
      <div class="stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12V7H5"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg></div>
      <div class="stat-value">${stats.totalMatches}</div>
      <div class="stat-label">Total de Jogos</div>
      <div class="stat-trend neutral">${stats.liveMatches} ao vivo · ${stats.finishedMatches} terminados</div>
    </div>
    <div class="card stat-card">
      <div class="stat-icon" style="background: var(--info-light); color: var(--info);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></div>
      <div class="stat-value">${stats.totalNews}</div>
      <div class="stat-label">Notícias Publicadas</div>
    </div>
    <div class="card stat-card">
      <div class="stat-icon" style="background: var(--success-light); color: var(--success);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5Z"/><path d="M2 17l10 5 10-5"/></svg></div>
      <div class="stat-value">${stats.fantasyPlayers}</div>
      <div class="stat-label">Jogadores Fantasy</div>
      <div class="stat-trend neutral">${stats.fantasyRounds} rondas configuradas</div>
    </div>
    <div class="card stat-card">
      <div class="stat-icon" style="background: var(--warning-light); color: var(--warning);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></div>
      <div class="stat-value">${Object.keys(stats.calendarStatus?.ligas || {}).length}</div>
      <div class="stat-label">Competições Ativas</div>
    </div>
  `;
}

function renderOverviewCharts() {
  // Charts will be rendered by Chart.js in components
}

async function loadRecentActivity() {
  // Activity from audit log
}

async function loadHealthChecks() {
  // Already loaded in loadMonitoringData
}

function renderMatchesTable(matches) {
  const tbody = document.getElementById('matchesTableBody');
  if (!tbody) return;

  tbody.innerHTML = matches.map(match => `
    <tr class="match-row">
      <td>${formatCompetitionName(match._competition)}</td>
      <td>
        <div class="match-teams">
          <div class="match-team">
            <img class="match-team-logo" src="${validateImageUrl(match.logo_casa) || ''}" alt="${escapeHtml(match.casa)}" onerror="this.style.display='none'">
            <span class="match-team-name">${escapeHtml(match.casa)}</span>
          </div>
          <span class="vs-sep">vs</span>
          <div class="match-team">
            <span class="match-team-name">${escapeHtml(match.fora)}</span>
            <img class="match-team-logo" src="${validateImageUrl(match.logo_fora) || ''}" alt="${escapeHtml(match.fora)}" onerror="this.style.display='none'">
          </div>
        </div>
      </td>
      <td><span class="match-status ${match.estado}">${capitalize(match.estado)}</span></td>
      <td class="match-score ${match.estado === 'terminado' ? 'finished' : ''}">${match.golos_casa !== null && match.golos_fora !== null ? `${match.golos_casa} - ${match.golos_fora}` : '—'}</td>
      <td><span class="match-date">${formatDateTime(match.inicio_utc)}</span></td>
      <td>${match.ronda || '—'}</td>
      <td>${match._source || '—'}</td>
      <td>
        <div class="table-actions">
          <button class="table-action-btn" data-action="view" data-id="${match.id}" title="Ver detalhes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></button>
          <button class="table-action-btn" data-action="edit" data-id="${match.id}" title="Editar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/></svg></button>
        </div>
      </td>
    </tr>
  `).join('');

  // Add event listeners
  tbody.querySelectorAll('[data-action="view"]').forEach(btn => {
    btn.addEventListener('click', () => openMatchModal(btn.dataset.id));
  });
}

function renderCompetitionsTable(competitions) {
  const tbody = document.getElementById('competitionsTableBody');
  if (!tbody) return;

  tbody.innerHTML = competitions.map(comp => `
    <tr>
      <td><strong>${escapeHtml(comp.name)}</strong></td>
      <td>${getCompetitionCountry(comp.key)}</td>
      <td>${getCompetitionType(comp.key)}</td>
      <td>${new Date().getFullYear()}/${new Date().getFullYear() + 1}</td>
      <td>${comp.teams}</td>
      <td><span class="badge ${comp.statuses.includes('ao vivo') ? 'badge-info' : comp.statuses.includes('terminado') ? 'badge-success' : 'badge-neutral'}">${comp.statuses.join(', ')}</span></td>
      <td>${comp.nextMatch ? formatDateTime(comp.nextMatch.inicio_utc) : '—'}</td>
      <td>
        <div class="table-actions">
          <button class="table-action-btn" data-action="view" data-id="${comp.key}" title="Ver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></button>
          <button class="table-action-btn" data-action="edit" data-id="${comp.key}" title="Editar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/></svg></button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderTeamsTable(teams) {
  const tbody = document.getElementById('teamsTableBody');
  if (!tbody) return;

  tbody.innerHTML = teams.map(team => `
    <tr>
      <td><div class="team-logo-placeholder">${team.name.charAt(0)}</div></td>
      <td><strong>${escapeHtml(team.name)}</strong></td>
      <td>${getTeamCountry(team.name)}</td>
      <td>${team.competitions.slice(0, 3).map(formatCompetitionName).join(', ')}${team.competitionsCount > 3 ? ` +${team.competitionsCount - 3}` : ''}</td>
      <td>${team.matches} jogos</td>
      <td>
        <div class="table-actions">
          <button class="table-action-btn" data-action="view" data-id="${team.name}" title="Ver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></button>
          <button class="table-action-btn" data-action="edit" data-id="${team.name}" title="Editar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/></svg></button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderNewsTable(news) {
  const tbody = document.getElementById('newsTableBody');
  if (!tbody) return;

  tbody.innerHTML = news.map(item => `
    <tr>
      <td>${item.image_url ? `<img src="${item.image_url}" alt="" style="width: 60px; height: 40px; object-fit: cover; border-radius: 4px;">` : '<span class="text-muted">—</span>'}</td>
      <td><strong>${escapeHtml(truncate(item.title, 60))}</strong></td>
      <td><span class="badge badge-info">${item.category || '—'}</span></td>
      <td><span class="badge ${item.status === 'published' ? 'badge-success' : item.status === 'draft' ? 'badge-warning' : 'badge-neutral'}">${item.status || '—'}</span></td>
      <td>${item.author || '—'}</td>
      <td>${formatDateTime(item.published_at || item.updated_at)}</td>
      <td>
        <div class="table-actions">
          <button class="table-action-btn" data-action="view" data-id="${item.id}" title="Ver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></button>
          <button class="table-action-btn" data-action="edit" data-id="${item.id}" title="Editar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/></svg></button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderFantasyRounds(rounds) {
  const container = document.getElementById('fantasyRoundsList');
  if (!container) return;

  if (!rounds.length) {
    container.innerHTML = '<div class="empty-state"><p class="empty-title">Nenhuma ronda configurada</p></div>';
    return;
  }

  container.innerHTML = rounds.map(round => `
    <div class="round-card">
      <div class="round-info">
        <span class="round-id">${escapeHtml(round.id)}</span>
        <div class="round-dates">
          <span>Início: ${formatDateTime(round.inicio)}</span>
          <span>Bloqueio: ${formatDateTime(round.bloqueio)}</span>
          <span>Fim: ${formatDateTime(round.fim)}</span>
        </div>
        <span class="badge ${round.estado === 'aberta' ? 'badge-success' : round.estado === 'calculada' ? 'badge-info' : 'badge-warning'}">${round.estado}</span>
      </div>
      <div class="round-stats">
        <span>Equipas: —</span>
        <span>Pontos calculados: —</span>
      </div>
      <div class="round-actions">
        <button class="btn btn-secondary btn-sm" data-action="calculate" data-round="${round.id}">Calcular Pontos</button>
        <button class="btn btn-secondary btn-sm" data-action="view" data-round="${round.id}">Ver Detalhes</button>
      </div>
    </div>
  `).join('');
}

function renderFantasyLeagues(leagues) {
  const container = document.getElementById('fantasyLeaguesList');
  if (!container) return;
  container.innerHTML = '<div class="empty-state"><p class="empty-title">Ligas privadas carregadas via Edge Function</p></div>';
}

function renderFantasyCatalog(players) {
  const tbody = document.getElementById('catalogTableBody');
  if (!tbody) return;

  tbody.innerHTML = players.slice(0, 100).map(player => `
    <tr>
      <td>${escapeHtml(player.n)}</td>
      <td><span class="badge badge-accent">${player.pos}</span></td>
      <td>${escapeHtml(player.eq)}</td>
      <td>${escapeHtml(player.liga)}</td>
      <td class="font-mono">${player.pr.toFixed(1)}M</td>
      <td><span class="badge ${player.ativo ? 'badge-success' : 'badge-neutral'}">${player.ativo ? 'Sim' : 'Não'}</span></td>
    </tr>
  `).join('');
}

function renderFantasyStandings(standings) {
  const tbody = document.getElementById('standingsTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="5" class="table-empty">Selecione uma liga</td></tr>';
}

function renderFeaturesTable(features) {
  const tbody = document.getElementById('featuresTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Funcionalidades carregadas via Edge Function</td></tr>';
}

function renderServiceGrid(services) {
  const container = document.getElementById('serviceGrid');
  if (!container) return;

  const serviceLabels = {
    supabase: 'Supabase',
    workerNotifications: 'Worker Notificações',
    espn: 'ESPN API',
    sportsdb: 'TheSportsDB',
    github: 'GitHub API',
    fantasyWorker: 'Worker Fantasy Ligas'
  };

  container.innerHTML = Object.entries(services).map(([key, status]) => `
    <div class="service-card">
      <div class="service-header">
        <span class="service-name">${serviceLabels[key] || key}</span>
        <div class="service-status">
          <span class="status-indicator status-${status.status}">
            <span class="status-dot"></span>
            ${capitalize(status.status)}
          </span>
        </div>
      </div>
      <div class="service-body">
        <div class="service-metric">
          <span class="service-metric-label">Estado</span>
          <span class="service-metric-value">${capitalize(status.status)}</span>
        </div>
        <div class="service-metric">
          <span class="service-metric-label">Detalhes</span>
          <span class="service-metric-value">${escapeHtml(status.details || '—')}</span>
        </div>
        ${status.latency ? `
        <div class="service-metric">
          <span class="service-metric-label">Latência</span>
          <span class="service-latency ${status.latency < 500 ? 'fast' : status.latency < 2000 ? 'medium' : 'slow'}">${status.latency}ms</span>
        </div>
        ` : ''}
      </div>
    </div>
  `).join('');
}

function renderSyncTable(services) {
  const tbody = document.getElementById('syncTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Status de sincronização disponível via Edge Function</td></tr>';
}

// Helper functions
function parseQueryString(queryString) {
  const params = new URLSearchParams(queryString);
  const result = {};
  for (const [key, value] of params) {
    result[key] = value;
  }
  return result;
}

function updateHash(path, query) {
  const queryString = new URLSearchParams(query).toString();
  const hash = queryString ? `#${path}?${queryString}` : `#${path}`;
  if (window.location.hash !== hash) {
    window.history.pushState({}, '', hash);
  }
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatCompetitionName(key) {
  const names = {
    champions: 'Liga dos Campeões',
    europa: 'Liga Europa',
    conference: 'Liga Conferência',
    competicoes: 'Competições Nacionais',
    liga2: 'Liga Portugal 2',
    liga3: 'Liga 3',
    tacas: 'Taças'
  };
  return names[key] || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function getCompetitionCountry(key) {
  const countries = {
    champions: 'Europa',
    europa: 'Europa',
    conference: 'Europa',
    competicoes: 'Portugal',
    liga2: 'Portugal',
    liga3: 'Portugal',
    tacas: 'Portugal'
  };
  return countries[key] || '—';
}

function getCompetitionType(key) {
  const types = {
    champions: 'Internacional',
    europa: 'Internacional',
    conference: 'Internacional',
    competicoes: 'Liga',
    liga2: 'Liga',
    liga3: 'Liga',
    tacas: 'Taça'
  };
  return types[key] || '—';
}

function findNextMatch(matches) {
  const now = new Date();
  const future = matches
    .filter(m => new Date(m.inicio_utc) > now)
    .sort((a, b) => new Date(a.inicio_utc) - new Date(b.inicio_utc));
  return future[0] || null;
}

function getTeamCountry(teamName) {
  // Simplified - would need a proper mapping
  const portugalTeams = ['Benfica', 'Porto', 'Sporting', 'Braga', 'Vitória', 'Gil Vicente', 'Famalicão', 'Estoril', 'Rio Ave', 'Casa Pia', 'Arouca', 'Chaves', 'Estrela', 'Moreirense', 'Nacional', 'Santa Clara', 'Farense', 'AVS'];
  if (portugalTeams.some(t => teamName.includes(t))) return 'Portugal';
  return '—';
}

function populateCompetitionFilter(matches) {
  const select = document.getElementById('matchesFilterCompetition');
  if (!select) return;
  const competitions = [...new Set(matches.map(m => m._competition))].sort();
  select.innerHTML = '<option value="">Todas as competições</option>' +
    competitions.map(c => `<option value="${c}">${formatCompetitionName(c)}</option>`).join('');
}

function populateCountryFilter(competitions) {
  const select = document.getElementById('competitionsFilterCountry');
  if (!select) return;
  const countries = [...new Set(competitions.map(c => getCompetitionCountry(c.key)))].sort();
  select.innerHTML = '<option value="">Todos os países</option>' +
    countries.map(c => `<option value="${c}">${c}</option>`).join('');
}

function populateTeamCompetitionFilter(teams) {
  const select = document.getElementById('teamsFilterCompetition');
  if (!select) return;
  const comps = [...new Set(teams.flatMap(t => t.competitions))].sort();
  select.innerHTML = '<option value="">Todas as competições</option>' +
    comps.map(c => `<option value="${c}">${formatCompetitionName(c)}</option>`).join('');
}

function populateCategoryFilter(news) {
  const select = document.getElementById('newsFilterCategory');
  if (!select) return;
  const categories = [...new Set(news.map(n => n.category).filter(Boolean))].sort();
  select.innerHTML = '<option value="">Todas as categorias</option>' +
    categories.map(c => `<option value="${c}">${c}</option>`).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateImageUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    // Only allow HTTPS URLs
    if (u.protocol !== 'https:') return '';
    // Optional: restrict to known domains if needed
    return url;
  } catch {
    return '';
  }
}

function truncate(str, maxLength = 60) {
  if (!str || str.length <= maxLength) return str;
  return str.slice(0, maxLength - 1) + '…';
}

function openMatchModal(matchId) {
  // Will be implemented with match details modal
  console.log('Open match modal:', matchId);
}

/**
 * Route guards
 */
export function addRouteGuard(guard) {
  routeGuards.push(guard);
}

export function removeRouteGuard(guard) {
  const index = routeGuards.indexOf(guard);
  if (index > -1) routeGuards.splice(index, 1);
}

/**
 * Route listeners
 */
export function onRouteChange(callback) {
  routeListeners.add(callback);
  return () => routeListeners.delete(callback);
}

export function getCurrentRoute() {
  return currentRoute;
}

export default {
  initRouter,
  navigateTo,
  addRouteGuard,
  removeRouteGuard,
  onRouteChange,
  getCurrentRoute,
  ROUTES
};