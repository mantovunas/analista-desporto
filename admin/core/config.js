/**
 * Admin Dashboard - Configuration
 * Central configuration for the admin panel
 */

// Supabase Configuration (public anon key - safe for browser)
export const SUPABASE_CONFIG = {
  url: 'https://zpxnygxrunamgubnmhwi.supabase.co',
  anonKey: 'sb_publishable_QR2pJL9IYDx6vWzVFm0Hag_Zv5TS-Fj'
};

// API Endpoints
export const API_ENDPOINTS = {
  // Supabase Edge Functions (to be deployed)
  edgeFunctions: {
    baseUrl: 'https://zpxnygxrunamgubnmhwi.supabase.co/functions/v1',
    adminUsers: '/admin-users',
    adminMatches: '/admin-matches',
    adminTeams: '/admin-teams',
    adminFantasy: '/admin-fantasy',
    adminAudit: '/admin-audit',
    adminMonitoring: '/admin-monitoring',
    adminAnalytics: '/admin-analytics'
  },
  // External APIs
  external: {
    github: 'https://api.github.com',
    espn: 'https://site.api.espn.com',
    sportsdb: 'https://www.thesportsdb.com',
    workerNotifications: 'https://radar-golo.mantovunascomercial.workers.dev',
    workerFantasy: 'https://radar-golo-fantasy.mantovunascomercial.workers.dev'
  },
  // Local data files
  localData: {
    matches: {
      champions: '/site/data/jogos_champions.json',
      europa: '/site/data/jogos_europa.json',
      conference: '/site/data/jogos_conference.json',
      competicoes: '/site/data/jogos_competicoes.json',
      liga2: '/site/data/jogos_liga2.json',
      liga3: '/site/data/jogos_liga3.json',
      tacas: '/site/data/tacas_calendario.json'
    },
    calendars: '/site/data/calendarios_estado.json',
    news: {
      final: '/site/data/news_final.json',
      proprias: '/site/data/news_proprias.json',
      archive: '/site/data/news_archive.json'
    },
    fantasy: {
      catalog: '/fantasy/jogadores_fantasy.json',
      config: '/fantasy/config.json'
    },
    historico: {
      placar: '/historico/placar.json',
      aovivo: '/historico/aovivo.json'
    }
  }
};

// Admin Roles & Permissions
export const ADMIN_ROLES = {
  super_admin: {
    label: 'Super Admin',
    description: 'Acesso total ao sistema',
    permissions: ['*'],
    level: 100
  },
  admin: {
    label: 'Admin',
    description: 'Gestão completa de conteúdo e utilizadores',
    permissions: [
      'users:read', 'users:write', 'users:delete',
      'matches:read', 'matches:write',
      'competitions:read', 'competitions:write',
      'teams:read', 'teams:write',
      'news:read', 'news:write', 'news:delete',
      'fantasy:read', 'fantasy:write',
      'features:read',
      'analytics:read',
      'monitoring:read',
      'logs:read',
      'audit:read'
    ],
    level: 80
  },
  editor: {
    label: 'Editor',
    description: 'Gestão de conteúdo editorial',
    permissions: [
      'users:read',
      'matches:read',
      'competitions:read',
      'teams:read',
      'news:read', 'news:write',
      'fantasy:read',
      'analytics:read'
    ],
    level: 60
  },
  moderator: {
    label: 'Moderador',
    description: 'Moderação de utilizadores e conteúdo',
    permissions: [
      'users:read', 'users:write',
      'matches:read',
      'news:read',
      'fantasy:read',
      'logs:read'
    ],
    level: 40
  },
  viewer: {
    label: 'Visualizador',
    description: 'Apenas visualização de dashboards e métricas',
    permissions: [
      'matches:read',
      'competitions:read',
      'teams:read',
      'news:read',
      'fantasy:read',
      'analytics:read',
      'monitoring:read'
    ],
    level: 10
  },
  analyst: {
    label: 'Analista',
    description: 'Acesso a relatórios e dados operacionais (sem dados sensíveis de utilizadores)',
    permissions: [
      'matches:read',
      'competitions:read',
      'teams:read',
      'news:read',
      'fantasy:read',
      'analytics:read',
      'monitoring:read',
      'logs:read'
    ],
    level: 20
  },
  read_only: {
    label: 'Apenas Leitura (Legado)',
    description: 'Visualização de dashboards e relatórios - use viewer ou analyst',
    permissions: [
      'matches:read',
      'competitions:read',
      'teams:read',
      'news:read',
      'fantasy:read',
      'analytics:read',
      'monitoring:read'
    ],
    level: 20
  }
};

// Default role for new users
export const DEFAULT_USER_ROLE = 'viewer';

// Permission checking helper
export function hasPermission(userRole, permission) {
  const role = ADMIN_ROLES[userRole];
  if (!role) return false;
  if (role.permissions.includes('*')) return true;
  return role.permissions.includes(permission);
}

export function getRoleLevel(role) {
  return ADMIN_ROLES[role]?.level ?? 0;
}

export function canManageRole(currentUserRole, targetRole) {
  const currentLevel = getRoleLevel(currentUserRole);
  const targetLevel = getRoleLevel(targetRole);

  // Super admin não pode gerir outros super admins (previne auto-promoção)
  if (currentUserRole === 'super_admin' && targetRole === 'super_admin') {
    return false;
  }

  return currentLevel > targetLevel;
}

// UI Configuration
export const UI_CONFIG = {
  // Pagination
  defaultPageSize: 25,
  pageSizeOptions: [10, 25, 50, 100],

  // Table
  maxTableRows: 1000,

  // Search
  searchDebounceMs: 300,
  minSearchLength: 2,

  // Toast
  toastDuration: 5000,
  maxToasts: 5,

  // Modal
  modalAnimationMs: 200,

  // Charts
  chartColors: {
    primary: '#6d4aff',
    success: '#3ecf78',
    warning: '#ffb020',
    danger: '#ff6b6b',
    info: '#5bb3ff',
    home: '#3fbf68',
    draw: '#e8b923',
    away: '#5b95f0',
    grid: 'rgba(154, 164, 176, 0.1)',
    text: '#9aa4b0'
  },

  // Date formats
  dateFormats: {
    short: { day: '2-digit', month: '2-digit', year: 'numeric' },
    long: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
    datetime: { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' },
    time: { hour: '2-digit', minute: '2-digit' },
    relative: { numeric: 'auto' }
  },

  // Timezone
  timezone: 'Europe/Lisbon'
};

// Feature flags (can be toggled via admin settings)
export const FEATURE_FLAGS = {
  enableAnalytics: true,
  enableFantasyAdmin: true,
  enableNewsManagement: true,
  enableUserManagement: true,
  enableMatchEditing: true,
  enableAuditLog: true,
  enableRealTimeUpdates: false, // Requires WebSocket/Realtime
  enableExport: true,
  enableDarkMode: true,
  enableCompactMode: false
};

// Environment detection
export const ENV = {
  isDevelopment: location.hostname === 'localhost' || location.hostname === '127.0.0.1',
  isProduction: location.hostname === 'mantovunas.github.io',
  isGitHubPages: location.hostname.includes('github.io')
};

// Rate limiting (client-side)
export const RATE_LIMITS = {
  apiCallsPerMinute: 60,
  searchPerMinute: 30,
  exportPerHour: 10
};

// Cache TTL (milliseconds)
export const CACHE_TTL = {
  userList: 5 * 60 * 1000,      // 5 minutes
  matches: 2 * 60 * 1000,       // 2 minutes
  competitions: 10 * 60 * 1000, // 10 minutes
  teams: 10 * 60 * 1000,        // 10 minutes
  news: 5 * 60 * 1000,          // 5 minutes
  fantasy: 2 * 60 * 1000,       // 2 minutes
  health: 1 * 60 * 1000,        // 1 minute
  analytics: 10 * 60 * 1000,    // 10 minutes
  logs: 30 * 1000,              // 30 seconds
  audit: 5 * 60 * 1000          // 5 minutes
};

// Export all as default for convenience
export default {
  SUPABASE_CONFIG,
  API_ENDPOINTS,
  ADMIN_ROLES,
  DEFAULT_USER_ROLE,
  hasPermission,
  getRoleLevel,
  canManageRole,
  UI_CONFIG,
  FEATURE_FLAGS,
  ENV,
  RATE_LIMITS,
  CACHE_TTL
};
