/**
 * Admin Dashboard - Authentication & Authorization
 * Handles Supabase Auth, session management, and RBAC
 */

import { initSupabase, getSupabase } from './api.js';
import { ADMIN_ROLES, hasPermission, getRoleLevel, canManageRole } from './config.js';
import { storage, generateId } from '../utils/helpers.js';

const DEFAULT_USER_ROLE = 'read_only'; // Fallback if config.js export fails

let currentUser = null;
let currentSession = null;
let userProfile = null;
let authInitialized = false;
const authListeners = new Set();

/**
 * Initialize authentication
 */
export async function initAuth() {
  if (authInitialized) return getAuthState();

  try {
    await initSupabase();
    const supabase = getSupabase();

    // Get initial session
    const { data: { session } } = await supabase.auth.getSession();
    currentSession = session;
    currentUser = session?.user ?? null;

    if (currentUser) {
      await loadUserProfile(currentUser.id);
    }

    // Listen for auth changes
    supabase.auth.onAuthStateChange(async (event, session) => {
      currentSession = session;
      currentUser = session?.user ?? null;

      if (currentUser) {
        await loadUserProfile(currentUser.id);
      } else {
        userProfile = null;
      }

      notifyAuthChange({ event, session, user: currentUser, profile: userProfile });
    });

    authInitialized = true;
    return getAuthState();
  } catch (error) {
    console.error('[Auth] Initialization failed:', error);
    authInitialized = true;
    return getAuthState();
  }
}

export function getAuthState() {
  return {
    user: currentUser,
    session: currentSession,
    profile: userProfile,
    isAuthenticated: !!currentUser,
    isAdmin: isAdminUser(),
    role: getUserRole(),
    permissions: getUserPermissions()
  };
}

/**
 * Load user profile from fg_perfis table
 */
async function loadUserProfile(userId) {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('fg_perfis')
      .select('alcunha, role, avatar_url, created_at, updated_at')
      .eq('utilizador', userId)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.warn('[Auth] Could not load profile:', error.message);
    }

    userProfile = data || {
      alcunha: currentUser?.user_metadata?.alcunha ||
               currentUser?.user_metadata?.nickname ||
               currentUser?.email?.split('@')[0] ||
               'Utilizador',
      role: currentUser?.user_metadata?.role || DEFAULT_USER_ROLE,
      avatar_url: currentUser?.user_metadata?.avatar_url,
      created_at: currentUser?.created_at
    };
  } catch (error) {
    console.warn('[Auth] Profile load error:', error);
    userProfile = {
      alcunha: currentUser?.email?.split('@')[0] || 'Utilizador',
      role: DEFAULT_USER_ROLE
    };
  }
}

/**
 * Check if current user has admin access
 */
export function isAdminUser() {
  const role = getUserRole();
  return ['super_admin', 'admin', 'editor', 'moderator', 'read_only'].includes(role);
}

export function getUserRole() {
  return userProfile?.role || currentUser?.user_metadata?.role || DEFAULT_USER_ROLE;
}

export function getUserPermissions() {
  const role = getUserRole();
  const roleConfig = ADMIN_ROLES[role];
  return roleConfig?.permissions || [];
}

export function hasAdminPermission(permission) {
  return hasPermission(getUserRole(), permission);
}

export function canManageUserRole(targetRole) {
  return canManageRole(getUserRole(), targetRole);
}

export function getCurrentUser() {
  return currentUser;
}

export function getCurrentSession() {
  return currentSession;
}

export function getUserProfile() {
  return userProfile;
}

export function getUserDisplayName() {
  return userProfile?.alcunha ||
         currentUser?.user_metadata?.alcunha ||
         currentUser?.user_metadata?.nickname ||
         currentUser?.email?.split('@')[0] ||
         'Utilizador';
}

export function getUserInitials() {
  const name = getUserDisplayName();
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

/**
 * Authentication actions
 */
export async function signInWithEmail(email, password) {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });
  if (error) throw error;
  return data;
}

export async function signInWithMagicLink(email) {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
      shouldCreateUser: false
    }
  });
  if (error) throw error;
  return data;
}

export async function signInWithOAuth(provider) {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`
    }
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const supabase = getSupabase();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  currentUser = null;
  currentSession = null;
  userProfile = null;
  storage.remove('admin:lastRoute');
  notifyAuthChange({ event: 'SIGNED_OUT', session: null, user: null, profile: null });
}

export async function updateUserProfile(updates) {
  if (!currentUser) throw new Error('Not authenticated');

  const supabase = getSupabase();
  const { data, error } = await supabase.auth.updateUser({
    data: updates
  });
  if (error) throw error;

  // Update local profile
  userProfile = { ...userProfile, ...updates };
  notifyAuthChange({ event: 'USER_UPDATED', session: currentSession, user: currentUser, profile: userProfile });

  return data;
}

/**
 * Password recovery
 */
export async function requestPasswordReset(email) {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}${window.location.pathname}#reset-password`
  });
  if (error) throw error;
  return data;
}

export async function updatePassword(newPassword) {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

/**
 * Session management
 */
export async function refreshSession() {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.refreshSession();
  if (error) throw error;
  currentSession = data.session;
  currentUser = data.session?.user ?? null;
  return data;
}

export function getAccessToken() {
  return currentSession?.access_token;
}

export function getRefreshToken() {
  return currentSession?.refresh_token;
}

/**
 * Auth state listeners
 */
export function onAuthChange(callback) {
  authListeners.add(callback);
  // Return unsubscribe function
  return () => authListeners.delete(callback);
}

function notifyAuthChange(detail) {
  authListeners.forEach(cb => {
    try {
      cb(detail);
    } catch (error) {
      console.error('[Auth] Listener error:', error);
    }
  });

  // Also dispatch DOM event for components not using the listener API
  window.dispatchEvent(new CustomEvent('admin:auth-change', { detail }));
}

/**
 * Route protection
 */
export function requireAuth(requiredPermission = null) {
  return function (to, from, next) {
    const state = getAuthState();

    if (!state.isAuthenticated) {
      storage.set('admin:redirectAfterLogin', to.path || to);
      next({ path: '/login', query: { redirect: to.path || to } });
      return;
    }

    if (requiredPermission && !hasAdminPermission(requiredPermission)) {
      next({ path: '/unauthorized' });
      return;
    }

    next();
  };
}

/**
 * Admin role management (for super admins)
 */
export async function promoteToAdmin(userId, role = 'admin') {
  if (!canManageUserRole(role)) {
    throw new Error('Insufficient permissions to assign this role');
  }

  const supabase = getSupabase();
  // Update via Edge Function (requires service role)
  const { data, error } = await supabase.functions.invoke('admin-users', {
    body: { action: 'changeRole', userId, role }
  });
  if (error) throw error;
  return data;
}

export async function demoteFromAdmin(userId) {
  return promoteToAdmin(userId, DEFAULT_USER_ROLE);
}

/**
 * Utility: Check if we're in an admin context
 */
export function isAdminContext() {
  return window.location.pathname.includes('/admin') ||
         window.location.hash.includes('admin') ||
         document.body.classList.contains('admin-app');
}

/**
 * Initialize auth on module load (for immediate checks)
 */
if (typeof window !== 'undefined') {
  // Defer initialization until needed
  window.__ADMIN_AUTH__ = {
    initAuth,
    getAuthState,
    getCurrentUser,
    getCurrentSession,
    getUserProfile,
    getUserDisplayName,
    getUserInitials,
    getUserRole,
    getUserPermissions,
    isAdminUser,
    hasAdminPermission,
    canManageUserRole,
    signInWithEmail,
    signInWithMagicLink,
    signInWithOAuth,
    signOut,
    updateUserProfile,
    requestPasswordReset,
    updatePassword,
    refreshSession,
    getAccessToken,
    onAuthChange,
    promoteToAdmin,
    demoteFromAdmin
  };
}

export default {
  initAuth,
  getAuthState,
  getCurrentUser,
  getCurrentSession,
  getUserProfile,
  getUserDisplayName,
  getUserInitials,
  getUserRole,
  getUserPermissions,
  isAdminUser,
  hasAdminPermission,
  canManageUserRole,
  signInWithEmail,
  signInWithMagicLink,
  signInWithOAuth,
  signOut,
  updateUserProfile,
  requestPasswordReset,
  updatePassword,
  refreshSession,
  getAccessToken,
  onAuthChange,
  promoteToAdmin,
  demoteFromAdmin
};