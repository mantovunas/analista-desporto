// Endereço do servidor de notificações (Cloudflare Worker).
// DEPOIS de criares o Worker no Cloudflare, substitui pelo TEU URL:
// window.PUSH_URL = "https://radar-golo.TUO-NOME.workers.dev";
window.PUSH_URL = "https://radar-golo.mantovunascomercial.workers.dev";

// Supabase (Fantasy) - chaves públicas (anon key é segura no browser, protegida por RLS)
window.SUPABASE_URL = "https://zpxnygxrunamgubnmhwi.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_QR2pJL9IYDx6vWzVFm0Hag_Zv5TS-Fj";

// ESPN leagues configuration (shared global for ficha.js, live analytics, etc.)
window.ESPN = [
  ["por.1", "Primeira Liga"],
  ["eng.1", "Premier League"],
  ["eng.2", "Championship"],
  ["esp.1", "La Liga"],
  ["ita.1", "Serie A"],
  ["ger.1", "Bundesliga"],
  ["fra.1", "Ligue 1"],
  ["ned.1", "Eredivisie"],
  ["bra.1", "Brasileirão"],
  ["uefa.champions", "Champions League"],
  ["uefa.europa", "Liga Europa"],
  ["uefa.europa.conf", "Liga Conferência"],
  ["por.taca.portugal", "Taça de Portugal"],
  ["eng.fa", "Taça de Inglaterra"],
  ["eng.league_cup", "Taça da Liga Inglesa"],
  ["esp.copa_del_rey", "Taça de Espanha"],
  ["ita.coppa_italia", "Taça de Itália"],
  ["ger.dfb_pokal", "Taça da Alemanha"],
  ["fra.coupe_de_france", "Taça de França"]
];

// ESPN cache and state
window.ESPN_TACA = new Set([
  "por.taca.portugal", "eng.fa", "eng.league_cup", "esp.copa_del_rey",
  "ita.coppa_italia", "ger.dfb_pokal", "fra.coupe_de_france"
]);
window.ESPN_CACHE = {};
window.ESPN_LAST = {};
window.ESPN_LIVE = new Set();

// fetchWithTimeout for external scripts (pesquisa.js, etc.)
window.fetchWithTimeout = async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
};
