/**
 * Admin Dashboard - Chart Components
 * Chart.js wrapper for admin charts
 */

import { UI_CONFIG } from '../core/config.js';

let chartInstances = new Map();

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
 * Get theme-aware colors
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
 * Create or update a line chart
 */
export function createLineChart(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) {
    console.warn(`Canvas ${canvasId} not found`);
    return null;
  }

  const ctx = canvas.getContext('2d');

  // Destroy existing chart
  if (chartInstances.has(canvasId)) {
    chartInstances.get(canvasId).destroy();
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

  chartInstances.set(canvasId, chart);
  return chart;
}

/**
 * Create or update a bar chart
 */
export function createBarChart(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');

  if (chartInstances.has(canvasId)) {
    chartInstances.get(canvasId).destroy();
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

  chartInstances.set(canvasId, chart);
  return chart;
}

/**
 * Create or update a doughnut/pie chart
 */
export function createDoughnutChart(canvasId, data, options = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');

  if (chartInstances.has(canvasId)) {
    chartInstances.get(canvasId).destroy();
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

  chartInstances.set(canvasId, chart);
  return chart;
}

/**
 * Create or update an area chart (line with fill)
 */
export function createAreaChart(canvasId, data, options = {}) {
  return createLineChart(canvasId, {
    ...data,
    datasets: data.datasets.map(ds => ({
      ...ds,
      fill: true,
      backgroundColor: ds.backgroundColor || `${ds.borderColor}20`
    }))
  }, options);
}

/**
 * Update chart data
 */
export function updateChart(canvasId, newData) {
  const chart = chartInstances.get(canvasId);
  if (!chart) return;

  if (newData.labels) chart.data.labels = newData.labels;
  if (newData.datasets) {
    newData.datasets.forEach((ds, i) => {
      if (chart.data.datasets[i]) {
        chart.data.datasets[i].data = ds.data;
        if (ds.label) chart.data.datasets[i].label = ds.label;
      }
    });
  }
  chart.update('active');
}

/**
 * Destroy chart
 */
export function destroyChart(canvasId) {
  const chart = chartInstances.get(canvasId);
  if (chart) {
    chart.destroy();
    chartInstances.delete(canvasId);
  }
}

/**
 * Destroy all charts
 */
export function destroyAllCharts() {
  chartInstances.forEach(chart => chart.destroy());
  chartInstances.clear();
}

/**
 * Resize all charts
 */
export function resizeAllCharts() {
  chartInstances.forEach(chart => chart.resize());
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
 * Generate gradient for area charts
 */
export function createGradient(ctx, colorStops) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 300);
  colorStops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  return gradient;
}

/**
 * Chart data helpers for common admin charts
 */
export const chartHelpers = {
  // Users over time
  usersOverTime: (data) => ({
    labels: data.map(d => d.date),
    datasets: [{
      label: 'Novos Utilizadores',
      data: data.map(d => d.count),
      borderColor: UI_CONFIG.chartColors.primary,
      backgroundColor: `${UI_CONFIG.chartColors.primary}20`
    }]
  }),

  // Matches by competition
  matchesByCompetition: (data) => ({
    labels: data.map(d => d.name),
    datasets: [{
      label: 'Jogos',
      data: data.map(d => d.count),
      backgroundColor: data.map((_, i) => getColorForIndex(i)),
      borderRadius: 6
    }]
  }),

  // Match status distribution
  matchStatusDistribution: (data) => ({
    labels: data.map(d => d.status),
    datasets: [{
      data: data.map(d => d.count),
      backgroundColor: [
        UI_CONFIG.chartColors.info,     // scheduled
        UI_CONFIG.chartColors.danger,   // live
        UI_CONFIG.chartColors.success,  // finished
        UI_CONFIG.chartColors.warning,  // postponed
        UI_CONFIG.chartColors.text      // cancelled
      ]
    }]
  }),

  // Fantasy teams per round
  fantasyTeamsPerRound: (data) => ({
    labels: data.map(d => d.round),
    datasets: [{
      label: 'Equipas Submetidas',
      data: data.map(d => d.teams),
      borderColor: UI_CONFIG.chartColors.primary,
      backgroundColor: `${UI_CONFIG.chartColors.primary}15`,
      fill: true
    }]
  }),

  // Device distribution
  deviceDistribution: (data) => ({
    labels: data.map(d => d.device),
    datasets: [{
      data: data.map(d => d.count),
      backgroundColor: [
        UI_CONFIG.chartColors.primary,
        UI_CONFIG.chartColors.success,
        UI_CONFIG.chartColors.warning
      ]
    }]
  })
};

export default {
  createLineChart,
  createBarChart,
  createDoughnutChart,
  createAreaChart,
  updateChart,
  destroyChart,
  destroyAllCharts,
  resizeAllCharts,
  chartHelpers
};