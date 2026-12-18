/**
 * Admin Dashboard - Main Application Entry Point
 * Initializes all core systems and starts the app
 */

import { initAuth, getAuthState, onAuthChange, signOut } from './auth.js';
import { initRouter, navigateTo, onRouteChange } from './router.js';
import { uiStore, dataStore, resetAllStores } from './store.js';
import { initSupabase } from './api.js';
import { storage } from '../utils/helpers.js';
import { initLiveAnalytics, stopLiveAnalytics } from '../sections/liveAnalytics.js';

// Initialize theme from localStorage or system preference
function initTheme() {
  const savedTheme = storage.get('admin:theme', 'system');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = savedTheme === 'system' ? (prefersDark ? 'dark' : 'light') : savedTheme;
  applyTheme(theme);
  uiStore.set('theme', theme);

  // Listen for system theme changes
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    if (storage.get('admin:theme') === 'system') {
      applyTheme(e.matches ? 'dark' : 'light');
    }
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const sunIcon = document.getElementById('themeIconSun');
  const moonIcon = document.getElementById('themeIconMoon');
  if (sunIcon && moonIcon) {
    sunIcon.style.display = theme === 'light' ? 'block' : 'none';
    moonIcon.style.display = theme === 'dark' ? 'block' : 'none';
  }
}

// Toggle theme
function toggleTheme() {
  const current = uiStore.get('theme');
  const next = current === 'dark' ? 'light' : 'dark';
  storage.set('admin:theme', next);
  applyTheme(next);
  uiStore.set('theme', next);
}

// Initialize sidebar toggle
function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  const sidebarToggle = document.getElementById('sidebarToggle');
  const mobileSidebarToggle = document.getElementById('mobileSidebarToggle');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');

  function toggleSidebar() {
    const collapsed = !uiStore.get('sidebarCollapsed');
    uiStore.set('sidebarCollapsed', collapsed);
    sidebar.classList.toggle('sidebar-collapsed', collapsed);
    if (sidebarToggle) {
      sidebarToggle.setAttribute('aria-expanded', collapsed);
    }
  }

  function openMobileSidebar() {
    uiStore.set('sidebarOpen', true);
    sidebar.classList.add('open');
    sidebarBackdrop.classList.add('open');
    mobileSidebarToggle?.setAttribute('aria-expanded', 'true');
  }

  function closeMobileSidebar() {
    uiStore.set('sidebarOpen', false);
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.remove('open');
    mobileSidebarToggle?.setAttribute('aria-expanded', 'false');
  }

  sidebarToggle?.addEventListener('click', toggleSidebar);
  mobileSidebarToggle?.addEventListener('click', openMobileSidebar);
  sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

  // Close mobile sidebar on navigation
  onRouteChange(() => closeMobileSidebar());

  // Handle resize
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth >= 1024) {
        closeMobileSidebar();
      }
    }, 100);
  });
}

// Initialize global search
function initGlobalSearch() {
  const searchInput = document.getElementById('globalSearchInput');
  const searchResults = document.getElementById('globalSearchResults');
  const searchContainer = document.getElementById('globalSearch');

  let searchTimeout;
  let selectedIndex = -1;
  let results = [];

  const searchData = [
    { type: 'section', id: 'overview', label: 'Overview', icon: 'grid' },
    { type: 'section', id: 'analytics', label: 'Analytics', icon: 'chart' },
    { type: 'section', id: 'users', label: 'Utilizadores', icon: 'users' },
    { type: 'section', id: 'matches', label: 'Jogos', icon: 'match' },
    { type: 'section', id: 'competitions', label: 'Competições', icon: 'trophy' },
    { type: 'section', id: 'teams', label: 'Equipas', icon: 'team' },
    { type: 'section', id: 'news', label: 'Notícias', icon: 'news' },
    { type: 'section', id: 'fantasy', label: 'Fantasy', icon: 'fantasy' },
    { type: 'section', id: 'features', label: 'Funcionalidades', icon: 'cube' },
    { type: 'section', id: 'monitoring', label: 'Monitorização', icon: 'server' },
    { type: 'section', id: 'logs', label: 'Logs Técnicos', icon: 'terminal' },
    { type: 'section', id: 'audit', label: 'Auditoria', icon: 'file-text' }
  ];

  function performSearch(query) {
    if (!query || query.length < 2) {
      searchResults.classList.remove('open');
      return;
    }

    const filtered = searchData.filter(item =>
      item.label.toLowerCase().includes(query.toLowerCase())
    );

    results = filtered;
    selectedIndex = -1;

    if (filtered.length === 0) {
      searchResults.innerHTML = '<div style="padding: var(--space-4); text-align: center; color: var(--ink-secondary);">Nenhum resultado</div>';
    } else {
      searchResults.innerHTML = filtered.map((item, index) => `
        <div class="search-result-item" data-index="${index}" data-type="${item.type}" data-id="${item.id}" role="option">
          <svg class="search-result-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${getIconForType(item.type)}
          </svg>
          <div class="search-result-info">
            <div class="search-result-name">${item.label}</div>
            <div class="search-result-meta">${item.type === 'section' ? 'Secção' : item.type}</div>
          </div>
        </div>
      `).join('');
    }
    searchResults.classList.add('open');
  }

  function getIconForType(type) {
    const icons = {
      grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
      users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      match: '<path d="M21 12V7H5"/><path d="M16 19h6"/><path d="M4 12v5"/><circle cx="18" cy="18" r="2"/><circle cx="6" cy="18" r="2"/>',
      trophy: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
      team: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2Z"/><path d="M16 14H4"/><path d="M12 18H4"/><path d="M8 10H4"/>',
      fantasy: '<path d="M12 2L2 7l10 5 10-5-10-5Z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
      cube: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
      server: '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>',
      terminal: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 17H20"/><path d="M6.5 17v-7a2.5 2.5 0 0 1 5 0v7"/><path d="M10 22h.01"/><path d="M14 22h.01"/><path d="M18 22h.01"/>',
      file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>'
    };
    return icons[type] || icons.file;
  }

  searchInput?.addEventListener('input', e => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => performSearch(e.target.value.trim()), 150);
  });

  searchInput?.addEventListener('focus', () => {
    if (searchInput.value.trim().length >= 2) {
      performSearch(searchInput.value.trim());
    }
  });

  searchInput?.addEventListener('keydown', e => {
    if (!searchResults.classList.contains('open')) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = Math.min(selectedIndex + 1, results.length - 1);
      updateSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = Math.max(selectedIndex - 1, -1);
      updateSelection();
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault();
      selectResult(results[selectedIndex]);
    } else if (e.key === 'Escape') {
      searchResults.classList.remove('open');
      searchInput.blur();
    }
  });

  function updateSelection() {
    searchResults.querySelectorAll('.search-result-item').forEach((item, index) => {
      item.classList.toggle('selected', index === selectedIndex);
      item.setAttribute('aria-selected', index === selectedIndex);
    });
  }

  function selectResult(result) {
    if (result.type === 'section') {
      navigateTo(result.id);
    }
    searchResults.classList.remove('open');
    searchInput.value = '';
    searchInput.blur();
  }

  // Click handlers
  searchResults?.addEventListener('click', e => {
    const item = e.target.closest('.search-result-item');
    if (item) {
      const index = parseInt(item.dataset.index);
      selectResult(results[index]);
    }
  });

  // Close on outside click
  document.addEventListener('click', e => {
    if (!searchContainer?.contains(e.target)) {
      searchResults.classList.remove('open');
    }
  });
}

// Initialize user dropdown
function initUserDropdown() {
  const userMenuBtn = document.getElementById('userMenuBtn');
  const userDropdown = document.getElementById('userDropdown');

  userMenuBtn?.addEventListener('click', () => {
    const isOpen = userDropdown.classList.toggle('open');
    userMenuBtn.setAttribute('aria-expanded', isOpen);
    uiStore.set('userMenuOpen', isOpen);
  });

  userDropdown?.addEventListener('click', e => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action) {
      userDropdown.classList.remove('open');
      userMenuBtn.setAttribute('aria-expanded', 'false');
      uiStore.set('userMenuOpen', false);
      handleUserAction(action);
    }
  });

  document.addEventListener('click', e => {
    if (!userMenuBtn?.contains(e.target) && !userDropdown?.contains(e.target)) {
      userDropdown.classList.remove('open');
      userMenuBtn?.setAttribute('aria-expanded', 'false');
      uiStore.set('userMenuOpen', false);
    }
  });
}

function handleUserAction(action) {
  switch (action) {
    case 'profile':
      navigateTo('users'); // Would open profile modal
      break;
    case 'settings':
      // Open settings modal
      break;
    case 'logout':
      signOut();
      break;
  }
}

// Initialize notifications dropdown
function initNotifications() {
  const notificationsBtn = document.getElementById('notificationsBtn');
  const notificationsDropdown = document.getElementById('notificationsDropdown');

  notificationsBtn?.addEventListener('click', () => {
    const isOpen = notificationsDropdown.classList.toggle('open');
    notificationsBtn.setAttribute('aria-expanded', isOpen);
    uiStore.set('notificationsOpen', isOpen);
  });

  document.addEventListener('click', e => {
    if (!notificationsBtn?.contains(e.target) && !notificationsDropdown?.contains(e.target)) {
      notificationsDropdown.classList.remove('open');
      notificationsBtn?.setAttribute('aria-expanded', 'false');
      uiStore.set('notificationsOpen', false);
    }
  });
}

// Initialize theme toggle
function initThemeToggle() {
  const themeToggle = document.getElementById('themeToggle');
  themeToggle?.addEventListener('click', toggleTheme);
}

// Initialize sidebar logout
function initSidebarLogout() {
  const sidebarLogout = document.getElementById('sidebarLogout');
  sidebarLogout?.addEventListener('click', signOut);
}

// Update user info in UI
function updateUserUI() {
  const authState = getAuthState();
  const name = authState.user ? getUserDisplayName() : '—';
  const initials = authState.user ? getUserInitials() : '?';
  const role = authState.role || '—';

  // Sidebar
  document.getElementById('sidebarAvatar').textContent = initials;
  document.getElementById('sidebarUserName').textContent = name;
  document.getElementById('sidebarUserRole').textContent = role;

  // Header
  document.getElementById('headerAvatar').textContent = initials;
  document.getElementById('userMenuName').textContent = name;
  document.getElementById('userMenuEmail').textContent = authState.user?.email || '—';

  // Update nav visibility based on permissions
  updateNavVisibility(authState.permissions);
}

function getUserDisplayName() {
  const profile = getUserProfile?.() || {};
  return profile.alcunha ||
         currentUser?.user_metadata?.alcunha ||
         currentUser?.user_metadata?.nickname ||
         currentUser?.email?.split('@')[0] ||
         'Utilizador';
}

function getUserInitials() {
  const name = getUserDisplayName();
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

function getUserProfile() {
  // This would come from auth module
  return window.__ADMIN_AUTH__?.getUserProfile?.() || {};
}

function updateNavVisibility(permissions) {
  const navItems = document.querySelectorAll('.nav-item[data-section]');
  const DEFAULT_USER_ROLE_FALLBACK = 'read_only';
  const isAuthenticated = permissions.length > 0 && permissions !== (typeof DEFAULT_USER_ROLE !== 'undefined' ? DEFAULT_USER_ROLE : DEFAULT_USER_ROLE_FALLBACK);

  navItems.forEach(item => {
    const section = item.dataset.section;
    const route = ROUTES[section];
    const hasPermission = !route?.permission || permissions.includes(route.permission) || permissions.includes('*');

    // Always show nav items, but disable if no permission
    item.style.display = '';

    if (!hasPermission) {
      item.classList.add('nav-item-locked');
      item.setAttribute('aria-disabled', 'true');
      item.title = route?.permission
        ? `Requer permissão: ${route.permission}`
        : 'Requer autenticação';
    } else {
      item.classList.remove('nav-item-locked');
      item.removeAttribute('aria-disabled');
      item.removeAttribute('title');
    }
  });
}

// Import ROUTES from router
import { ROUTES } from './router.js';

// Toast notifications
function initToasts() {
  // Listen for toast events
  window.addEventListener('admin:toast', e => {
    showToast(e.detail);
  });
}

function showToast({ type = 'info', title, message, duration = 5000 }) {
  const container = document.getElementToById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <div class="toast-icon">
      ${getToastIcon(type)}
    </div>
    <div class="toast-content">
      <div class="toast-title">${escapeHtml(title)}</div>
      <div class="toast-message">${escapeHtml(message)}</div>
    </div>
    <button class="toast-close" aria-label="Fechar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
  `;

  toast.querySelector('.toast-close').addEventListener('click', () => removeToast(toast));

  container.appendChild(toast);

  // Auto remove
  setTimeout(() => removeToast(toast), duration);
}

function removeToast(toast) {
  toast.classList.add('removing');
  setTimeout(() => toast.remove(), 200);
}

function getToastIcon(type) {
  const icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };
  return icons[type] || icons.info;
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

// Modal helpers
function initModals() {
  // Generic modal close
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal');
      if (modal) closeModal(modal.id);
    });
  });

  // Backdrop click
  document.getElementById('modalBackdrop')?.addEventListener('click', () => {
    document.querySelectorAll('.modal.open').forEach(modal => closeModal(modal.id));
  });

  // ESC key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal.open').forEach(modal => closeModal(modal.id));
    }
  });
}

window.openModal = function(modalId, data = {}) {
  const modal = document.getElementById(modalId);
  const backdrop = document.getElementById('modalBackdrop');
  if (modal && backdrop) {
    modal.classList.add('open');
    backdrop.classList.add('open');
    modal.dataset.data = JSON.stringify(data);
    // Focus first focusable element
    setTimeout(() => {
      const focusable = modal.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      focusable?.focus();
    }, 50);
  }
};

window.closeModal = function(modalId) {
  const modal = document.getElementById(modalId);
  const backdrop = document.getElementById('modalBackdrop');
  if (modal) modal.classList.remove('open');
  if (backdrop && !document.querySelector('.modal.open')) {
    backdrop.classList.remove('open');
  }
};

// Confirm dialog
window.showConfirmDialog = function(options) {
  const modal = document.getElementById('confirmModal');
  const backdrop = document.getElementById('modalBackdrop');
  if (!modal || !backdrop) return Promise.reject(new Error('Modal not found'));

  return new Promise((resolve) => {
    document.getElementById('confirmTitle').textContent = options.title || 'Confirmar Ação';
    document.getElementById('confirmMessage').textContent = options.message || 'Tem a certeza?';

    const checkbox = document.getElementById('confirmCheckbox');
    const checkInput = document.getElementById('confirmCheck');
    const checkLabel = document.getElementById('confirmCheckLabel');

    if (options.requireCheckbox) {
      checkbox.style.display = 'block';
      checkLabel.textContent = options.checkboxText || 'Confirmo que quero proceder';
      checkInput.checked = false;
    } else {
      checkbox.style.display = 'none';
    }

    const confirmBtn = document.getElementById('confirmConfirm');
    const cancelBtn = document.getElementById('confirmCancel');

    const cleanup = () => {
      confirmBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      modal.classList.remove('open');
      backdrop.classList.remove('open');
    };

    const onConfirm = () => {
      if (options.requireCheckbox && !checkInput.checked) {
        checkInput.focus();
        return;
      }
      cleanup();
      resolve(true);
    };

    const onCancel = () => {
      cleanup();
      resolve(false);
    };

    confirmBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    modal.classList.add('open');
    backdrop.classList.add('open');
    confirmBtn.focus();
  });
};

// Loading overlay
window.showLoading = function(message = 'A carregar...') {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) {
    overlay.querySelector('[aria-label]').setAttribute('aria-label', message);
    overlay.classList.add('open');
  }
};

window.hideLoading = function() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.classList.remove('open');
};

// Keyboard shortcuts
function initKeyboardShortcuts() {
  document.addEventListener('keydown', e => {
    // Cmd/Ctrl + K for global search
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      document.getElementById('globalSearchInput')?.focus();
    }

    // Escape to close modals/dropdowns
    if (e.key === 'Escape') {
      document.querySelectorAll('.dropdown.open').forEach(d => d.classList.remove('open'));
      document.querySelectorAll('[aria-expanded="true"]').forEach(el => el.setAttribute('aria-expanded', 'false'));
    }

    // Alt + number for quick navigation
    if (e.altKey && e.key >= '1' && e.key <= '9') {
      const sections = Object.keys(ROUTES);
      const index = parseInt(e.key) - 1;
      if (sections[index]) {
        e.preventDefault();
        navigateTo(sections[index]);
      }
    }
  });
}

// Main initialization
async function initApp() {
  console.log('[Admin] Initializing...');

  // Initialize theme first (prevents flash)
  initTheme();

  // Initialize core systems
  await initAuth();
  initRouter();
  initSupabase();

  // Initialize UI components
  initSidebar();
  initGlobalSearch();
  initUserDropdown();
  initNotifications();
  initThemeToggle();
  initSidebarLogout();
  initModals();
  initToasts();
  initKeyboardShortcuts();

  // Set up auth listener for UI updates
  onAuthChange(() => {
    updateUserUI();
  });

  // Handle router events for auth
  window.addEventListener('admin:show-login', (e) => {
    const { redirect } = e.detail || {};
    // Store redirect for after login
    if (redirect) sessionStorage.setItem('admin:redirectAfterLogin', JSON.stringify({ path: redirect, query: {} }));
    // Open login modal
    const auth = window.__ADMIN_AUTH__;
    if (auth?.signInWithEmail) {
      // The auth module uses openAuthModal
      window.openAuthModal?.('login');
    }
  });

  window.addEventListener('admin:show-unauthorized', (e) => {
    const { requiredPermission } = e.detail || {};
    uiStore.addToast({
      type: 'error',
      title: 'Acesso negado',
      message: requiredPermission
        ? `Esta ação requer a permissão: ${requiredPermission}`
        : 'Não tem permissão para aceder a esta secção.'
    });
  });

  // Initial UI update
  updateUserUI();

  // Initialize Live Analytics (if user has admin permissions)
  const authState = getAuthState();
  if (authState.isAdmin) {
    initLiveAnalytics().catch(err => console.error('[LiveAnalytics] Init failed:', err));
  }

  // Cleanup live analytics on auth change
  onAuthChange(({ event, user }) => {
    if (event === 'SIGNED_OUT' || !user) {
      stopLiveAnalytics();
    } else if (event === 'SIGNED_IN' && user) {
      const newAuthState = getAuthState();
      if (newAuthState.isAdmin) {
        initLiveAnalytics().catch(err => console.error('[LiveAnalytics] Init failed:', err));
      }
    }
  });

  // Check for redirect after login
  const redirect = sessionStorage.getItem('admin:redirectAfterLogin');
  if (redirect) {
    sessionStorage.removeItem('admin:redirectAfterLogin');
    try {
      const { path, query } = JSON.parse(redirect);
      navigateTo(path, query);
    } catch {
      navigateTo('overview');
    }
  }

  console.log('[Admin] Initialized successfully');
}

// Export for debugging
window.__ADMIN_APP__ = {
  initApp,
  navigateTo,
  showToast,
  showConfirmDialog,
  showLoading,
  hideLoading,
  openModal,
  closeModal
};

// Start the app
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

export default { initApp };