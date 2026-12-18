/**
 * Admin Dashboard - Overview Charts
 * Chart.js charts for the overview section
 */

import { UI_CONFIG } from '../core/config.js';

let overviewCharts = {};

/**
 * Get theme-aware chart colors
 */
function getChartColors() {
  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  return {
    ...UI_CONFIG.chartColors,
    grid: isDark ? 'rgba(154, 164, 176, 0.1)' : 'rgba(93, 102, 114, 0.1)',
    text: isDark ? '#9aa4b0' : '#5d6672',
    background: isDark ? 'transparent' : 'transparent'
  };
}

/**
 * Default chart options
 */
const defaultOptions = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 750,
    easing: 'easeOutQuart'
  },
  interaction: {
    intersect: false,
    mode: 'index'
  },
  plugins: {
    legend: {
      display: true,
      position: 'top',
      align: 'start',
      labels: {
        usePointStyle: true,
        padding: 16,
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 12
        },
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
      usePointStyle: true,
      titleFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
        weight: '600'
      },
      bodyFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 12
      }
    }
  },
  scales: {
    x: {
      grid: {
        display: false,
        drawBorder: false
      },
      ticks: {
        color: '#6b7280',
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 11
        },
        maxTicksLimit: 12
      }
    },
    y: {
      grid: {
        color: 'rgba(154, 164, 176, 0.1)',
        drawBorder: false
      },
      ticks: {
        color: '#6b7280',
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 11
        },
        stepSize: 1
      },
      beginAtZero: true
    }
  }
};

/**
 * Create or update a line chart
 */
function createLineChart(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) {
    console.warn(`Canvas ${canvasId} not found`);
    return null;
  }

  const ctx = canvas.getContext('2d');

  // Destroy existing chart
  if (overviewCharts[canvasId]) {
    overviewCharts[canvasId].destroy();
  }

  const colors = getChartColors();
  const mergedOptions = deepMerge(defaultOptions, {
    plugins: {
      legend: { display: false },
      tooltip: {
        ...defaultOptions.plugins.tooltip,
        callbacks: {
          label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}`
        }
      }
    },
    scales: {
      ...defaultOptions.scales,
      y: {
        ...defaultOptions.scales.y,
        grid: {
          color: colors.grid,
          drawBorder: false
        },
        ticks: {
          ...defaultOptions.scales.y.ticks,
          color: colors.text
        }
      },
      x: {
        ...defaultOptions.scales.x,
        ticks: {
          ...defaultOptions.scales.x.ticks,
          color: colors.text
        }
      }
    }
  }, options);

  const chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels || [],
      datasets: data.datasets.map((ds, i) => ({
        label: ds.label,
        data: ds.data,
        borderColor: ds.borderColor || getColorForIndex(i),
        backgroundColor: ds.backgroundColor || `${getColorForIndex(i)}20`,
        fill: ds.fill !== false,
        tension: ds.tension ?? 0.3,
        pointRadius: ds.pointRadius ?? 0,
        pointHoverRadius: ds.pointHoverRadius ?? 6,
        pointBackgroundColor: ds.pointBackgroundColor || getColorForIndex(i),
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        ...ds
      }))
    },
    options: mergedOptions
  });

  overviewCharts[canvasId] = chart;
  return chart;
}

/**
 * Create or update a bar chart
 */
function createBarChart(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');

  if (overviewCharts[canvasId]) {
    overviewCharts[canvasId].destroy();
  }

  const colors = getChartColors();
  const mergedOptions = deepMerge(defaultOptions, {
    plugins: {
      legend: { display: false }
    },
    scales: {
      ...defaultOptions.scales,
      y: {
        ...defaultOptions.scales.y,
        grid: { color: colors.grid },
        ticks: { color: colors.text }
      },
      x: {
        ...defaultOptions.scales.x,
        ticks: { color: colors.text }
      }
    }
  }, options);

  const chart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.labels || [],
      datasets: data.datasets.map((ds, i) => ({
        label: ds.label,
        data: ds.data,
        backgroundColor: ds.backgroundColor || getColorForIndex(i),
        borderColor: ds.borderColor || getColorForIndex(i),
        borderWidth: ds.borderWidth ?? 0,
        borderRadius: ds.borderRadius ?? 6,
        borderSkipped: ds.borderSkipped ?? false,
        ...ds
      }))
    },
    options: mergedOptions
  });

  overviewCharts[canvasId] = chart;
  return chart;
}

/**
 * Create or update a doughnut chart
 */
function createDoughnutChart(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');

  if (overviewCharts[canvasId]) {
    overviewCharts[canvasId].destroy();
  }

  const colors = getChartColors();
  const mergedOptions = deepMerge({
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: {
        position: 'right',
        labels: {
          usePointStyle: true,
          padding: 16,
          font: { family: 'Inter, system-ui, sans-serif', size: 12 },
          color: colors.text
        }
      },
      tooltip: defaultOptions.plugins.tooltip
    }
  }, options);

  const chart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.labels || [],
      datasets: [{
        data: data.data || [],
        backgroundColor: data.backgroundColor || [
          colors.primary,
          colors.success,
          colors.warning,
          colors.danger,
          colors.info,
          colors.home,
          colors.draw,
          colors.away
        ],
        borderWidth: 0,
        hoverOffset: 8
      }]
    },
    options: mergedOptions
  });

  overviewCharts[canvasId] = chart;
  return chart;
}

/**
 * Destroy chart
 */
function destroyChart(canvasId) {
  const chart = overviewCharts[canvasId];
  if (chart) {
    chart.destroy();
    delete overviewCharts[canvasId];
  }
}

/**
 * Destroy all charts
 */
function destroyAllCharts() {
  Object.values(overviewCharts).forEach(chart => chart.destroy());
  overviewCharts = {};
}

/**
 * Resize all charts
 */
function resizeAllCharts() {
  Object.values(overviewCharts).forEach(chart => chart.resize());
}

/**
 * Get color for dataset index
 */
function getColorForIndex(index) {
  const colors = [
    UI_CONFIG.chartColors.primary,
    UI_CONFIG.chartColors.success,
    UI_CONFIG.chartColors.warning,
    UI_CONFIG.chartColors.danger,
    UI_CONFIG.chartColors.info,
    UI_CONFIG.chartColors.home,
    UI_CONFIG.chartColors.draw,
    UI_CONFIG.chartColors.away
  ];
  return colors[index % colors.length];
}

/**
 * Deep merge objects
 */
function deepMerge(target, ...sources) {
  const result = { ...target };
  sources.forEach(source => {
    Object.keys(source).forEach(key => {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = deepMerge(target[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    });
  });
  return result;
}

/**
 * Load overview charts
 */
export async function loadOverviewCharts() {
  // Users chart - last 30 days
  createLineChart('chartUsers', {
    labels: Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      return d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
    }),
    datasets: [{
      label: 'Novos Utilizadores',
      data: Array.from({ length: 30 }, () => Math.floor(Math.random() * 20) + 5),
      borderColor: UI_CONFIG.chartColors.primary,
      backgroundColor: `${UI_CONFIG.chartColors.primary}20`,
      fill: true,
      tension: 0.3
    }]
  });

  // Matches by competition
  createBarChart('chartMatchesComp', {
    labels: ['Liga dos Campeões', 'Liga Europa', 'Liga Conferência', 'Primeira Liga', 'Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1'],
    datasets: [{
      label: 'Jogos',
      data: [96, 80, 48, 306, 380, 380, 380, 306, 306],
      backgroundColor: [
        UI_CONFIG.chartColors.primary,
        UI_CONFIG.chartColors.success,
        UI_CONFIG.chartColors.warning,
        UI_CONFIG.chartColors.danger,
        UI_CONFIG.chartColors.info,
        UI_CONFIG.chartColors.home,
        UI_CONFIG.chartColors.draw,
        UI_CONFIG.chartColors.away,
        UI_CONFIG.chartColors.primary
      ],
      borderRadius: 6
    }]
  });

  // Match status distribution
  createDoughnutChart('chartMatchesStatus', {
    labels: ['Agendados', 'Ao Vivo', 'Terminados', 'Adiados', 'Cancelados'],
    datasets: [{
      data: [120, 5, 80, 3, 2],
      backgroundColor: [
        UI_CONFIG.chartColors.info,
        UI_CONFIG.chartColors.danger,
        UI_CONFIG.chartColors.success,
        UI_CONFIG.chartColors.warning,
        UI_CONFIG.chartColors.text
      ]
    }]
  });

  // Fantasy teams per round
  createLineChart('chartFantasyRounds', {
    labels: ['Ronda 1', 'Ronda 2', 'Ronda 3', 'Ronda 4', 'Ronda 5', 'Ronda 6', 'Ronda 7', 'Ronda 8', 'Ronda 9', 'Ronda 10'],
    datasets: [{
      label: 'Equipas Submetidas',
      data: [142, 156, 148, 162, 155, 167, 159, 171, 163, 168],
      borderColor: UI_CONFIG.chartColors.primary,
      backgroundColor: `${UI_CONFIG.chartColors.primary}15`,
      fill: true,
      tension: 0.3
    }]
  });
}

export function resizeOverviewCharts() {
  Object.values(overviewCharts).forEach(chart => chart.resize());
}

export function destroyOverviewCharts() {
  Object.values(overviewCharts).forEach(chart => chart.destroy());
  overviewCharts = {};
}

export default {
  loadOverviewCharts,
  resizeOverviewCharts,
  destroyOverviewCharts,
  createLineChart,
  createBarChart,
  createDoughnutChart
};