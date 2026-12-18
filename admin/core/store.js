/**
 * Admin Dashboard - State Management
 * Simple reactive store using signals pattern
 */

import { storage } from '../utils/helpers.js';

/**
 * Creates a reactive signal
 */
export function createSignal(initialValue) {
  let value = initialValue;
  const subscribers = new Set();

  const signal = {
    get value() {
      return value;
    },
    set value(newValue) {
      if (newValue !== value) {
        const oldValue = value;
        value = newValue;
        subscribers.forEach(cb => cb(value, oldValue));
      }
    },
    subscribe(callback) {
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    peek() {
      return value;
    }
  };

  return signal;
}

/**
 * Creates a computed signal
 */
export function createComputed(fn, deps = []) {
  let value = fn();
  const subscribers = new Set();

  const computed = {
    get value() {
      return value;
    },
    subscribe(callback) {
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    recompute() {
      const newValue = fn();
      if (newValue !== value) {
        const oldValue = value;
        value = newValue;
        subscribers.forEach(cb => cb(value, oldValue));
      }
    }
  };

  // Auto-subscribe to dependencies if they're signals
  deps.forEach(dep => {
    if (dep && typeof dep.subscribe === 'function') {
      dep.subscribe(() => computed.recompute());
    }
  });

  return computed;
}

/**
 * Creates a store with multiple signals
 */
export function createStore(initialState = {}) {
  const state = {};
  const subscribers = new Set();

  // Create signals for each property
  Object.entries(initialState).forEach(([key, value]) => {
    state[key] = createSignal(value);
    state[key].subscribe(() => notifySubscribers());
  });

  function notifySubscribers() {
    const snapshot = {};
    Object.keys(state).forEach(key => {
      snapshot[key] = state[key].value;
    });
    subscribers.forEach(cb => cb(snapshot));
  }

  return {
    // Get current state snapshot
    getState() {
      const snapshot = {};
      Object.keys(state).forEach(key => {
        snapshot[key] = state[key].value;
      });
      return snapshot;
    },

    // Get individual signal
    get(key) {
      return state[key]?.value;
    },

    // Set value
    set(key, value) {
      if (state[key]) {
        state[key].value = value;
      } else {
        state[key] = createSignal(value);
        state[key].subscribe(() => notifySubscribers());
      }
    },

    // Update with function
    update(key, fn) {
      if (state[key]) {
        state[key].value = fn(state[key].value);
      }
    },

    // Subscribe to any changes
    subscribe(callback) {
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },

    // Reset to initial state
    reset(newState = {}) {
      Object.keys(state).forEach(key => {
        if (newState.hasOwnProperty(key)) {
          state[key].value = newState[key];
        }
      });
    },

    // Persist to localStorage
    persist(key, storageKey) {
      if (state[key]) {
        state[key].subscribe(value => {
          storage.set(storageKey, value);
        });
        // Load initial value
        const stored = storage.get(storageKey);
        if (stored !== null) {
          state[key].value = stored;
        }
      }
    }
  };
}

/**
 * Admin-specific stores
 */

// UI State Store
export const uiStore = createStore({
  sidebarOpen: false,
  sidebarCollapsed: false,
  theme: 'dark', // 'dark' | 'light' | 'system'
  currentSection: 'overview',
  currentSubSection: null,
  breadcrumbs: [],
  pageTitle: 'Overview',
  loading: false,
  globalSearchQuery: '',
  globalSearchOpen: false,
  notificationsOpen: false,
  userMenuOpen: false,
  modals: {},
  toasts: [],
  confirmDialog: null
});

// Data Stores
export const dataStore = createStore({
  users: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    filters: {},
    sort: { field: 'created_at', direction: 'desc' },
    loading: false,
    error: null
  },
  matches: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    filters: {},
    sort: { field: 'inicio_utc', direction: 'asc' },
    loading: false,
    error: null
  },
  competitions: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    filters: {},
    loading: false,
    error: null
  },
  teams: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    filters: {},
    loading: false,
    error: null
  },
  news: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    filters: {},
    loading: false,
    error: null
  },
  fantasy: {
    rounds: [],
    leagues: [],
    catalog: [],
    standings: [],
    selectedLeague: null,
    loading: false,
    error: null
  },
  analytics: {
    stats: {},
    charts: {},
    period: '30d',
    loading: false,
    error: null
  },
  monitoring: {
    services: {},
    syncStatus: [],
    lastCheck: null,
    loading: false,
    error: null
  },
  logs: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 100,
    filters: {},
    loading: false,
    error: null
  },
  audit: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    filters: {},
    loading: false,
    error: null
  }
});

// Selection stores
export const selectionStore = createStore({
  users: new Set(),
  matches: new Set(),
  competitions: new Set(),
  teams: new Set(),
  news: new Set()
});

// Form stores
export const formStore = createStore({
  userForm: {
    mode: 'create', // 'create' | 'edit'
    data: {},
    errors: {},
    submitting: false
  },
  matchForm: {
    mode: 'create',
    data: {},
    errors: {},
    submitting: false
  },
  newsForm: {
    mode: 'create',
    data: {},
    errors: {},
    submitting: false
  }
});

// Persist UI preferences
uiStore.persist('sidebarCollapsed', 'admin:sidebarCollapsed');
uiStore.persist('theme', 'admin:theme');
uiStore.persist('currentSection', 'admin:currentSection');

dataStore.persist('users.pageSize', 'admin:usersPageSize');
dataStore.persist('matches.pageSize', 'admin:matchesPageSize');

/**
 * Helper functions for common operations
 */
export function setSection(section, subSection = null) {
  uiStore.set('currentSection', section);
  uiStore.set('currentSubSection', subSection);
  uiStore.set('sidebarOpen', false); // Close sidebar on mobile
}

export function setLoading(loading, message = '') {
  uiStore.set('loading', loading);
}

export function addToast(toast) {
  const toasts = [...uiStore.get('toasts'), { ...toast, id: generateId('toast_') }];
  uiStore.set('toasts', toasts.slice(-5)); // Max 5 toasts
}

export function removeToast(id) {
  const toasts = uiStore.get('toasts').filter(t => t.id !== id);
  uiStore.set('toasts', toasts);
}

export function showConfirmDialog(options) {
  uiStore.set('confirmDialog', {
    ...options,
    id: generateId('confirm_')
  });
}

export function hideConfirmDialog() {
  uiStore.set('confirmDialog', null);
}

export function openModal(modalId, data = {}) {
  const modals = { ...uiStore.get('modals'), [modalId]: { open: true, data } };
  uiStore.set('modals', modals);
}

export function closeModal(modalId) {
  const modals = { ...uiStore.get('modals') };
  if (modals[modalId]) {
    modals[modalId].open = false;
    uiStore.set('modals', modals);
  }
}

export function setDataLoading(key, loading) {
  dataStore.update(key, state => ({ ...state, loading }));
}

export function setDataError(key, error) {
  dataStore.update(key, state => ({ ...state, error, loading: false }));
}

export function setDataItems(key, items, total = null) {
  dataStore.update(key, state => ({
    ...state,
    items,
    total: total ?? items.length,
    loading: false,
    error: null
  }));
}

export function setDataPage(key, page) {
  dataStore.update(key, state => ({ ...state, page }));
}

export function setDataFilters(key, filters) {
  dataStore.update(key, state => ({
    ...state,
    filters: { ...state.filters, ...filters },
    page: 1 // Reset to first page when filters change
  }));
}

export function setDataSort(key, sort) {
  dataStore.update(key, state => ({ ...state, sort }));
}

export function toggleSelection(storeKey, id) {
  const selection = new Set(selectionStore.get(storeKey) || []);
  if (selection.has(id)) {
    selection.delete(id);
  } else {
    selection.add(id);
  }
  selectionStore.set(storeKey, selection);
}

export function selectAll(storeKey, ids) {
  selectionStore.set(storeKey, new Set(ids));
}

export function clearSelection(storeKey) {
  selectionStore.set(storeKey, new Set());
}

export function getSelection(storeKey) {
  return Array.from(selectionStore.get(storeKey) || []);
}

export function isSelected(storeKey, id) {
  return (selectionStore.get(storeKey) || new Set()).has(id);
}

/**
 * Generate unique ID
 */
function generateId(prefix = '') {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Reset all stores (for logout)
 */
export function resetAllStores() {
  uiStore.set('currentSection', 'overview');
  uiStore.set('currentSubSection', null);
  uiStore.set('modals', {});
  uiStore.set('toasts', []);
  uiStore.set('confirmDialog', null);
  uiStore.set('globalSearchQuery', '');
  uiStore.set('globalSearchOpen', false);

  Object.keys(dataStore.getState()).forEach(key => {
    dataStore.set(key, {
      items: [],
      total: 0,
      page: 1,
      pageSize: dataStore.get(key)?.pageSize || 25,
      filters: {},
      loading: false,
      error: null
    });
  });

  Object.keys(selectionStore.getState()).forEach(key => {
    selectionStore.set(key, new Set());
  });

  Object.keys(formStore.getState()).forEach(key => {
    formStore.set(key, {
      mode: 'create',
      data: {},
      errors: {},
      submitting: false
    });
  });
}

export default {
  createSignal,
  createComputed,
  createStore,
  uiStore,
  dataStore,
  selectionStore,
  formStore,
  setSection,
  setLoading,
  addToast,
  removeToast,
  showConfirmDialog,
  hideConfirmDialog,
  openModal,
  closeModal,
  setDataLoading,
  setDataError,
  setDataItems,
  setDataPage,
  setDataFilters,
  setDataSort,
  toggleSelection,
  selectAll,
  clearSelection,
  getSelection,
  isSelected,
  resetAllStores
};