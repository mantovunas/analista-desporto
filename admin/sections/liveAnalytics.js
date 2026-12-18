/**
 * Admin Dashboard — Live Analytics Section
 * Real-time visitor monitoring with charts and tables
 */

import { uiStore, dataStore, addToast } from '../core/store.js';
import { liveGetCurrentMetrics, liveGetSnapshots, liveGetRecentCounts, liveCleanupExpiredSessions, liveGenerateSnapshot } from '../core/api.js';
import { formatDateTime, formatRelativeTime } from '../utils/helpers.js';

let liveCharts = {};
let liveUpdateInterval = null;
let currentChartWindow = '1h';

// Chart color palette
const CHART_COLORS = {
  total: '#6d4aff',
  authenticated: '#5bb3ff',
  anonymous: '#ffb020',
  admin: '#ff6b6b',
  devices: {
    desktop: '#5bb3ff',
    mobile: '#3ecf78',
    tablet: '#ffb020',
    unknown: '#9aa4b0'
  }
};

/**
 * Initialize Live Analytics section
 */
export async function initLiveAnalytics() {
  console.log('[LiveAnalytics] Initializing...');

  // Load initial data
  await loadLiveMetrics();
  await loadLiveCharts();
  await loadLivePages();
  await loadLiveMatches();
  await loadLiveConfig();

  // Set up event listeners
  setupEventListeners();

  // Start auto-refresh
  startAutoRefresh();

  console.log('[LiveAnalytics] Initialized');
}

/**
 * Load current live metrics
 */
async function loadLiveMetrics() {
  try {
    const metrics = await liveGetCurrentMetrics();
    if (!metrics) throw new Error('No metrics returned');

    renderLiveStats(metrics);
    updateLiveIndicator(true);
  } catch (error) {
    console.error('[LiveAnalytics] Failed to load metrics:', error);
    updateLiveIndicator(false);
    renderLiveStatsError();
  }
}

/**
 * Render live stats cards
 */
function renderLiveStats(metrics) {
  const container = document.getElementById('liveAnalyticsStats');
  if (!container) return;

  const stats = [
    {
      id: 'total',
      label: 'Visitantes Simultâneos',
      value: metrics.total_visitors || 0,
      icon: 'users',
      trend: null,
      class: 'live-stat-card'
    },
    {
      id: 'authenticated',
      label: 'Autenticados',
      value: metrics.authenticated_count || 0,
      icon: 'user-check',
      trend: null,
      class: 'live-stat-card authenticated'
    },
    {
      id: 'anonymous',
      label: 'Anónimos',
      value: metrics.anonymous_count || 0,
      icon: 'user',
      trend: null,
      class: 'live-stat-card anonymous'
    },
    {
      id: 'admin',
      label: 'Administradores',
      value: metrics.admin_count || 0,
      icon: 'shield',
      trend: null,
      class: 'live-stat-card admin'
    }
  ];

  container.innerHTML = stats.map(stat => `
    <div class="card stat-card ${stat.class}">
      <div class="stat-icon" style="background: var(--${stat.id === 'total' ? 'accent' : stat.id === 'authenticated' ? 'info' : stat.id === 'anonymous' ? 'warning' : 'danger'}-light); color: var(--${stat.id === 'total' ? 'accent' : stat.id === 'authenticated' ? 'info' : stat.id === 'anonymous' ? 'warning' : 'danger'});">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${getStatIcon(stat.icon)}</svg>
      </div>
      <div class="stat-value">${formatNumber(stat.value)}</div>
      <div class="stat-label">${stat.label}</div>
    </div>
  `).join('');

  // Store metrics for recent counts
  uiStore.set('liveMetrics', metrics);
}

/**
 * Get SVG icon for stat
 */
function getStatIcon(name) {
  const icons = {
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'user-check': '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="20 6 23 9 26 6"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
  };
  return icons[name] || icons.users;
}

/**
 * Render error state for stats
 */
function renderLiveStatsError() {
  const container = document.getElementById('liveAnalyticsStats');
  if (!container) return;

  container.innerHTML = `
    <div class="card stat-card" style="grid-column: 1 / -1; text-align: center;">
      <div class="stat-icon" style="background: var(--danger-light); color: var(--danger);">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
      </div>
      <div class="stat-value">—</div>
      <div class="stat-label">Não foi possível carregar métricas</div>
    </div>
  `;
}

/**
 * Update live connection indicator
 */
function updateLiveIndicator(connected) {
  const indicator = document.querySelector('.live-indicator');
  if (!indicator) return;

  if (connected) {
    indicator.style.display = 'inline-flex';
    indicator.textContent = 'LIVE';
    indicator.classList.add('live-indicator');
  } else {
    indicator.textContent = 'OFFLINE';
    indicator.style.background = 'var(--line)';
    indicator.style.color = 'var(--ink-muted)';
    indicator.style.animation = 'none';
  }
}

/**
 * Load and initialize charts
 */
async function loadLiveCharts() {
  try {
    // Load historical snapshots for charts
    await Promise.all([
      loadSnapshotsForChart('1h', 'chartLiveVisitors', 'visitors'),
      loadSnapshotsForChart('1h', 'chartLiveVisitorTypes', 'types'),
      loadSnapshotsForChart('1h', 'chartLiveDevices', 'devices'),
      loadSnapshotsForChart('1h', 'chartLiveCountries', 'countries')
    ]);

    // Set up chart window selector
    const selector = document.getElementById('liveChartWindow');
    if (selector) {
      selector.addEventListener('change', async (e) => {
        currentChartWindow = e.target.value;
        await refreshCharts();
      });
    }
  } catch (error) {
    console.error('[LiveAnalytics] Failed to load charts:', error);
  }
}

/**
 * Load snapshots for a specific chart
 */
async function loadSnapshotsForChart(windowLabel, canvasId, type) {
  try {
    const snapshots = await liveGetSnapshots(windowLabel, 100);
    if (!snapshots || !snapshots.length) return;

    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    // Destroy existing chart
    if (window.Chart && liveCharts[canvasId]) {
      liveCharts[canvasId].destroy();
    }

    // Prepare data based on type
    let chartData;
    switch (type) {
      case 'visitors':
        chartData = prepareVisitorsData(snapshots);
        break;
      case 'types':
        chartData = prepareVisitorTypesData(snapshots);
        break;
      case 'devices':
        chartData = prepareDevicesData(snapshots);
        break;
      case 'countries':
        chartData = prepareCountriesData(snapshots);
        break;
    }

    if (chartData && window.Chart) {
      liveCharts[canvasId] = new Chart(ctx, {
        type: type === 'countries' || type === 'devices' ? 'doughnut' : 'line',
        data: chartData,
        options: getChartOptions(type)
      });
    }
  } catch (error) {
    console.error(`[LiveAnalytics] Failed to load chart ${canvasId}:`, error);
  }
}

/**
 * Prepare visitors over time data
 */
function prepareVisitorsData(snapshots) {
  // Reverse to chronological order
  const data = [...snapshots].reverse();

  return {
    labels: data.map(s => formatTimeLabel(s.window_start)),
    datasets: [
      {
        label: 'Total',
        data: data.map(s => s.total_visitors || 0),
        borderColor: CHART_COLORS.total,
        backgroundColor: `${CHART_COLORS.total}20`,
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 5
      },
      {
        label: 'Autenticados',
        data: data.map(s => s.authenticated_count || 0),
        borderColor: CHART_COLORS.authenticated,
        backgroundColor: `${CHART_COLORS.authenticated}20`,
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 5
      },
      {
        label: 'Anónimos',
        data: data.map(s => s.anonymous_count || 0),
        borderColor: CHART_COLORS.anonymous,
        backgroundColor: `${CHART_COLORS.anonymous}20`,
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 5
      }
    ]
  };
}

/**
 * Prepare visitor types data (doughnut)
 */
function prepareVisitorTypesData(snapshots) {
  const latest = snapshots[0];
  if (!latest) return null;

  return {
    labels: ['Autenticados', 'Anónimos'],
    datasets: [{
      data: [
        latest.authenticated_count || 0,
        latest.anonymous_count || 0
      ],
      backgroundColor: [
        CHART_COLORS.authenticated,
        CHART_COLORS.anonymous
      ],
      borderWidth: 0,
      hoverOffset: 8
    }]
  };
}

/**
 * Prepare devices data (doughnut)
 */
function prepareDevicesData(snapshots) {
  const latest = snapshots[0];
  if (!latest || !latest.devices_breakdown) return null;

  const devices = latest.devices_breakdown;
  const labels = Object.keys(devices);
  const data = Object.values(devices);

  return {
    labels: labels.map(l => l.charAt(0).toUpperCase() + l.slice(1)),
    datasets: [{
      data,
      backgroundColor: labels.map(l => CHART_COLORS.devices[l] || CHART_COLORS.devices.unknown),
      borderWidth: 0,
      hoverOffset: 8
    }]
  };
}

/**
 * Prepare countries data (doughnut)
 */
function prepareCountriesData(snapshots) {
  const latest = snapshots[0];
  if (!latest || !latest.countries_breakdown) return null;

  const countries = latest.countries_breakdown;
  const labels = Object.keys(countries);
  const data = Object.values(countries);

  const colors = [
    CHART_COLORS.total,
    CHART_COLORS.success,
    CHART_COLORS.warning,
    CHART_COLORS.info,
    CHART_COLORS.danger,
    '#8b5cf6',
    '#ec4899',
    '#14b8a6',
    '#f97316',
    '#6366f1'
  ];

  return {
    labels: labels.map(l => l.toUpperCase()),
    datasets: [{
      data,
      backgroundColor: labels.map((_, i) => colors[i % colors.length]),
      borderWidth: 0,
      hoverOffset: 8
    }]
  };
}

/**
 * Get chart options based on type
 */
function getChartOptions(type) {
  const isDoughnut = type === 'countries' || type === 'devices' || type === 'types';

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 750, easing: 'easeOutQuart' },
    interaction: { intersect: false, mode: 'index' },
    plugins: {
      legend: {
        display: true,
        position: isDoughnut ? 'right' : 'top',
        align: 'start',
        labels: {
          usePointStyle: true,
          padding: 16,
          font: { family: 'Inter, system-ui, sans-serif', size: 12 },
          color: '#9aa4b0'
        }
      },
      tooltip: {
        backgroundColor: '#181d24',
        titleColor: '#eef1f4',
        bodyColor: '#eef1f4',
        borderColor: '#262d36',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 8,
        displayColors: true,
        boxPadding: 8,
        usePointStyle: true
      }
    },
    scales: isDoughnut ? {} : {
      x: {
        grid: { display: false, drawBorder: false },
        ticks: { color: '#6b7280', font: { family: 'Inter, system-ui, sans-serif', size: 11 }, maxTicksLimit: 12 }
      },
      y: {
        grid: { color: 'rgba(154, 164, 176, 0.1)', drawBorder: false },
        ticks: { color: '#6b7280', font: { family: 'Inter, system-ui, sans-serif', size: 11 }, stepSize: 1 },
        beginAtZero: true
      }
    }
  };
}

/**
 * Format time label for chart
 */
function formatTimeLabel(isoString) {
  const date = new Date(isoString);
  return date.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Refresh all charts with new window
 */
async function refreshCharts() {
  try {
    await Promise.all([
      loadSnapshotsForChart(currentChartWindow, 'chartLiveVisitors', 'visitors'),
      loadSnapshotsForChart(currentChartWindow, 'chartLiveVisitorTypes', 'types'),
      loadSnapshotsForChart(currentChartWindow, 'chartLiveDevices', 'devices'),
      loadSnapshotsForChart(currentChartWindow, 'chartLiveCountries', 'countries')
    ]);
  } catch (error) {
    console.error('[LiveAnalytics] Failed to refresh charts:', error);
  }
}

/**
 * Load live pages table
 */
async function loadLivePages() {
  const tbody = document.getElementById('livePagesTableBody');
  if (!tbody) return;

  try {
    const metrics = await liveGetCurrentMetrics();
    if (!metrics || !metrics.pages) {
      tbody.innerHTML = '<tr><td colspan="5" class="table-empty">Sem dados de páginas</td></tr>';
      return;
    }

    const pages = Object.entries(metrics.pages || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20);

    if (!pages.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="table-empty">Nenhuma página a ser visitada</td></tr>';
      return;
    }

    tbody.innerHTML = pages.map(([path, count]) => {
      const section = inferSectionFromPath(path);
      const devices = getDeviceBreakdownForPath(path); // Would need per-path data

      return `
        <tr class="live-page-row">
          <td>
            <div class="live-page-path">
              <span class="live-page-url">${escapeHtml(path)}</span>
              <span class="live-page-title">${escapeHtml(getPageTitle(path))}</span>
            </div>
          </td>
          <td><span class="live-page-section">${section}</span></td>
          <td><span class="live-page-count">${count}</span></td>
          <td><div class="live-page-devices">${renderDeviceBadges(devices)}</div></td>
          <td>${formatRelativeTime(new Date())}</td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    console.error('[LiveAnalytics] Failed to load live pages:', error);
    tbody.innerHTML = '<tr><td colspan="5" class="table-error">Erro ao carregar</td></tr>';
  }
}

/**
 * Infer section from path
 */
function inferSectionFromPath(path) {
  if (path.includes('/admin')) return 'admin';
  if (path.includes('/fantasy')) return 'fantasy';
  if (path.includes('/jogos') || path.includes('/match')) return 'jogos';
  if (path.includes('/equipa') || path.includes('/team')) return 'equipas';
  if (path.includes('/competicao') || path.includes('/league')) return 'competições';
  if (path.includes('/noticia') || path.includes('/news')) return 'notícias';
  return 'home';
}

/**
 * Get device breakdown (placeholder - would need per-path data)
 */
function getDeviceBreakdownForPath(path) {
  return { desktop: 0, mobile: 0, tablet: 0 };
}

/**
 * Render device badges
 */
function renderDeviceBadges(devices) {
  return Object.entries(devices || {})
    .filter(([_, count]) => count > 0)
    .map(([type, count]) => `
      <span class="live-device-badge ${type}">${type.charAt(0).toUpperCase() + type.slice(1)}: ${count}</span>
    `).join('') || '<span class="live-device-badge">—</span>';
}

/**
 * Load live matches table
 */
async function loadLiveMatches() {
  const tbody = document.getElementById('liveMatchesTableBody');
  if (!tbody) return;

  try {
    const metrics = await liveGetCurrentMetrics();
    if (!metrics || !metrics.matches) {
      tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Nenhum jogo a ser acompanhado</td></tr>';
      return;
    }

    const matches = Object.entries(metrics.matches || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15);

    if (!matches.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Nenhum jogo a ser acompanhado</td></tr>';
      return;
    }

    tbody.innerHTML = matches.map(([matchId, count]) => {
      const matchInfo = getMatchInfo(matchId);
      return `
        <tr class="live-match-row">
          <td>
            <div class="live-match-teams">
              <span class="live-match-team-name">${matchInfo.home} vs ${matchInfo.away}</span>
            </div>
          </td>
          <td>${matchInfo.competition}</td>
          <td><span class="live-match-spectators">${count}</span></td>
          <td><span class="badge badge-info">${matchInfo.status}</span></td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    console.error('[LiveAnalytics] Failed to load live matches:', error);
    tbody.innerHTML = '<tr><td colspan="4" class="table-error">Erro ao carregar</td></tr>';
  }
}

/**
 * Get match info from ID (placeholder)
 */
function getMatchInfo(matchId) {
  // In real implementation, this would fetch from matches API
  return {
    home: 'Equipa A',
    away: 'Equipa B',
    competition: 'Liga',
    status: 'Ao Vivo'
  };
}

/**
 * Load live analytics configuration
 */
async function loadLiveConfig() {
  try {
    const response = await fetch('https://zpxnygxrunamgubnmhwi.supabase.co/functions/v1/live-analytics/config', {
      headers: { 'Content-Type': 'application/json' }
    });
    const config = await response.json();

    if (Array.isArray(config)) {
      config.forEach(item => {
        const input = document.getElementById(`config${capitalize(item.key.replace(/_/g, ''))}`);
        if (input) {
          if (input.type === 'checkbox') {
            input.checked = item.value;
          } else {
            input.value = item.value;
          }
        }
      });
    }
  } catch (error) {
    console.warn('[LiveAnalytics] Could not load config:', error);
  }
}

/**
 * Capitalize first letter
 */
function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  // Refresh buttons
  const refreshPages = document.getElementById('refreshLivePages');
  if (refreshPages) {
    refreshPages.addEventListener('click', () => {
      loadLivePages();
      loadLiveMatches();
      addToast({ type: 'success', title: 'Atualizado', message: 'Dados atualizados' });
    });
  }

  // Config save
  const saveConfig = document.getElementById('saveLiveConfig');
  if (saveConfig) {
    saveConfig.addEventListener('click', saveLiveConfig);
  }

  // Trigger cleanup
  const triggerCleanup = document.getElementById('triggerCleanup');
  if (triggerCleanup) {
    triggerCleanup.addEventListener('click', async () => {
      addToast({ type: 'info', title: 'A executar', message: 'Limpeza de sessões expiradas...' });
      const result = await liveCleanupExpiredSessions();
      if (result.success) {
        addToast({ type: 'success', title: 'Limpeza concluída', message: `${result.expired_sessions} sessões expiradas removidas` });
        loadLiveMetrics();
      } else {
        addToast({ type: 'error', title: 'Erro', message: result.error || 'Falha na limpeza' });
      }
    });
  }

  // Trigger snapshot
  const triggerSnapshot = document.getElementById('triggerSnapshot');
  if (triggerSnapshot) {
    triggerSnapshot.addEventListener('click', async () => {
      addToast({ type: 'info', title: 'A gerar', message: 'Criando snapshots históricos...' });
      const result = await liveGenerateSnapshot('5m', 300);
      if (result.success) {
        addToast({ type: 'success', title: 'Snapshot criado', message: 'Dados históricos atualizados' });
        refreshCharts();
      } else {
        addToast({ type: 'error', title: 'Erro', message: result.error || 'Falha ao gerar snapshot' });
      }
    });
  }

  // Chart window change
  const chartWindow = document.getElementById('liveChartWindow');
  if (chartWindow) {
    chartWindow.addEventListener('change', (e) => {
      currentChartWindow = e.target.value;
      refreshCharts();
    });
  }
}

/**
 * Save live analytics configuration
 */
async function saveLiveConfig() {
  const configs = [
    { key: 'heartbeat_interval_seconds', value: parseInt(document.getElementById('configHeartbeatInterval')?.value) || 15 },
    { key: 'session_timeout_seconds', value: parseInt(document.getElementById('configSessionTimeout')?.value) || 60 },
    { key: 'cleanup_interval_minutes', value: parseInt(document.getElementById('configCleanupInterval')?.value) || 5 },
    { key: 'track_admins_separately', value: document.getElementById('configTrackAdmins')?.checked },
    { key: 'anonymize_ips', value: document.getElementById('configAnonymizeIPs')?.checked },
    { key: 'require_consent', value: document.getElementById('configRequireConsent')?.checked }
  ];

  try {
    for (const config of configs) {
      await fetch('https://zpxnygxrunamgubnmhwi.supabase.co/functions/v1/live-analytics/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('sb-access-token') || ''}`
        },
        body: JSON.stringify({
          key: config.key,
          value: config.value,
          description: `Config: ${config.key}`
        })
      });
    }

    addToast({ type: 'success', title: 'Configuração guardada', message: 'Alterações aplicadas com sucesso' });
  } catch (error) {
    console.error('[LiveAnalytics] Failed to save config:', error);
    addToast({ type: 'error', title: 'Erro', message: 'Não foi possível guardar configuração' });
  }
}

/**
 * Start auto-refresh
 */
function startAutoRefresh() {
  if (liveUpdateInterval) clearInterval(liveUpdateInterval);

  liveUpdateInterval = setInterval(async () => {
    if (document.getElementById('section-live-analytics')?.style.display !== 'none') {
      await loadLiveMetrics();
      await loadLivePages();
      await loadLiveMatches();
    }
  }, 30000); // 30 seconds
}

/**
 * Stop auto-refresh
 */
export function stopLiveAnalytics() {
  if (liveUpdateInterval) {
    clearInterval(liveUpdateInterval);
    liveUpdateInterval = null;
  }
  Object.values(liveCharts).forEach(chart => chart.destroy());
  liveCharts = {};
}

/**
 * Escape HTML
 */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format number with thousand separators
 */
function formatNumber(num) {
  if (num === null || num === undefined || isNaN(num)) return '—';
  return new Intl.NumberFormat('pt-PT').format(num);
}

export default {
  initLiveAnalytics,
  loadLiveMetrics,
  loadLivePages,
  loadLiveMatches,
  loadLiveCharts,
  refreshCharts,
  startAutoRefresh,
  stopLiveAnalytics
};