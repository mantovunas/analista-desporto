with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# The exact string in the file (with HTML entities)
actual_old = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n\nfunction newsCard(n)'

# Verify it exists
if actual_old in content:
    print("Found exact match!")
else:
    print("NOT found - trying with actual entities")
    # The actual string has & < > "
    actual_old = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n\nfunction newsCard(n)'
    if actual_old in content:
        print("Found with rendered chars!")
    else:
        # Try with the actual entities
        actual_old = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n\nfunction newsCard(n)'
        print("Trying yet another...")
        # Let's read the exact bytes
        with open('exact_old.txt', 'r', encoding='utf-8') as f:
            actual_old = f.read()
        if actual_old in content:
            print("Found from file!")
        else:
            print("STILL NOT FOUND")
            print("Content around escHtml:")
            idx = content.find('function escHtml')
            if idx >= 0:
                print(repr(content[idx:idx+120]))

# New string to insert BEFORE the old one
new_code = '''/* ---------- Notícias (novo sistema completo) ---------- */
// Badge config por tipo de notícia
const NEWS_TYPE_BADGES = {
  "confirmado": {label: "✅ Confirmado", class: "badge-confirmado", color: "#1f8a4c", bg: "#d4f6dd"},
  "oficial":    {label: "🔵 Oficial",   class: "badge-oficial",    color: "#2f6fd6", bg: "#dbe8fc"},
  "rumor":      {label: "🟡 Rumor",     class: "badge-rumor",      color: "#d9a300", bg: "#fff8e1"},
  "especulacao":{label: "🟠 Especulação",class: "badge-especulacao",color: "#e07b2a", bg: "#fff3e0"},
  "default":    {label: "📰 Notícia",   class: "badge-default",    color: "#6d4aff", bg: "#f0edfc"}
};

function getNewsTypeBadge(n){
  const type = (n.news_type || "").toLowerCase();
  const badge = NEWS_TYPE_BADGES[type] || NEWS_TYPE_BADGES.default;
  return `<span class="news-type-badge ${badge.class}" style="background:${badge.bg};color:${badge.color}">${badge.label}</span>`;
}

// Fiabilidade badge
function getReliabilityBadge(n){
  const rel = (n.reliability || "").toLowerCase();
  const score = n.reliability_score ?? 0;
  if(rel === "alta" || score >= 0.7) return `<span class="reliability-badge rel-alta" style="background:#d4f6dd;color:#1f8a4c">🟢 Fiável (${Math.round(score*100)}%)</span>`;
  if(rel === "media" || score >= 0.4) return `<span class="reliability-badge rel-media" style="background:#fff8e1;color:#d9a300">🟡 Média (${Math.round(score*100)}%)</span>`;
  return `<span class="reliability-badge rel-baixa" style="background:#fdecea;color:#c9372c">🔴 Baixa (${Math.round(score*100)}%)</span>`;
}

// Ícone do clube (usa a função existente clubIconImg)
function clubIconForNews(n, size=24){
  if(!n.clubs || !n.clubs.length) return "";
  const clubName = n.clubs[0];
  if(typeof clubIconImg === "function"){
    return clubIconImg(clubName, size, {noBg: true, noWrap: true, radius: 0, shadow: false});
  }
  return "";
}

// Skeleton loader card
function newsSkeleton(){
  return `<article class="news-card skeleton">
    <div class="news-img skeleton-loader"></div>
    <div class="news-content">
      <div class="news-meta">
        <span class="news-cat skeleton-loader" style="width:100px"></span>
        <span class="news-time skeleton-loader" style="width:70px"></span>
      </div>
      <h3 class="news-title skeleton-loader" style="width:80%"></h3>
      <h3 class="news-title skeleton-loader" style="width:60%"></h3>
      <p class="news-summary skeleton-loader" style="width:100%"></p>
      <p class="news-summary skeleton-loader" style="width:70%"></p>
      <div class="news-footer">
        <span class="news-source skeleton-loader" style="width:80px"></span>
        <span class="news-time-full skeleton-loader" style="width:100px"></span>
      </div>
    </div>
  </article>`;
}

function formatDateGroup(dt){
  if(!dt) return "Mais antigo";
  const d = new Date(dt.replace("Z", "+00:00"));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  const newsDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());

  if(newsDate.getTime() === today.getTime()) return "Hoje";
  if(newsDate.getTime() === yesterday.getTime()) return "Ontem";
  const weekAgo = new Date(today); weekAgo.setDate(weekAgo.getDate() - 7);
  if(newsDate >= weekAgo) return "Esta semana";
  return "Mais antigo";
}

function newsCard(n, idx){
  const catLabel = n.category_labels?.[n.category] || n.category;
  const catColor = n.category_colors?.[n.category] || "#6d4aff";
  const timeAgo = formatTimeAgo(n.published_at || n.processed_at);
  const img = n.image_url ? `<img src="${escHtml(n.image_url)}" alt="" class="news-img" loading="lazy" onerror="this.style.display='none'">` : "";
  const clubIcon = clubIconForNews(n, 24);
  const typeBadge = getNewsTypeBadge(n);
  const relBadge = getReliabilityBadge(n);

  return `<article class="news-card" data-idx="${idx}" data-id="${escHtml(n.id)}" data-category="${escHtml(n.category)}" data-league="${escHtml(n.league)}" data-clubs="${escHtml((n.clubs||[]).join(","))}" data-source="${escHtml(n.source)}" data-reliability="${escHtml(n.reliability || "")}" data-score="${n.reliability_score ?? 0}" data-published="${escHtml(n.published_at || n.processed_at || "")}">
    ${img}
    <div class="news-content">
      <div class="news-meta">
        ${clubIcon ? `<span class="news-club-icon">${clubIcon}</span>` : ""}
        <span class="news-cat" style="background:${catColor}">${escHtml(catLabel)}</span>
        <span class="news-time">${timeAgo}</span>
        ${typeBadge}
      </div>
      <h3 class="news-title"><a href="${escHtml(n.url)}" target="_blank" rel="noopener">${escHtml(n.title)}</a></h3>
      <p class="news-summary">${escHtml(n.summary || n.subtitle || "")}</p>
      <div class="news-footer">
        <span class="news-source">${escHtml(n.source)}</span>
        <span class="news-time-full">${formatDateFull(n.published_at || n.processed_at)}</span>
      </div>
      <div class="news-badges-row">${relBadge}</div>
    </div>
  </article>`;
}

// Modal de detalhe
function openNewsModal(n){
  const dlg = document.getElementById("dlg");
  const catLabel = n.category_labels?.[n.category] || n.category;
  const catColor = n.category_colors?.[n.category] || "#6d4aff";
  const clubIcons = (n.clubs||[]).slice(0,3).map(c => clubIconImg(c, 28, {noBg:true, noWrap:true, radius:0, shadow:false})).join("");
  const players = (n.players||[]).slice(0,5).join(", ");
  const tags = (n.tags||[]).slice(0,5).join(", ");
  const typeBadge = getNewsTypeBadge(n);
  const relBadge = getReliabilityBadge(n);
  const img = n.image_url ? `<img src="${escHtml(n.image_url)}" alt="" style="width:100%;height:200px;object-fit:cover;border-radius:12px 12px 0 0" onerror="this.style.display='none'">` : "";

  const allNews = NEWS_STATE.allNews || [];
  const related = allNews
    .filter(x => x.id !== n.id)
    .filter(x => x.category === n.category || x.league === n.league || (x.clubs||[]).some(c => (n.clubs||[]).includes(c)))
    .slice(0,4)
    .map(x => `<a href="#" class="related-news" data-id="${escHtml(x.id)}">${escHtml(x.title)}</a>`)
    .join("");

  dlg.innerHTML = `<form method="dialog" style="max-width:520px">
    <button class="btn sec" style="position:absolute;top:12px;right:12px;z-index:1" value="close" aria-label="Fechar">✕</button>
    ${img}
    <div style="padding:16px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
        ${clubIcons ? `<span class="news-club-icons">${clubIcons}</span>` : ""}
        <span class="news-cat" style="background:${catColor}">${escHtml(catLabel)}</span>
        ${typeBadge}
      </div>
      <h2 style="margin:8px 0 4px;font-size:22px;line-height:1.3">${escHtml(n.title)}</h3>
      ${n.subtitle ? `<p style="color:var(--muted);margin:0 0 12px;font-size:15px">${escHtml(n.subtitle)}</p>` : ""}
      ${n.summary ? `<p style="margin:0 0 12px;line-height:1.6">${escHtml(n.summary)}</p>` : ""}
      ${n.content ? `<div style="margin:12px 0;padding:12px;background:var(--card);border:1px solid var(--line);border-radius:10px;line-height:1.7">${escHtml(n.content)}</div>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">${relBadge}</div>
      <div class="news-detail-meta" style="font-size:13px;color:var(--muted);display:flex;gap:16px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
        <span>📰 Fonte: <a href="${escHtml(n.url)}" target="_blank" rel="noopener" style="color:var(--accent)">${escHtml(n.source)}</a></span>
        <span>🌍 ${escHtml(n.source_country || "")}</span>
        <span>📅 Publicado: ${formatDateFull(n.published_at)}</span>
        <span>⚙️ Processado: ${formatDateFull(n.processed_at)}</span>
        ${n.league ? `<span>🏆 Liga: ${escHtml(n.league)}</span>` : ""}
        ${n.clubs?.length ? `<span>⚽ Clubes: ${escHtml(n.clubs.join(", "))}</span>` : ""}
        ${players ? `<span>👤 Jogadores: ${escHtml(players)}</span>` : ""}
        ${tags ? `<span>🏷️ Tags: ${escHtml(tags)}</span>` : ""}
        ${n.processed_by ? `<span>🤖 Por: ${escHtml(n.processed_by)}</span>` : ""}
      </div>
      ${related ? `<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)"><strong>Notícias relacionadas:</strong><div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${related}</div></div>` : ""}
    </div>
  </form>`;

  dlg.showModal();

  setTimeout(() => {
    dlg.querySelectorAll(".related-news").forEach(a => {
      a.onclick = (e) => {
        e.preventDefault();
        const id = a.dataset.id;
        const news = allNews.find(x => x.id === id);
        if(news) openNewsModal(news);
      };
    });
  }, 0);
}

// Estado global das notícias
const NEWS_STATE = {
  allNews: [],
  filteredNews: [],
  displayedCount: 0,
  pageSize: 20,
  sortBy: "recente",
  filters: {cat: "", league: "", club: "", search: ""},
  rawData: null
};

function applyFiltersAndSort(news){
  const {cat, league, club, search} = NEWS_STATE.filters;
  let result = news.filter(n => {
    const mc = !cat || n.category === cat;
    const ml = !league || n.league === league;
    const mc2 = !club || (n.clubs||[]).includes(club);
    const q = search.toLowerCase();
    const mq = !q || (n.title + " " + (n.summary||"") + " " + (n.subtitle||"") + " " + (n.content||"") + " " + (n.clubs||[]).join(" ")).toLowerCase().includes(q);
    return mc && ml && mc2 && mq;
  });

  if(NEWS_STATE.sortBy === "recente"){
    result.sort((a,b) => new Date(b.published_at || b.processed_at) - new Date(a.published_at || a.processed_at));
  }else if(NEWS_STATE.sortBy === "antigo"){
    result.sort((a,b) => new Date(a.published_at || a.processed_at) - new Date(b.published_at || b.processed_at));
  }else if(NEWS_STATE.sortBy === "relevancia"){
    result.sort((a,b) => (b.reliability_score||0) - (a.reliability_score||0));
  }
  return result;
}

function renderNewsGrid(news, append=false){
  const grid = document.getElementById("newsGrid");
  if(!grid) return;

  if(!append){
    grid.innerHTML = "";
    NEWS_STATE.displayedCount = 0;
  }

  const toShow = news.slice(NEWS_STATE.displayedCount, NEWS_STATE.displayedCount + NEWS_STATE.pageSize);
  if(toShow.length === 0 && NEWS_STATE.displayedCount === 0){
    grid.innerHTML = `<div class="empty news-empty">
      <div class="empty-icon">📰</div>
      <p>Nenhuma notícia encontrada com os filtros atuais.</p>
      <button class="btn sec" id="clearNewsFilters">Limpar filtros</button>
    </div>`;
    document.getElementById("clearNewsFilters")?.addEventListener("click", () => {
      NEWS_STATE.filters = {cat: "", league: "", club: "", search: ""};
      document.getElementById("newsCatFilter").value = "";
      document.getElementById("newsLeagueFilter").value = "";
      document.getElementById("newsClubFilter").value = "";
      document.getElementById("newsSearch").value = "";
      saveNewsFilters();
      renderNoticias(NEWS_STATE.rawData);
    });
    return.
  }

  const groups = {};
  toShow.forEach((n, i) => {
    const group = formatDateGroup(n.published_at || n.processed_at);
    if(!groups[group]) groups[group] = [];
    groups[group].push({news: n, globalIdx: NEWS_STATE.displayedCount + i});
  });

  const groupOrder = ["Hoje", "Ontem", "Esta semana", "Mais antigo"];
  let html = "";
  groupOrder.forEach(g => {
    if(groups[g]){
      html += `<div class="news-date-group"><h3 class="news-date-label">${g}</h3><div class="news-grid-inner">`;
      groups[g].forEach(({news: n, globalIdx}) => {
        html += newsCard(n, globalIdx);
      });
      html += `</div></div>`;
    }
  });

  grid.insertAdjacentHTML("beforeend", html);
  NEWS_STATE.displayedCount += toShow.length.

  grid.querySelectorAll(".news-card:not(.skeleton)").forEach(card => {
    card.style.cursor = "pointer";
    card.onclick = (e) => {
      if(e.target.closest("a[target='_blank']")) return;
      const idx = parseInt(card.dataset.idx, 10);
      const news = NEWS_STATE.filteredNews[idx];
      if(news) openNewsModal(news);
    };
  });

  const loadMoreBtn = document.getElementById("loadMoreNews");
  if(loadMoreBtn){
    loadMoreBtn.style.display = NEWS_STATE.displayedCount < news.length ? "" : "none";
  }
}

function saveNewsFilters(){
  try{
    sessionStorage.setItem("newsFilters", JSON.stringify({
      filters: NEWS_STATE.filters,
      sortBy: NEWS_STATE.sortBy
    }));
  }catch(e){}
}

function loadNewsFilters(){
  try{
    const saved = sessionStorage.getItem("newsFilters");
    if(saved){
      const data = JSON.parse(saved);
      NEWS_STATE.filters = data.filters || NEWS_STATE.filters;
      NEWS_STATE.sortBy = data.sortBy || NEWS_STATE.sortBy.
    }
  }catch(e){}
}

function applyNewsFilters(){
  NEWS_STATE.filters.cat = document.getElementById("newsCatFilter")?.value || "";
  NEWS_STATE.filters.league = document.getElementById("newsLeagueFilter")?.value || "";
  NEWS_STATE.filters.club = document.getElementById("newsClubFilter")?.value || "";
  NEWS_STATE.filters.search = document.getElementById("newsSearch")?.value || "";
  NEWS_STATE.sortBy = document.getElementById("newsSortFilter")?.value || "recente".

  saveNewsFilters();
  NEWS_STATE.filteredNews = applyFiltersAndSort(NEWS_STATE.allNews);
  renderNewsGrid(NEWS_STATE.filteredNews);
}

function renderNoticias(newsData){
  NEWS_STATE.rawData = newsData.
  NEWS_STATE.allNews = newsData.news || [].
  const filters = newsData.filters || {}.

  if(!NEWS_STATE.allNews.length) return `<div class="empty news-empty">
    <div class="empty-icon">📰</div>
    <p>Sem notícias disponíveis. O pipeline corre a cada 3h.</p>
  </div>`.

  loadNewsFilters().

  const cats = filters.categories || [...new Set(NEWS_STATE.allNews.map(n=>n.category).filter(Boolean))].
  const leagues = filters.leagues || [...new Set(NEWS_STATE.allNews.map(n=>n.league).filter(Boolean))].
  const clubs = filters.clubs || [...new Set(NEWS_STATE.allNews.flatMap(n=>n.clubs||[]).filter(Boolean))].
  const sources = filters.sources || [...new Set(NEWS_STATE.allNews.map(n=>n.source).filter(Boolean))].

  setTimeout(() => {
    document.getElementById("newsCatFilter").value = NEWS_STATE.filters.cat.
    document.getElementById("newsLeagueFilter").value = NEWS_STATE.filters.league.
    document.getElementById("newsClubFilter").value = NEWS_STATE.filters.club.
    document.getElementById("newsSearch").value = NEWS_STATE.filters.search.
    document.getElementById("newsSortFilter").value = NEWS_STATE.sortBy.
  }, 0).

  NEWS_STATE.filteredNews = applyFiltersAndSort(NEWS_STATE.allNews).

  let h = `<div class="news-header">
    <h2>Notícias de Futebol</h2>
    <div class="news-filters-row">
      <div class="news-filters">
        <select id="newsCatFilter" title="Filtrar por categoria da notícia"><option value="">Todas as categorias</option>${cats.map(c=>`<option value="${escHtml(c)}">${escHtml(c)}</option>`).join("")}</select>
        <select id="newsLeagueFilter" title="Filtrar por liga/competição"><option value="">Todas as ligas</option>${leagues.map(l=>`<option value="${escHtml(l)}">${escHtml(l)}</option>`).join("")}</select>
        <select id="newsClubFilter" title="Filtrar por clube mencionado"><option value="">Todos os clubes</option>${clubs.map(c=>`<option value="${escHtml(c)}">${escHtml(c)}</option>`).join("")}</select>
        <input type="search" id="newsSearch" placeholder="Pesquisar título, resumo, conteúdo..." title="Pesquisa no título, subtítulo, resumo, conteúdo e clubes">
        <select id="newsSortFilter" title="Ordenar notícias">
          <option value="recente">Mais recentes</option>
          <option value="antigo">Mais antigas</option>
          <option value="relevancia">Por relevância (fiabilidade)</option>
        </select>
      </div>
    </div>
    <p class="muted" style="font-size:13px;margin-top:8px"><span id="newsCount">${NEWS_STATE.filteredNews.length}</span> notícias · atualizado ${formatDateFull(newsData.updated_at)}</p>
  </div>
  <div id="newsGrid" class="news-grid">
    ${Array(Math.min(4, NEWS_STATE.filteredNews.length)).fill(0).map(newsSkeleton).join("")}
  </div>
  <div style="text-align:center;margin:16px 0">
    <button class="btn sec" id="loadMoreNews" style="display:none">Carregar mais</button>
  </div>`.

  setTimeout(()=>{
    const grid = document.getElementById("newsGrid").
    if(!grid) return.

    const catSel = document.getElementById("newsCatFilter").
    const leagueSel = document.getElementById("newsLeagueFilter").
    const clubSel = document.getElementById("newsClubFilter").
    const searchIn = document.getElementById("newsSearch").
    const sortSel = document.getElementById("newsSortFilter").
    const loadMoreBtn = document.getElementById("loadMoreNews").
    const countEl = document.getElementById("newsCount").

    let searchTimeout.
    function filter(){
      clearTimeout(searchTimeout).
      searchTimeout = setTimeout(() => {
        applyNewsFilters().
        if(countEl) countEl.textContent = NEWS_STATE.filteredNews.length.
      }, 150).
    }

    [catSel, leagueSel, clubSel, sortSel].forEach(s=>s?.addEventListener("change", filter)).
    searchIn?.addEventListener("input", filter).
    loadMoreBtn?.addEventListener("click", () => renderNewsGrid(NEWS_STATE.filteredNews, true)).

    renderNewsGrid(NEWS_STATE.filteredNews).
    if(countEl) countEl.textContent = NEWS_STATE.filteredNews.length.
  }, 0).

  return h.
}

/* OLD escHtml - mantido para compatibilidade */
'''

# Read exact string from file
with open('exact_old.txt', 'r', encoding='utf-8') as f:
    actual_old = f.read()

print("Using exact_old:", repr(actual_old))

if actual_old in content:
    print("Found exact match!")
    new_content = content.replace(actual_old, new_code + actual_old)
    with open('index.html', 'w', encoding='utf-8') as f:
        f.write(new_content)
    print("Done!")
else:
    print("NOT FOUND - trying alternative")
    # Try with the rendered version
    actual_old = 'function escHtml(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&","<":"<",">":">",\'"\':"""}[c])) }\n\nfunction newsCard(n)'
    if actual_old in content:
        print("Found with rendered!")
        new_content = content.replace(actual_old, new_code + actual_old)
        with open('index.html', 'w', encoding='utf-8') as f:
            f.write(new_content)
        print("Done!")
    else:
        print("STILL NOT FOUND")