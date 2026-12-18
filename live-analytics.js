/* ============================================================
   Radar do Golo — Live Analytics Client
   Presence tracking em tempo real para dashboard administrativo
   ============================================================ */

(function () {
  "use strict";

  // Configuração
  const CONFIG = {
    // URL do Edge Function
    endpoint: 'https://zpxnygxrunamgubnmhwi.supabase.co/functions/v1/live-analytics',

    // Intervalos (ms)
    heartbeatInterval: 15000,      // 15 segundos
    sessionTimeout: 60000,         // 60 segundos (4x heartbeat)
    pageVisibilityCheck: 5000,     // Verificar visibilidade a cada 5s

    // Chaves de storage
    storageKeys: {
      sessionId: 'rg_live_session_id',
      visitorHash: 'rg_live_visitor_hash',
      visitorType: 'rg_live_visitor_type',
      userId: 'rg_live_user_id',
      lastHeartbeat: 'rg_live_last_heartbeat',
      consent: 'rg_live_consent'
    },

    // Endpoints da API
    endpoints: {
      heartbeat: '/heartbeat',
      endSession: '/end-session'
    }
  };

  // Estado interno
  let sessionId = null;
  let visitorHash = null;
  let visitorType = 'anonymous';
  let userId = null;
  let heartbeatTimer = null;
  let visibilityTimer = null;
  let isActive = false;
  let lastPagePath = '';
  let lastSection = '';
  let lastMatchId = '';
  let deviceInfo = null;
  let consentGiven = false;

  // ============================================================
  // Utilitários
  // ============================================================

  function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  async function hashString(str) {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  }

  function getStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function setStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch { }
  }

  function removeStorage(key) {
    try {
      localStorage.removeItem(key);
    } catch { }
  }

  // ============================================================
  // Identificação do visitante
  // ============================================================

  async function getVisitorHash() {
    let hash = getStorage(CONFIG.storageKeys.visitorHash);

    if (!hash) {
      // Gerar fingerprint anónimo
      const fingerprint = [
        navigator.userAgent,
        navigator.language,
        screen.width + 'x' + screen.height,
        new Date().getTimezoneOffset(),
        navigator.hardwareConcurrency || 'unknown',
        navigator.deviceMemory || 'unknown'
      ].join('|');

      hash = await hashString(fingerprint + Date.now().toString());
      setStorage(CONFIG.storageKeys.visitorHash, hash);
    }

    return hash;
  }

  async function getSessionId() {
    let id = getStorage(CONFIG.storageKeys.sessionId);

    if (!id) {
      id = generateUUID();
      setStorage(CONFIG.storageKeys.sessionId, id);
    }

    return id;
  }

  function getVisitorType() {
    return getStorage(CONFIG.storageKeys.visitorType) || 'anonymous';
  }

  function setVisitorType(type) {
    visitorType = type;
    setStorage(CONFIG.storageKeys.visitorType, type);
  }

  function getUserId() {
    return getStorage(CONFIG.storageKeys.userId);
  }

  function setUserId(id) {
    userId = id;
    if (id) {
      setStorage(CONFIG.storageKeys.userId, id);
      setVisitorType('authenticated');
    } else {
      removeStorage(CONFIG.storageKeys.userId);
      setVisitorType('anonymous');
    }
  }

  // ============================================================
  // Informação do dispositivo
  // ============================================================

  function getDeviceInfo() {
    if (deviceInfo) return deviceInfo;

    const ua = navigator.userAgent;
    let deviceType = 'unknown';
    let browserFamily = 'unknown';
    let osFamily = 'unknown';

    // Device type
    if (/Mobile|Android|iPhone|iPad/.test(ua)) {
      deviceType = /iPad|Tablet/.test(ua) ? 'tablet' : 'mobile';
    } else {
      deviceType = 'desktop';
    }

    // Browser
    if (ua.includes('Edg/')) browserFamily = 'Edge';
    else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browserFamily = 'Chrome';
    else if (ua.includes('Firefox/')) browserFamily = 'Firefox';
    else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browserFamily = 'Safari';

    // OS
    if (ua.includes('Windows NT')) osFamily = 'Windows';
    else if (ua.includes('Mac OS X')) osFamily = 'macOS';
    else if (ua.includes('Linux')) osFamily = 'Linux';
    else if (ua.includes('Android')) osFamily = 'Android';
    else if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) osFamily = 'iOS';

    deviceInfo = { deviceType, browserFamily, osFamily };
    return deviceInfo;
  }

  // ============================================================
  // Contexto da página
  // ============================================================

  function getPageContext() {
    const path = window.location.pathname + window.location.search;
    const title = document.title || '';

    // Detectar secção baseada no path/hash
    let section = 'home';
    let matchId = '';

    if (path.includes('/admin')) {
      section = 'admin';
    } else if (path.includes('/fantasy') || window.location.hash.includes('fantasy')) {
      section = 'fantasy';
    } else if (path.includes('/jogos') || path.includes('/match')) {
      section = 'matches';
      // Tentar extrair ID do jogo
      const match = path.match(/\/jogo\/([^\/]+)/) || path.match(/\/match\/([^\/]+)/);
      if (match) matchId = match[1];
    } else if (path.includes('/equipa') || path.includes('/team')) {
      section = 'teams';
    } else if (path.includes('/competicao') || path.includes('/league')) {
      section = 'competitions';
    } else if (path.includes('/noticia') || path.includes('/news')) {
      section = 'news';
    } else if (window.location.hash) {
      section = window.location.hash.slice(1).split('?')[0] || 'home';
    }

    return { path, title, section, matchId };
  }

  // ============================================================
  // Consentimento (GDPR)
  // ============================================================

  function hasConsent() {
    try {
      return localStorage.getItem(CONFIG.storageKeys.consent) === 'true';
    } catch {
      return false;
    }
  }

  function setConsent(given) {
    consentGiven = given;
    try {
      localStorage.setItem(CONFIG.storageKeys.consent, given ? 'true' : 'false');
    } catch { }
  }

  function checkConsentAndInit() {
    if (!hasConsent()) {
      // Aguardar consentimento (pode ser dado via banner externo)
      const checkInterval = setInterval(() => {
        if (hasConsent()) {
          clearInterval(checkInterval);
          initialize();
        }
      }, 1000);

      // Timeout após 30s
      setTimeout(() => clearInterval(checkInterval), 30000);
      return false;
    }
    return true;
  }

  // ============================================================
  // Heartbeat
  // ============================================================

  async function sendHeartbeat(force = false) {
    if (!isActive && !force) return;

    const context = getPageContext();
    const device = getDeviceInfo();

    // Só enviar se mudou de página/secção ou forçado
    if (!force &&
        context.path === lastPagePath &&
        context.section === lastSection &&
        context.matchId === lastMatchId) {
      return;
    }

    lastPagePath = context.path;
    lastSection = context.section;
    lastMatchId = context.matchId;

    const payload = {
      session_id: sessionId,
      visitor_hash: visitorHash,
      visitor_type: visitorType,
      page_path: context.path,
      page_title: context.title,
      section: context.section,
      match_id: context.matchId || null,
      device_type: device.deviceType,
      browser_family: device.browserFamily,
      os_family: device.osFamily,
      country_code: null, // Preenchido pelo servidor via headers (Cloudflare)
      metadata: {
        referrer: document.referrer || null,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        timestamp: Date.now()
      }
    };

    if (visitorType === 'authenticated' && userId) {
      payload.user_id = userId;
    }

    try {
      const response = await fetch(CONFIG.endpoint + CONFIG.endpoints.heartbeat, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Info': 'radar-golo-live-analytics/1.0'
        },
        body: JSON.stringify(payload),
        // Não usar credentials para evitar CORS issues
        credentials: 'omit'
      });

      const data = await response.json();

      if (data.success) {
        setStorage(CONFIG.storageKeys.lastHeartbeat, Date.now().toString());
        // Atualizar timeout do servidor se fornecido
        if (data.timeout_seconds) {
          CONFIG.sessionTimeout = data.timeout_seconds * 1000;
        }
      } else {
        console.warn('[LiveAnalytics] Heartbeat failed:', data.error);
      }
    } catch (err) {
      console.warn('[LiveAnalytics] Heartbeat error:', err);
    }
  }

  // ============================================================
  // End Session
  // ============================================================

  async function endSession() {
    if (!sessionId) return;

    try {
      await fetch(CONFIG.endpoint + CONFIG.endpoints.endSession, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
        credentials: 'omit'
      });
    } catch { }

    // Limpar estado local
    isActive = false;
    removeStorage(CONFIG.storageKeys.sessionId);
    removeStorage(CONFIG.storageKeys.lastHeartbeat);
    sessionId = null;
  }

  // ============================================================
  // Visibilidade da página
  // ============================================================

  function handleVisibilityChange() {
    if (document.hidden) {
      // Página ocultada - enviar heartbeat final
      sendHeartbeat(true);
    } else {
      // Página visível - reativar
      if (isActive) {
        sendHeartbeat(true);
      }
    }
  }

  // ============================================================
  // Before Unload
  // ============================================================

  function handleBeforeUnload() {
    // Usar sendBeacon para confiabilidade
    if (sessionId && navigator.sendBeacon) {
      const payload = {
        session_id: sessionId,
        visitor_hash: visitorHash,
        visitor_type: visitorType
      };
      navigator.sendBeacon(
        CONFIG.endpoint + CONFIG.endpoints.endSession,
        JSON.stringify(payload)
      );
    } else {
      endSession();
    }
  }

  // ============================================================
  // Loop principal
  // ============================================================

  function startHeartbeatLoop() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);

    // Heartbeat inicial
    sendHeartbeat(true);

    // Loop periódico
    heartbeatTimer = setInterval(() => {
      sendHeartbeat(false);
    }, CONFIG.heartbeatInterval);
  }

  function stopHeartbeatLoop() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  // ============================================================
  // Inicialização
  // ============================================================

  async function initialize() {
    if (isActive) return;

    // Verificar se tracking está ativado via config do servidor
    try {
      const configResp = await fetch(CONFIG.endpoint.replace('/functions/v1/live-analytics', '/functions/v1/live-analytics/config'), {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });
      // Se falhar, assumir ativo
    } catch { }

    // Carregar/restaurar sessão
    visitorHash = await getVisitorHash();
    sessionId = await getSessionId();
    visitorType = getVisitorType();
    userId = getUserId();

    const lastHeartbeat = parseInt(getStorage(CONFIG.storageKeys.lastHeartbeat) || '0', 10);
    const now = Date.now();

    // Se último heartbeat foi há mais de sessionTimeout, criar nova sessão
    if (lastHeartbeat && (now - lastHeartbeat) > CONFIG.sessionTimeout) {
      await endSession();
      sessionId = await getSessionId(); // Nova sessão
    }

    isActive = true;

    // Event listeners
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    // Iniciar loop
    startHeartbeatLoop();

    // Heartbeat imediato
    await sendHeartbeat(true);

    console.log('[LiveAnalytics] Initialized:', {
      sessionId,
      visitorType,
      visitorHash: visitorHash.slice(0, 8) + '...'
    });

    // Expor API pública
    window.__LIVE_ANALYTICS__ = {
      getSessionId: () => sessionId,
      getVisitorType: () => visitorType,
      setUserId,
      setVisitorType,
      setConsent,
      hasConsent: hasConsent,
      sendHeartbeat: () => sendHeartbeat(true),
      endSession,
      isActive: () => isActive
    };

    // Dispatch event
    window.dispatchEvent(new CustomEvent('live-analytics:ready', {
      detail: { sessionId, visitorType }
    }));
  }

  // ============================================================
  // Auto-inicialização quando DOM pronto
  // ============================================================

  function autoInit() {
    // Verificar se já inicializado
    if (window.__LIVE_ANALYTICS_INITIALIZED__) return;
    window.__LIVE_ANALYTICS_INITIALIZED__ = true;

    // Verificar consentimento
    if (!checkConsentAndInit()) {
      // Aguardar consentimento
      return;
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initialize);
    } else {
      initialize();
    }
  }

  // Iniciar automaticamente
  autoInit();

  // Expor para controle manual
  window.LiveAnalytics = {
    init: initialize,
    setUserId,
    setVisitorType,
    setConsent,
    sendHeartbeat: () => sendHeartbeat(true),
    endSession,
    destroy: () => {
      stopHeartbeatLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      endSession();
      isActive = false;
      window.__LIVE_ANALYTICS_INITIALIZED__ = false;
    }
  };
})();