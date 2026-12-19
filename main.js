<script>
"use strict";
const REPO = "mantovunas/analista-desporto";
const ON_PAGES = /github\.io$/.test(location.hostname);
const base = ON_PAGES ? `https://raw.githubusercontent.com/${REPO}/main/historico/` : "historico/";
window.addEventListener("DOMContentLoaded",()=>{const e=document.getElementById("tzNome");if(e)e.textContent=TZ.replace(/_/g," ")});
const TZ = (function(){try{const z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z){new Intl.DateTimeFormat("pt-PT",{timeZone:z});return z}}catch(e){}return "Europe/Lisbon"})();   // horas ajustadas ao local de quem abre o site
const C = {home:"var(--home)", draw:"var(--draw)", away:"var(--away)"};
const PAL = ["#2f6fd6","#d9a300","#2e9e4f","#d64545","#8a5cd0","#14a5a5","#e07b2a"];

// Rate limiting for API calls
const API_RATE_LIMIT = {
  bzzoiro: { calls: 0, resetTime: 0, maxPerMinute: 5, maxPerDay: 5000 },
  oddsApi: { calls: 0, resetTime: 0, maxPerMinute: 10, maxPerDay: 500 },
  gemini: { calls: 0, resetTime: 0, maxPerMinute: 10, maxPerDay: 100 },
  footballData: { calls: 0, resetTime: 0, maxPerMinute: 5, maxPerDay: 500 }
};

async function checkRateLimit(apiName) {
  const limit = API_RATE_LIMIT[apiName];
  if (!limit) return true;

  const now = Date.now();
  if (now > limit.resetTime) {
    limit.calls = 0;
    limit.resetTime = now + 60000; // reset every minute
  }

  if (limit.calls >= limit.maxPerMinute) {
    const waitTime = limit.resetTime - Date.now();
    await new Promise(resolve => setTimeout(resolve, waitTime));
  }

  limit.calls++;
  return true;
}

/**
 * fetch com timeout usando AbortController
 * @param {string} url - URL a chamar
 * @param {object} options - Opções do fetch
 * @param {number} timeoutMs - Timeout em milissegundos (default: 10000)
 * @returns {Promise<Response>}
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchWithRetry(url, options = {}, apiName = 'default', retries = 3) {
  await checkRateLimit(apiName);

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetchWithTimeout(url, options);
      if (!response.ok) {
        if (response.status === 429) {
          const retryAfter = response.headers.get('Retry-After');
          const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : Math.pow(2, attempt) * 1000;
          console.warn(`Rate limited, waiting ${waitTime}ms`);
          await new Promise(r => setTimeout(r, waitTime));
          continue;
        }
        if (response.status >= 500 && attempt < 3) {
          await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 1000));
          continue;
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return response;
    } catch (e) {
      if (attempt === retries) throw e;
      await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 1000));
    }
  }
  throw new Error(`Failed after ${retries} retries`);
}

function parseCSV(t){
  const rows=[];let row=[],f="",q=false;
  for(let i=0;i<t.length;i++){
    const c=t[i];
    if(q){ if(c==='"'){ if(t[i+1]==='"'){f+='"';i++} else q=false } else f+=c }
    else if(c==='"') q=true;
    else if(c===","){row.push(f);f=""}
    else if(c==="\n"){row.push(f);rows.push(row);row=[];f=""}
    else if(c!=="\r") f+=c;
  }
  if(f!==""||row.length){row.push(f);rows.push(row)}
  const h=rows.shift()||[];
  return rows.filter(r=>r.length>1).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]??""])));
}
async function load(name){
  try{
    const url = base+name+"?t="+Math.floor(Date.now()/60000);
    const r=await fetch(url);
    if(!r.ok) return name.endsWith(".json") ? {} : [];
    const text = await r.text();
    return name.endsWith(".json") ? JSON.parse(text) : parseCSV(text);
  }catch(e){return name.endsWith(".json") ? {} : []}
}
const num=x=>{const v=parseFloat(x);return Number.isFinite(v)?v:null};
const pct=x=>Math.round(x*100)+"%";
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const ALIAS={"sporting lisbon":"Sporting","sporting cp":"Sporting","sporting clube de portugal":"Sporting","sl benfica":"Benfica","sporting braga":"Braga","sc braga":"Braga","vitoria guimaraes":"Vitória SC","vitória sc":"Vitória SC","bayern munich":"Bayern de Munique","inter milan":"Inter","ac milan":"Milan","atletico madrid":"Atlético de Madrid","atlético madrid":"Atlético de Madrid","paris saint germain":"PSG","paris saint-germain":"PSG","manchester united":"Man. United","manchester city":"Man. City"};
const short=t=>{const c=t.replace(/^1\.\s*/,"").replace(/\b(FC|CF|AFC|SAD|AC|SC|CD|AS|RC|RCD|OGC|SS|SSC|US|TSG|VfB|VfL|SV|RB)\b\.?/g," ").replace(/\s+/g," ").trim()||t;return ALIAS[t.toLowerCase().trim()]||ALIAS[c.toLowerCase()]||c};
const fmtDay=d=>new Intl.DateTimeFormat("pt-PT",{weekday:"long",day:"numeric",month:"long",timeZone:TZ}).format(d);
const fmtHour=d=>new Intl.DateTimeFormat("pt-PT",{hour:"2-digit",minute:"2-digit",timeZone:TZ}).format(d);
const dayKey=d=>new Intl.DateTimeFormat("sv-SE",{timeZone:TZ}).format(d);
const tri=(r,a,b,c)=>{const v=[num(r[a]),num(r[b]),num(r[c])];return v.includes(null)?null:v};
const fin=r=>tri(r,"fH","fD","fA")||tri(r,"pH","pD","pA");
const resIdx=r=>{const h=+r.golos_casa,a=+r.golos_fora;return h>a?0:(h===a?1:2)};
const argmax=v=>v.indexOf(Math.max(...v));
const empty=m=>`<div class="empty">${m}</div>`;
// esc = escHtml (mesma função, mantida para compatibilidade)
// Escapa & < > " ' para prevenir XSS em atributos e conteúdo HTML
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function brier(rows,keys){
  let s=0,n=0;
  for(const r of rows){const p=tri(r,...keys);if(!p)continue;const y=[0,0,0];y[resIdx(r)]=1;s+=p.reduce((a,x,i)=>a+(x-y[i])**2,0);n++}
  return n?s/n:null;
}

/* ---------- gráficos em SVG (sem bibliotecas) ---------- */
function lineChart(series,{yMin=0,yMax=1,fmt=pct,labels=null,h=230}={}){
  const W=420,H=h,L=38,R=14,T=10,B=24;
  const n=Math.max(...series.map(s=>s.pts.length));
  if(n<2) return empty("Ainda não há dados suficientes para o gráfico.");
  const X=i=>L+(W-L-R)*(n===1?0:i/(n-1));
  const Y=v=>T+(H-T-B)*(1-(v-yMin)/((yMax-yMin)||1));
  let g="";
  for(let k=0;k<=4;k++){const v=yMin+(yMax-yMin)*k/4;g+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end">${fmt(v)}</text>`}
  if(labels){const step=Math.max(1,Math.ceil(labels.length/4));labels.forEach((l,i)=>{if(i%step===0||i===labels.length-1)g+=`<text x="${X(i)}" y="${H-6}" text-anchor="middle">${l}</text>`})}
  for(const s of series){
    const d=s.pts.map((v,i)=>v==null?null:`${X(i).toFixed(1)},${Y(v).toFixed(1)}`).filter(Boolean).join(" ");
    g+=`<polyline points="${d}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    const li=s.pts.length-1;
    if(s.pts[li]!=null) g+=`<circle cx="${X(li)}" cy="${Y(s.pts[li])}" r="4" fill="${s.color}"><title>${esc(s.name)}: ${fmt(s.pts[li])}</title></circle>`;
  }
  const lg=series.length>1||series[0].name?`<div class="legend">${series.map(s=>`<span style="--c:${s.color}">${esc(s.name)}</span>`).join("")}</div>`:"";
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="gráfico de linhas">${g}</svg>${lg}`;
}
function calibChart(points){
  const W=360,H=300,L=40,R=12,T=10,B=34,S=Math.min(W-L-R,H-T-B);
  const X=v=>L+S*v,Y=v=>T+S*(1-v);
  let g="";
  for(let k=0;k<=5;k++){const v=k/5;g+=`<line x1="${L}" x2="${L+S}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end">${pct(v)}</text><text x="${X(v)}" y="${T+S+16}" text-anchor="middle">${pct(v)}</text>`}
  g+=`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="var(--muted)" stroke-dasharray="5 4"/>`;
  g+=`<text x="${L+S/2}" y="${H-4}" text-anchor="middle">o que o bot disse</text>`;
  const d=points.map(p=>`${X(p.said)},${Y(p.real)}`).join(" ");
  g+=`<polyline points="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>`;
  for(const p of points) g+=`<circle cx="${X(p.said)}" cy="${Y(p.real)}" r="${4+Math.min(6,p.n/60)}" fill="var(--accent)"><title>Disse ${pct(p.said)} · aconteceu ${pct(p.real)} (${p.n} casos)</title></circle>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="calibração" style="max-width:420px;margin:0 auto">${g}</svg>
  <div class="muted" style="text-align:center">Quanto mais perto da linha tracejada, mais “afinado” está o bot. Eixo vertical: o que realmente aconteceu.</div>`;
}

/* ---------- secções ---------- */
// estado em direto / terminado de um jogo (ESPN, atualiza a cada minuto) ou placar já gravado
function estadoAoVivo(r){
  const k=new Date(r.inicio_utc||r.data_utc), dk=dayKey(k);
  const j=((DATA.PL&&DATA.PL.jogos)||[]).find(x=>(x.estado==="in"||x.estado==="post")&&dayKey(new Date(x.inicio_utc))===dk&&sameTeam(x.casa,r.casa)&&sameTeam(x.fora,r.fora));
  if(j&&j.estado==="in") return `<span style="color:var(--bad);font-weight:700">● ${j.ht?"Intervalo":esc(j.relogio||"Em jogo")} · ${j.golos_casa}–${j.golos_fora}</span>`;
  if(j&&j.estado==="post") return `<span style="font-weight:700">Terminado · ${j.golos_casa}–${j.golos_fora}${window.PST?PST(j):""}</span>`;
  if(temPlacar(r)||r.estado==="resolvida"&&r.golos_casa!==""&&r.golos_casa!=null) return `<span style="font-weight:700">Terminado · ${r.golos_casa}–${r.golos_fora}${window.PST?PST(r):""}</span>`;
  return null;
}
function gameCard(r){
  const f=fin(r);if(!f) return "";
  const rawDate = r.inicio_utc || r.data_utc;
  const k = rawDate ? new Date(rawDate) : null;
  if(!k || isNaN(k.getTime())) return ""; // Skip invalid dates
  const conf={alta:"🟢 confiança alta",média:"🟡 confiança média",baixa:"🔴 confiança baixa"}[r.confianca]||"";
  // Ícones dos clubes (20px)
  const iconHome = clubIconImg(r.casa, 28);
  const iconAway = clubIconImg(r.fora, 28);

  // Add player photos for key players (non-blocking)
  jogadorFoto(null, r.casa, r.casa).then(url => {
    if (url) {
      const img = document.querySelector(`[data-team="${esc(r.casa)}"] .team-icon img`);
      if (img) img.src = url;
    }
  });
  jogadorFoto(null, r.fora, r.fora).then(url => {
    if (url) {
      const img = document.querySelector(`[data-team="${esc(r.fora)}"] .team-icon img`);
      if (img) img.src = url;
    }
  });

  return `<div class="card game">
    <div class="top"><span>${estadoAoVivo(r)||("🕗 "+fmtHour(k))}</span><span>${esc(r.liga)}</span></div>
    <div class="teams"><span class="team-block"><span class="team-icon" data-team="${esc(r.casa)}">${iconHome}</span><span class="team-label">${esc(short(r.casa))}</span></span> <span class="muted vs-sep">vs</span> <span class="team-block"><span class="team-icon" data-team="${esc(r.fora)}">${iconAway}</span><span class="team-label">${esc(short(r.fora))}</span></span></div>
    <div class="bar" role="img" aria-label="probabilidades casa, empate, fora"><i class="h" style="width:${f[0]*100}%"></i><i class="d" style="width:${f[1]*100}%"></i><i class="a" style="width:${f[2]*100}%"></i></div>
    <div class="probs"><span>🏠 ${pct(f[0])}</span><span>🤝 ${pct(f[1])}</span><span>✈️ ${pct(f[2])}</span></div>
    <div class="chips">
      ${conf?`<span class="chip">${conf}</span>`:""}
      ${num(r.xg_casa)?`<span class="chip">⚽ ${num(r.xg_casa).toFixed(1)}–${num(r.xg_fora).toFixed(1)}</span>`:""}
    </div></div>`;
}
const FAMOUS=["benfica","porto","sporting","braga","real madrid","barcelona","atletico","athletic","manchester city","manchester united","liverpool","arsenal","chelsea","tottenham","newcastle","bayern","dortmund","leverkusen","paris","juventus","inter","milan","napoli","roma","ajax","psv"];
const LFAME={"Champions League":6,"Premier League":3,"La Liga":3,"Liga Portugal":3,"Serie A":2,"Bundesliga":2,"Ligue 1":2};
const nrm=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and|1)\b/g," ").replace(/\s+/g," ").trim();
const ehB=n=>/(^|\s)(b|ii|iii|u\d\d|sub\s?\d\d|women|feminino|reservas)(\s|$)/.test(String(n).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," "));   // equipas B / sub-23 / femininas não são a equipa principal
const ehSportingLx=n=>{n=String(n).toLowerCase();return /sporting/.test(n)&&!/braga|gij|charleroi|cristal|kansas|lokeren/.test(n)&&(/lisb|lisboa|portugal|\bcp\b/.test(n)||/^sporting$/.test(n.trim()))};
const AMBIG_T=new Set("sporting atletico athletic real dinamo dynamo inter united city union racing deportivo olympique olimpico sport spartak lokomotiv torpedo young rapid saint st rovers town wanderers albion paris milan madrid manchester borussia cska central juventud independiente nacional internacional olimpia fc vitoria barcelona brugge benfica".split(" "));
const SAME_AL={"inter milan":"inter","internazionale":"inter","internazionale milano":"inter","fc internazionale milano":"inter","ac milan":"milan","red bull bragantino":"rb bragantino"};
const MESMA_OK=new Set(["inter|inter milan","inter|internazionale","athletic|athletic bilbao","athletic|athletic club","atletico|atletico madrid x","vitoria|ec vitoria","vitoria|ec vitoria ba","vitoria|ec vitoria bahia","brugge|brugge kv","benfica|sport lisboa benfica","benfica|sport lisboa e benfica","benfica|sl benfica","benfica|benfica sl","benfica|benfica lisbon","benfica|lisbon benfica"]);
/* nomes brutos que identificam o clube certo (antes de tirar siglas): "Vitória SC" = Vitória de Guimarães, não EC Vitória nem Vitória de Setúbal */
const PRE_AL={"lillestr m":"lillestrom","lillestrom":"lillestrom","vitoria sc":"vitoria guimaraes","vitoria sport clube":"vitoria guimaraes","vitoria de guimaraes":"vitoria guimaraes","vitoria sc guimaraes":"vitoria guimaraes","vitoria guimaraes sc":"vitoria guimaraes"};
const preK=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
const sameTeam=(a,b)=>{if(ehB(a)!==ehB(b))return false;const la=ehSportingLx(a),lb=ehSportingLx(b);if(la||lb)return la&&lb;a=PRE_AL[preK(a)]||a;b=PRE_AL[preK(b)]||b;a=nrm(a);b=nrm(b);a=SAME_AL[a]||a;b=SAME_AL[b]||b;if(a.length<3||b.length<3)return false;if(a===b)return true;const ta=a.split(" "),tb=b.split(" "),c=ta.length<=tb.length?ta:tb,l=ta.length<=tb.length?tb:ta;if(!c.every(t=>l.includes(t)||(t.length>=4&&!AMBIG_T.has(t)&&l.some(u=>u.startsWith(t)&&u.length-t.length<=4))))return false;if(c.length===1&&AMBIG_T.has(c[0])){const k=(ta.length<=tb.length?a+"|"+b:b+"|"+a);return MESMA_OK.has(k)}return true};
function heroCard(r,tag){
  const f=fin(r);
  const rawDate = r.inicio_utc || r.data_utc;
  const k = rawDate ? new Date(rawDate) : null;
  if(!k || isNaN(k.getTime())) return "";
  const i=f.indexOf(Math.max(...f));
  const win=i===0?esc(short(r.casa))+" ganha":i===2?esc(short(r.fora))+" ganha":"Empate";
  const iconHome = clubIconImg(r.casa, 48);
  const iconAway = clubIconImg(r.fora, 48);
  return `<div class="cover"><span class="tag">${tag||"O jogo do dia"} · ${esc(r.liga)}</span>
    <div class="big"><span class="n">${Math.round(f[i]*100)}</span><span class="p">%</span></div>
    <div class="win">${win}</div>
    <div class="vs">
      <span class="team-block">
        <span class="team-icon">${iconHome}</span>
        <span class="team-label">${esc(short(r.casa))}</span>
      </span>
      <span class="vs-sep"><i>contra</i></span>
      <span class="team-block">
        <span class="team-icon">${iconAway}</span>
        <span class="team-label">${esc(short(r.fora))}</span>
      </span>
    </div>
    <div class="bar"><i class="h" style="width:${f[0]*100}%"></i><i class="d" style="width:${f[1]*100}%"></i><i class="a" style="width:${f[2]*100}%"></i></div>
    <div class="lab"><span>Casa ${Math.round(f[0]*100)}</span><span style="color:var(--accent)">Empate ${Math.round(f[1]*100)}</span><span style="color:var(--muted)">Fora ${Math.round(f[2]*100)}</span></div>
    <div class="meta">${fmtDay(k)} às ${fmtHour(k)}${num(r.xg_casa)?` · golos esperados ${num(r.xg_casa).toFixed(1)}–${num(r.xg_fora).toFixed(1)}`:""}</div></div>`;
}
/* ---------- Ícones dos clubes (PNG em /icons/clubs/) ---------- */
const ICON_BASE = "icons/clubs/";

function iconFileName(teamName) {
  // Normaliza para nome de ficheiro: mesmo algoritmo do check_missing.js
  return teamName.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ")
    .trim() + ".png";
}

/* Mapa de aliases: nome normalizado -> nome real do ficheiro (sem .png) */
const ICON_ALIASES = {
  "07 elversberg": "07 elversberg",
  "1 fsv mainz 05": "1 fsv mainz 05",
  "1 koln": "1 koln",
  "1 union berlin": "1 union berlin",
  "1899 hoffenheim": "1899 hoffenheim",
  "academico viseu": "academico viseu",
  "acf fiorentina": "acf fiorentina",
  "ado den haag": "ado den haag",
  "aj auxerre": "aj auxerre",
  "ajax": "ajax",
  "alaves": "alaves",
  "almere city": "almere city",
  "alverca": "alverca",
  "angers sco": "angers sco",
  "arouca": "arouca",
  "arsenal": "arsenal",
  "as monaco": "as monaco",
  "as roma": "as roma",
  "aston villa": "aston villa",
  "atalanta bc": "atalanta bc",
  "athletic": "athletic bilbao",
  "athletic club": "athletic bilbao",
  "atletico madrid": "atletico madrid",
  "atletico": "atletico madrid",
  "athletico": "athletico paranaense",
  "athletico pr": "athletico paranaense",
  "augsburg": "augsburg",
  "avs": "avs",
  "az": "az alkmaar",
  "az alkmaar": "az alkmaar",
  "barcelona": "barcelona",
  "bayer 04 leverkusen": "bayer 04 leverkusen",
  "bayer leverkusen": "bayer 04 leverkusen",
  "bayern munchen": "bayern munchen",
  "bayern munich": "bayern munchen",
  "betis": "real betis",
  "birmingham city": "birmingham city",
  "blackburn rovers": "blackburn rovers",
  "boavista": "boavista",
  "bochum": "bochum",
  "bodoglimt": "bodøglimt",
  "bodøglimt": "bodøglimt",
  "bologna 1909": "bologna 1909",
  "bolton wanderers": "bolton wanderers",
  "borussia dortmund": "borussia dortmund",
  "borussia monchengladbach": "borussia monchengladbach",
  "borussia_dortmund": "borussia dortmund",
  "botafogo fr": "botafogo fr",
  "bournemouth": "bournemouth",
  "braga": "braga",
  "bragantino": "bragantino",
  "brentford": "brentford",
  "brighton & hove albion": "brighton & hove albion",
  "bristol city": "bristol city",
  "burnley": "burnley",
  "cagliari": "cagliari calcio",
  "cagliari calcio": "cagliari calcio",
  "cambuur leeuwarden": "cambuur leeuwarden",
  "cardiff city": "cardiff city",
  "casa pia": "casa pia",
  "celta vigo": "celta vigo",
  "chapecoense af": "chapecoense af",
  "charlton athletic": "charlton athletic",
  "chelsea": "chelsea",
  "como": "como 1907",
  "como 1907": "como 1907",
  "corinthians paulista": "corinthians paulista",
  "coritiba fbc": "coritiba fbc",
  "coventry": "coventry city",
  "coventry city": "coventry city",
  "cr flamengo": "cr flamengo",
  "cr vasco da gama": "cr vasco da gama",
  "cremonese": "cremonese",
  "cruzeiro ec": "cruzeiro ec",
  "crystal palace": "crystal palace",
  "cs maritimo": "cs maritimo",
  "deportivo alaves": "deportivo alaves",
  "deportivo la coruna": "deportivo la coruna",
  "derby county": "derby county",
  "do remo": "do remo",
  "dortmund": "borussia dortmund",
  "ec bahia": "ec bahia",
  "ec vitoria": "ec vitoria",
  "ec vitoria ba": "ec vitoria",
  "eintracht frankfurt": "eintracht frankfurt",
  "elche": "elche",
  "empoli": "empoli",
  "es troyes": "es troyes",
  "espanol": "espanyol barcelona",
  "espanyol": "espanyol",
  "espanyol barcelona": "espanyol barcelona",
  "estoril": "estoril praia",
  "estoril praia": "estoril praia",
  "estrela": "estrela da amadora",
  "estrela da amadora": "estrela da amadora",
  "everton": "everton",
  "famalicao": "famalicao",
  "farense": "farense",
  "fc_barcelona": "espanyol barcelona",
  "feyenoord rotterdam": "feyenoord rotterdam",
  "fluminense": "fluminense",
  "fortuna sittard": "fortuna sittard",
  "freiburg": "freiburg",
  "frosinone calcio": "frosinone calcio",
  "fulham": "fulham",
  "genoa cfc": "genoa cfc",
  "getafe": "getafe",
  "gil vicente": "gil vicente",
  "girona": "girona",
  "go ahead eagles": "go ahead eagles",
  "gremio fbpa": "gremio fbpa",
  "groningen": "groningen",
  "hamburger": "hamburger",
  "heerenveen": "heerenveen",
  "heidenheim": "heidenheim",
  "heracles": "heracles",
  "holstein kiel": "holstein kiel",
  "hull": "hull city",
  "hull city": "hull city",
  "inter": "inter milan",
  "inter milan": "inter milan",
  "internacional": "internacional",
  "internazionale": "inter milan",
  "internazionale milano": "inter milan",
  "ipswich": "ipswich town",
  "ipswich town": "ipswich town",
  "juventus": "juventus",
  "las palmas": "las palmas",
  "le havre": "le havre",
  "le mans": "le mans",
  "leeds": "leeds united",
  "leeds united": "leeds united",
  "leganes": "leganes",
  "leicester": "leicester",
  "leipzig": "leipzig",
  "lens": "lens",
  "levante": "levante",
  "lille": "lille",
  "lille osc": "lille",
  "lincoln city": "lincoln city",
  "liverpool": "liverpool",
  "lorient": "lorient",
  "luton": "luton",
  "malaga": "malaga",
  "mallorca": "mallorca",
  "man city": "manchester city",
  "man united": "manchester united",
  "manchester city": "manchester city",
  "manchester city fc": "manchester city",
  "manchester united": "manchester united",
  "manchester united fc": "manchester united",
  "marseille": "marseille",
  "olympique de marseille": "marseille",
  "rc strasbourg alsace": "strasbourg",
  "rayo vallecano de madrid": "rayo vallecano",
  "sporting clube de braga": "braga",
  "metz": "metz",
  "middlesbrough": "middlesbrough",
  "milan": "milan",
  "millwall": "millwall",
  "mineiro": "mineiro",
  "mirassol": "mirassol",
  "montpellier": "montpellier",
  "monza": "monza",
  "moreirense": "moreirense",
  "nac breda": "nac breda",
  "nacional": "nacional",
  "nantes": "nantes",
  "nec": "nec",
  "nec nijmegen": "nec",
  "newcastle united": "newcastle united",
  "nijmegen": "nec",
  "norwich city": "norwich city",
  "nottingham forest": "nottingham forest",
  "ogc nice": "ogc nice",
  "olympique lyonnais": "olympique lyonnais",
  "olympique marseille": "marseille",
  "osasuna": "osasuna",
  "oviedo": "oviedo",
  "oxford": "oxford",
  "paderborn 07": "paderborn 07",
  "paranaense": "paranaense",
  "paris": "paris",
  "paris saint germain": "paris saint germain",
  "parma calcio 1913": "parma calcio 1913",
  "pec zwolle": "zwolle",
  "pisa": "pisa",
  "plymouth": "plymouth",
  "porto": "porto",
  "portsmouth": "portsmouth",
  "preston north end": "preston north end",
  "psv": "psv",
  "psv eindhoven": "psv eindhoven",
  "qpr": "qpr",
  "queens park rangers": "qpr",
  "racing lens": "lens",
  "rayo": "rayo vallecano",
  "rayo vallecano": "rayo vallecano",
  "rayo vallecano madrid": "rayo vallecano",
  "rc strasbourg": "strasbourg",
  "real betis": "real betis",
  "real betis balompie": "real betis",
  "real madrid": "real madrid",
  "real racing santander": "real racing santander",
  "real sociedad": "real sociedad",
  "real sociedad futbol": "real sociedade futbol",
  "reims": "reims",
  "rio ave": "rio ave",
  "santa clara": "santa clara",
  "santos": "santos",
  "sao paulo": "sao paulo",
  "sbv excelsior": "sbv excelsior",
  "sc braga": "braga",
  "schalke 04": "schalke 04",
  "se palmeiras": "se palmeiras",
  "sevilla": "sevilla",
  "sheffield united": "sheffield united",
  "southampton": "southampton",
  "sparta rotterdam": "sparta rotterdam",
  "sport lisboa e benfica": "sport lisboa e benfica",
  "sporting": "sporting",
  "sporting braga": "braga",
  "leiria": "uniao leiria",
  "ud leiria": "uniao leiria",
  "uniao de leiria": "uniao leiria",
  "sporting clube de portugal": "sporting",
  "sporting cp": "sporting",
  "sporting lisboa": "sporting",
  "sporting lisbon": "sporting",
  "sporting portugal": "sporting",
  "ss lazio": "ss lazio",
  "ssc napoli": "ssc napoli",
  "st etienne": "st etienne",
  "st pauli": "st pauli",
  "stade brestois 29": "stade brestois 29",
  "stade rennais 1901": "stade rennais 1901",
  "stoke city": "stoke city",
  "strasbourg": "strasbourg",
  "strasbourg alsace": "strasbourg",
  "stuttgart": "stuttgart",
  "sunderland": "sunderland",
  "swansea city": "swansea city",
  "telstar": "telstar",
  "telstar 1963": "telstar",
  "tondela": "tondela",
  "torino": "torino",
  "tottenham hotspur": "tottenham hotspur",
  "toulouse": "toulouse",
  "twente '65": "twente '65",
  "udinese calcio": "udinese calcio",
  "union saint gilloise": "union st gilloise",
  "union st gilloise": "union st gilloise",
  "us lecce": "us lecce",
  "us sassuolo calcio": "us sassuolo calcio",
  "utrecht": "utrecht",
  "valencia": "valencia",
  "valladolid": "valladolid",
  "venezia": "venezia",
  "verona": "verona",
  "vfb stuttgart": "vfb stuttgart",
  "villarreal": "villarreal",
  "vitoria": "vitoria guimaraes",
  "vitoria guimaraes": "vitoria guimaraes",
  "vitoria_sc": "vitoria guimaraes",
  "volendam": "volendam",
  "waalwijk": "waalwijk",
  "watford": "watford",
  "werder bremen": "werder bremen",
  "west brom": "west bromwich albion",
  "west bromwich albion": "west bromwich albion",
  "west ham": "west ham",
  "west ham united": "west ham",
  "west ham united fc": "west ham",
  "willem ii": "willem ii tilburg",
  "willem ii tilburg": "willem ii tilburg",
  "wolfsburg": "wolfsburg",
  "wolverhampton": "wolves",
  "wolverhampton wanderers": "wolves",
  "wolves": "wolves",
  "wrexham": "wrexham",
  "zwolle": "zwolle",
};
// === Novos aliases para clubes que faltavam ===
Object.assign(ICON_ALIASES, {
  "brighton hove albion": "brighton & hove albion",
  "athletic bilbao": "athletic",
  "real sociedad futbol": "real sociedad futbol",
  "lazio": "ss lazio",
  "lecce": "us lecce",
  "parma": "parma calcio 1913",
  "napoli": "ssc napoli",
  "bologna": "bologna 1909",
  "udinese": "udinese calcio",
  "sassuolo": "us sassuolo calcio",
  "genoa": "genoa cfc",
  "frosinone": "frosinone calcio",
  "fiorentina": "acf fiorentina",
  "paderborn": "paderborn 07",
  "hoffenheim": "1899 hoffenheim",
  "elversberg": "07 elversberg",
  "union berlin": "1 union berlin",
  "fsv mainz 05": "1 fsv mainz 05",
  "troyes": "es troyes",
  "nice": "ogc nice",
  "auxerre": "aj auxerre",
  "brest": "stade brestois 29",
  "lille": "lille",
  "lyon": "olympique lyonnais",
  "angers": "angers sco",
  "rennes": "stade rennais 1901",
  "marseille": "marseille",
  "feyenoord": "feyenoord rotterdam",
  "sporting lisbon": "sporting",
  "benfica": "sport lisboa e benfica",
  "excelsior": "sbv excelsior",
  "cambuur": "cambuur leeuwarden",
  "willem ii": "willem ii tilburg",
  "leicester city": "leicester",
  "luton town": "luton",
  "wolverhampton": "wolves",
  "nec nijmegen": "nec",
  // === Novos aliases para clubes que faltavam ===
  // Scottish
  "celtic": "celtic",
  "rangers": "rangers",
  // Portuguese aliases
  "sporting lisboa": "sporting",
  "sporting cp": "sporting",
  "sporting portugal": "sporting",
  "benfica lisboa": "sport lisboa e benfica",
  "sl benfica": "sport lisboa e benfica",
  "porto": "fc porto",
  "fc porto": "fc porto",
  "braga": "braga",
  "sc braga": "braga",
  "guimaraes": "vitoria guimaraes",
  "vitória sc": "vitoria guimaraes",
  "vitória guimarães": "vitoria guimaraes",
  "vitória de guimarães": "vitoria guimaraes",
  "vitoria sc": "vitoria guimaraes",
  "vitoria guimaraes": "vitoria guimaraes",
  // Brazilian Vitória (EC Vitória da Bahia) - distinct from Vitória SC Guimarães
  "ec vitoria ba": "ec vitoria",
  "vitoria ba": "ec vitoria",
  // Vitória Setúbal
  "vitoria setubal": "vitoria setubal",
  "setubal": "vitoria setubal",
  // Dutch
  "ajax amsterdam": "ajax",
  "psv": "psv",
  "psv eindhoven": "psv eindhoven",
  "feyenoord": "feyenoord rotterdam",
  "twente": "twente '65",
  "fc twente": "twente '65",
  "fc utrecht": "utrecht",
  "az alkmaar": "az alkmaar",
  "az": "az alkmaar",
  // Belgian
  "anderlecht": "anderlecht",
  "club brugge": "club brugge kv",
  "club brugge kv": "club brugge kv",
  "brugge": "brugge",
  // German
  "bayern munich": "bayern munchen",
  "bayern": "bayern munchen",
  "borussia dortmund": "borussia dortmund",
  "dortmund": "borussia dortmund",
  "bayer leverkusen": "bayer 04 leverkusen",
  "leverkusen": "bayer 04 leverkusen",
  "rb leipzig": "rb leipzig",
  "leipzig": "rb leipzig",
  "eintracht frankfurt": "eintracht frankfurt",
  "frankfurt": "eintracht frankfurt",
  "vfb stuttgart": "vfb stuttgart",
  "stuttgart": "stuttgart",
  "borussia monchengladbach": "borussia monchengladbach",
  "monchengladbach": "borussia monchengladbach",
  "fc koln": "1 koln",
  "koln": "1 koln",
  "1 fc koln": "1 koln",
  "fc augsburg": "augsburg",
  "augsburg": "augsburg",
  "vfl bochum": "bochum",
  "bochum": "bochum",
  "fc heidenheim": "heidenheim",
  "heidenheim": "heidenheim",
  "holstein kiel": "holstein kiel",
  "kiel": "holstein kiel",
  "darmstadt": "darmstadt",
  "fc st pauli": "st pauli",
  "st pauli": "st pauli",
  "vfl wolfsburg": "wolfsburg",
  "wolfsburg": "wolfsburg",
  "werder bremen": "werder bremen",
  "bremen": "werder bremen",
  // Spanish
  "real madrid": "real madrid cf",
  "madrid": "real madrid cf",
  "barcelona": "barcelona",
  "fc barcelona": "fc barcelona",
  "atletico madrid": "atletico madrid",
  "atlético madrid": "atletico madrid",
  "atletico": "atletico madrid",
  "sevilla": "sevilla",
  "sevilla fc": "sevilla",
  "real betis": "real betis",
  "betis": "real betis",
  "real sociedad": "real sociedad futbol",
  "la real": "real sociedad futbol",
  "villareal": "villarreal cf",
  "villarreal": "villarreal cf",
  "athletic bilbao": "athletic",
  "athletic": "athletic",
  "celtic de vigo": "celta vigo",
  "celta": "celta vigo",
  "valencia": "valencia cf",
  "valencia cf": "valencia cf",
  "getafe": "getafe",
  "getafe cf": "getafe cf",
  "alaves": "alaves",
  "deportivo alaves": "deportivo alaves",
  "mallorca": "mallorca",
  "las palmas": "las palmas",
  "granada": "granada",
  "cadiz": "cadiz",
  "almeria": "almeria",
  "girona": "girona",
  "rayo vallecano": "rayo vallecano",
  "rayo": "rayo vallecano",
  "osasuna": "osasuna",
  "eibar": "eibar",
  "leganes": "leganes",
  "huesca": "huesca",
  "elche": "elche",
  "cadiz cf": "cadiz cf",
  // Italian
  "inter": "inter milan",
  "inter milan": "inter milan",
  "internazionale": "inter milan",
  "ac milan": "milan",
  "milan": "milan",
  "juventus": "juventus",
  "juventus fc": "juventus",
  "napoli": "ssc napoli",
  "ssc napoli": "ssc napoli",
  "roma": "as roma",
  "as roma": "as roma",
  "lazio": "ss lazio",
  "ss lazio": "ss lazio",
  "atalanta": "atalanta bc",
  "atalanta bc": "atalanta bc",
  "fiorentina": "acf fiorentina",
  "acf fiorentina": "acf fiorentina",
  "bologna": "bologna 1909",
  "bologna fc": "bologna 1909",
  "torino": "torino",
  "torino fc": "torino",
  "udinese": "udinese calcio",
  "udinese calcio": "udinese calcio",
  "sassuolo": "us sassuolo calcio",
  "us sassuolo": "us sassuolo calcio",
  "genoa": "genoa cfc",
  "genoa cfc": "genoa cfc",
  "cagliari": "cagliari calcio",
  "cagliari calcio": "cagliari calcio",
  "empoli": "empoli",
  "empoli fc": "empoli",
  "salernitana": "salernitana",
  "verona": "verona",
  "hellas verona": "verona",
  "lecce": "us lecce",
  "us lecce": "us lecce",
  "parma": "parma calcio 1913",
  "parma calcio": "parma calcio 1913",
  "monza": "monza",
  "cremonese": "cremonese",
  "sampdoria": "sampdoria",
  "spezia": "spezia",
  "benevento": "benevento",
  "crotone": "crotone",
  "pescara": "pescara",
  "frosinone": "frosinone calcio",
  "frosinone calcio": "frosinone calcio",
  // French
  "psg": "paris saint germain",
  "paris saint germain": "paris saint germain",
  "paris sg": "paris saint germain",
  "monaco": "as monaco",
  "as monaco": "as monaco",
  "marseille": "marseille",
  "olympique marseille": "marseille",
  "lyon": "olympique lyonnais",
  "olympique lyonnais": "olympique lyonnais",
  "lille": "lille",
  "lille osc": "lille",
  "rennes": "stade rennais 1901",
  "stade rennais": "stade rennais 1901",
  "nice": "ogc nice",
  "ogc nice": "ogc nice",
  "reims": "reims",
  "stade reims": "reims",
  "montpellier": "montpellier",
  "montpellier hsc": "montpellier",
  "strasbourg": "strasbourg",
  "rc strasbourg": "strasbourg",
  "brest": "stade brestois 29",
  "stade brestois": "stade brestois 29",
  "nantes": "nantes",
  "fc nantes": "nantes",
  "lorient": "lorient",
  "fc lorient": "lorient",
  "troyes": "es troyes",
  "es troyes": "es troyes",
  "angers": "angers sco",
  "angers sco": "angers sco",
  "metz": "metz",
  "fc metz": "metz",
  "clermont": "clermont",
  "le havre": "le havre",
  "le havre ac": "le havre",
  "auxerre": "aj auxerre",
  "aj auxerre": "aj auxerre",
  "ajaccio": "ajaccio",
  "toulouse": "toulouse",
  "toulouse fc": "toulouse",
  // Portuguese Liga
  "arouca": "arouca",
  "famalicao": "famalicao",
  "farense": "farense",
  "estoril": "estoril praia",
  "estoril praia": "estoril praia",
  "gil vicente": "gil vicente",
  "moreirense": "moreirense",
  "rio ave": "rio ave",
  "portimonense": "portimonense",
  "avs": "avs",
  "nacional": "nacional",
  "cd nacional": "nacional",
  "santa clara": "santa clara",
  "cd santa clara": "santa clara",
  "estrela": "estrela da amadora",
  "estrela da amadora": "estrela da amadora",
  "cs maritimo": "cs maritimo",
  "casa pia": "casa pia",
  "casa pia ac": "casa pia",
  "alverca": "alverca",
  "fc alverca": "alverca",
  "boavista": "boavista",
  "vitoria setubal": "vitoria setubal",
  "setubal": "vitoria setubal",
  // Brazilian
  "flamengo": "cr flamengo",
  "cr flamengo": "cr flamengo",
  "corinthians": "corinthians paulista",
  "sc corinthians": "corinthians paulista",
  "palmeiras": "se palmeiras",
  "se palmeiras": "se palmeiras",
  "santos": "santos",
  "santos fc": "santos",
  "botafogo": "botafogo fr",
  "botafogo fr": "botafogo fr",
  "gremio": "gremio fbpa",
  "gremio fbpa": "gremio fbpa",
  "internacional": "internacional",
  "sc internacional": "internacional",
  "atletico mineiro": "mineiro",
  "mineiro": "mineiro",
  "atletico paranaense": "paranaense",
  "paranaense": "paranaense",
  "fluminense": "fluminense",
  "fluminense fc": "fluminense",
  "bahia": "ec bahia",
  "ec bahia": "ec bahia",
  "ceara": "ceara",
  "fortaleza": "fortaleza",
  "goias": "goias",
  "atletico goianiense": "atletico goianiense",
  "coritiba": "coritiba fbc",
  "coritiba fbc": "coritiba fbc",
  "chapecoense": "chapecoense af",
  "chapecoense af": "chapecoense af",
  "avai": "avai",
  "juventude": "juventude",
  "cuiaba": "cuiaba",
  "america mg": "america mg",
  "athletico pr": "paranaense",
  // English (lower leagues)
  "coventry": "coventry city",
  "coventry city": "coventry city",
  "hull": "hull city",
  "hull city": "hull city",
  "ipswich": "ipswich town",
  "ipswich town": "ipswich town",
  "leeds": "leeds united",
  "leeds united": "leeds united",
  "luton": "luton",
  "luton town": "luton",
  "norwich": "norwich city",
  "norwich city": "norwich city",
  "sheffield united": "sheffield united",
  "sheff utd": "sheffield united",
  "stoke": "stoke city",
  "stoke city": "stoke city",
  "swansea": "swansea city",
  "swansea city": "swansea city",
  "watford": "watford",
  "west brom": "west bromwich albion",
  "west bromwich": "west bromwich albion",
  "wba": "west bromwich albion",
  "wolves": "wolves",
  "wolverhampton": "wolves",
  "qpr": "qpr",
  "queens park rangers": "qpr",
  "derby": "derby county",
  "derby county": "derby county",
  "preston": "preston north end",
  "preston north end": "preston north end",
  "blackburn": "blackburn rovers",
  "blackburn rovers": "blackburn rovers",
  "millwall": "millwall",
  "middlesbrough": "middlesbrough",
  "bristol city": "bristol city",
  "cardiff": "cardiff city",
  "cardiff city": "cardiff city",
  "huddersfield": "huddersfield town",
  "barnsley": "barnsley",
  "reading": "reading",
  "birmingham": "birmingham city",
  "birmingham city": "birmingham city",
  "blackpool": "blackpool",
  "stoke city": "stoke city",
  "wigan": "wigan athletic",
  "wigan athletic": "wigan athletic",
  "rotherham": "rotherham united",
  "rotherham united": "rotherham united",
  "sheffield wednesday": "sheffield weds",
  "sheffield weds": "sheffield weds",
  "coventry city": "coventry city",
  "peterborough": "peterborough united",
  "peterborough united": "peterborough united",
  "bristol city": "bristol city",
  "hull city": "hull city",
  "fleetwood": "fleetwood town",
  "fleetwood town": "fleetwood town",
  "portsmouth": "portsmouth",
  "bolton": "bolton wanderers",
  "bolton wanderers": "bolton wanderers",
  "derby county": "derby county",
  "barnsley": "barnsley",
  "oxford": "oxford united",
  "oxford united": "oxford united",
  "lincoln": "lincoln city",
  "lincoln city": "lincoln city",
  "blackpool": "blackpool",
  "shrewsbury": "shrewsbury town",
  "shrewsbury town": "shrewsbury town",
  "doncaster": "doncaster rovers",
  "doncaster rovers": "doncaster rovers",
  "accrington": "accrington stanley",
  "accrington stanley": "accrington stanley",
  "afc wimbledon": "afc wimbledon",
  "mk dons": "milton keynes dons",
  "milton keynes dons": "milton keynes dons",
  "gillingham": "gillingham",
  "plymouth": "plymouth argyle",
  "plymouth argyle": "plymouth argyle",
  "crewe": "crewe alexandra",
  "crewe alexandra": "crewe alexandra",
  "salford": "salford city",
  "salford city": "salford city",
  "forest green": "forest green rovers",
  "forest green rovers": "forest green rovers",
  "swindon": "swindon town",
  "swindon town": "swindon town",
  "port vale": "port vale",
  "northampton": "northampton town",
  "northampton town": "northampton town",
  "exeter": "exeter city",
  "exeter city": "exeter city",
  "crawley": "crawley town",
  "crawley town": "crawley town",
  "colchester": "colchester united",
  "colchester united": "colchester united",
  "tranmere": "tranmere rovers",
  "tranmere rovers": "tranmere rovers",
  "leyton orient": "leyton orient",
  "stevenage": "stevenage",
  "mansfield": "mansfield town",
  "mansfield town": "mansfield town",
  "newport": "newport county",
  "newport county": "newport county",
  "bradford": "bradford city",
  "bradford city": "bradford city",
  "harrogate": "harrogate town",
  "harrogate town": "harrogate town",
  "hartlepool": "hartlepool united",
  "hartlepool united": "hartlepool united",
  "rochdale": "rochdale",
  "barrow": "barrow afc",
  "barrow afc": "barrow afc",
  "oldham": "oldham athletic",
  "oldham athletic": "oldham athletic",
  "scunthorpe": "scunthorpe united",
  "scunthorpe united": "scunthorpe united",
  "yeovil": "yeovil town",
  "yeovil town": "yeovil town",
  "grimsby": "grimsby town",
  "grimsby town": "grimsby town",
  "southend": "southend united",
  "southend united": "southend united",
  "barnet": "barnet",
  "dagenham": "dagenham & redbridge",
  "dagenham & redbridge": "dagenham & redbridge",
  "woking": "woking",
  "bromley": "bromley",
  "ebbsfleet": "ebbsfleet united",
  "ebbsfleet united": "ebbsfleet united",
  "maidstone": "maidstone united",
  "maidstone united": "maidstone united",
  "dorking": "dorking wanderers",
  "dorking wanderers": "dorking wanderers",
  "hartlepool united": "hartlepool united",
  "altrincham": "altrincham",
  "gateshead": "gateshead",
  "solihull moors": "solihull moors",
  "solihull moors": "solihull moors",
  "afc fylde": "afc fylde",
  "chesterfield": "chesterfield",
  "york city": "york city",
  "boreham wood": "boreham wood",
  "maidenhead": "maidenhead united",
  "maidenhead united": "maidenhead united",
  "wealdstone": "wealdstone",
  "eastleigh": "eastleigh",
  "halifax": "halifax town",
  "halifax town": "halifax town",
  "aldershot": "aldershot town",
  "aldershot town": "aldershot town",
  "sutton": "sutton united",
  "sutton united": "sutton united",
  "woking": "woking",
  "boreham wood": "boreham wood",
  "maidenhead united": "maidenhead united",
  "wealdstone": "wealdstone",
  "eastleigh": "eastleigh",
  "halifax town": "halifax town",
  "aldershot town": "aldershot town",
  "sutton united": "sutton united",
  "boreham wood": "boreham wood",
  "maidenhead united": "maidenhead united",
  "wealdstone": "wealdstone",
  "eastleigh": "eastleigh",
  "halifax town": "halifax town",
  "aldershot town": "aldershot town",
  "sutton united": "sutton united",
  "sint truidense": "sint truiden",
});

// ---- Escudos: índice dos ficheiros locais + escudos remotos vindos dos dados (fallback) ----
let ICON_SET=null, ICON_NRM=new Map(), LOGO_URL=new Map(); const _iconCache=new Map();
function iniciarIconIndex(lista){
  if(!Array.isArray(lista)||!lista.length) return;
  ICON_SET=new Set(lista); ICON_NRM=new Map(); _iconCache.clear();
  lista.forEach(f=>{if(/\.webp$/i.test(f)) return;   // as versões .webp (mais leves) só servem para trocar o .png no pedido
    const k=normalizaEquipa(f.replace(/\.png$/,"").replace(/_/g," "));if(k&&!ICON_NRM.has(k)) ICON_NRM.set(k,f)});
}
function registarLogos(linhas){
  (linhas||[]).forEach(r=>{[[r.casa,r.logo_casa],[r.fora,r.logo_fora]].forEach(([n,u])=>{
    if(n&&u&&/^https:\/\//.test(u)){const k=normalizaEquipa(n);if(k&&!LOGO_URL.has(k)) LOGO_URL.set(k,u)}})});
  _iconCache.clear();
}
function clubIconUrl(teamName){
  const t=String(teamName||"").trim();
  if(_iconCache.has(t)) return _iconCache.get(t);
  let u=clubIconUrlLegacy(t);
  if(ICON_SET){
    const f=decodeURIComponent(u.slice(ICON_BASE.length));
    if(!ICON_SET.has(f)){
      const k=normalizaEquipa(t), hit=ICON_NRM.get(k);
      if(hit) u=ICON_BASE+encodeURIComponent(hit);
      else if(LOGO_URL.has(k)) u=LOGO_URL.get(k);
    }
  }
  _iconCache.set(t,u); return u;
}
function clubIconUrlLegacy(teamName) {
  // Devolve URL diretamente — sem HEAD check assíncrono
  // Ícones em falta são escondidos via CSS (onerror)
  const normalized = iconFileName(teamName.trim()).replace(/\.png$/, "");

  // Tentativa 1: match exato
  let actualFile = ICON_ALIASES[normalized];

  // Check if WebP version exists in ICON_SET (WebP preferred)
  if (actualFile && ICON_SET && ICON_SET.has(actualFile.replace(/\.png$/, '.webp'))) {
    actualFile = actualFile.replace(/\.png$/, '.webp');
  }

  // Tentativa 2: match com variações comuns de nomes de notícias
  if (!actualFile) {
    const variations = [
      normalized,
      normalized.replace(/\bfc\b|\bcf\b|\bsc\b|\bcd\b|\bafc\b|\bac\b|\brc\b|\brcd\b|\bca\b|\bsl\b|\bcp\b|\band\b/g, '').trim(),
      normalized.replace(/\bunited\b|\bunidos\b/g, '').trim(),
      normalized.replace(/\bcity\b|\bcidade\b/g, '').trim(),
      normalized.replace(/\btown\b/g, '').trim(),
      normalized.replace(/\bhotspur\b/g, '').trim(),
      normalized.replace(/\bwanderers\b/g, '').trim(),
      normalized.replace(/\balbion\b/g, '').trim(),
      normalized.replace(/\bathletic\b|\batletico\b/g, '').trim(),
      normalized.replace(/\breal\b/g, '').trim(),
      normalized.replace(/\batletico\s+madrid\b/, 'atletico madrid').trim(),
      normalized.replace(/\bparis\s+saint\s+germain\b/, 'paris saint germain').trim(),
      normalized.replace(/\bpsg\b/, 'paris saint germain').trim(),
      normalized.replace(/\btottenham\s+hotspur\b/, 'tottenham hotspur').trim(),
      normalized.replace(/\btottenham\b/, 'tottenham hotspur').trim(),
      normalized.replace(/\bmanchester\s+united\b/, 'manchester united').trim(),
      normalized.replace(/\bmanchester\s+city\b/, 'manchester city').trim(),
      normalized.replace(/\bman\s+united\b/, 'manchester united').trim(),
      normalized.replace(/\bman\s+city\b/, 'manchester city').trim(),
      normalized.replace(/\bwest\s+ham\b/, 'west ham united').trim(),
      normalized.replace(/\bwolverhampton\b/, 'wolverhampton wanderers').trim(),
      normalized.replace(/\bwolves\b/, 'wolverhampton wanderers').trim(),
      normalized.replace(/\bnewcastle\b/, 'newcastle united').trim(),
      normalized.replace(/\barsenal\b/, 'arsenal').trim(),
      normalized.replace(/\bchelsea\b/, 'chelsea').trim(),
      normalized.replace(/\bliverpool\b/, 'liverpool').trim(),
      normalized.replace(/\bleicester\b/, 'leicester').trim(),
      normalized.replace(/\beverton\b/, 'everton').trim(),
      normalized.replace(/\baston\s+villa\b/, 'aston villa').trim(),
      normalized.replace(/\bbrighton\b/, 'brighton & hove albion').trim(),
      normalized.replace(/\bfulham\b/, 'fulham').trim(),
      normalized.replace(/\bcrystal\s+palace\b/, 'crystal palace').trim(),
      normalized.replace(/\bbrentford\b/, 'brentford').trim(),
      normalized.replace(/\bnottingham\s+forest\b/, 'nottingham forest').trim(),
      normalized.replace(/\bnottm\s+forest\b/, 'nottingham forest').trim(),
      normalized.replace(/\bforest\b/, 'nottingham forest').trim(),
      normalized.replace(/\bbournemouth\b/, 'bournemouth').trim(),
      normalized.replace(/\bluton\b/, 'luton').trim(),
      normalized.replace(/\bsheffield\s+united\b/, 'sheffield united').trim(),
      normalized.replace(/\bsheff\s+utd\b/, 'sheffield united').trim(),
      normalized.replace(/\bburnley\b/, 'burnley').trim(),
      normalized.replace(/\bsouthampton\b/, 'southampton').trim(),
      normalized.replace(/\bsoton\b/, 'southampton').trim(),
      normalized.replace(/\bsaints\b/, 'southampton').trim(),
      normalized.replace(/\bwolves\b/, 'wolverhampton wanderers').trim(),
      normalized.replace(/\bleeds\b/, 'leeds united').trim(),
      normalized.replace(/\bleeds\s+united\b/, 'leeds united').trim(),
      normalized.replace(/\bwatford\b/, 'watford').trim(),
      normalized.replace(/\bnorwich\b/, 'norwich city').trim(),
      normalized.replace(/\bwatford\b/, 'watford').trim(),
      normalized.replace(/\bwest\s+brom\b/, 'west bromwich albion').trim(),
      normalized.replace(/\bwest\s+bromwich\b/, 'west bromwich albion').trim(),
      normalized.replace(/\bwba\b/, 'west bromwich albion').trim(),
    ];

    for (const v of variations) {
      if (ICON_ALIASES[v]) {
        actualFile = ICON_ALIASES[v];
        break;
      }
    }
  }

  return ICON_BASE + encodeURIComponent((actualFile || normalized) + ".png");
}

function clubIconImg(teamName, size = 28, options = {}) {
  const url = clubIconUrl(teamName);
  const { noBg = true, radius, shadow, noWrap = false, lazy = true } = options;
  // When noBg=true (default), remove radius and shadow for clean transparent PNGs
  const effectiveRadius = noBg ? 0 : (radius ?? 6);
  const effectiveShadow = noBg ? false : (shadow ?? true);
  const bgStyle = noBg ? '' : `background:var(--card);`;
  const borderStyle = noBg ? '' : `border:1px solid var(--line);`;
  const radiusStyle = `border-radius:${effectiveRadius}px;`;
  const shadowStyle = effectiveShadow ? 'box-shadow:0 1px 2px rgba(0,0,0,.08);' : '';
  const loadingAttr = lazy ? 'loading="lazy" decoding="async"' : '';
  const imgStyle = `width:${size}px;height:${size}px;${radiusStyle}object-fit:contain;${bgStyle}${borderStyle}${shadowStyle}`;

  // Placeholder com iniciais do clube
  const initials = teamName
    .split(' ')
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 3);
  const placeholderStyle = `width:${size}px;height:${size}px;${radiusStyle}background:var(--line);display:none;align-items:center;justify-content:center;color:var(--muted);font-weight:700;font-size:${Math.max(10, size * 0.35)}px;`;
  const onError = `this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';`;

  if (noWrap) {
    return `<img src="${url}" class="club-icon" alt="${escHtml(teamName)}" style="${imgStyle}" ${loadingAttr} onerror="${onError}"><span class="club-placeholder" style="${placeholderStyle}" aria-hidden="true">${escHtml(initials)}</span>`;
  }
  return `<span class="club-icon-wrap" style="display:inline-flex;align-items:center;vertical-align:middle;line-height:0;position:relative"><img src="${url}" class="club-icon" alt="${escHtml(teamName)}" style="${imgStyle}" ${loadingAttr} onerror="${onError}"><span class="club-placeholder" style="${placeholderStyle}" aria-hidden="true">${escHtml(initials)}</span></span>`;
}

// Pré-carrega ícones (opcional: aquece cache do browser)
function preloadClubIcons(teams) {
  const seen = new Set();
  teams.forEach(t => {
    const k = t.trim();
    if (!seen.has(k)) { seen.add(k); new Image().src = clubIconUrl(k); }
  });
}

/* ---------- Fotos de jogadores (Bzzoiro) ---------- */
// Cache dos jogadores carregados
let JOGADORES_CACHE = null;
let JOGADORES_PROMISE = null;

async function loadJogadores() {
  if (JOGADORES_CACHE) return JOGADORES_CACHE;
  if (JOGADORES_PROMISE) return JOGADORES_PROMISE;

  JOGADORES_PROMISE = (async () => {
    try {
      const res = await fetchWithTimeout("jogadores/jogadores.json?t=" + Math.floor(Date.now()/60000), {}, 10000);
      if (!res.ok) return [];
      const data = await res.json();
      JOGADORES_CACHE = data;
      return data;
    } catch (e) {
      console.warn("Erro a carregar jogadores:", e);
      return [];
    }
  })();
  return JOGADORES_PROMISE;
}

// Normaliza nome para correspondência (remove acentos, minúsculas, remove palavras comuns)
function normalizaNome(nome) {
  return String(nome || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and|fc|cf|sc|cd)\b\.?/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Normaliza equipa para correspondência
function normalizaEquipa(equipa) {
  return String(equipa || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and)\b\.?/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Retorna URL da foto do jogador ou null se não encontrar correspondência segura
async function jogadorFoto(idBzzoiro, nome, equipa) {
  // Se já temos ID Bzzoiro, tenta direto
  if (idBzzoiro) {
    return `https://sports.bzzoiro.com/img/player/${idBzzoiro}/`;
  }

  // Carrega cache de jogadores
  const jogadores = await loadJogadores();
  if (!jogadores.length) return null;

  const nomeNorm = normalizaNome(nome);
  const equipaNorm = normalizaEquipa(equipa);

  // Procura correspondência exata por nome normalizado + equipa normalizada
  let match = jogadores.find(j =>
    j.tem_foto &&
    normalizaNome(j.nome) === nomeNorm &&
    normalizaEquipa(j.equipa) === equipaNorm
  );

  // Fallback: apenas por nome (se só há um com esse nome e tem foto)
  if (!match) {
    const byNome = jogadores.filter(j => j.tem_foto && normalizaNome(j.nome) === nomeNorm);
    if (byNome.length === 1) match = byNome[0];
  }

  // Fallback: apenas por equipa + nome parecido (similaridade)
  if (!match) {
    const byEquipa = jogadores.filter(j => j.tem_foto && normalizaEquipa(j.equipa) === equipaNorm);
    for (const j of byEquipa) {
      const sim = similaridade(nomeNorm, normalizaNome(j.nome));
      if (sim > 0.85) { match = j; break; }
    }
  }

  if (match) {
    return `https://sports.bzzoiro.com/img/player/${match.id_bzzoiro}/`;
  }
  return null;
}

// Similaridade simples entre strings (Jaccard simplificado)
function similaridade(a, b) {
  const setA = new Set(a.split(" ").filter(x => x.length > 2));
  const setB = new Set(b.split(" ").filter(x => x.length > 2));
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const union = setA.size + setB.size - inter;
  return union ? inter / union : 0;
}

/* ---------- Notícias ---------- */
async function juntaProprias(N){
  try{
    const r=await fetchWithTimeout("site/data/news_proprias.json?t="+Math.floor(Date.now()/60000),{},8000);
    if(!r.ok) return N;
    const P=(await r.json()).news||[];
    if(!P.length) return N;
    N=N||{};N.news=[...P,...(N.news||[])];
    N.filters=N.filters||{};
  }catch(e){}
  return N;
}
async function loadNews(){
  try{
    const res = await fetchWithTimeout("site/data/news_final.json?t=" + Math.floor(Date.now()/60000), {}, 10000);
    if(!res.ok) return await juntaProprias({});
    return await juntaProprias(await res.json());
  }catch(e){
    console.warn("Erro a carregar notícias:", e);
    return {};
  }
}

function formatTimeAgo(dt){
  if(!dt) return "";
  const d = new Date(dt.replace("Z", "+00:00"));
  const now = new Date();
  const diff = now - d;
  const mins = Math.floor(diff / 60000);
  if(mins < 1) return "agora mesmo";
  if(mins < 60) return "há " + mins + " min";
  const hours = Math.floor(mins / 60);
  if(hours < 24) return "há " + hours + " h";
  const days = Math.floor(hours / 24);
  if(days < 30) return "há " + days + " d";
  const months = Math.floor(days / 30);
  return "há " + months + " m";
}

function formatDateFull(dt){
  if(!dt) return "";
  const d = new Date(dt.replace("Z", "+00:00"));
  return d.toLocaleDateString("pt-PT", {day:"numeric", month:"long", year:"numeric", hour:"2-digit", minute:"2-digit", timeZone:TZ});
}

/* Limpa HTML/markdown/artefactos do jina.ai para exibição */
function cleanContentForDisplay(text){
  if(!text) return "";
  let t = String(text);

  // 1. Remove tags HTML
  t = t.replace(/<[^>]+>/g, ' ');

  // 2. Remove markdown
  t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  t = t.replace(/!\[([^\]]*)\]\([^)]+\)/g, '');
  t = t.replace(/\*\*([^*]+)\*\*/g, '$1');
  t = t.replace(/\*([^*]+)\*/g, '$1');
  t = t.replace(/_([^_]+)_/g, '$1');  // markdown com underscore: _texto_
  t = t.replace(/^#{1,6}\s+/gm, '');
  t = t.replace(/^[\s]*[\*\-\+]\s+/gm, '');

  // 3. Remove URLs
  t = t.replace(/https?:\/\/[^\s]+/g, '');

  // 4. Remove metadados jina.ai
  t = t.replace(/^(URL Source:|Final URL:|Published Time:|Markdown Content:|Source:|Title:|Author:|Date:)\s*.*$/gim, '');

  // 5. Remove navegação/UI comum
  t = t.replace(/^(Ir para o conteúdo|Ir para o Menu|Skip to|Ver Tudo|Ver mais|Bem-vindo|Seguindo|Para gerenciar|Edição Brasil|Você está na|Para acessar|Gerenciar|Faça login|Criar conta|Entrar|Registar)\s*.*$/gim, '');

  // 6. Remove listas de campeonatos isoladas
  t = t.replace(/^(Copa do Mundo|Brasileiro|Série [AB]|Libertadores|Sul-Americana|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|NBA|NFL|NHL|MLB)\s*\d*$/gim, '');

  // 7. Remove imagens markdown
  t = t.replace(/!\[([^\]]*)\]\([^)]+\)/g, '');

  // 8. Remove texto legal/privacy/gambling/footer ESPN
  const legalPatterns = [
    /GAMBLING PROBLEM[\s\S]*?(?=\n\n|$)/gi,
    /CALL 1-800-GAMBLER[\s\S]*?(?=\n\n|$)/gi,
    /Copyright[\s\S]*?ESPN[\s\S]*?(?=\n\n|$)/gi,
    /Notice of Right to Opt Out[\s\S]*?(?=\n\n|$)/gi,
    /Some US states provide residents[\s\S]*?(?=\n\n|$)/gi,
    /Do Not Sell or Share My Personal Information[\s\S]*?(?=\n\n|$)/gi,
    /Your Privacy Choices[\s\S]*?(?=\n\n|$)/gi,
    /Privacy Policy[\s\S]*?(?=\n\n|$)/gi,
    /Terms of Use[\s\S]*?(?=\n\n|$)/gi,
    /Cookie Policy[\s\S]*?(?=\n\n|$)/gi,
    /All rights reserved[\s\S]*?(?=\n\n|$)/gi,
    /ESPN Enterprises, LLC[\s\S]*?(?=\n\n|$)/gi,
    /The Walt Disney Family of Companies[\s\S]*?(?=\n\n|$)/gi,
    /Pass-thru of per wager tax[\s\S]*?(?=\n\n|$)/gi,
    /gamblinghelplinema\.org[\s\S]*?(?=\n\n|$)/gi,
    /hopENY[\s\S]*?(?=\n\n|$)/gi,
    /ccpg\.org[\s\S]*?(?=\n\n|$)/gi,
    /mdgamblinghelp\.org[\s\S]*?(?=\n\n|$)/gi,
  ];
  legalPatterns.forEach(p => { t = t.replace(p, ''); });

  // 9. Remove navegação ESPN específica
  const espnNavPatterns = [
    /Escudo do \w+ dentro da \w+ Getty Images/gi,
    /ESPN[\s\S]*?publicou uma reportagem completa sobre o tema/gi,
    /A _ESPN_[\s\S]*?reportagem completa/gi,
    /Leia mais na ESPN/gi,
    /Veja também na ESPN/gi,
    /Mais notícias da ESPN/gi,
  ];
  espnNavPatterns.forEach(p => { t = t.replace(p, ''); });

  // 10. Remove linhas de navegação comuns
  t = t.replace(/^(Ir para o conteúdo|Ir para o Menu|Skip to|Ver Tudo|Ver mais|Bem-vindo|Seguindo|Para gerenciar|Edição Brasil|Você está na|Para acessar|Gerenciar|Faça login|Criar conta|Entrar|Registar)\s*.*$/gim, '');

  // 11. Remove listas de campeonatos isoladas
  t = t.replace(/^(Copa do Mundo|Brasileiro|Série [AB]|Libertadores|Sul-Americana|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|NBA|NFL|NHL|MLB)\s*\d*$/gim, '');

  // 12. Remove imagens markdown
  t = t.replace(/!\[([^\]]*)\]\([^)]+\)/g, '');

  // 13. Normaliza quebras de linha excessivas
  t = t.replace(/\n{3,}/g, '\n\n');
  t = t.replace(/[ \t]{2,}/g, ' ');
  t = t.replace(/^[\s\W\d]*$/gm, '');

  // 14. Fixes específicos de espaçamento do jina.ai (palavras coladas)
  t = t.replace(/(ESPN)(durante|ouviu|Brasil|Argentina|México|vai|explicando|entrou|saí)/gi, '$1 $2');
  t = t.replace(/(reportagem)(antecipou|revelou|informou)/gi, '$1 $2');
  t = t.replace(/(plantel|equipa|jogo|treinador|avançado|médio|defesa|guarda[- ]redes|época|jornada|taça|liga|campeonato)(do|da|dos|das)/gi, '$1 $2');

  // Fix para nomes próprios + verbo colado SEM fronteira de palavra (ex: Bapexplicando, Jardimvai)
  t = t.replace(/(?<=\bBap)(explicando|explicou|disse|falou)/gi, ' $1');
  t = t.replace(/(?<=\bJardim)(vai|exercer|renovar|deixar|falar)/gi, ' $1');
  t = t.replace(/(?<=\bBoto)(explicando|vai|disse|falou)/gi, ' $1');

  // Fix genérico: nome próprio (Bap, Jardim, Boto) + minúsculas
  t = t.replace(/\b(Bap|Jardim|Boto)\b([a-záéíóúàâêôãõç])/gi, '$1 $2');

  // Fix para nomes de clubes/jogadores + minúsculas
  t = t.replace(/\b(Flamengo|Corinthians|Palmeiras|Santos|São Paulo|Grêmio|Internacional|Atlético|Madrid|Barcelona|Real|United|City|Liverpool|Arsenal|Chelsea|Tottenham|Bayern|Dortmund|PSG|Juventus|Milan|Inter|Napoli|Roma|Lazio|Atalanta|Fiorentina|Bologna|Torino|Monza|Sassuolo|Empoli|Udinese|Verona|Cagliari|Genoa|Salernitana|Benfica|Porto|Sporting|Braga|Guimarães|Boavista|Famalicão|Arouca|Estoril|Farense|Gil Vicente|Casa Pia|Vizela|Chaves|Rio Ave|Portimonense|AVS|Nacional|Santa Clara|Moreirense)\b([a-záéíóúàâêôãõç])/g, '$1 $2');

  // Fix "taça del Rey" -> "Copa del Rey" (termo misto PT-PT/ES)
  t = t.replace(/\btaça del Rey\b/gi, 'Copa del Rey');
  t = t.replace(/\btaça del rey\b/gi, 'Copa del Rey');
  // Fix comum missing spaces after punctuation
  t = t.replace(/([.!?])([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])/g, '$1 $2');
  // Fix missing space after .com.br/.com/.pt followed by word
  t = t.replace(/(\.com\.br|\.com|\.pt)([A-Za-záéíóúàâêôãõç])/g, '$1 $2');
  // Fix missing space after .com.br. / .com. / .pt. followed by capital letter
  t = t.replace(/(\.com\.br\.|\.com\.|\.pt\.)([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])/g, '$1 $2');
  // Fix missing space before ESPN.com.br / ESPN.com / ESPN.pt when word attached (with optional punctuation)
  t = t.replace(/([a-záéíóúàâêôãõç])(ESPN\.com\.br|ESPN\.com|ESPN\.pt)([.,;:]?)/gi, '$1 $2$3');
  // Fix missing space before common domains when word attached
  t = t.replace(/([a-záéíóúàâêôãõç])(CBF\.com\.br|UEFA\.com|FIFA\.com|CONMEBOL\.com|BBC\.com|Globo\.com|GloboEsporte\.com|UOL\.com\.br|Folha\.com\.br|Estadao\.com\.br)([.,;:]?)/gi, '$1 $2$3');
  // Fix missing space before domains followed by lowercase (EXCEPT ESPN domains already handled)
  // Use function to avoid case-insensitive matching on first group
  t = t.replace(/([a-záéíóúàâêôãõç])((?!ESPN\.)\w+\.(com\.br|com|pt|org|net))([.,;:]?)/g, (m, g1, g2, g3) => g1 + ' ' + g2 + g3);
  // Fix missing space after siglas/acronyms followed by capital letter
  t = t.replace(/\b(FIFA|UEFA|CBF|CONMEBOL|ESPN|CBS|NBC|ABC|CNN|BBC|VAR|GOL|GOLS|GOLOS|XG|XGA)\b([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])/gi, '$1 $2');
  // Fix missing space after common proper nouns followed by capital letter
  t = t.replace(/\b(Fifa|Uefa|Cbf|Conmebol|Var|Gol|Gols|Golos|Xg|Xga|Bruno|Diego|Rafael|Lucas|Gabriel|Pedro|Matheus|João|Carlos|José|Luís|Miguel|André|Felipe|Thiago|Daniel|Rodrigo|Eduardo|Guilherme|Marcos|Roberto|Ricardo|Alexandre|Fernando|Paulo|Gustavo|Marcelo|Renato|Sérgio|Adriano|Leonardo|Rafael|Rodrigo|Tiago|Vitor|Hugo|Enzo|Theo|Nicolas|Mateus|Bernardo|Samuel|Benjamin|Arthur|Heitor|Davi|Lorenzo|Gabriel|Isaac|Noah|Anthony|Alexander|Oliver|Ethan|Lucas|Mason|Logan|Jackson|Levi|Sebastian|Mateo|Jack|Owen|Theodore|Luke|Henry|Wyatt|Dylan|Nathan|Isaac|Aaron|Ryan|Christian|Hunter|Connor|Eli|Colton|Austin|Jonathan|Nolan|Jeremiah|Easton|Elias|Josiah|Charles|Caleb|Thomas|Christopher|Ezra|Joshua|Nathan|Adrian|Gabriel|Julian|Leo|Jayden|Sebastian|Walker|Michael|William|James|Benjamin|Elijah|Lucas|Mason|Logan|Alexander|Ethan|Jacob|Daniel|Henry|Jackson|Sebastian|Aiden|Matthew|Samuel|David|Joseph|Carter|Owen|Wyatt|John|Jack|Luke|Jayden|Dylan|Grayson|Levi|Isaac|Gabriel|Julian|Mateo|Anthony|Jaxon|Lincoln|Joshua|Christopher|Andrew|Theodore|Caleb|Ryan|Asher|Nathan|Thomas|Leo|Isaiah|Charles|Josiah|Hudson|Christian|Hunter|Connor|Eli|Ezra|Aaron|Landon|Adrian|Jonathan|Nolan|Jeremiah|Easton|Elias|Colton|Cameron|Carson|Robert|Angel|Maverick|Nicholas|Dominic|Jaxson|Greyson|Adam|Ian|Austin|Santiago|Jordan|Cooper|Brayden|Roman|Ezekiel|Xavier|Jose|Jace|Jameson|Leonardo|Axel|Ivan|Ariel|Ryder|Maxwell|Archer|Enzo|Jason|Victor|Giovanni|Patrick|Harrison|Kingston|Sawyer|Angelo|Zayden|Amir|Karter|Jorge|Malachi|Emilio|Kaison|Elliot|Rhett|Marcelo|Griffin|Riley|Knox|Rhys|Rowan|Jayce|Kaison|Milo|Rocco|Ari|Izzy|Koda|Kian|Kye|Kyler|Kyson|Lian|Luca|Lucca|Lucian|Lucius|Luka|Lyle|Lyric|Mac|Mace|Mack|Maddox|Makai|Malachi|Marcellus|Marco|Mario|Marley|Marlon|Marquis|Marshall|Martin|Marvin|Mason|Mateo|Matheus|Maverick|Max|Maximilian|Maximo|Maxwell|Mccoy|Mckinley|Mekhi|Melvin|Memphis|Merrick|Milan|Miller|Milo|Misael|Mitchell|Mohamed|Mohammad|Mohammed|Moises|Mordechai|Morgan|Morris|Moses|Muhammad|Murphy|Myles|Nash|Nasir|Nathan|Nathaniel|Nehemiah|Neil|Nelson|Nero|Nestor|Neville|Newton|Nicolas|Nikolai|Nixon|Noah|Nolan|Oakley|Ocean|Odin|Oliver|Omar|Omari|Orion|Orlando|Oscar|Osiris|Osvaldo|Otis|Otto|Owen|Pablo|Parker|Patrick|Paul|Paxton|Payton|Pedro|Peyton|Philip|Phoenix|Pierce|Porter|Preston|Prince|Princeton|Quentin|Quincy|Quinn|Quintin|Rafael|Raiden|Ramon|Randy|Raphael|Rashad|Ray|Rayden|Raylan|Reed|Reese|Reginald|Reid|Remington|Remy|Renzo|Reuben|Rex|Rey|Reyes|Rhett|Rhys|Richard|Ridge|Riley|River|Robert|Roberto|Robin|Rocco|Rocky|Roderick|Rodney|Rodrigo|Rogelio|Roman|Romeo|Ronald|Ronin|Roy|Royal|Royce|Ruben|Rudy|Russell|Ryder|Rylan|Ryker|Sabian|Salvador|Sam|Samir|Sammy|Samuel|Santana|Santiago|Santos|Sasha|Saul|Sawyer|Scott|Sean|Sebastian|Sergio|Seth|Seven|Shane|Shawn|Shepherd|Silas|Simon|Skyler|Solomon|Sonny|Spencer|Stanley|Stefan|Stephen|Sterling|Steve|Steven|Sullivan|Sutton|Sylas|Tadeo|Talon|Tanner|Tate|Tatum|Tayden|Taylor|Tayton|Tenzin|Terry|Thaddeus|Thatcher|Theo|Theodore|Thiago|Thomas|Timothy|Titus|Tobias|Tobin|Tony|Trace|Travis|Trevor|Trey|Tristan|Troy|Truett|Truitt|Ty|Tyler|Tyson|Ulises|Uriel|Valentin|Valentino|Van|Vance|Vaughn|Vernon|Victor|Vince|Vincenzo|Vincent|Vincenzo|Vincenz|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio|Vincenzio)\b([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])/gi, '$1 $2');
  // Fix missing space after proper nouns followed by lowercase verb (common jina.ai issue)
  t = t.replace(/\b(Bap|Jardim|Boto|Flamengo|Corinthians|Palmeiras|Santos|São Paulo|Grêmio|Internacional|Atlético|Madrid|Barcelona|Real|United|City|Liverpool|Arsenal|Chelsea|Tottenham|Bayern|Dortmund|PSG|Juventus|Milan|Inter|Napoli|Roma|Lazio|Atalanta|Fiorentina|Bologna|Torino|Monza|Sassuolo|Empoli|Udinese|Verona|Cagliari|Genoa|Salernitana|Benfica|Porto|Sporting|Braga|Guimarães|Boavista|Famalicão|Arouca|Estoril|Farense|Gil Vicente|Casa Pia|Vizela|Chaves|Rio Ave|Portimonense|AVS|Nacional|Santa Clara|Moreirense)\b([a-záéíóúàâêôãõç])/g, '$1 $2');
  // Fix "liver" -> "livre" (common OCR error)
  t = t.replace(/\bliver\b/gi, 'livre');
  // Fix missing space after commas/semicolons
  t = t.replace(/([,;])([A-ZÁÉÍÓÚÀÂÊÔÃÕÇa-záéíóúàâêôãõç])/g, '$1 $2');
  // Fix multiple spaces
  t = t.replace(/ {2,}/g, ' ');

  // 15. Remove parágrafos duplicados consecutivos
  const paragraphs = t.split('\n\n');
  const seen = new Set();
  const uniqueParagraphs = [];
  paragraphs.forEach(p => {
    const pClean = p.trim();
    if (pClean.length > 50) {
      const pHash = pClean.toLowerCase().slice(0, 100).split('').reduce((a,b)=>((a<<5)-a)+b.charCodeAt(0),0);
      if (!seen.has(pHash)) {
        seen.add(pHash);
        uniqueParagraphs.push(p);
      }
    } else if (pClean) {
      uniqueParagraphs.push(p);
    }
  });
  t = uniqueParagraphs.join('\n\n');

  // 16. Garante pontuação adequada entre parágrafos
  t = t.replace(/([a-záéíóúàâêôãõç])\n\n([A-ZÁÉÍÓÚÀÂÊÔÃÕÇ])/g, '$1.\n\n$2');

  return t.trim();
}

/* ---------- Notícias (novo sistema completo) ---------- */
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
  const catLabel = n.category_labels?.[n.category] || NEWS_STATE.rawData?.category_labels?.[n.category] || String(n.category||"").replace(/_/g," ").replace(/^./,m=>m.toUpperCase());
  const catColor = n.category_colors?.[n.category] || NEWS_STATE.rawData?.category_colors?.[n.category] || "#6d4aff";
  const timeAgo = formatTimeAgo(n.published_at || n.processed_at);
  const img = "";   // sem fotografias nas notícias: só texto
  const clubIcon = clubIconForNews(n, 24);
  const typeBadge = getNewsTypeBadge(n);

  return `<article class="news-card" data-idx="${idx}" data-id="${escHtml(n.id)}" data-category="${escHtml(n.category)}" data-league="${escHtml(n.league)}" data-clubs="${escHtml((n.clubs||[]).join(","))}" data-source="${escHtml(n.source)}" data-reliability="${escHtml(n.reliability || "")}" data-score="${n.reliability_score ?? 0}" data-published="${escHtml(n.published_at || n.processed_at || "")}">
    ${img}
    <div class="news-content">
      <div class="news-meta">
        <span class="news-cat" style="background:${catColor}">${escHtml(catLabel)}</span>
        <span class="news-time">${timeAgo}</span>
      </div>
      <h3 class="news-title">${escHtml(n.title)}</h3>
      <p class="news-summary">${escHtml(n.summary || n.subtitle || "")}</p>
      <div class="news-footer">
        <span class="news-source">${escHtml(n.source)}</span>
        <span class="news-time-full">${formatDateFull(n.published_at || n.processed_at)}</span>
      </div>
    </div>
  </article>`;
}

// Modal de detalhe - mostra versão IA completa (900px/90vh com margens, artigo completo PT-PT, só scroll vertical)
function openNewsModal(n){
  const dlg = document.getElementById("dlg");
  const catLabel = n.category_labels?.[n.category] || NEWS_STATE.rawData?.category_labels?.[n.category] || String(n.category||"").replace(/_/g," ").replace(/^./,m=>m.toUpperCase());
  const catColor = n.category_colors?.[n.category] || NEWS_STATE.rawData?.category_colors?.[n.category] || "#6d4aff";
  const clubIcons = (n.clubs||[]).slice(0,3).map(c => clubIconImg(c, 28, {noBg:true, noWrap:true, radius:0, shadow:false})).join("");
  const players = (n.players||[]).slice(0,5).join(", ");
  const tags = (n.tags||[]).slice(0,5).join(", ");
  const typeBadge = getNewsTypeBadge(n);
  const img = "";

  const allNews = NEWS_STATE.allNews || [];
  const related = allNews
    .filter(x => x.id !== n.id)
    .filter(x => x.category === n.category || x.league === n.league || (x.clubs||[]).some(c => (n.clubs||[]).includes(c)))
    .slice(0,4)
    .map(x => `<a href="#" class="related-news" data-id="${escHtml(x.id)}">${escHtml(x.title)}</a>`)
    .join("");

  // Versão IA (content) como artigo principal - ARTIGO COMPLETO, sem "null"
  // Prioridade: content (IA completo) > summary > subtitle
  let iaContent = (n.content && n.content.trim()) ? n.content.trim() : (n.summary && n.summary.trim()) ? n.summary.trim() : (n.subtitle && n.subtitle.trim()) ? n.subtitle.trim() : "";

  // Limpa HTML/markdown/artefactos para exibição
  iaContent = cleanContentForDisplay(iaContent);

  // Debug logging
  console.log("openNewsModal - n.content:", n.content ? "present (" + n.content.length + " chars)" : "missing", "iaContent length:", iaContent.length, "preview:", iaContent.slice(0, 150));

  // HTML do modal - 90vw/85vh com margens visíveis, max 900px largura
  dlg.innerHTML = `<form method="dialog" class="news-modal-form" style="width:90vw;max-width:900px;max-height:85vh;max-height:85dvh;overflow-y:auto;overflow-x:hidden;padding:0;margin:auto;box-sizing:border-box;border-radius:16px">
    <button class="btn sec" style="position:absolute;top:12px;right:12px;z-index:1" value="close" aria-label="Fechar">✕</button>
    ${img}
    <div style="padding:24px;max-width:100%;box-sizing:border-box">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <span class="news-cat" style="background:${catColor};color:#fff;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:uppercase">${escHtml(catLabel)}</span>
      </div>
      <h2 style="margin:8px 0 16px;font-size:clamp(22px,3vw,28px);line-height:1.25;max-width:100%;word-wrap:break-word;overflow-wrap:break-word;color:var(--ink)">${escHtml(n.title)}</h2>
      ${n.subtitle ? `<p style="color:var(--muted);margin:0 0 16px;font-size:16px;line-height:1.6;max-width:100%;word-wrap:break-word;overflow-wrap:break-word">${escHtml(n.subtitle)}</p>` : ""}

      <!-- Artigo escrito pela IA (versão PT-PT completa) -->
      ${iaContent ? `<article style="line-height:1.8;font-size:16px;color:var(--ink);white-space:pre-wrap;word-wrap:break-word;overflow-wrap:break-word;max-width:100%">${escHtml(iaContent)}</article>` :
         `<p style="color:var(--muted);font-style:italic;margin-top:16px">Artigo completo indisponível. Ver fonte original.</p>`}

      <!-- Fonte original no rodapé -->
      <div class="news-detail-meta" style="font-size:13px;color:var(--muted);display:flex;gap:12px;flex-wrap:wrap;margin-top:24px;padding-top:16px;border-top:1px solid var(--line);max-width:100%;box-sizing:border-box;line-height:1.6">
        ${n.original?`<span>✍️ Artigo original da redação do Radar do Golo, escrito a partir de resultados reais</span>`:`<span>${n.processed_by==='fallback'?'📰 Notícia da fonte original:':'📰 Artigo escrito pela IA baseado em:'} <a href="${escHtml(n.url)}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600;text-decoration:underline">${escHtml(n.source)}</a></span>`}
        ${n.source_country ? `<span>🌍 ${escHtml(n.source_country)}</span>` : ""}
        <span>📅 Publicado original: ${formatDateFull(n.published_at)}</span>
        <span>⚙️ Processado: ${formatDateFull(n.processed_at)}</span>
        ${n.league ? `<span>🏆 Liga: ${escHtml(n.league)}</span>` : ""}
        ${n.clubs?.length ? `<span>⚽ Clubes: ${escHtml(n.clubs.join(", "))}</span>` : ""}
        ${players ? `<span>👤 Jogadores: ${escHtml(players)}</span>` : ""}
        ${tags ? `<span>🏷️ Tags: ${escHtml(tags)}</span>` : ""}
        ${n.processed_by ? `<span>🤖 IA: ${escHtml(n.processed_by)}</span>` : ""}
      </div>

      ${related ? `<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--line);max-width:100%;box-sizing:border-box"><strong style="color:var(--ink)">Notícias relacionadas:</strong><div style="margin-top:10px;display:flex;flex-direction:column;gap:8px">${related}</div></div>` : ""}
    </div>
  </form>`;

  // Força estilos no dialog ANTES de showModal - CRUCIAL para funcionar
  dlg.style.cssText = "max-width:none !important; max-height:none !important; width:auto !important; height:auto !important; padding:0 !important; margin:auto !important; overflow:visible !important; border:none !important; background:transparent !important;";

  dlg.showModal();

  // Força estilos no form após abrir (redundância segura)
  const form = dlg.querySelector(".news-modal-form");
  if(form) {
    form.style.cssText = "width:90vw !important; max-width:900px !important; max-height:85vh !important; max-height:85dvh !important; overflow-y:auto !important; overflow-x:hidden !important; padding:0 !important; margin:auto !important; box-sizing:border-box !important; border-radius:16px !important; background:var(--card) !important; border:1px solid var(--line) !important;";
  }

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
    // Mais recentes PRIMEIRO (data decrescente = maior data primeiro)
    result.sort((a,b) => new Date(b.published_at || b.processed_at) - new Date(a.published_at || a.processed_at));
  }else if(NEWS_STATE.sortBy === "antigo"){
    // Mais antigas primeiro (data crescente)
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
    return;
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
  NEWS_STATE.displayedCount += toShow.length;

  // Garantir que todos os cards têm data-idx (fix para cache/render)
  grid.querySelectorAll(".news-card:not(.skeleton)").forEach((card, i) => {
    if(!card.dataset.idx) card.dataset.idx = String(NEWS_STATE.displayedCount - toShow.length + i);
  });

  // Delegação de eventos no grid (mais robusto que handlers por card)
  grid.onclick = (e) => {
    try {
      const card = e.target.closest(".news-card:not(.skeleton)");
      if(!card) return;
      if(e.target.closest("a[target='_blank']")) return;
      const idx = parseInt(card.dataset.idx, 10);
      if(isNaN(idx)) { console.warn("idx inválido:", card.dataset.idx); return; }
      console.log("Click no card idx:", idx, "filteredNews length:", NEWS_STATE.filteredNews.length);
      const news = NEWS_STATE.filteredNews[idx];
      if(news) openNewsModal(news);
      else console.warn("Notícia não encontrada para idx:", idx);
    } catch (err) {
      console.error("Erro ao abrir modal:", err);
    }
  };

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
      NEWS_STATE.sortBy = data.sortBy || NEWS_STATE.sortBy;
    }
  }catch(e){}
}

function applyNewsFilters(){
  NEWS_STATE.filters.cat = document.getElementById("newsCatFilter")?.value || "";
  NEWS_STATE.filters.league = document.getElementById("newsLeagueFilter")?.value || "";
  NEWS_STATE.filters.club = document.getElementById("newsClubFilter")?.value || "";
  NEWS_STATE.filters.search = document.getElementById("newsSearch")?.value || "";
  NEWS_STATE.sortBy = document.getElementById("newsSortFilter")?.value || "recente";

  saveNewsFilters();
  NEWS_STATE.filteredNews = applyFiltersAndSort(NEWS_STATE.allNews);
  renderNewsGrid(NEWS_STATE.filteredNews);
}

function renderNoticias(newsData){
  NEWS_STATE.rawData = newsData;
  NEWS_STATE.allNews = newsData.news || [];
  const filters = newsData.filters || {};

  if(!NEWS_STATE.allNews.length) return `<div class="empty news-empty">
    <div class="empty-icon">📰</div>
    <p>Sem notícias disponíveis. O pipeline corre a cada 3h.</p>
  </div>`;

  loadNewsFilters();

  const cats = filters.categories || [...new Set(NEWS_STATE.allNews.map(n=>n.category).filter(Boolean))];
  const leagues = filters.leagues || [...new Set(NEWS_STATE.allNews.map(n=>n.league).filter(Boolean))];
  const clubs = filters.clubs || [...new Set(NEWS_STATE.allNews.flatMap(n=>n.clubs||[]).filter(Boolean))];
  const sources = filters.sources || [...new Set(NEWS_STATE.allNews.map(n=>n.source).filter(Boolean))];

  setTimeout(() => {
    document.getElementById("newsCatFilter").value = NEWS_STATE.filters.cat;
    document.getElementById("newsLeagueFilter").value = NEWS_STATE.filters.league;
    document.getElementById("newsClubFilter").value = NEWS_STATE.filters.club;
    document.getElementById("newsSearch").value = NEWS_STATE.filters.search;
    document.getElementById("newsSortFilter").value = NEWS_STATE.sortBy;
  }, 0);

  NEWS_STATE.filteredNews = applyFiltersAndSort(NEWS_STATE.allNews);

  let h = `<div class="news-header">
    <h2>Notícias de Futebol</h2>
    <div class="news-filters-row">
      <div class="news-filters">
        <select id="newsCatFilter" title="Filtrar por categoria da notícia"><option value="">Todas as secções</option>${cats.map(c=>`<option value="${escHtml(c)}">${escHtml((newsData.category_labels||{})[c]||c.replace(/_/g," ").replace(/^./,m=>m.toUpperCase()))}</option>`).join("")}</select>
        <select id="newsLeagueFilter" title="Filtrar por liga/competição" style="display:none"><option value="">Todas as ligas</option>${leagues.map(l=>`<option value="${escHtml(l)}">${escHtml(l)}</option>`).join("")}</select>
        <select id="newsClubFilter" title="Filtrar por clube mencionado"><option value="">Todos os clubes</option>${clubs.map(c=>`<option value="${escHtml(c)}">${escHtml(c)}</option>`).join("")}</select>
        <input type="search" id="newsSearch" placeholder="Pesquisar título, resumo, conteúdo..." title="Pesquisa no título, subtítulo, resumo, conteúdo e clubes">
        <select id="newsSortFilter" title="Ordenar notícias">
          <option value="recente">Mais recentes</option>
          <option value="antigo">Mais antigas</option>
          <option value="relevancia">Mais relevantes</option>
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
  </div>`;

  setTimeout(()=>{
    const grid = document.getElementById("newsGrid");
    if(!grid) return;

    const catSel = document.getElementById("newsCatFilter");
    const leagueSel = document.getElementById("newsLeagueFilter");
    const clubSel = document.getElementById("newsClubFilter");
    const searchIn = document.getElementById("newsSearch");
    const sortSel = document.getElementById("newsSortFilter");
    const loadMoreBtn = document.getElementById("loadMoreNews");
    const countEl = document.getElementById("newsCount");

    let searchTimeout;
    function filter(){
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        applyNewsFilters();
        if(countEl) countEl.textContent = NEWS_STATE.filteredNews.length;
      }, 150);
    }

    [catSel, leagueSel, clubSel, sortSel].forEach(s=>s?.addEventListener("change", filter));
    searchIn?.addEventListener("input", filter);
    loadMoreBtn?.addEventListener("click", () => renderNewsGrid(NEWS_STATE.filteredNews, true));

    renderNewsGrid(NEWS_STATE.filteredNews);
    if(countEl) countEl.textContent = NEWS_STATE.filteredNews.length;
  }, 0);

  return h;
}

// Helper: obtém jogos europeus (próximos N dias, a partir de agora)
function getJogosEuropaHoje(J, maxDias=3){
  if(!J || !J.competicoes) return [];
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const maxDate = new Date(startOfToday.getTime() + maxDias * 86400000);
  const jogos = [];

  for(const key of ["champions", "europa", "conference", "liga2", "liga3"]){
    const comp = J.competicoes?.[key];
    if(!comp || !comp.jogos) continue;
    for(const j of comp.jogos){
      const dt = new Date(j.inicio_utc);
      // Inclui jogos que ainda não acabaram (dt >= início de hoje) e estão dentro do range
      if(dt >= startOfToday && dt <= maxDate){
        jogos.push({...j, competencia: comp.competicao || key, fonte: comp.fonte});
      }
    }
  }

  // Ordena por data
  jogos.sort((a,b) => new Date(a.inicio_utc) - new Date(b.inicio_utc));
  return jogos;
}

/* ===== Statistical Prediction Engine (client-side) =====
   Generates probabilities for fixtures that don't have previsoes.csv analysis.
   Uses: team strength (simulacao), recent form (previsoes), league averages, Poisson.
*/
const PREDICTION_CACHE = new Map();

function generatePredictionsForGame(casa, fora, liga) {
  const cacheKey = `${casa}|${fora}|${liga}`;
  if(PREDICTION_CACHE.has(cacheKey)) return PREDICTION_CACHE.get(cacheKey);

  // Get team strength from simulacao.csv (season probabilities as quality proxy)
  const getTeamStrength = (teamName, league) => {
    if(!DATA.S || !DATA.S.length) return {attack: 1.0, defense: 1.0, homeAdv: 1.0, def: true};
    const igual = (a, b) => nrm(a) === nrm(b) || short(a) === short(b);   // taças: só nomes iguais (evita "Atlético CP" = "Atlético de Madrid")
    const rows = DATA.S.filter(r => r.liga === league ? sameTeam(r.equipa, teamName) : igual(r.equipa, teamName));
    if(!rows.length) return {attack: 1.0, defense: 1.0, homeAdv: 1.0, def: true};
    const dates = [...new Set(rows.map(r => r.data))].sort();
    const lastDate = dates[dates.length - 1];
    const teamRow = rows.find(r => r.data === lastDate);
    if(!teamRow) return {attack: 1.0, defense: 1.0, homeAdv: 1.0, def: true};

    const topStrength = (num(teamRow.p_titulo) || 0) + (num(teamRow.p_champions) || 0);
    const bottomWeak = (num(teamRow.p_descida) || 0);
    const pts = num(teamRow.pts_esperados) || 50;
    const strength = 0.7 + (topStrength * 0.8) - (bottomWeak * 0.3) + ((pts - 50) / 50) * 0.2;
    return {attack: strength, defense: 2.0 - strength, homeAdv: 1.15};
  };

  // Get recent form from previsoes.csv (last 5 games)
  const getForm = (teamName, league) => {
    if(!DATA.P || !DATA.P.length) return {gf: 1.2, ga: 1.2, pts: 1.5, def: true};
    const teamGames = DATA.P.filter(r =>
      (r.liga === league ? (sameTeam(r.casa, teamName) || sameTeam(r.fora, teamName)) : ((nrm(r.casa) === nrm(teamName) || short(r.casa) === short(teamName)) || (nrm(r.fora) === nrm(teamName) || short(r.fora) === short(teamName)))) &&
      r.estado === "resolvida"
    ).sort((a,b) => new Date(b.inicio_utc) - new Date(a.inicio_utc)).slice(0, 5);

    if(!teamGames.length) return {gf: 1.2, ga: 1.2, pts: 1.5, def: true};

    let gf = 0, ga = 0, pts = 0;
    for(const g of teamGames) {
      const isHome = (nrm(g.casa) === nrm(teamName) || short(g.casa) === short(teamName) || sameTeam(g.casa, teamName) && g.liga === league);
      gf += isHome ? (num(g.golos_casa) || 0) : (num(g.golos_fora) || 0);
      ga += isHome ? (num(g.golos_fora) || 0) : (num(g.golos_casa) || 0);
      const res = isHome ? (num(g.golos_casa) > num(g.golos_fora) ? 3 : (num(g.golos_casa) === num(g.golos_fora) ? 1 : 0))
                         : (num(g.golos_fora) > num(g.golos_casa) ? 3 : (num(g.golos_casa) === num(g.golos_fora) ? 1 : 0));
      pts += res;
    }
    const n = teamGames.length;
    return {gf: gf/n, ga: ga/n, pts: pts/n};
  };

  // League average goals (home/away)
  const getLeagueAvgs = (league) => {
    if(!DATA.P || !DATA.P.length) return {home: 1.4, away: 1.1};
    const leagueGames = DATA.P.filter(r => r.liga === league && r.estado === "resolvida");
    if(!leagueGames.length) return {home: 1.4, away: 1.1};
    let hg = 0, ag = 0;
    for(const g of leagueGames) {
      hg += num(g.golos_casa) || 0;
      ag += num(g.golos_fora) || 0;
    }
    return {home: hg/leagueGames.length, away: ag/leagueGames.length};
  };

  const homeStrength = getTeamStrength(casa, liga);
  const awayStrength = getTeamStrength(fora, liga);
  const homeForm = getForm(casa, liga);
  const awayForm = getForm(fora, liga);
  const leagueAvgs = getLeagueAvgs(liga);

  // Expected goals using Poisson (Dixon-Coles simplified)
  const formWeight = 0.3; // 30% weight to recent form
  const strengthWeight = 0.7;

  const homeAttack = homeStrength.attack * strengthWeight + (homeForm.gf / leagueAvgs.home) * formWeight;
  const homeDefense = homeStrength.defense * strengthWeight + (homeForm.ga / leagueAvgs.away) * formWeight;
  const awayAttack = awayStrength.attack * strengthWeight + (awayForm.gf / leagueAvgs.away) * formWeight;
  const awayDefense = awayStrength.defense * strengthWeight + (awayForm.ga / leagueAvgs.home) * formWeight;

  const xG_home = leagueAvgs.home * homeAttack * awayDefense * homeStrength.homeAdv;
  const xG_away = leagueAvgs.away * awayAttack * homeDefense;

  // Clamp to reasonable range
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const xGH = clamp(xG_home, 0.3, 3.5);
  const xGA = clamp(xG_away, 0.2, 3.0);

  // Poisson probabilities for 0-6 goals
  const pois = (k, lambda) => Math.exp(-lambda) * Math.pow(lambda, k) / [1,1,2,6,24,120,720][k];

  let pHome = 0, pDraw = 0, pAway = 0;
  for(let i = 0; i <= 6; i++) {
    for(let j = 0; j <= 6; j++) {
      const p = pois(i, xGH) * pois(j, xGA);
      if(i > j) pHome += p;
      else if(i === j) pDraw += p;
      else pAway += p;
    }
  }

  // Normalize
  const total = pHome + pDraw + pAway;
  pHome /= total; pDraw /= total; pAway /= total;

  /* sem dados reais de nenhuma das equipas (força ou forma): não inventa percentagens */
  const semInfo = (homeStrength.def && homeForm.def) || (awayStrength.def && awayForm.def);
  const result = {
    semInfo: !!semInfo,
    fH: pHome, fD: pDraw, fA: pAway,
    xg_casa: xGH.toFixed(2), xg_fora: xGA.toFixed(2),
    confianca: "baixa", // mark as statistical estimate
    source: "statistical"
  };

  PREDICTION_CACHE.set(cacheKey, result);
  return result;
}

// Apply statistical predictions to games without previsoes
function applyStatisticalPredictions(games) {
  return games.map(g => {
    if(!fin(g) && g.casa && g.fora && g.liga) {
      const pred = generatePredictionsForGame(g.casa, g.fora, g.liga);
      if(pred.semInfo) return g;   // sem dados das equipas: o cartão fica sem percentagens em vez de números genéricos
      // Add prediction fields to the game object
      return {...g, fH: pred.fH, fD: pred.fD, fA: pred.fA,
              xg_casa: pred.xg_casa, xg_fora: pred.xg_fora,
              confianca: "baixa", _statPred: true};
    }
    return g;
  });
}

// Ordem de relevância das competições (Hoje e Ligas): UEFA primeiro, depois as maiores ligas
// europeias, a Liga Portugal em destaque, e por fim as restantes
const LIGA_ORDEM=["Liga dos Campeões","Liga Europa","Liga Conferência","Liga das Nações","Premier League","La Liga","Serie A","Bundesliga","Ligue 1","Liga Portugal","Eredivisie","Championship","Taça de Portugal","Taça da Liga","Taça de Inglaterra","Taça da Liga Inglesa","Taça de Espanha","Taça de Itália","Taça de França","Liga Portugal 2","Brasileirão","Liga Argentina","Liga Turca","Liga Belga","Liga Escocesa","MLS","Taça da Alemanha","2. Bundesliga","Liga 3"];
const LIGA_ALIAS={champions:"Liga dos Campeões","champions league":"Liga dos Campeões",europa:"Liga Europa","europa league":"Liga Europa",conference:"Liga Conferência","conference league":"Liga Conferência","uefa champions league":"Liga dos Campeões","uefa europa league":"Liga Europa","uefa conference league":"Liga Conferência","uefa europa conference league":"Liga Conferência","english premier league":"Premier League","spanish la liga":"La Liga","laliga":"La Liga","italian serie a":"Serie A","german bundesliga":"Bundesliga","french ligue 1":"Ligue 1","portuguese primeira liga":"Liga Portugal","primeira liga":"Liga Portugal","dutch eredivisie":"Eredivisie","english league championship":"Championship","efl championship":"Championship","german 2. bundesliga":"2. Bundesliga","portuguese liga portugal 2":"Liga Portugal 2","brazilian serie a":"Brasileirão","major league soccer":"MLS"};
function ligaCanon(n){n=String(n||"").trim();return LIGA_ALIAS[n.toLowerCase()]||n}
function ligaRank(n){const i=LIGA_ORDEM.indexOf(ligaCanon(n));return i<0?999:i}
const ligaCmp=(a,b)=>ligaRank(a)-ligaRank(b)||ligaCanon(a).localeCompare(ligaCanon(b),'pt');

function diasStrip(sel){
  const nm=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];let b="";
  const hojeK=dayKey(new Date());
  for(let i=-6;i<=14;i++){
    const d=new Date(Date.now()+i*86400000),k=dayKey(d);
    const w=i===0?"Hoje":i===1?"Amanhã":i===-1?"Ontem":nm[new Date(k+"T12:00:00").getDay()];
    b+=`<button type="button" class="dstrip-b${k===sel?" on":""}" data-dia="${k}"><span>${w}</span><b>${k.slice(8)}</b><i>${["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][+k.slice(5,7)-1]}</i></button>`;
  }
  return `<style>.dstrip{display:flex;gap:6px;overflow-x:auto;margin:10px 0;padding-bottom:4px;scrollbar-width:none}.dstrip::-webkit-scrollbar{display:none}.dstrip-b{flex:none;min-width:58px;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit;border-radius:12px;padding:6px 8px;cursor:pointer;display:flex;flex-direction:column;align-items:center;line-height:1.1}.dstrip-b span{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em}.dstrip-b b{font-size:18px}.dstrip-b i{font-style:normal;font-size:10px;opacity:.7;text-transform:uppercase}.dstrip-b.on{background:var(--ink);color:var(--bg,#fff)}</style><div class="dstrip" id="dstrip">${b}</div>`;
}
function renderHoje(P){
  const now=new Date();
  const today=window.HOJE_DIA||dayKey(now);
  const ehHoje=today===dayKey(now);

  // Jogos analisados de hoje (apenas hoje)
  const up=P.filter(r=>r.estado==="pendente"&&dayKey(new Date(r.inicio_utc))===today).sort((a,b)=>a.inicio_utc.localeCompare(b.inicio_utc));

  // Jogos europeus de HOJE (Champions, Europa, Conference)
  const jogosEuropa = getJogosEuropaHoje(DATA.J, 8).filter(j => dayKey(new Date(j.inicio_utc)) === today)
    .map(j => ({...j, liga: j.competencia || j.liga || "", data_utc: j.inicio_utc}));   // sem "liga" o cartão ficava em branco

  // Jogos de fixtures de HOJE (todas as ligas) - para ligas que o bot não analisa
  const jogosFixturesHoje = (DATA.G||[]).filter(r => {
    const d = dayKey(new Date(r.data_utc));
    return d === today;
  });

  // Jogos de outras ligas de HOJE (Brasileirão, etc.) - DATA.X
  const jogosOutrasLigasHoje = (DATA.X||[]).filter(r => {
    const d = dayKey(new Date(r.data));
    return d === today && r.estado === "agendado";
  });

  // Combinar tudo: analisados (com previsões do bot) primeiro, depois europa, fixtures e outras ligas.
  // O mesmo jogo vem de várias fontes com nomes diferentes ("Udinese" / "Udinese Calcio"): fica só o primeiro.
  const doDia = getJogosBase().filter(j => dayKey(new Date(j.inicio_utc)) === today).map(j => ({...j, data_utc: j.inicio_utc}));   // todas as fontes, incluindo jogos já terminados (dias passados)
  const todos = [...up, ...jogosEuropa, ...jogosFixturesHoje, ...jogosOutrasLigasHoje, ...doDia];
  const dataDe = r => new Date(r.inicio_utc||r.data_utc||r.data);
  const upCombined = [];
  for (const r of todos) {
    const dk = dayKey(dataDe(r));
    const dup = upCombined.some(x => dayKey(dataDe(x)) === dk && (sameTeam(x.casa, r.casa) || mesmo(x.casa, r.casa)) && (sameTeam(x.fora, r.fora) || mesmo(x.fora, r.fora)));
    if (!dup) upCombined.push(r);
  }
  upCombined.sort((a,b)=>dataDe(a)-dataDe(b));

  let h=diasStrip(today);
  const nomeDia=ehHoje?"hoje":new Intl.DateTimeFormat("pt-PT",{weekday:"long",day:"numeric",month:"long",timeZone:TZ}).format(new Date(today+"T12:00:00"));
  // "Jogo do dia" = só jogos de HOJE com probabilidades
  let cand=upCombined.filter(r=>fin(r)&&new Date(r.inicio_utc||r.data_utc||r.data)>new Date(now.getTime()+30*60e3));
  if(cand.length){
    const sc=r=>10*((FAMOUS.some(f=>nrm(r.casa).includes(f))?1:0)+(FAMOUS.some(f=>nrm(r.fora).includes(f))?1:0))+(LFAME[r.liga]||0)+2*(1-Math.max(...fin(r)));
    h+=heroCard(cand.reduce((a,b)=>sc(b)>sc(a)?b:a),"O jogo do dia");
  }

  // Jogos de HOJE - APLICAR PREVISÕES ESTATÍSTICAS A TODOS SEM PREVISÃO
  const comPrevisao = upCombined.filter(r => fin(r));
  let semPrevisao = upCombined.filter(r => !fin(r));

  // Aplicar previsões estatísticas a TODOS os jogos sem previsão
  semPrevisao = applyStatisticalPredictions(semPrevisao);

  // Agora TODOS têm previsão - combinar
  const todosComPrevisao = [...comPrevisao, ...semPrevisao].sort((a,b)=>new Date(a.inicio_utc||a.data_utc||a.data)-new Date(b.inicio_utc||b.data_utc||b.data));

  if(todosComPrevisao.length){
    // agrupado por competição, da mais relevante para a menos; dentro de cada uma, por hora
    const porLigaHoje=new Map();
    todosComPrevisao.forEach(r=>{const l=ligaCanon(r.liga);(porLigaHoje.get(l)||porLigaHoje.set(l,[]).get(l)).push(r)});
    h+=`<h2>Jogos de ${esc(nomeDia)} (${todosComPrevisao.length} ${todosComPrevisao.length===1?"jogo":"jogos"})</h2>`+[...porLigaHoje.keys()].sort(ligaCmp).map(l=>
      `<h3 class="liga-h">${esc(l||"Outros jogos")}</h3>`+porLigaHoje.get(l).map(gameCard).join("")).join("");
  } else {
    h+=empty("Não há jogos agendados em "+nomeDia+" nas competições que seguimos (pausa de calendário ou jogos ainda por marcar).");
  }

  return h;
}

function groupDuel(G){
  const sc=(G||[]).filter(r=>r.grupo_ok!=="");
  if(!sc.length) return "";
  const b=sc.reduce((a,r)=>a+(+r.bot_ok||0),0),g=sc.reduce((a,r)=>a+(+r.grupo_ok||0),0);
  const lead=b>g?"🤖 O bot está na frente":g>b?"👥 O grupo está na frente":"🤝 Empatados";
  return `<h2>🆚 Bot contra o grupo</h2><div class="card"><div class="kpis"><div class="kpi"><div class="v">${b}</div><div class="l">🤖 Bot</div></div><div class="kpi"><div class="v">${g}</div><div class="l">👥 Grupo</div></div></div><div class="muted">${lead} em ${sc.length} jogo${sc.length>1?"s":""}. Todos os dias o grupo vota no jogo em destaque e o bot palpita em segredo.</div>`+
   [...sc].reverse().slice(0,8).map(r=>`<div class="res"><div class="m"><b>${esc(short(r.casa))}</b> vs <b>${esc(short(r.fora))}</b><div class="muted">saiu: ${esc(r.resultado)} · bot: ${esc(r.bot)} · grupo: ${esc(r.grupo)} (${esc(r.votos)})</div></div><div class="s">${+r.bot_ok?"🤖✅":"🤖❌"} ${+r.grupo_ok?"👥✅":"👥❌"}</div></div>`).join("")+`</div>`;
}
function goalsStats(R){
  const pois=(k,l)=>Math.exp(-l)*Math.pow(l,k)/[1,1,2,6,24,120,720][k];
  let o=0,on=0,b=0,bn=0,x=0,xn=0;
  for(const r of R){
    const g=+r.golos_casa+ +r.golos_fora,po=num(r.pO25),pb=num(r.pBTTS);
    if(po!==null){on++;if((po>=0.5)===(g>=3))o++}
    if(pb!==null){bn++;if((pb>=0.5)===(+r.golos_casa>0&&+r.golos_fora>0))b++}
    const lh=num(r.xg_casa),la=num(r.xg_fora);
    if(lh&&la){let best=[0,0],bp=-1;for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){const p=pois(i,lh)*pois(j,la);if(p>bp){bp=p;best=[i,j]}}
      xn++;if(best[0]===+r.golos_casa&&best[1]===+r.golos_fora)x++}
  }
  if(on<10&&bn<10&&xn<10) return "";
  const row=(l,a,n)=>n>=10?`<tr><td>${l}</td><td>${pct(a/n)} (${a}/${n})</td></tr>`:"";
  return `<h2>⚽ Golos</h2><div class="card"><table><tr><th></th><th>Acerto</th></tr>${row("Mais/menos de 2,5 golos",o,on)}${row("Ambas marcam (sim/não)",b,bn)}${row("Resultado exato (o mais provável)",x,xn)}</table><div class="muted">O resultado exato é muito difícil: acertar em 1 de cada 8 já é bom.</div></div>`;
}
(function(){const d=new Date();const el=document.getElementById("mastDate");if(el)el.textContent=d.toLocaleDateString("pt-PT",{weekday:"long",day:"numeric",month:"long",year:"numeric"})})();
async function loadLive(){
  try{const r=await fetchWithTimeout(base+"aovivo.json?t="+Math.floor(Date.now()/30000), {}, 10000);if(!r.ok)return null;return await r.json()}catch(e){return null}
}
/* Fonte "ao segundo": o próprio telemóvel pergunta à ESPN (API pública não oficial, sem chave, com CORS) de 30 em 30 s.
   Dá o minuto do jogo. Se falhar, usa o placar.json que o GitHub grava de 10 em 10 min. */
window.ESPN=[["por.1","Primeira Liga"],["eng.1","Premier League"],["eng.2","Championship"],["esp.1","La Liga"],["ita.1","Serie A"],["ger.1","Bundesliga"],["fra.1","Ligue 1"],["ned.1","Eredivisie"],["bra.1","Brasileirão"],["uefa.champions","Champions League"],["uefa.europa","Liga Europa"],["uefa.europa.conf","Liga Conferência"],
  ["por.taca.portugal","Taça de Portugal"],["eng.fa","Taça de Inglaterra"],["eng.league_cup","Taça da Liga Inglesa"],["esp.copa_del_rey","Taça de Espanha"],["ita.coppa_italia","Taça de Itália"],["ger.dfb_pokal","Taça da Alemanha"],["fra.coupe_de_france","Taça de França"]];
const ESPN_TACA=new Set(["por.taca.portugal","eng.fa","eng.league_cup","esp.copa_del_rey","ita.coppa_italia","ger.dfb_pokal","fra.coupe_de_france"]);
let ESPN_CACHE={},ESPN_LAST={},ESPN_LIVE=new Set();
async function loadEspn(){
  const now=Date.now();
  // ligas com jogos a decorrer: de 8 em 8 s; as outras só de 60 em 60 s (poupa pedidos)
  // taças: só de 60 em 60 s quando há jogo a decorrer ou a começar em breve; senão de 10 em 10 min
  const taçaPerto=nome=>{try{return getJogosBase().some(j=>j.liga===nome&&Math.abs(new Date(j.inicio_utc)-now)<3.5*3600e3)}catch(e){return true}};
  const due=ESPN.filter(([slug,nome])=>now-(ESPN_LAST[slug]||0)>=(ESPN_LIVE.has(slug)?7000:(ESPN_TACA.has(slug)&&!taçaPerto(nome))?600000:55000));

  const out=await Promise.allSettled(due.map(async([slug,nome])=>{
    const r=await fetchWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`, {}, 10000);
    if(!r.ok){ESPN_LAST[slug]=Date.now()+(r.status<500?3600e3:0);throw new Error(r.status)}
    const j=await r.json();
    ESPN_LAST[slug]=Date.now();
    const lista=(j.events||[]).map(ev=>{
      const c=(ev.competitions||[])[0]||{},T=c.competitors||[];
      const h=T.find(x=>x.homeAway==="home"),a=T.find(x=>x.homeAway==="away"),st=ev.status||{},ty=st.type||{};
      if(!h||!a) return null;
      try{window.__penDeEvento&&__penDeEvento(ev,h.team.displayName,a.team.displayName)}catch(e){}
      return {liga:nome,casa:h.team.displayName,fora:a.team.displayName,golos_casa:+h.score||0,golos_fora:+a.score||0,
        id:ev.id,slug,estado:ty.state,ht:ty.name==="STATUS_HALFTIME",relogio:st.displayClock||ty.shortDetail||"",inicio_utc:ev.date}
    }).filter(Boolean);
    ESPN_CACHE[slug]=lista;
    lista.some(g=>g.estado==="in")?ESPN_LIVE.add(slug):ESPN_LIVE.delete(slug);
    return lista;
  }));
  if(due.length&&!out.some(o=>o.status==="fulfilled")&&!Object.keys(ESPN_CACHE).length) return null;
  return {fonte:"espn",atualizado:new Date().toISOString(),jogos:Object.values(ESPN_CACHE).flat()};
}
async function loadPlacar(){
  const E=await loadEspn();if(E) return E;
  try{const r=await fetchWithTimeout(base+"placar.json?t="+Math.floor(Date.now()/60000), {}, 10000);if(!r.ok)return null;return await r.json()}catch(e){return null}
}
function renderPlacar(PL){
  if(!PL||!PL.atualizado) return "";
  const age=Math.round((Date.now()-new Date(PL.atualizado))/60000);
  const esp=PL.fonte==="espn";
  const all=(PL.jogos||[]);
  const J=esp?all.filter(j=>j.estado==="in"):all;
  const done=esp?all.filter(j=>j.estado==="post"):[];
  if(age>25||(!J.length&&!done.length)) return "";
  if(!J.length) return renderTerminados(done);

  // Agrupar por liga
  const byL={};J.forEach(j=>{(byL[j.liga]??=[]).push(j)});

  // Ordenar ligas por relevância (Champions primeiro, etc.)
  const sortedLeagues = Object.keys(byL).sort(ligaCmp);

  let x=`<div class="lead" style="padding-bottom:6px"><div class="k"><span style="color:var(--bad)">● Agora a decorrer</span></div><div class="big"><span class="n" style="font-size:clamp(90px,28vw,150px)">${J.length}</span></div><div class="cap">${J.length===1?"jogo":"jogos"} em direto</div></div>`;

  for(const l of sortedLeagues){
    x+=`<h2>${esc(l)}</h2><div class="card">`+byL[l].map(j=>{
      const t=new Date(j.inicio_utc);
      const st=esp?(j.ht?"Intervalo":`<b style="color:var(--bad)">${esc(j.relogio)}</b>`):(j.estado==="HT"?"Intervalo":"Em jogo");
      const att=esp&&j.id?` data-ev="${esc(j.id)}" data-slug="${esc(j.slug)}" style="cursor:pointer"`:"";
      // Adiciona logos das equipas como na aba Hoje
      const iconHome = clubIconImg(j.casa, 28);
      const iconAway = clubIconImg(j.fora, 28);
      return `<div class="res"${att}><div class="m"><span class="team-block"><span class="team-icon">${iconHome}</span><span class="team-label"><b>${esc(short(j.casa))}</b></span></span> <span class="sc">${j.golos_casa}–${j.golos_fora}${window.PST?PST(j):""}</span> <span class="team-block"><span class="team-icon">${iconAway}</span><span class="team-label"><b>${esc(short(j.fora))}</b></span></span><div class="muted">${st} · começou às ${fmtHour(t)}${att?` · <span style="color:var(--accent);font-weight:700">estatísticas ›</span>`:""}</div></div>${esp&&j.id?starBtn(j.id,j.slug,j.casa,j.fora):""}</div>`}).join("")+`</div>`;
  }
  x+=esp?renderTerminados(done,true):"";
  x+=`<div class="muted" style="margin:6px 0 14px">${esp?`Fonte: ESPN (não oficial). Atualiza sozinho de 8 em 8 segundos enquanto esta página estiver aberta.`:`Atualizado há ${age<1?"menos de 1":age} min. A lista atualiza de 10 em 10 minutos, por isso pode ter atraso.`}</div>`;
  return x;
}
function renderTerminados(done,inner){
  if(!done.length) return "";
  // Filtrar apenas jogos que terminaram hoje (fuso horário Lisboa)
  const todayKey = dayKey(new Date());
  const todayDone = done.filter(j => dayKey(new Date(j.inicio_utc)) === todayKey).sort((a,b)=>ligaRank(a.liga)-ligaRank(b.liga));
  if(!todayDone.length) return "";
  const rows=todayDone.map(j=>{const att=j.id?` data-ev="${esc(j.id)}" data-slug="${esc(j.slug)}" style="cursor:pointer"`:"";return `<div class="res"${att}><div class="m"><b>${esc(short(j.casa))}</b> <span class="sc">${j.golos_casa}–${j.golos_fora}${window.PST?PST(j):""}</span> <b>${esc(short(j.fora))}</b><div class="muted">${esc(j.liga)} · terminado${att?` · <span style="color:var(--accent);font-weight:700">estatísticas ›</span>`:""}</div></div></div>`}).join("");
  return `<h2>Terminados hoje</h2><div class="card">${rows}</div>`+(inner?"":`<div class="muted" style="margin:6px 0 14px">Fonte: ESPN (não oficial).</div>`);
}

/* ===== Notificações de golos (estrelas ★) — servidor gratuito na Cloudflare ===== */
let STARS={};try{STARS=JSON.parse(localStorage.getItem("rg_stars")||"{}")}catch(e){}
Object.keys(STARS).forEach(k=>{if(Date.now()-(STARS[k].t||0)>36*3600e3)delete STARS[k]});
let NOTIF_OPEN=false,PUSH_MSG="",PUSH_SUB=null;
const saveStars=()=>{try{localStorage.setItem("rg_stars",JSON.stringify(STARS))}catch(e){}};
const PURL=()=>String(window.PUSH_URL||"").replace(/\/+$/,"");
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const isStandalone=()=>navigator.standalone===true||(window.matchMedia&&matchMedia("(display-mode: standalone)").matches);
const pushOk=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
const u8=k=>{k=k.replace(/-/g,"+").replace(/_/g,"/");while(k.length%4)k+="=";const r=atob(k);return Uint8Array.from(r,c=>c.charCodeAt(0))};
function starBtn(id,slug,casa,fora,big){
  const on=!!STARS[id];
  return `<button class="star${on?" on":""}${big?" big":""}" data-star="${esc(id)}" data-slug="${esc(slug)}" data-casa="${esc(casa)}" data-fora="${esc(fora)}" aria-pressed="${on}" aria-label="Avisos de golos deste jogo">${on?"★":"☆"}${big?(on?" A receber avisos deste jogo":" Avisar-me dos golos"):""}</button>`;
}
async function syncStars(){
  if(!PUSH_SUB||!PURL()) return;
  try{await fetchWithTimeout(PURL()+"/sub",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({sub:PUSH_SUB.toJSON(),ids:Object.entries(STARS).map(([id,s])=>({id,slug:s.slug}))})}, 10000)}catch(e){}
}
async function enablePush(){
  if(!PURL()){PUSH_MSG="O servidor de avisos ainda não está ligado (falta o passo da Cloudflare).";return false}
  if(!pushOk()||(isIOS&&!isStandalone())){PUSH_MSG=isIOS?"No iPhone os avisos só funcionam com o site no ecrã principal: Safari → botão Partilhar → «Adicionar ao ecrã principal», e abre o site pelo ícone novo.":"Este browser não suporta avisos.";return false}
  try{
    const reg=await navigator.serviceWorker.ready;
    let sub=await reg.pushManager.getSubscription();
    if(!sub){
      if(Notification.permission==="denied"){PUSH_MSG="Os avisos estão bloqueados. Ativa-os em Definições do telemóvel → Notificações → Radar do Golo.";return false}
      const perm=await Notification.requestPermission();
      if(perm!=="granted"){PUSH_MSG="Sem a tua permissão não consigo avisar. Tenta outra vez e toca em «Permitir».";return false}
      const k=(await (await fetchWithTimeout(PURL()+"/key", {}, 10000)).json()).key;
      sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(k)});
    }
    PUSH_SUB=sub;PUSH_MSG="";await syncStars();return true;
  }catch(e){PUSH_MSG="Não consegui ativar os avisos: "+(e.message||e);return false}
}
async function initPush(){
  try{
    if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
    if(!PURL()||!pushOk()||Notification.permission!=="granted") return;
    const reg=await navigator.serviceWorker.ready;PUSH_SUB=await reg.pushManager.getSubscription();
    if(PUSH_SUB){await syncStars();rerenderNotif()}
  }catch(e){}
}
function rerenderNotif(){
  const el=document.getElementById("aovivo");if(el) el.innerHTML=renderAoVivo(DATA.L);
  const fs=document.getElementById("fstar");if(fs&&fs.dataset.id){const d=fs.dataset;fs.innerHTML=starBtn(d.id,d.slug,d.casa,d.fora,true)}
}
function renderNotif(){
  const todayKey = dayKey(new Date());
  const games=Object.values(ESPN_CACHE).flat().filter(g => {
    const gameDay = dayKey(new Date(g.inicio_utc));
    return gameDay === todayKey && g.estado !== "post";
  }).sort((a,b)=>String(a.inicio_utc).localeCompare(String(b.inicio_utc)));
  const n=Object.keys(STARS).length;
  let x=`<h2>🔔 Avisos de golos</h2><div class="card"><div>${n?`A seguir <b>${n}</b> ${n===1?"jogo":"jogos"} com ★. ${PUSH_SUB?"Os avisos chegam a este telemóvel: golos, intervalo e fim de jogo.":"Falta ativar os avisos neste telemóvel."}`:"Toca na ☆ ao lado de um jogo para receberes avisos de golos, intervalo e fim de jogo."}</div>`;
  if(PUSH_MSG) x+=`<div class="muted" style="margin-top:8px;color:var(--bad)">${esc(PUSH_MSG)}</div>`;
  x+=!PUSH_SUB?`<button class="nbtn p" id="pushOn">Ativar avisos</button>`:`<button class="nbtn" id="pushTest">Enviar aviso de teste</button><button class="nbtn" id="pushOff">Desligar</button>`;
  return x+`</div>`;
}
document.addEventListener("toggle",e=>{if(e.target&&e.target.id==="notifList")NOTIF_OPEN=e.target.open},true);
document.addEventListener("click",async e=>{
  const t=e.target.closest&&e.target.closest("[data-star],#pushOn,#pushTest,#pushOff");if(!t) return;
  if(t.dataset.star){
    const id=t.dataset.star;
    if(STARS[id]) delete STARS[id]; else STARS[id]={slug:t.dataset.slug,casa:t.dataset.casa,fora:t.dataset.fora,t:Date.now()};
    saveStars();rerenderNotif();
    if(STARS[id]&&!PUSH_SUB){await enablePush();rerenderNotif()}else{await syncStars()}
  }else if(t.id==="pushOn"){await enablePush();rerenderNotif()}
  else if(t.id==="pushTest"){
    try{const r=await fetchWithTimeout(PURL()+"/test",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({sub:PUSH_SUB.toJSON()})}, 10000);const j=await r.json();PUSH_MSG=j.ok?"":"O teste falhou ("+(j.erro||j.r||r.status)+"). Tenta «Desligar» e ativar outra vez."}catch(err){PUSH_MSG="Não consegui falar com o servidor."}
    if(!PUSH_MSG){t.textContent="Enviado! Chega em segundos";return}
    rerenderNotif();
  }else if(t.id==="pushOff"){
    try{await fetchWithTimeout(PURL()+"/unsub",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({sub:PUSH_SUB.toJSON()})}, 10000);await PUSH_SUB.unsubscribe()}catch(err){}
    PUSH_SUB=null;PUSH_MSG="";rerenderNotif();
  }
});
function renderAoVivo(L){
  const pl=renderPlacar(DATA.PL),nt=renderNotif();
  // (Os jogos europeus de hoje aparecem na aba "Hoje"; aqui só o que está a decorrer.)
  return nt + pl;
}
function renderAoVivoMain(L){
  if(!L) return `<div class="lead"><div class="k">Edição especial</div><div class="big"><span class="n" style="font-size:clamp(64px,19vw,120px)">Ao vivo</span></div><div class="cap">Todos os dias o grupo vota no jogo a seguir ao vivo. Quando começar, aparece aqui o resultado e as probabilidades a mudar.</div><div class="cap">Ainda não houve nenhum jogo ao vivo.</div></div>`;
  const nome={NS:"Vai começar",["1H"]:"1.ª parte",HT:"Intervalo",["2H"]:"2.ª parte",ET:"Prolongamento",P:"Penáltis",FT:"Terminado",AET:"Terminado",PEN:"Terminado"}[L.estado]||L.estado;
  const age=Math.round((Date.now()-new Date(L.atualizado))/60000);
  const live=!L.terminado&&age<20;
  const [h,d,a]=L.agora,[h0,d0,a0]=L.pre;
  const hist=L.hist||[];
  let x=`<div class="lead"><div class="k">${live?`<span style="color:var(--bad)">● Ao vivo</span> · ${L.estado==="NS"?"vai começar":esc(nome)+(L.minuto?" · "+L.minuto+"'":"")}`:L.terminado?"Último jogo seguido · terminado":"Último jogo seguido ao vivo"}</div>
   <div class="big"><span class="n" style="font-size:clamp(90px,28vw,170px)">${L.golos_casa}–${L.golos_fora}</span></div>
   <div class="cap serif" style="font-family:var(--serif);font-weight:800;font-size:26px;color:var(--ink)">${esc(short(L.casa))} <i style="color:var(--accent)">contra</i> ${esc(short(L.fora))}</div></div>
   <div class="kpis"><div class="kpi"><div class="v" style="color:var(--home)">${pct(h)}</div><div class="l">${esc(short(L.casa))} <span class="muted">(antes ${pct(h0)})</span></div></div>
   <div class="kpi"><div class="v" style="color:var(--draw)">${pct(d)}</div><div class="l">Empate <span class="muted">(antes ${pct(d0)})</span></div></div>
   <div class="kpi"><div class="v" style="color:var(--away)">${pct(a)}</div><div class="l">${esc(short(L.fora))} <span class="muted">(antes ${pct(a0)})</span></div></div></div>`;
  if(hist.length>=2) x+=`<h2>Probabilidades ao longo do jogo</h2><div class="card">${lineChart([{name:short(L.casa),color:"var(--home)",pts:hist.map(p=>p[1])},{name:"Empate",color:"var(--draw)",pts:hist.map(p=>p[2])},{name:short(L.fora),color:"var(--away)",pts:hist.map(p=>p[3])}],{yMin:0,yMax:1,labels:hist.map(p=>p[0]+"'")})}</div>`;
  if((L.eventos||[]).length) x+=`<h2>Golos</h2><div class="card">`+L.eventos.map(e=>`<div class="res"><div class="m">${esc(e)}</div></div>`).join("")+`</div>`;
  x+=`<div class="muted" style="margin-top:8px">Atualizado há ${age<1?"menos de 1":age} min. O site pode ter até ~5 min de atraso; o Telegram é mais rápido. Esta página atualiza sozinha.</div>`;
  return x;
}

/* ===== Ficha do jogo (ESPN summary): golos/cartões, estatísticas e onzes ===== */
const STAT_PT=[["possessionPct","Posse de bola (%)"],["totalShots","Remates"],["shotsOnTarget","Remates à baliza"],["wonCorners","Cantos"],["foulsCommitted","Faltas"],["yellowCards","Cartões amarelos"],["redCards","Cartões vermelhos"],["offsides","Foras de jogo"],["saves","Defesas"],["accuratePasses","Passes certos"],["passPct","Precisão de passe"]];
const EV_ICON=t=>{t=(t||"").toLowerCase();return /own goal/.test(t)?"⚽":/red card|second yellow/.test(t)?"🟥":/yellow card/.test(t)?"🟨":/substitution/.test(t)?"🔁":/penalty/.test(t)&&/miss|saved|missed/.test(t)?"❌":/goal|scored/.test(t)?"⚽":/penalty/.test(t)?"🎯":/var/.test(t)?"📺":"•"};
let FICHA_T=null,FICHA_CUR={};
function closeFicha(){const f=document.getElementById("ficha");if(f)f.remove();clearInterval(FICHA_T);FICHA_T=null;document.body.style.overflow=""}
async function openFicha(slug,id){
  closeFicha();FICHA_CUR={slug,id};
  const f=document.createElement("div");f.id="ficha";
  f.innerHTML=`<div class="fx"><button class="btn" id="fclose">← Voltar</button><div id="fbody"><p class="muted">A carregar estatísticas…</p></div></div>`;
  document.body.appendChild(f);document.body.style.overflow="hidden";
  document.getElementById("fclose").onclick=closeFicha;
  const load=async()=>{
    try{
      const r=await fetchWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/summary?event=${id}`, {}, 10000);
      if(!r.ok) throw new Error(r.status);
      const j=await r.json(),b=document.getElementById("fbody");if(b) b.innerHTML=await fichaHtml(j);
      const live=((j.header||{}).competitions||[{}])[0].status?.type?.state==="in";
      if(!live&&FICHA_T){clearInterval(FICHA_T);FICHA_T=null}
    }catch(e){const b=document.getElementById("fbody");if(b) b.innerHTML=`<p class="muted">Não foi possível obter as estatísticas agora (${esc(e.message||e)}). Tenta daqui a pouco.</p>`}
  };
  await load();FICHA_T=setInterval(load,15000);
}

function lineRows(r){
  // devolve [[jogadores GR],[defesas],[médios],[avançados]] a partir da formação (ex. 4-3-3) e do formationPlace
  const st=((r&&r.roster)||[]).filter(p=>p.starter);
  if(st.length<7) return null;
  const ord=[...st].sort((a,b)=>(+a.formationPlace||99)-(+b.formationPlace||99));
  const nums=String(r.formation||"").split("-").map(Number).filter(n=>n>0);
  const tot=nums.reduce((x,y)=>x+y,0);
  let rows;
  if(nums.length&&tot===ord.length-1){rows=[[ord[0]]];let i=1;nums.forEach(n=>{rows.push(ord.slice(i,i+n));i+=n})}
  else{ // sem formação fiável: agrupa por posição
    const g=x=>((x.position||{}).abbreviation||"").toUpperCase()[0];
    rows=[ord.filter(p=>g(p)==="G"),ord.filter(p=>g(p)==="D"),ord.filter(p=>g(p)==="M"),ord.filter(p=>!"GDM".includes(g(p)))].filter(x=>x.length);
    if(rows.reduce((n,x)=>n+x.length,0)!==ord.length) rows=[ord.slice(0,1),ord.slice(1,5),ord.slice(5,8),ord.slice(8)];
  }
  return rows;
}
async function pitchHtml(rh,ra,hn,an){
  const H=lineRows(rh),A=lineRows(ra);
  if(!H&&!A) return "";

  // Carrega cache de jogadores uma vez
  const jogadores = await loadJogadores();
  const jogadoresMap = new Map();
  jogadores.forEach(j => {
    if (j.tem_foto) {
      const key = `${normalizaNome(j.nome)}|${normalizaEquipa(j.equipa)}`;
      jogadoresMap.set(key, j.id_bzzoiro);
    }
  });

  function getPlayerPhotoId(p, teamName) {
    const nome = (p.athlete||{}).shortName || (p.athlete||{}).displayName || "";
    const key = `${normalizaNome(nome)}|${normalizaEquipa(teamName)}`;
    return jogadoresMap.get(key) || null;
  }

  const dot=async(p,x,y,cls,teamName)=>{
    const n=((p.athlete||{}).shortName||(p.athlete||{}).displayName||"").split(" ").slice(-1)[0];
    const jersey = esc(p.jersey||"");
    const photoId = await getPlayerPhotoId(p, teamName);
    const photoHtml = photoId
      ? `<img src="https://sports.bzzoiro.com/img/player/${photoId}/" alt="${esc(n)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">`
      : "";
    const fallbackHtml = photoId
      ? `<span style="display:none;width:100%;height:100%;border-radius:50%;background:var(--line);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:var(--muted)">${jersey}</span>`
      : `<span style="width:100%;height:100%;border-radius:50%;background:var(--line);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:var(--muted)">${jersey}</span>`;
    return `<div class="pp ${cls}" style="left:${x}%;top:${y}%;width:28px;height:28px;position:relative">${photoHtml}${fallbackHtml}<span style="position:absolute;bottom:-14px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:9px;color:var(--muted);font-weight:600">${esc(n)}</span></div>`;
  };

  const put=async(rows,home,teamName)=>{
    if(!rows) return "";
    let out="";const k=rows.length;
    for(let ri=0; ri<rows.length; ri++) {
      const row = rows[ri];
      const f=k>1?ri/(k-1):0,y=home?5+f*35:95-f*35;
      for(let i=0; i<row.length; i++) {
        out+=await dot(row[i],(i+.5)/row.length*100,y,home?"h":"a",teamName);
      }
    }
    return out;
  };

  const homeHtml = await put(H,true,hn);
  const awayHtml = await put(A,false,an);

  return `<div class="pitch"><div class="pl c"></div><div class="pl m"></div><div class="pl b1"></div><div class="pl b2"></div><div class="pl g1"></div><div class="pl g2"></div>
    <div class="tn t1">${esc(hn)}${rh&&rh.formation?` · ${esc(rh.formation)}`:""}</div><div class="tn t2">${esc(an)}${ra&&ra.formation?` · ${esc(ra.formation)}`:""}</div>${homeHtml}${awayHtml}</div>`;
}
function suplentes(rh,ra,hn,an){
  const col=(r,n)=>{const ps=((r&&r.roster)||[]).filter(p=>!p.starter).map(p=>`${p.jersey?`<span class="muted">${esc(p.jersey)}</span> `:""}${esc((p.athlete||{}).shortName||(p.athlete||{}).displayName||"")}`);
    return ps.length?`<div style="flex:1"><b>${esc(n)}</b><div class="muted" style="margin-top:4px;line-height:1.55;font-size:13px">${ps.join("<br>")}</div></div>`:""};
  const a=col(rh,hn),b=col(ra,an);
  return a||b?`<details class="card" style="margin-top:10px"><summary><b>Suplentes</b></summary><div style="display:flex;gap:18px;margin-top:8px">${a}${b}</div></details>`:"";
}
async function fichaHtml(j){
  const comp=((j.header||{}).competitions||[{}])[0]||{},C=comp.competitors||[];
  const H=C.find(x=>x.homeAway==="home")||{},A=C.find(x=>x.homeAway==="away")||{};
  const hn=short((H.team||{}).displayName||"Casa"),an=short((A.team||{}).displayName||"Fora");
  const st=(comp.status||{}),ty=st.type||{};
  const estado=ty.state==="in"?(ty.name==="STATUS_HALFTIME"?"Intervalo":esc(st.displayClock||ty.shortDetail||"Em jogo")):(ty.state==="post"?"Terminado":esc(ty.shortDetail||ty.detail||""));
  let h=`<div class="lead"><div class="k">${ty.state==="in"?`<span style="color:var(--bad)">● ${estado}</span>`:estado}</div><div class="big"><span class="n" style="font-size:clamp(80px,26vw,150px)">${esc(H.score??0)}–${esc(A.score??0)}</span></div><div class="cap serif" style="font-family:var(--serif);font-weight:800;font-size:26px;color:var(--ink)">${esc(hn)} <i style="color:var(--accent)">contra</i> ${esc(an)}</div>${ty.state==="post"||!FICHA_CUR.id?"":`<div id="fstar" style="margin-top:14px" data-id="${esc(FICHA_CUR.id)}" data-slug="${esc(FICHA_CUR.slug)}" data-casa="${esc(hn)}" data-fora="${esc(an)}">${starBtn(FICHA_CUR.id,FICHA_CUR.slug,hn,an,true)}</div>`}</div>`;
  let got=0;
  // eventos
  const ev=(j.keyEvents||[]).filter(e=>e&&(e.type||{}).text&&!/kickoff|start|end|half/i.test((e.type||{}).text)||(e&&/goal|card|substitution/i.test((e.type||{}).text||"")));
  if(ev.length){got++;h+=`<h2>Lances</h2><div class="card">`+ev.map(e=>{
    const tid=(e.team||{}).id,side=(H.team||{}).id&&String(tid)===String(H.team.id)?"casa":"fora";
    return `<div class="res"><div class="m"><b>${esc(((e.clock||{}).displayValue)||"")}</b> ${EV_ICON((e.type||{}).text)} ${esc(((e.shortText||e.text||"").replace(/\s*(Goal|Yellow Card|Red Card|Substitution|Penalty)\b.*$/i,"").trim())||(e.type||{}).text||"")}<div class="muted">${esc(((e.team||{}).displayName)?short(e.team.displayName):(side==="casa"?hn:an))}</div></div></div>`}).join("")+`</div>`}
  // estatísticas
  const T=((j.boxscore||{}).teams||[]);
  const tid=x=>String(((x||{}).team||{}).id);
  const TH=T.find(t=>tid(t)===String((H.team||{}).id))||T.find(t=>t.homeAway==="home"),TA=T.find(t=>tid(t)===String((A.team||{}).id))||T.find(t=>t.homeAway==="away");
  if(TH&&TA){
    const mp=t=>Object.fromEntries((t.statistics||[]).map(s=>[s.name,s]));
    const a=mp(TH),b=mp(TA);
    let rows=STAT_PT.filter(([k])=>a[k]&&b[k]).map(([k,l])=>[l,a[k].displayValue,b[k].displayValue]);
    if(!rows.length) rows=(TH.statistics||[]).slice(0,10).map(s=>[s.label||s.name,s.displayValue,(mp(TA)[s.name]||{}).displayValue??"–"]);
    if(rows.length){got++;h+=`<h2>Estatísticas</h2><div class="card">`+rows.map(([l,x,y])=>{
      const nx=parseFloat(x),ny=parseFloat(y),tot=(nx||0)+(ny||0),pc=tot>0&&!isNaN(nx)&&!isNaN(ny)?Math.round(nx/tot*100):50;
      return `<div style="padding:9px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between;font-weight:800"><span>${esc(x)}</span><span class="muted" style="font-weight:600">${esc(l)}</span><span>${esc(y)}</span></div><div style="display:flex;height:6px;margin-top:6px;background:#d8d3c7"><div style="width:${pc}%;background:var(--ink)"></div><div style="flex:1;background:var(--accent)"></div></div></div>`}).join("")+`</div>`}
  }
  // onzes: campo desenhado com a formação
  const R=(j.rosters||[]);
  const rh=R.find(r=>r.homeAway==="home"),ra=R.find(r=>r.homeAway==="away");
  const px=await pitchHtml(rh,ra,hn,an);
  if(px){got++;h+=`<h2>Onzes iniciais</h2>${px}`+suplentes(rh,ra,hn,an)}
  if(!got) h+=`<div class="card"><p class="muted">A ESPN ainda não tem estatísticas para este jogo. Volta daqui a uns minutos.</p><details><summary class="muted">dados técnicos</summary><p class="muted" style="word-break:break-all">${esc(Object.keys(j).join(", "))}</p></details></div>`;
  h+=`<div class="muted" style="margin:10px 0 24px">Fonte: ESPN (não oficial). Atualiza de 15 em 15 segundos enquanto o jogo decorre.</div>`;
  return h;
}
document.addEventListener("click",e=>{const r=e.target.closest&&!e.target.closest("button")&&e.target.closest("[data-ev]");if(r) openFicha(r.dataset.slug,r.dataset.ev)});
async function refreshPlacar(){
  DATA.PL=await loadPlacar();
  const el=document.getElementById("aovivo");if(el) el.innerHTML=renderAoVivo(DATA.L);
}
async function refreshLive(){
  DATA.L=await loadLive();DATA.PL=await loadPlacar();
  const el=document.getElementById("aovivo");if(el) el.innerHTML=renderAoVivo(DATA.L);
  // a aba Hoje acompanha os jogos em direto (só se houver algum a decorrer ou acabado de terminar)
  if(DATA.PL&&(DATA.PL.jogos||[]).some(j=>j.estado==="in"||j.estado==="post")){const h=document.getElementById("hoje");if(h&&h.offsetParent!==null) h.innerHTML=renderHoje(DATA.P)}
  drawTicker();
}
function renderEpoca(S){
  if(!S.length) return empty("A corrida da época é publicada às segundas-feiras.");

  // Obter TODAS as ligas do site (simulação + fixtures + outras ligas + competições europeias)
  // DATA.G = fixtures.csv (array), DATA.F = jogos_competicoes.json (object)
  const leaguesFromSim = [...new Set(S.map(r=>r.liga))];
  const leaguesFromFixtures = [...new Set((DATA.G||[]).map(r=>r.liga))];
  const leaguesFromExtra = [...new Set((DATA.X||[]).map(r=>r.liga))];
  const euroLeagues = ["Liga dos Campeões", "Liga Europa", "Liga Conferência"];

  const allLeagues = [...new Set([...leaguesFromSim, ...leaguesFromFixtures, ...leaguesFromExtra, ...euroLeagues].map(ligaCanon).filter(Boolean))].sort(ligaCmp);   // por relevância, sem nomes repetidos

  const st=renderEpoca.st||(renderEpoca.st={liga:allLeagues.find(l=>S.some(r=>ligaCanon(r.liga)===l))||allLeagues[0],met:"p_titulo"});   // abre na liga mais relevante que tenha simulação
  if(!allLeagues.includes(st.liga)) st.liga=allLeagues[0];

  // Para a liga selecionada, obter equipas de TODAS as fontes
  const teamsFromSim = S.filter(r=>ligaCanon(r.liga)===st.liga).map(r=>r.equipa);
  const teamsFromFixtures = (DATA.G||[]).filter(r=>ligaCanon(r.liga)===st.liga).flatMap(r=>[r.casa, r.fora]);
  const teamsFromExtra = (DATA.X||[]).filter(r=>ligaCanon(r.liga)===st.liga).flatMap(r=>[r.casa, r.fora]);
  const teamsFromEuro = (DATA.J && DATA.J.competicoes)
    ? Object.values(DATA.J.competicoes).filter(c=>ligaCanon(c.competicao)===st.liga).flatMap(c=>(c.jogos||[]).flatMap(j=>[j.casa, j.fora]))
    : [];

  const allTeams = [...new Set([...teamsFromSim, ...teamsFromFixtures, ...teamsFromExtra, ...teamsFromEuro])].sort((a,b)=>short(a).localeCompare(short(b),"pt"));

  // Dados de simulação para a liga
  const rows=S.filter(r=>ligaCanon(r.liga)===st.liga),dates=[...new Set(rows.map(r=>r.data))].sort();
  const by={};rows.forEach(r=>{(by[r.equipa]??={})[r.data]=num(r[st.met])});
  const last=dates[dates.length-1],prev=dates[dates.length-2];

  // Ordenar todas as equipas pela probabilidade (se tiver dados) ou alfabeticamente
  const teams=allTeams.sort((a,b)=>(by[b]?.[last]??0)-(by[a]?.[last]??0) || short(a).localeCompare(short(b),"pt"));
  const topN=st.met==="p_descida"?6:6;
  const ser=teams.slice(0,topN).map((t,i)=>({name:short(t),color:PAL[i%PAL.length],pts:dates.map(d=>by[t]?.[d]??null)}));
  const mx=Math.max(.1,...ser.flatMap(s=>s.pts.filter(v=>v!=null)));
  const name={p_titulo:"campeão",p_champions:"Champions",p_descida:"descida"}[st.met];

  let h=`<select id="selL" aria-label="Liga">${allLeagues.map(l=>`<option ${l===st.liga?"selected":""}>${esc(l)}</option>`).join("")}</select>
   ${rows.length?`<select id="selM" aria-label="Métrica"><option value="p_titulo" ${st.met==="p_titulo"?"selected":""}>Ser campeão</option><option value="p_champions" ${st.met==="p_champions"?"selected":""}>Champions</option><option value="p_descida" ${st.met==="p_descida"?"selected":""}>Descer</option></select>`:""}`;

  if(teams.length&&by[teams[0]]?.[last]!=null){
    const v0=by[teams[0]][last]*100;
    h+=`<div class="lead"><div class="k">Favorito a ${name} · ${esc(st.liga)}</div><div class="big"><span class="n">${v0<10?v0.toFixed(1):Math.round(v0)}</span><span class="p">%</span></div><div class="cap serif" style="font-family:var(--serif);font-weight:800;font-size:28px;color:var(--ink)">${esc(short(teams[0]))}</div></div>`}

  if(rows.length) h+=`<div class="card"><b>Probabilidade de ${name}</b><div class="muted">Simulação semanal da época. Atualizado em ${new Date(last+"T12:00:00").toLocaleDateString("pt-PT",{day:"numeric",month:"long"})}.</div>${lineChart(ser,{yMin:0,yMax:[.04,.08,.2,.4,.8,1].find(v=>v>=mx)||1,labels:dates.map(d=>new Date(d+"T12:00:00").toLocaleDateString("pt-PT",{day:"numeric",month:"short"}))})}</div>`;

  // Tabela de probabilidades (só se esta liga tiver simulação)
  if(rows.length) h+=`<div class="card"><table><tr><th>Equipa</th><th>${name}</th><th>Δ semana</th><th>Pts esp.</th></tr>`+teams.map(t=>{
    const v=by[t]?.[last],p=prev?by[t]?.[prev]:null,d=(v!=null&&p!=null)?(v-p)*100:null;
    const pts=num(rows.find(r=>r.equipa===t&&r.data===last)?.pts_esperados);
    const probDisplay = v!=null ? (v*100).toFixed(v<.1?1:0)+"%" : "—";
    const deltaDisplay = d==null ? "—" : (d>0.4?"▲ ":"")+(d<-0.4?"▼ ":"")+Math.abs(d).toFixed(1);
    return `<tr><td>${esc(short(t))}</td><td>${probDisplay}</td><td class="${d>0.4?"ok":(d<-0.4?"no":"")}">${deltaDisplay}</td><td>${pts??"—"}</td></tr>`}).join("")+`</table></div>`;
  h+=epocaExtra(st.liga);
  return h;
}

// ===== Lista única de jogos (todas as fontes, sem repetidos, nomes de liga únicos, com placares) =====
const temPlacar=x=>x.golos_casa!==undefined&&x.golos_casa!==null&&x.golos_casa!==""&&x.golos_fora!==undefined&&x.golos_fora!==null&&x.golos_fora!==""&&!["agendado","pendente","adiado","cancelado"].includes(x.estado||"");
const nrC=new Map(),nr=t=>{let v=nrC.get(t);if(v===undefined){v=nrm(t);nrC.set(t,v)}return v};
const GENERICAS=new Set(["manchester","atletico","athletic","borussia","sporting","olympique","dynamo","rangers","racing","deportivo","internazionale","wanderers","hotspur"]);
const mesmo=(a,b)=>{if(ehB(a)!==ehB(b))return false;if(ehSportingLx(a)&&ehSportingLx(b))return true;const x=nr(a),y=nr(b);
  if(!x||!y) return false;
  if(x.length<=2||y.length<=2) return x.split(" ")[0]===y.split(" ")[0];   // "AZ" / "AZ Alkmaar"
  if(x===y||x.includes(y)||y.includes(x)) return true;
  // "Bayern Munich" / "FC Bayern München": partilham uma palavra distintiva
  const ty=new Set(y.split(" "));return x.split(" ").some(t=>t.length>=6&&!GENERICAS.has(t)&&ty.has(t))};
let _JB=null,_JBkey=null;
function getJogosBase(){
  if(_JB&&_JBkey===DATA) return _JB;
  const canon=ligaCanon;
  const jogosBase=[],porDia=new Map();
  const addJogo=j=>{
    const liga=canon(j.liga); const d=new Date(j.inicio_utc);
    if(!liga||!j.casa||!j.fora||isNaN(d.getTime())) return;
    const dk=dayKey(d),lista=porDia.get(dk)||[];
    const dup=lista.find(x=>x.liga===liga&&mesmo(x.casa,j.casa)&&mesmo(x.fora,j.fora));
    if(dup){
      if(!dup.jornada&&j.jornada) dup.jornada=j.jornada;
      if(!temPlacar(dup)&&temPlacar(j)){dup.golos_casa=j.golos_casa;dup.golos_fora=j.golos_fora;dup.estado=j.estado}   // o placar pode vir de outra fonte
      return;
    }
    const o={...j,liga,casaK:j.casaK||j.casa,foraK:j.foraK||j.fora}; lista.push(o); porDia.set(dk,lista); jogosBase.push(o);
  };
  (DATA.P||[]).forEach(r=>addJogo({...r,source:'analyzed',jornada:r.jornada||"",casaK:r.fd_casa||r.casa,foraK:r.fd_fora||r.fora}));
  if(DATA.J&&DATA.J.competicoes) Object.values(DATA.J.competicoes).forEach(c=>(c.jogos||[]).forEach(j=>addJogo({...j,source:'europa',liga:c.competicao,jornada:j.ronda||""})));
  (Array.isArray(DATA.G)?DATA.G:[]).forEach(r=>addJogo({...r,source:'fixture',inicio_utc:r.data_utc,jornada:r.jornada||""}));
  (DATA.X||[]).forEach(r=>addJogo({...r,source:'extra',inicio_utc:r.data,jornada:r.jornada||""}));
  _JB=jogosBase;_JBkey=DATA;return jogosBase;
}
window.__JBRESET=function(){_JB=null;_JBkey=null};

// ===== Época: classificação, últimos resultados e próximos jogos de qualquer liga =====
const SEM_TABELA=["Taça da Alemanha","Taça de Portugal","Taça da Liga","Taça de Inglaterra","Taça da Liga Inglesa","Taça de Espanha","Taça de Itália","Taça de França"];   // eliminatórias: não há tabela
// calcula a classificação de uma liga a partir dos resultados (ou diz porque não dá)
const _tabCache=new Map(); let _tabKey=null;
function calcTabela(liga){
  if(_tabKey!==_JB){_tabCache.clear();_tabKey=_JB}
  if(_tabCache.has(liga)) return _tabCache.get(liga);
  const r=_calcTabela(liga); _tabCache.set(liga,r); return r;
}
function _calcTabela(liga){
  const agora=Date.now(), todos=getJogosBase().filter(j=>j.liga===liga);
  if(!todos.length||SEM_TABELA.includes(liga)) return null;
  const euro=["Liga dos Campeões","Liga Europa","Liga Conferência"].includes(liga);
  const dAgora=new Date(), anoEpoca=dAgora.getMonth()>=6?dAgora.getFullYear():dAgora.getFullYear()-1;
  const faseDe=new Date(Date.UTC(anoEpoca,8,1)).toISOString();   // a fase de liga europeia começa em setembro (as pré-eliminatórias de verão não contam)
  const fase=j=>!euro||(/^\d+$/.test(String(j.jornada))&&+j.jornada<=8&&j.inicio_utc>=faseDe);   // só a fase de liga conta para a tabela
  const jogos=todos.filter(fase), feitos=jogos.filter(temPlacar);
  const passados=jogos.filter(j=>new Date(j.inicio_utc)<agora-3*864e5);   // jogos com mais de 3 dias já têm de ter placar (os mais recentes podem ainda não ter chegado)
  const inicio=jogos.length?Math.min(...jogos.map(j=>+new Date(j.inicio_utc))):Infinity;
  const cobreInicio=inicio<Date.UTC(anoEpoca,9,1);   // tem de ter os jogos desde o começo da época (agosto/setembro)
  const completo=cobreInicio&&passados.length>0&&feitos.length>=0.95*passados.length;
  const res={euro,jogos,feitos,passados,cobreInicio,completo,L:null,ate:null};
  if(!completo) return res;
  // junta nomes do mesmo clube (mesmo nome ou um contido no outro; "Sheffield United" ≠ "Sheffield Wednesday")
  const nomes=[...new Set(jogos.flatMap(j=>[j.casaK,j.foraK]))].sort((a,b)=>b.length-a.length);
  const rep=new Map();
  const ALIAS_T=(a,b)=>{const x=nr(a),y=nr(b),P=[["psv","psv eindhoven"],["az","az alkmaar"],["nec","nec nijmegen"],["nec","nijmegen"],["nec nijmegen","nijmegen"]];return P.some(q=>(x===q[0]&&y===q[1])||(x===q[1]&&y===q[0]))};
  const STOPW=new Set("fc cf ac as ss ssc afc sc rc rcd cd ud sd club calcio de la le the fk sk bv vfl vfb sv tsg fsv us og fcsb ca ao sl vv".split(" "));
  const nucleo=n=>nr(n).split(/[\s.\-]+/).filter(w=>w&&!STOPW.has(w)&&!/^\d+$/.test(w)).join(" ");
  nomes.forEach(n=>{const k=nucleo(n)||nr(n);const c=nomes.find(m=>rep.get(m)===m&&(nr(m)===nr(n)||(nucleo(m)||nr(m))===k||ALIAS_T(m,n)));rep.set(n,c||n)});
  const T={}, t=n=>T[rep.get(n)]??=({nome:rep.get(n),j:0,v:0,e:0,d:0,gm:0,gs:0,p:0});
  feitos.forEach(g=>{const a=t(g.casaK),b=t(g.foraK),x=+g.golos_casa,y=+g.golos_fora;
    a.j++;b.j++;a.gm+=x;a.gs+=y;b.gm+=y;b.gs+=x;
    if(x>y){a.v++;a.p+=3;b.d++}else if(x<y){b.v++;b.p+=3;a.d++}else{a.e++;b.e++;a.p++;b.p++}});
  res.L=Object.values(T).sort((a,b)=>b.p-a.p||(b.gm-b.gs)-(a.gm-a.gs)||b.gm-a.gm||short(a.nome).localeCompare(short(b.nome),"pt"));
  res.ate=new Date(Math.max(...feitos.map(g=>+new Date(g.inicio_utc))));
  return res;
}
function epocaExtra(liga){
  const agora=Date.now(), todos=getJogosBase().filter(j=>j.liga===liga);
  if(!todos.length) return "";
  const asc=(a,b)=>new Date(a.inicio_utc)-new Date(b.inicio_utc);
  let h="";
  const tb=calcTabela(liga);
  if(tb&&tb.L){
    h+=`<h2>Classificação</h2><div class="card"><table><tr><th>#</th><th style="text-align:left">Equipa</th><th>J</th><th>V</th><th>E</th><th>D</th><th>DG</th><th>Pts</th></tr>`+
      tb.L.map((e,i)=>`<tr><td>${i+1}</td><td style="text-align:left"><span class="team-block"><span class="team-icon">${clubIconImg(e.nome,20)}</span><span class="team-label">${esc(short(e.nome))}</span></span></td><td>${e.j}</td><td>${e.v}</td><td>${e.e}</td><td>${e.d}</td><td>${e.gm-e.gs>0?"+":""}${e.gm-e.gs}</td><td><b>${e.p}</b></td></tr>`).join("")+
      `</table><div class="muted" style="margin-top:6px;font-size:12px">Calculada a partir dos resultados${tb.euro?" da fase de liga":""} · até ${tb.ate.toLocaleDateString("pt-PT",{day:"numeric",month:"long",timeZone:TZ})}.</div></div>`;
  } else if(tb&&(tb.passados.length||tb.feitos.length)){
    h+=`<h2>Classificação</h2><div class="card"><div class="muted">Aparece assim que todos os resultados da época desta liga estiverem carregados.${tb.cobreInicio?` (${tb.feitos.length} de ${tb.passados.length} jogos já com placar)`:""}</div></div>`;
  }
  const fim=todos.filter(temPlacar).sort((a,b)=>asc(b,a)).slice(0,10);
  const prox=todos.filter(j=>!temPlacar(j)&&new Date(j.inicio_utc)>=agora-3*3600e3).sort(asc).slice(0,10);
  if(fim.length) h+=`<h2>Últimos resultados</h2>`+fim.map(renderJogoLigas).join("");
  if(prox.length) h+=`<h2>Próximos jogos</h2>`+prox.map(renderJogoLigas).join("");
  return h;
}

// ===== Resumo da época de uma equipa (posição, pontos, forma e últimos 5 jogos de todas as competições) =====
function teamResumo(team){
  const meus=getJogosBase().filter(j=>sameTeam(j.casa,team)||sameTeam(j.fora,team));
  const feitos=meus.filter(temPlacar).sort((a,b)=>new Date(b.inicio_utc)-new Date(a.inicio_utc));
  if(!feitos.length) return "";
  const res=g=>{const casa=sameTeam(g.casa,team),a=+g.golos_casa,b=+g.golos_fora,m=casa?a:b,s=casa?b:a;return {r:m>s?"V":m<s?"D":"E",m,s,casa}};
  const cor={V:"#1f9d55",E:"#8a8f98",D:"#d64545"};
  const ult=feitos.slice(0,5);
  let h=`<h2>A época da equipa</h2><div class="card">`;
  // posição na liga principal (a primeira, por relevância, que tenha classificação completa)
  const ligas=[...new Set(meus.map(j=>j.liga))].sort(ligaCmp);
  for(const l of ligas){
    const tb=calcTabela(l); if(!tb||!tb.L) continue;
    const i=tb.L.findIndex(e=>sameTeam(e.nome,team)); if(i<0) continue;
    const e=tb.L[i];
    h+=`<div class="kpis"><div class="kpi"><div class="v">${i+1}.º</div><div class="l">${esc(l)}</div></div><div class="kpi"><div class="v">${e.p}</div><div class="l">pontos em ${e.j} ${e.j===1?"jogo":"jogos"}</div></div><div class="kpi"><div class="v">${e.v}-${e.e}-${e.d}</div><div class="l">V-E-D</div></div><div class="kpi"><div class="v">${e.gm-e.gs>0?"+":""}${e.gm-e.gs}</div><div class="l">diferença de golos</div></div></div>`;
    break;
  }
  h+=`<div style="margin-top:10px;font-weight:600">Forma (últimos ${ult.length})</div><div style="display:flex;gap:6px;margin:6px 0">`+
    ult.slice().reverse().map(g=>{const x=res(g);return `<span title="${esc(g.liga)}" style="min-width:26px;text-align:center;padding:3px 0;border-radius:6px;color:#fff;font-weight:700;background:${cor[x.r]}">${x.r}</span>`}).join("")+`</div>`+
    ult.map(g=>{const x=res(g),k=new Date(g.inicio_utc),adv=x.casa?g.fora:g.casa;
      return `<div class="fm-row"><span class="fm-r" style="background:${cor[x.r]}">${x.r}</span><span class="team-icon">${clubIconImg(adv,22)}</span><span class="fm-main"><span class="fm-n">${esc(short(adv))}</span><span class="fm-d">${(k.getDate())+' '+['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][k.getMonth()]} · ${esc(g.liga)}</span></span><b class="fm-s">${x.m}–${x.s}</b></div>`}).join("")+`</div>`;
  return h;
}

// ===== Nova aba "Ligas" =====
function renderLigas(){
  let h = `<div class="lead" style="text-align:left"><div class="k">Jogos &amp; Jornadas</div><div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Todas as Ligas</div></div>`;

  const canon=ligaCanon, jogosBase=getJogosBase();
  const hoje0=new Date();hoje0.setHours(0,0,0,0);
  const futuros=jogosBase.filter(j=>new Date(j.inicio_utc)>=hoje0);
  // só aparecem como botões as competições que têm jogos por vir
  const TACAS_TODAS=["Taça de Portugal","Taça da Liga","Taça de Inglaterra","Taça da Liga Inglesa","Taça de Espanha","Taça de Itália","Taça da Alemanha","Taça de França"];
  const ligas=[...new Set([...futuros.map(j=>j.liga),...TACAS_TODAS])].sort(ligaCmp);
  const semCalendario=[];
  if(DATA.J&&DATA.J.competicoes) Object.values(DATA.J.competicoes).forEach(c=>{const n=canon(c.competicao);if(n&&!ligas.includes(n)&&!semCalendario.includes(n)) semCalendario.push(n)});

  if(ligas.length === 0) return h + empty("Sem dados de ligas disponíveis.");

  // Dois grupos (Ligas | Taças e Europa) para a lista de botões não ficar enorme
  const ehTaca=l=>/^Taça/.test(l)||["Liga dos Campeões","Liga Europa","Liga Conferência"].includes(l);
  const ligasL=ligas.filter(l=>!ehTaca(l)), ligasT=ligas.filter(ehTaca);
  const chipHtml=(l,g)=>`<button class="liga-chip" data-g="${g}" data-liga="${escHtml(l)}" style="flex:0 0 auto;padding:8px 14px;border-radius:999px;font:inherit;font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap">${escHtml(l)}</button>`;
  h += `<div class="card" style="margin-bottom:16px">
    ${ligasT.length&&ligasL.length?`<div id="ligasGrupos" style="display:flex;gap:8px;margin-bottom:10px"><button class="liga-grupo active" data-g="L" style="flex:1;padding:10px 14px;border-radius:12px;font:inherit;font-size:14px;font-weight:700;cursor:pointer">Ligas <span class="muted">(${ligasL.length})</span></button><button class="liga-grupo" data-g="T" style="flex:1;padding:10px 14px;border-radius:12px;font:inherit;font-size:14px;font-weight:700;cursor:pointer">Taças e Europa <span class="muted">(${ligasT.length})</span></button></div>`:""}
    <div id="ligasFilterChips" style="display:flex;gap:8px;flex-wrap:wrap;overflow-x:auto;padding:4px 0 8px;scrollbar-width:none">
      <button class="liga-chip active" data-g="*" data-liga="" style="flex:0 0 auto;padding:8px 14px;border-radius:999px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap">Todas</button>
      ${ligasL.map(l=>chipHtml(l,"L")).join("")}${ligasT.map(l=>chipHtml(l,"T")).join("")}
    </div>
  </div>
  <style>.liga-grupo{border:1.5px solid var(--line);background:var(--card);color:var(--ink)}.liga-grupo.active{background:var(--ink);color:var(--bg);border-color:var(--ink)}.liga-grupo.active .muted{color:inherit;opacity:.7}</style>`;

  // Container para os jogos
  h += `<div id="ligasContainer"></div>`;

  // Script para filtrar (será executado depois do render)
  setTimeout(() => {
    const chipsContainer = document.getElementById("ligasFilterChips");
    const container = document.getElementById("ligasContainer");
    if(!chipsContainer || !container) return;

    const chips = chipsContainer.querySelectorAll(".liga-chip");
    let ligaSel = "";
    let grupo = ligasL.length ? "L" : "T";
    const POR_PAGINA = 10;
    function aplicaGrupo(){
      chips.forEach(c=>{c.style.display=(c.dataset.g==="*"||c.dataset.g===grupo)?"":"none"});
      document.querySelectorAll("#ligasGrupos .liga-grupo").forEach(b=>b.classList.toggle("active",b.dataset.g===grupo));
    }
    const porMostrar = new Map();

    function prepararTodosJogos() {
      porMostrar.clear();
      let jogosFiltrados = futuros.filter(j => ligaSel ? j.liga === ligaSel : (ehTaca(j.liga) === (grupo === "T")));

      // Ordenar por data
      jogosFiltrados.sort((a,b) => new Date(a.inicio_utc) - new Date(b.inicio_utc));

      // AGRUPAR POR LIGA (em vez de jornada)
      const porLiga = {};
      jogosFiltrados.forEach(j => {
        const l = j.liga;
        (porLiga[l] ??= []).push(j);
      });

      // Ordenar ligas alfabeticamente (mas "Todas" mostra primeiro as que têm mais jogos)
      const ligasOrdenadas = Object.keys(porLiga).sort(ligaCmp);   // por relevância

      let h = (ligaSel && window.tacaQuadro) ? tacaQuadro(ligaSel) : "";
      if(!ligasOrdenadas.length) h += `<div class="card muted" style="margin-top:12px">Ainda sem jogos agendados${ligaSel?" em "+esc(ligaSel):""}. O calendário aparece aqui assim que for divulgado.</div>`;
      ligasOrdenadas.forEach(liga => {
        const jogosLiga = porLiga[liga];
        const isHoje = jogosLiga.some(j => dayKey(new Date(j.inicio_utc)) === dayKey(new Date()));

        h += `<h2 style="margin:20px 0 10px;display:flex;justify-content:space-between;align-items:center">
          <span style="font-weight:800;color:${isHoje ? 'var(--accent)' : 'var(--ink)'}">${esc(liga)}${isHoje ? ' (Hoje)' : ''}</span>
          <span style="font-size:13px;font-weight:500;color:var(--muted);white-space:nowrap">${jogosLiga.length} jogo${jogosLiga.length!==1?'s':''} · até ${new Date(jogosLiga[jogosLiga.length-1].inicio_utc).toLocaleDateString('pt-PT',{day:'numeric',month:'short',year:'numeric',timeZone:TZ})}</span>
        </h2>`;

        // Agrupar por jornada dentro da liga
        const jornadas = {};
        jogosLiga.forEach(j => {
          // sem jornada na fonte → agrupa por semana (segunda-feira)
          const dj = new Date(j.inicio_utc), seg = new Date(dj); seg.setDate(dj.getDate() - ((dj.getDay()+6)%7));
          const jornada = j.jornada || ("s:" + dayKey(seg));
          (jornadas[jornada] ??= []).push(j);
        });

        // Ordenar jornadas
        const jornadasOrdenadas = Object.keys(jornadas).sort((a,b) => {
          return new Date(jornadas[a][0].inicio_utc) - new Date(jornadas[b][0].inicio_utc);
        });

        const renderJ = (jornada) => { let h = "";
          const jogosJornada = jornadas[jornada];
          const primeiroJogo = new Date(jogosJornada[0].inicio_utc);
          const ultimoJogo = new Date(jogosJornada[jogosJornada.length - 1].inicio_utc);
          const isJornadaHoje = jogosJornada.some(x => dayKey(new Date(x.inicio_utc)) === dayKey(new Date()));

          const jornadaLabel = /^s:/.test(jornada) ? "Semana de " + new Date(jornada.slice(2) + "T12:00:00").toLocaleDateString('pt-PT',{day:'numeric',month:'long'}) : (/^\d+$/.test(jornada) ? `Jornada ${jornada}` : jornada);
          const dateRange = primeiroJogo.toLocaleDateString('pt-PT', {day: 'numeric', month: 'short'}) +
            (primeiroJogo.getTime() !== ultimoJogo.getTime()
              ? ' – ' + ultimoJogo.toLocaleDateString('pt-PT', {day: 'numeric', month: 'short'})
              : '');

          h += `<h3 style="margin:16px 0 8px;display:flex;justify-content:space-between;align-items:center;font-size:14px;font-weight:700">
            <span style="color:${isJornadaHoje ? 'var(--accent)' : 'var(--muted)'}">${esc(jornadaLabel)}${isJornadaHoje ? ' (Hoje)' : ''}</span>
            <span style="font-size:12px;font-weight:500;color:var(--muted);white-space:nowrap">${esc(dateRange)}</span>
          </h3>`;
          // Mostra 10 jogos de cada vez; os restantes ficam guardados em memória
          h += `<div>${jogosJornada.slice(0, POR_PAGINA).map(renderJogoLigas).join("")}</div>`;
          if (jogosJornada.length > POR_PAGINA) {
            const id = String(porMostrar.size);
            porMostrar.set(id, jogosJornada.slice(POR_PAGINA));
            h += `<button class="liga-chip btn-carregar-mais" data-id="${id}" style="display:block;margin:12px auto">Carregar mais (${jogosJornada.length - POR_PAGINA} restantes)</button>`;
          }
        return h; };
        // só as primeiras jornadas ficam no ecrã; as outras entram com "Carregar mais jornadas"
        const N0 = ligaSel ? 3 : 1;
        jornadasOrdenadas.slice(0, N0).forEach(j => { h += renderJ(j); });
        if (jornadasOrdenadas.length > N0) {
          const id = "j" + porMostrar.size;
          porMostrar.set(id, { fn: renderJ, lista: jornadasOrdenadas.slice(N0) });
          h += `<button class="liga-chip btn-mais-jornadas" data-id="${id}" style="display:block;margin:14px auto;font-weight:700">Carregar mais jornadas (${jornadasOrdenadas.length - N0} restantes)</button>`;
        }
      });

      if (h === "") {
        h = `<div class="empty" style="padding:30px;text-align:center">
          <div style="font-size:32px">📅</div>
          <div class="muted" style="margin-top:8px">${ligaSel ? `Sem jogos futuros para ${esc(ligaSel)}` : "Sem jogos futuros"}</div>
        </div>`;
      }

      container.innerHTML = h;
    }

    function renderLigasFiltrada() {
      prepararTodosJogos();
    }

    // Render inicial
    aplicaGrupo();
    renderLigasFiltrada();
    document.querySelectorAll("#ligasGrupos .liga-grupo").forEach(b=>b.addEventListener("click",()=>{
      grupo=b.dataset.g; ligaSel=""; chips.forEach(c=>c.classList.toggle("active",c.dataset.liga===""));
      aplicaGrupo(); renderLigasFiltrada();
    }));

    // Event listener para mudança de liga
    chips.forEach(chip => {
      chip.addEventListener("click", () => {
        // Update active state
        chips.forEach(c => c.classList.remove("active"));
        chip.classList.add("active");

        ligaSel = chip.dataset.liga;
        renderLigasFiltrada();
      });
    });

    // Botões "Carregar mais"
    container.addEventListener("click", (e) => {
      const bj = e.target.closest(".btn-mais-jornadas");
      if (bj) {
        const o = porMostrar.get(bj.dataset.id); if (!o) return;
        o.lista.splice(0, 2).forEach(j => bj.insertAdjacentHTML("beforebegin", o.fn(j)));
        if (o.lista.length) bj.textContent = `Carregar mais jornadas (${o.lista.length} restantes)`; else bj.remove();
        return;
      }
      const btn = e.target.closest(".btn-carregar-mais");
      if (!btn) return;
      const resto = porMostrar.get(btn.dataset.id);
      if (!resto) return;
      btn.previousElementSibling.insertAdjacentHTML("beforeend", resto.splice(0, POR_PAGINA).map(renderJogoLigas).join(""));
      if (resto.length) btn.textContent = `Carregar mais (${resto.length} restantes)`;
      else btn.remove();
    });
  }, 0);

  return h;
}

// Helper para renderizar jogo na aba Ligas / Época (calendário + resultados) — linha compacta, igual em todos os ecrãs
function renderJogoLigas(r){
  const k = new Date(r.inicio_utc);
  const isFinished = r.golos_casa != null && r.golos_casa !== "" && r.golos_fora != null && r.golos_fora !== "" && !["agendado","pendente","adiado","cancelado"].includes(r.estado || "");
  const dia = new Intl.DateTimeFormat("pt-PT",{day:"numeric",month:"short",timeZone:TZ}).format(k).replace(".","");
  const meio = isFinished ? `<b class="jl-sc">${r.golos_casa}<i>–</i>${r.golos_fora}</b>${window.PSTT&&PSTT(r)?`<small class="muted" style="display:block;font-size:10px;font-weight:700;text-align:center">${PSTT(r).trim()}</small>`:""}` : `<span class="jl-h">${fmtHour(k)}</span>`;
  return `<div class="card jl">
    <div class="jl-top"><span>${esc(dia)}${isFinished?" · Terminado":""}</span><span>${esc(r.liga||"")}</span></div>
    <div class="jl-row">
      <span class="jl-t"><span class="team-icon">${clubIconImg(r.casa, 26)}</span><span class="jl-n">${esc(short(r.casa))}</span></span>
      ${meio}
      <span class="jl-t jl-f"><span class="jl-n">${esc(short(r.fora))}</span><span class="team-icon">${clubIconImg(r.fora, 26)}</span></span>
    </div>
  </div>`;
}

// Helper para renderizar jogo na aba "A minha equipa" (COM previsões)
function eqNome(x,team){return sameTeam(x,team)?short(team):short(x)}
function renderJogoEquipa(r){
  const team=getTeam();
  const rawDate = r.inicio_utc || r.data || r.data_utc;
  const k = rawDate ? new Date(rawDate) : null;
  if(!k || isNaN(k.getTime())) return "";
  const f = (r.source==='analyzed'||r.source==='europa'||r.p_casa!==undefined) ? fin(r) : null;
  const hasProbs = !!(f && f.length===3 && f.every(x=>isFinite(x)));
  return `<div class="eq-g">
    <div class="eq-t">
      <span class="a"><span class="team-icon">${clubIconImg(r.casa, 24)}</span><span class="n">${esc(eqNome(r.casa,team))}</span></span>
      <span class="hr">${fmtHour(k)}</span>
      <span class="a b"><span class="n">${esc(eqNome(r.fora,team))}</span><span class="team-icon">${clubIconImg(r.fora, 24)}</span></span>
    </div>
    <div class="eq-m">${esc(r.liga||'')}${hasProbs?` · 🏠 ${pct(f[0])} · 🤝 ${pct(f[1])} · ✈️ ${pct(f[2])}`:''}</div>
    ${hasProbs?`<div class="bar" style="margin-top:6px"><i class="h" style="width:${f[0]*100}%"></i><i class="d" style="width:${f[1]*100}%"></i><i class="a" style="width:${f[2]*100}%"></i></div>`:''}
  </div>`;
}

/* ---------- equipa favorita (guardada neste telemóvel, sem contas) ---------- */
const KEY="radar_equipa";
function getTeam(){try{return localStorage.getItem(KEY)||""}catch(e){return ""}}
function setTeam(t){try{t?localStorage.setItem(KEY,t):localStorage.removeItem(KEY)}catch(e){}}
function teamIndex(){
  const m={};
  const add=(l,t)=>{if(!l||!t)return;(m[l]??=new Set()).add(t)};
  (DATA.E||[]).forEach(r=>add(r.liga,r.equipa));              // lista completa feita pelo bot
  (DATA.X||[]).forEach(r=>{add(r.liga,r.casa);add(r.liga,r.fora)});
  if(!(DATA.E||[]).length){                                    // enquanto não existe, usa o que já se conhece
    (DATA.P||[]).forEach(r=>{add(r.liga,r.casa);add(r.liga,r.fora)});
    (DATA.S||[]).forEach(r=>add(r.liga,r.equipa));
  }
  const dedup=arr=>{const out=[];arr.slice().sort((a,b)=>a.length-b.length).forEach(t=>{if(!out.some(o=>sameTeam(o,t)))out.push(t)});return out};
  return Object.fromEntries(Object.entries(m).filter(([l])=>!/^Taça|Liga dos Campe|Liga Europa|Confer/.test(l)).map(([l,v])=>[l,dedup([...v]).sort((a,b)=>short(a).localeCompare(short(b),"pt"))]));
}
function updateTeamBtn(){
  const b=document.getElementById("teamBtn"),t=getTeam();
  b.classList.toggle("on",!!t);
  b.textContent=t?("⭐ "+short(t)):"⭐ Equipa";
  updateUserAvatar();
}

function updateUserAvatar() {
  const avatarCircle = document.getElementById("userAvatarCircle");
  const userName = document.getElementById("userName");
  const userAvatar = document.getElementById("userAvatar");
  const logoutBtn = document.getElementById("logoutBtn");
  const teamBtn = document.getElementById("teamBtn");

  if (currentUser && currentUser.email) {
    const initial = currentUser.email.charAt(0).toUpperCase();
    const displayName = currentUser.user_metadata?.nickname || currentUser.email.split('@')[0];

    if (avatarCircle) avatarCircle.textContent = initial;
    if (userName) userName.textContent = displayName;
    if (userAvatar) userAvatar.style.display = "flex";
    if (logoutBtn) logoutBtn.style.display = "inline-flex";
    if (teamBtn) teamBtn.style.display = "none";

    // Add logout handler
    if (logoutBtn && !logoutBtn.dataset.listenerAdded) {
      logoutBtn.onclick = async () => {
        await logout();
      };
      logoutBtn.dataset.listenerAdded = "true";
    }
  } else {
    if (userAvatar) userAvatar.style.display = "none";
    if (teamBtn) teamBtn.style.display = "inline-flex";
  }
}
function openTeamDialog(first=false){
  const d=document.getElementById("dlg"),cur=getTeam(),idx=teamIndex(),ligas=Object.keys(idx).sort(ligaCmp);
  const curLiga=ligas.find(l=>idx[l].includes(cur))||ligas[0]||"";
  d.innerHTML=`<form method="dialog" id="tf">
    <h3>${first?"Bem-vindo ao Radar do Golo 👋":"A tua equipa favorita"}</h3>
    <p class="muted" style="margin:6px 0 0">${first?"Escolhe a tua equipa para veres aqui o próximo jogo, a forma e as hipóteses na época. Fica guardado neste telemóvel.":"Fica guardado neste telemóvel."}</p>
    ${ligas.length?`<label for="fl">Liga</label><select id="fl" style="width:100%">${ligas.map(l=>`<option ${l===curLiga?"selected":""}>${esc(l)}</option>`).join("")}</select>
    <label for="ft">Clube</label><select id="ft" style="width:100%"></select>`:`<p class="muted">As equipas aparecem assim que o bot fizer a próxima análise.</p>`}
    <div class="ctas">${ligas.length?`<button class="btn" type="submit">Guardar</button>`:""}${cur?`<button class="btn sec" type="button" id="tr">Remover</button>`:""}<button class="btn sec" type="button" id="tc">${first?"Agora não":"Fechar"}</button></div>
  </form>`;
  const fl=d.querySelector("#fl"),ft=d.querySelector("#ft");
  const fill=()=>{ft.innerHTML=(idx[fl.value]||[]).map(t=>`<option value="${esc(t)}" ${t===cur?"selected":""}>${esc(short(t))}</option>`).join("")};
  if(fl){fill();fl.onchange=fill}
  d.querySelector("#tc").onclick=()=>{if(first){try{localStorage.setItem("radar_visto","1")}catch(e){}}d.close()};
  const tr=d.querySelector("#tr");if(tr) tr.onclick=()=>{setTeam("");d.close();updateTeamBtn();draw()};
  d.querySelector("#tf").onsubmit=ev=>{ev.preventDefault();const v=ft?ft.value:"";setTeam(v);try{localStorage.setItem("radar_visto","1")}catch(e){}d.close();updateTeamBtn();draw();if(v)document.querySelector('nav button[data-t="equipa"]').click()};
  if(!d.open) d.showModal();
}
document.getElementById("teamBtn").onclick=()=>openTeamDialog(false);

function nextGameFor(team){
  const now=Date.now();
  return (DATA.P||[]).filter(r=>r.estado==="pendente"&&new Date(r.inicio_utc)>=now-3*3600e3&&(sameTeam(r.casa,team)||sameTeam(r.fora,team))).sort((a,b)=>a.inicio_utc.localeCompare(b.inicio_utc))[0];
}
function lastGames(team,n=5){
  return (DATA.P||[]).filter(r=>r.estado==="resolvida"&&(sameTeam(r.casa,team)||sameTeam(r.fora,team))).sort((a,b)=>b.inicio_utc.localeCompare(a.inicio_utc)).slice(0,n);
}
function teamSim(team){
  const rows=(DATA.S||[]).filter(r=>sameTeam(r.equipa,team));
  if(!rows.length) return null;
  const last=rows.map(r=>r.data).sort().pop();
  return rows.find(r=>r.data===last);
}
function extraFor(team){
  const rows=(DATA.X||[]).filter(r=>sameTeam(r.casa,team)||sameTeam(r.fora,team));
  return {liga:rows[0]?.liga,next:rows.filter(r=>r.estado==="agendado").sort((a,b)=>a.data.localeCompare(b.data))[0],last:rows.filter(r=>r.estado==="terminado").sort((a,b)=>b.data.localeCompare(a.data)).slice(0,5)};
}
function extraCard(r){
  const k=new Date(r.data);
  const iconHome = clubIconImg(r.casa, 28);
  const iconAway = clubIconImg(r.fora, 28);
  return `<div class="card game"><div class="top"><span>🕗 ${fmtDay(k)} · ${fmtHour(k)}</span><span>${esc(r.liga)}</span></div><div class="teams"><span class="team-block"><span class="team-icon">${iconHome}</span><span class="team-label">${esc(short(r.casa))}</span></span> <span class="muted vs-sep">vs</span> <span class="team-block"><span class="team-icon">${iconAway}</span><span class="team-label">${esc(short(r.fora))}</span></span></div><div class="muted">Só resultados: nesta liga o bot não faz previsões.</div></div>`;
}
function teamPanel(team){
  let h=teamResumo(team);
  // TODOS os jogos da equipa (ligas, taças e competições europeias): próximos + resultados, sempre com "Carregar mais"
  const now = Date.now();
  const bT=n=>/\s(B|II|Sub-?2[0-3])$/i.test(String(n||'').trim());
  const meuB=bT(team);
  const meus=getJogosBase().filter(r=>{const c=sameTeam(r.casa,team),f=sameTeam(r.fora,team);if(!c&&!f)return false;if(!meuB&&((c&&bT(r.casa))||(f&&bT(r.fora))))return false;return true})
    .map(r=>({...r,_t:new Date(r.inicio_utc||r.data||r.data_utc).getTime()})).filter(r=>!isNaN(r._t));
  const acabou=r=>temPlacar(r)&&(r.estado==="terminado"||r.estado==="resolvida"||r._t<now-3*3600e3);
  const proximos=meus.filter(r=>!acabou(r)&&r._t>=now-3*3600e3).sort((a,b)=>a._t-b._t);
  const passados=meus.filter(r=>!proximos.includes(r)).sort((a,b)=>b._t-a._t);
  const ficha=(r,html)=>html.replace('<div class="eq-g">',`<div class="eq-g" data-fj data-casa="${esc(r.casa)}" data-fora="${esc(r.fora)}" data-liga="${esc(r.liga||'')}" data-ini="${new Date(r._t).toISOString()}" style="cursor:pointer">`);
  const rowProx=r=>ficha(r,renderJogoEquipa(r));
  const rowRes=r=>{
    const sou=sameTeam(r.casa,team),a=+r.golos_casa,b=+r.golos_fora,tem=temPlacar(r);
    const res=!tem?"":(sou?(a>b?"V":a<b?"D":"E"):(b>a?"V":b<a?"D":"E")),cor={V:"#1f9d55",E:"#8a8f98",D:"#d64545"}[res]||"#8a8f98";
    const jn=(r.jornada&&String(r.jornada)!=="0")?(/^\d+$/.test(String(r.jornada))?" · Jornada "+r.jornada:" · "+esc(r.jornada)):"";
    return ficha(r,`<div class="eq-g"><div class="eq-t"><span class="a"><span class="team-icon">${clubIconImg(r.casa,24)}</span><span class="n">${esc(eqNome(r.casa,team))}</span></span><span class="hr" style="font-weight:800">${tem?a+"–"+b+(window.PST?PST(r):""):"—"}</span><span class="a b"><span class="n">${esc(eqNome(r.fora,team))}</span><span class="team-icon">${clubIconImg(r.fora,24)}</span></span></div><div class="eq-m"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${cor};margin-right:6px"></span>${esc(fmtDay(new Date(r._t)))} · ${esc(r.liga||"")}${jn}</div></div>`);
  };
  const PAG=10, pagStore=window.__eqPag||(window.__eqPag={});
  const bloco=(chave,titulo,lista,fn,porDia)=>{
    if(!lista.length) return "";
    const st=pagStore[chave]={lista,idx:0,fn,porDia,ult:null};
    const trecho=()=>{const fatia=st.lista.slice(st.idx,st.idx+PAG);st.idx+=fatia.length;let o="";
      fatia.forEach(r=>{if(st.porDia){const dk=dayKey(new Date(r._t));if(dk!==st.ult){st.ult=dk;o+=`<h3 style="margin:16px 0 8px">${esc(dk===dayKey(new Date())?"Hoje":fmtDay(new Date(r._t)))}</h3>`}}o+=st.fn(r)});return o};
    const mais=()=>st.idx<st.lista.length?`<button class="btn btn-pag-equipa" data-k="${chave}" style="margin:16px auto;display:block;padding:12px 24px;font-size:14px;font-weight:600">Carregar mais (${st.lista.length-st.idx} restantes)</button>`:"";
    st.trecho=trecho;st.mais=mais;
    return `<h2>${titulo} (${lista.length})</h2><div id="pag-${chave}"><div class="pag-l">${trecho()}</div><div class="pag-b">${mais()}</div></div>`;
  };
  h+=bloco("prox","Próximos jogos",proximos,rowProx,true)||`<h2>Próximos jogos</h2>`+empty("Sem jogos agendados para esta equipa.");
  h+=bloco("res","Resultados",passados,rowRes,false);
  if(!window.__eqPagBound){window.__eqPagBound=true;document.addEventListener("click",e=>{
    const b=e.target.closest&&e.target.closest(".btn-pag-equipa");if(!b)return;
    const st=pagStore[b.dataset.k],box=document.getElementById("pag-"+b.dataset.k);if(!st||!box)return;
    box.querySelector(".pag-l").insertAdjacentHTML("beforeend",st.trecho());box.querySelector(".pag-b").innerHTML=st.mais();
  })}

  const S=teamSim(team);
  if(S) h+=`<h2>Corrida da época</h2><div class="kpis"><div class="kpi"><div class="v">${pct(num(S.p_titulo)||0)}</div><div class="l">ser campeão</div></div><div class="kpi"><div class="v">${pct(num(S.p_champions)||0)}</div><div class="l">Champions</div></div><div class="kpi"><div class="v">${pct(num(S.p_descida)||0)}</div><div class="l">descer</div></div><div class="kpi"><div class="v">${num(S.pts_esperados)??"–"}</div><div class="l">pontos esperados</div></div></div>`;
  return h;
}

const TEAMCOL={"benfica":"#e30613","sporting":"#00945e","porto":"#003c8f","braga":"#c8102e","vitória sc":"#111111","arsenal":"#ef0107","chelsea":"#034694","liverpool":"#c8102e","man. united":"#da291c","man. city":"#6cabdd","tottenham":"#132257","newcastle":"#241f20","aston villa":"#670e36","everton":"#003399","real madrid":"#f2b705","barcelona":"#a50044","atlético de madrid":"#cb3524","sevilla":"#d71920","villarreal":"#ee252a","real sociedad":"#0067b1","bayern":"#dc052d","bayern de munique":"#dc052d","dortmund":"#fde100","borussia dortmund":"#fde100","leverkusen":"#e32221","psg":"#004170","marseille":"#2faee0","lyon":"#1d3f94","monaco":"#e4002b","inter":"#0068a8","milan":"#fb090b","juventus":"#111111","napoli":"#12a0d7","roma":"#8e1f2f","lazio":"#87d8f7","atalanta":"#1e71b8","flamengo":"#c3281d","palmeiras":"#006437","corinthians":"#111111","são paulo":"#e30613","fluminense":"#7a1f3d","botafogo":"#111111","santos":"#111111","grêmio":"#0d80bf","internacional":"#e30613","cruzeiro":"#0a3a9c","avs":"#1a7a3a","academico viseu":"#484d50","boavista":"#1a7a3a","nacional":"#1a7a3a","santa clara":"#1a7a3a","estrela da amadora":"#1a7a3a","cs maritimo":"#1a7a3a","casa pia":"#1a7a3a","alverca":"#1a7a3a","arouca":"#1a7a3a","famalicao":"#1a7a3a","farense":"#1a7a3a","estoril praia":"#1a7a3a","gil vicente":"#1a7a3a","moreirense":"#1a7a3a","rio ave":"#1a7a3a","sport lisboa e benfica":"#1a7a3a","sporting braga":"#1a7a3a","sporting portugal":"#1a7a3a","tondela":"#1a7a3a","bournemouth":"#37003c","brentford":"#37003c","brighton & hove albion":"#37003c","burnley":"#37003c","coventry city":"#37003c","crystal palace":"#37003c","fulham":"#37003c","hull city":"#37003c","ipswich town":"#37003c","leeds united":"#37003c","leicester":"#37003c","manchester city":"#37003c","manchester united":"#37003c","newcastle united":"#37003c","nottingham forest":"#37003c","southampton":"#37003c","sunderland":"#37003c","tottenham hotspur":"#37003c","west ham":"#37003c","wolves":"#37003c","athletic":"#ee252a","osasuna":"#ee252a","deportivo alaves":"#ee252a","elche":"#ee252a","getafe":"#ee252a","girona":"#ee252a","las palmas":"#ee252a","leganes":"#ee252a","levante":"#ee252a","mallorca":"#ee252a","malaga":"#ee252a","oviedo":"#ee252a","celta vigo":"#ee252a","deportivo la coruna":"#ee252a","espanyol barcelona":"#ee252a","rayo vallecano madrid":"#ee252a","real betis balompie":"#ee252a","real racing santander":"#ee252a","real sociedad futbol":"#ee252a","valencia":"#ee252a","valladolid":"#ee252a","birmingham city":"#e6b800","blackburn rovers":"#e6b800","bolton wanderers":"#e6b800","bristol city":"#e6b800","cardiff city":"#e6b800","charlton athletic":"#e6b800","coventry":"#e6b800","derby county":"#e6b800","hull":"#e6b800","ipswich":"#e6b800","leeds":"#e6b800","lincoln city":"#e6b800","luton":"#e6b800","middlesbrough":"#e6b800","millwall":"#e6b800","norwich city":"#e6b800","oxford":"#e6b800","plymouth":"#e6b800","portsmouth":"#e6b800","preston north end":"#e6b800","qpr":"#e6b800","queens park rangers":"#e6b800","sheffield united":"#e6b800","stoke":"#e6b800","swansea city":"#e6b800","watford":"#e6b800","west bromwich albion":"#e6b800","west ham united":"#e6b800","wolverhampton wanderers":"#e6b800","wrexham":"#e6b800","ado den haag":"#ff6c00","ajax":"#ff6c00","az":"#ff6c00","az alkmaar":"#ff6c00","almere city":"#ff6c00","groningen":"#ff6c00","twente '65":"#ff6c00","utrecht":"#ff6c00","feyenoord rotterdam":"#ff6c00","fortuna sittard":"#ff6c00","go ahead eagles":"#ff6c00","heracles":"#ff6c00","nac breda":"#ff6c00","nec":"#ff6c00","nijmegen":"#ff6c00","pec zwolle":"#ff6c00","psv":"#ff6c00","psv eindhoven":"#ff6c00","sbv excelsior":"#ff6c00","cambuur leeuwarden":"#ff6c00","heerenveen":"#ff6c00","sparta rotterdam":"#ff6c00","telstar 1963":"#ff6c00","volendam":"#ff6c00","waalwijk":"#ff6c00","willem ii tilburg":"#ff6c00","monza":"#0098db","acf fiorentina":"#0098db","as roma":"#0098db","atalanta bc":"#0098db","bologna 1909":"#0098db","cagliari calcio":"#0098db","como 1907":"#0098db","cremonese":"#0098db","empoli":"#0098db","internazionale milano":"#0098db","frosinone calcio":"#0098db","genoa cfc":"#0098db","parma calcio 1913":"#0098db","pisa":"#0098db","ss lazio":"#0098db","ssc napoli":"#0098db","torino":"#0098db","us lecce":"#0098db","us sassuolo calcio":"#0098db","udinese calcio":"#0098db","venezia":"#0098db","verona":"#0098db","1 koln":"#d0091b","1 union berlin":"#d0091b","1 fsv mainz 05":"#d0091b","bayer 04 leverkusen":"#d0091b","bochum":"#d0091b","borussia monchengladbach":"#d0091b","eintracht frankfurt":"#d0091b","augsburg":"#d0091b","bayern munchen":"#d0091b","schalke":"#d0091b","hamburger":"#d0091b","heidenheim":"#d0091b","holstein kiel":"#d0091b","leipzig":"#d0091b","freiburg":"#d0091b","paderborn 07":"#d0091b","07 elversberg":"#d0091b","werder bremen":"#d0091b","st pauli":"#d0091b","1899 hoffenheim":"#d0091b","stuttgart":"#d0091b","wolfsburg":"#d0091b","aj auxerre":"#0033a0","as monaco":"#0033a0","angers sco":"#0033a0","es troyes":"#0033a0","lorient":"#0033a0","le havre":"#0033a0","le mans":"#0033a0","lille osc":"#0033a0","metz":"#0033a0","montpellier":"#0033a0","nantes":"#0033a0","ogc nice":"#0033a0","olympique lyonnais":"#0033a0","olympique marseille":"#0033a0","paris":"#0033a0","paris saint germain":"#0033a0","strasbourg alsace":"#0033a0","racing lens":"#0033a0","reims":"#0033a0","st etienne":"#0033a0","stade brestois 29":"#0033a0","stade rennais 1901":"#0033a0","toulouse":"#0033a0","botafogo fr":"#009b3a","mineiro":"#009b3a","paranaense":"#009b3a","cr flamengo":"#009b3a","cr vasco da gama":"#009b3a","chapecoense af":"#009b3a","do remo":"#009b3a","coritiba fbc":"#009b3a","cruzeiro ec":"#009b3a","ec bahia":"#009b3a","ec vitoria":"#009b3a","gremio fbpa":"#009b3a","mirassol":"#009b3a","bragantino":"#009b3a","corinthians paulista":"#009b3a","se palmeiras":"#009b3a","stoke city":"#e6b800","schalke 04":"#d0091b"};
function teamColor(t){const k=short(t).toLowerCase();for(const n in TEAMCOL){if(k===n||k.includes(n))return TEAMCOL[n]}return null}
function inkOn(hex){const n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;return (0.299*r+0.587*g+0.114*b)>150?"#141210":"#ffffff"}
function teamBanner(team){
  const c=teamColor(team)||"#141210",ink=inkOn(c);
  const icon = clubIconImg(team, 160, { noBg: true, noWrap: true, radius: 0, shadow: false });
  return `<div class="tbanner" style="background:${c};color:${ink};min-height:180px">
    <div class="tk">A tua equipa</div>
    <div class="tn-banner">
      <div class="team-info-left">
        <div class="team-name-large">${esc(short(team))}</div>
      </div>
      <div class="team-logo-right">${icon}</div>
    </div>
    <button class="btn sec" id="pick" style="color:${ink};border-color:${ink}">Mudar</button>
  </div>`;
}
function renderEquipa(){
  const team=getTeam();
  if(!team) return `<div class="lead"><div class="k">A tua edição</div><div class="big"><span class="n" style="font-size:clamp(90px,28vw,160px)">★</span></div><div class="cap">Escolhe a tua equipa favorita e esta página passa a ser só dela: o próximo jogo, a forma recente e as hipóteses na época.</div><div class="ctas" style="justify-content:center;margin-top:14px"><button class="btn" id="pick">Escolher equipa</button></div></div>`;
