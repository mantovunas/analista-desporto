
"use strict";
const REPO = "mantovunas/analista-desporto";
const ON_PAGES = /github\.io$/.test(location.hostname);
const base = ON_PAGES ? `https://raw.githubusercontent.com/${REPO}/main/historico/` : "historico/";
const TZ = "Europe/Lisbon";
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
function gameCard(r){
  const f=fin(r);if(!f) return "";
  const k=new Date(r.inicio_utc);
  const conf={alta:"🟢 confiança alta",média:"🟡 confiança média",baixa:"🔴 confiança baixa"}[r.confianca]||"";
  // Ícones dos clubes (20px)
  const iconHome = clubIconImg(r.casa, 28);
  const iconAway = clubIconImg(r.fora, 28);
  return `<div class="card game">
    <div class="top"><span>🕗 ${fmtHour(k)}</span><span>${esc(r.liga)}</span></div>
    <div class="teams"><span class="team-block"><span class="team-icon">${iconHome}</span><span class="team-label">${esc(short(r.casa))}</span></span> <span class="muted vs-sep">vs</span> <span class="team-block"><span class="team-icon">${iconAway}</span><span class="team-label">${esc(short(r.fora))}</span></span></div>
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
const sameTeam=(a,b)=>{a=nrm(a);b=nrm(b);return a.length>2&&b.length>2&&(a===b||a.includes(b)||b.includes(a))};
function heroCard(r,tag){
  const f=fin(r),k=new Date(r.inicio_utc),i=f.indexOf(Math.max(...f));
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
  "athletic": "athletic",
  "atletico madrid": "atletico madrid",
  "augsburg": "augsburg",
  "avs": "avs",
  "az": "az",
  "az alkmaar": "az alkmaar",
  "barcelona": "barcelona",
  "bayer 04 leverkusen": "bayer 04 leverkusen",
  "bayer leverkusen": "bayer leverkusen",
  "bayern munchen": "bayern munchen",
  "bayern munich": "bayern munich",
  "birmingham city": "birmingham city",
  "blackburn rovers": "blackburn rovers",
  "boavista": "boavista",
  "bochum": "bochum",
  "bologna 1909": "bologna 1909",
  "bolton wanderers": "bolton wanderers",
  "borussia dortmund": "borussia dortmund",
  "borussia monchengladbach": "borussia monchengladbach",
  "botafogo fr": "botafogo fr",
  "bournemouth": "bournemouth",
  "braga": "braga",
  "bragantino": "bragantino",
  "brentford": "brentford",
  "brighton & hove albion": "brighton & hove albion",
  "bristol city": "bristol city",
  "burnley": "burnley",
  "cagliari": "cagliari",
  "cagliari calcio": "cagliari calcio",
  "cambuur leeuwarden": "cambuur leeuwarden",
  "cardiff city": "cardiff city",
  "casa pia": "casa pia",
  "celta vigo": "celta vigo",
  "chapecoense af": "chapecoense af",
  "charlton athletic": "charlton athletic",
  "chelsea": "chelsea",
  "como": "como",
  "como 1907": "como 1907",
  "corinthians paulista": "corinthians paulista",
  "coritiba fbc": "coritiba fbc",
  "coventry": "coventry",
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
  "ec bahia": "ec bahia",
  "ec vitoria": "ec vitoria",
  "eintracht frankfurt": "eintracht frankfurt",
  "elche": "elche",
  "empoli": "empoli",
  "es troyes": "es troyes",
  "espanyol": "espanyol",
  "espanyol barcelona": "espanyol barcelona",
  "estoril": "estoril",
  "estoril praia": "estoril praia",
  "estrela": "estrela",
  "estrela da amadora": "estrela da amadora",
  "everton": "everton",
  "famalicao": "famalicao",
  "farense": "farense",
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
  "hull": "hull",
  "hull city": "hull city",
  "inter": "inter",
  "inter milan": "inter milan",
  "internacional": "internacional",
  "internazionale milano": "internazionale milano",
  "ipswich": "ipswich",
  "ipswich town": "ipswich town",
  "juventus": "juventus",
  "las palmas": "las palmas",
  "le havre": "le havre",
  "le mans": "le mans",
  "leeds": "leeds",
  "leeds united": "leeds united",
  "leganes": "leganes",
  "leicester": "leicester",
  "leipzig": "leipzig",
  "lens": "lens",
  "levante": "levante",
  "lille osc": "lille osc",
  "lincoln city": "lincoln city",
  "liverpool": "liverpool",
  "lorient": "lorient",
  "luton": "luton",
  "malaga": "malaga",
  "mallorca": "mallorca",
  "manchester city": "manchester city",
  "manchester united": "manchester united",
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
  "newcastle united": "newcastle united",
  "nijmegen": "nijmegen",
  "norwich city": "norwich city",
  "nottingham forest": "nottingham forest",
  "ogc nice": "ogc nice",
  "olympique lyonnais": "olympique lyonnais",
  "olympique marseille": "olympique marseille",
  "osasuna": "osasuna",
  "oviedo": "oviedo",
  "oxford": "oxford",
  "paderborn 07": "paderborn 07",
  "paranaense": "paranaense",
  "paris": "paris",
  "paris saint germain": "paris saint germain",
  "parma calcio 1913": "parma calcio 1913",
  "pec zwolle": "pec zwolle",
  "pisa": "pisa",
  "plymouth": "plymouth",
  "porto": "porto",
  "portsmouth": "portsmouth",
  "preston north end": "preston north end",
  "psv": "psv",
  "psv eindhoven": "psv eindhoven",
  "qpr": "qpr",
  "queens park rangers": "queens park rangers",
  "racing lens": "racing lens",
  "rayo vallecano": "rayo vallecano",
  "rayo vallecano madrid": "rayo vallecano madrid",
  "real betis": "real betis",
  "real betis balompie": "real betis balompie",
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
  "schalke 04": "schalke 04",
  "se palmeiras": "se palmeiras",
  "sevilla": "sevilla",
  "sheffield united": "sheffield united",
  "southampton": "southampton",
  "sparta rotterdam": "sparta rotterdam",
  "sport lisboa e benfica": "sport lisboa e benfica",
  "sporting": "sporting",
  "sporting braga": "sporting braga",
  "sporting portugal": "sporting portugal",
  "ss lazio": "ss lazio",
  "ssc napoli": "ssc napoli",
  "st etienne": "st etienne",
  "st pauli": "st pauli",
  "stade brestois 29": "stade brestois 29",
  "stade rennais 1901": "stade rennais 1901",
  "stoke city": "stoke city",
  "strasbourg": "strasbourg",
  "strasbourg alsace": "strasbourg alsace",
  "stuttgart": "stuttgart",
  "sunderland": "sunderland",
  "swansea city": "swansea city",
  "telstar": "telstar",
  "telstar 1963": "telstar 1963",
  "tondela": "tondela",
  "torino": "torino",
  "tottenham hotspur": "tottenham hotspur",
  "toulouse": "toulouse",
  "twente '65": "twente '65",
  "udinese calcio": "udinese calcio",
  "us lecce": "us lecce",
  "us sassuolo calcio": "us sassuolo calcio",
  "utrecht": "utrecht",
  "valencia": "valencia",
  "valladolid": "valladolid",
  "venezia": "venezia",
  "verona": "verona",
  "villarreal": "villarreal",
  "vitoria": "vitoria",
  "volendam": "volendam",
  "waalwijk": "waalwijk",
  "watford": "watford",
  "werder bremen": "werder bremen",
  "west bromwich albion": "west bromwich albion",
  "west ham": "west ham",
  "west ham united": "west ham united fc",
  "willem ii tilburg": "willem ii tilburg",
  "wolfsburg": "wolfsburg",
  "wolverhampton wanderers": "wolverhampton wanderers",
  "wolves": "wolves",
  "wrexham": "wrexham",
  "zwolle": "zwolle",
};

// Aliases extra (nomes de equipas que não coincidem com o nome do ficheiro em icons/clubs/)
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
  "lille": "lille osc",
  "lyon": "olympique lyonnais",
  "angers": "angers sco",
  "rennes": "stade rennais 1901",
  "marseille": "olympique marseille",
  "feyenoord": "feyenoord rotterdam",
  "sporting lisbon": "sporting",
  "benfica": "sport lisboa e benfica",
  "excelsior": "sbv excelsior",
  "cambuur": "cambuur leeuwarden",
  "willem ii": "willem ii tilburg",
  "leicester city": "leicester",
  "luton town": "luton",
  "wolverhampton": "wolverhampton wanderers",
  "nec nijmegen": "nec",
});

function clubIconUrl(teamName) {
  // Devolve URL diretamente — sem HEAD check assíncrono
  // Ícones em falta são escondidos via CSS (onerror)
  const normalized = iconFileName(teamName.trim()).replace(/\.png$/, "");

  // Tentativa 1: match exato
  let actualFile = ICON_ALIASES[normalized];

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
  const { noBg = true, radius, shadow, noWrap = false } = options;
  // When noBg=true (default), remove radius and shadow for clean transparent PNGs
  const effectiveRadius = noBg ? 0 : (radius ?? 6);
  const effectiveShadow = noBg ? false : (shadow ?? true);
  const bgStyle = noBg ? '' : `background:var(--card);`;
  const borderStyle = noBg ? '' : `border:1px solid var(--line);`;
  const radiusStyle = `border-radius:${effectiveRadius}px;`;
  const shadowStyle = effectiveShadow ? 'box-shadow:0 1px 2px rgba(0,0,0,.08);' : '';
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
    return `<img src="${url}" class="club-icon" alt="${escHtml(teamName)}" style="${imgStyle}" onerror="${onError}"><span class="club-placeholder" style="${placeholderStyle}" aria-hidden="true">${escHtml(initials)}</span>`;
  }
  return `<span class="club-icon-wrap" style="display:inline-flex;align-items:center;vertical-align:middle;line-height:0;position:relative"><img src="${url}" class="club-icon" alt="${escHtml(teamName)}" style="${imgStyle}" onerror="${onError}"><span class="club-placeholder" style="${placeholderStyle}" aria-hidden="true">${escHtml(initials)}</span></span>`;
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
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|ac|rc|rcd|ca|sl|cp|and|fc|cf|sc|cd)\b\.?/g, " ")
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
async function loadNews(){
  try{
    const res = await fetchWithTimeout("site/data/news_final.json?t=" + Math.floor(Date.now()/60000), {}, 10000);
    if(!res.ok) return {};
    return await res.json();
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

  return `<article class="news-card" data-idx="${idx}" data-id="${escHtml(n.id)}" data-category="${escHtml(n.category)}" data-league="${escHtml(n.league)}" data-clubs="${escHtml((n.clubs||[]).join(","))}" data-source="${escHtml(n.source)}" data-reliability="${escHtml(n.reliability || "")}" data-score="${n.reliability_score ?? 0}" data-published="${escHtml(n.published_at || n.processed_at || "")}">
    ${img}
    <div class="news-content">
      <div class="news-meta">
        ${clubIcon ? `<span class="news-club-icon">${clubIcon}</span>` : ""}
        <span class="news-cat" style="background:${catColor}">${escHtml(catLabel)}</span>
        <span class="news-time">${timeAgo}</span>
        ${typeBadge}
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
  const catLabel = n.category_labels?.[n.category] || n.category;
  const catColor = n.category_colors?.[n.category] || "#6d4aff";
  const clubIcons = (n.clubs||[]).slice(0,3).map(c => clubIconImg(c, 28, {noBg:true, noWrap:true, radius:0, shadow:false})).join("");
  const players = (n.players||[]).slice(0,5).join(", ");
  const tags = (n.tags||[]).slice(0,5).join(", ");
  const typeBadge = getNewsTypeBadge(n);
  const img = n.image_url ? `<img src="${escHtml(n.image_url)}" alt="" style="width:100%;height:200px;object-fit:cover;border-radius:12px 12px 0 0" onerror="this.style.display='none'">` : "";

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
        ${clubIcons ? `<span class="news-club-icons">${clubIcons}</span>` : ""}
        <span class="news-cat" style="background:${catColor};color:#fff;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:uppercase">${escHtml(catLabel)}</span>
        ${typeBadge}
      </div>
      <h2 style="margin:8px 0 16px;font-size:clamp(22px,3vw,28px);line-height:1.25;max-width:100%;word-wrap:break-word;overflow-wrap:break-word;color:var(--ink)">${escHtml(n.title)}</h2>
      ${n.subtitle ? `<p style="color:var(--muted);margin:0 0 16px;font-size:16px;line-height:1.6;max-width:100%;word-wrap:break-word;overflow-wrap:break-word">${escHtml(n.subtitle)}</p>` : ""}

      <!-- Artigo escrito pela IA (versão PT-PT completa) -->
      ${iaContent ? `<article style="line-height:1.8;font-size:16px;color:var(--ink);white-space:pre-wrap;word-wrap:break-word;overflow-wrap:break-word;max-width:100%">${escHtml(iaContent)}</article>` :
         `<p style="color:var(--muted);font-style:italic;margin-top:16px">Artigo completo indisponível. Ver fonte original.</p>`}

      <!-- Fonte original no rodapé -->
      <div class="news-detail-meta" style="font-size:13px;color:var(--muted);display:flex;gap:12px;flex-wrap:wrap;margin-top:24px;padding-top:16px;border-top:1px solid var(--line);max-width:100%;box-sizing:border-box;line-height:1.6">
        <span>📰 Artigo escrito pela IA baseado em: <a href="${escHtml(n.url)}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600;text-decoration:underline">${escHtml(n.source)}</a></span>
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

function renderHoje(P){
  const now=new Date();
  const up=P.filter(r=>r.estado==="pendente"&&new Date(r.inicio_utc)>=new Date(now-3*3600e3)).sort((a,b)=>a.inicio_utc.localeCompare(b.inicio_utc));
  const days={};
  up.forEach(r=>{(days[dayKey(new Date(r.inicio_utc))]??=[]).push(r)});
  let h="";
  // "Jogo do dia" = só jogos de HOJE. Se hoje já não há nenhum por começar, usa o próximo dia com jogos e diz que é o próximo;
  const today=dayKey(now);
  const sameDay=(r,k)=>dayKey(new Date(r.inicio_utc))===k;
  let cand=up.filter(r=>fin(r)&&sameDay(r,today)&&new Date(r.inicio_utc)>new Date(now.getTime()+30*60e3));
  let heroTag="O jogo do dia";
  if(!cand.length){
    const nextKey=Object.keys(days).find(k=>k!==today&&days[k].some(r=>fin(r)));
    if(nextKey){cand=days[nextKey].filter(r=>fin(r));heroTag="Próximo jogo em destaque · "+fmtDay(new Date(cand[0].inicio_utc))}
  }
  if(cand.length){
    const sc=r=>10*((FAMOUS.some(f=>nrm(r.casa).includes(f))?1:0)+(FAMOUS.some(f=>nrm(r.fora).includes(f))?1:0))+(LFAME[r.liga]||0)+2*(1-Math.max(...fin(r)));
    h+=heroCard(cand.reduce((a,b)=>sc(b)>sc(a)?b:a),heroTag);
  }
  const keys=Object.keys(days).slice(0,3);
  for(const k of keys){
    const d=new Date(days[k][0].inicio_utc);
    h+=`<h2>${k===today?"Hoje":fmtDay(d)}</h2>`+days[k].map(gameCard).join("");
  }
  if(!keys.length) h=empty("Sem jogos analisados para já. O bot publica a análise todas as manhãs.");
  const rec=P.filter(r=>r.estado==="resolvida"&&new Date(r.inicio_utc)>new Date(now-36*3600e3)).sort((a,b)=>b.inicio_utc.localeCompare(a.inicio_utc));
  if(rec.length){
    h+=`<h2>Resultados recentes</h2><div class="card">`+rec.slice(0,10).map(r=>{
      const f=fin(r),top=f?argmax(f):null,ok=top===resIdx(r);
      return `<div class="res"><div class="m"><b>${esc(short(r.casa))}</b> ${r.golos_casa}–${r.golos_fora} <b>${esc(short(r.fora))}</b><div class="muted">${f?`previsto: ${["casa","empate","fora"][top]} ${pct(f[top])}`:""}</div></div><div class="s ${ok?"ok":"no"}">${ok?"✅":"❌"}</div></div>`}).join("")+`</div>`;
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
const ESPN=[["por.1","Primeira Liga"],["eng.1","Premier League"],["eng.2","Championship"],["esp.1","La Liga"],["ita.1","Serie A"],["ger.1","Bundesliga"],["fra.1","Ligue 1"],["ned.1","Eredivisie"],["bra.1","Brasileirão"],["uefa.champions","Champions League"],["uefa.europa","Liga Europa"]];
let ESPN_CACHE={},ESPN_LAST={},ESPN_LIVE=new Set();
async function loadEspn(){
  const now=Date.now();
  // ligas com jogos a decorrer: de 8 em 8 s; as outras só de 60 em 60 s (poupa pedidos)
  const due=ESPN.filter(([slug])=>now-(ESPN_LAST[slug]||0)>=(ESPN_LIVE.has(slug)?7000:55000));
  const out=await Promise.allSettled(due.map(async([slug,nome])=>{
    const r=await fetchWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`, {}, 10000);
    if(!r.ok) throw new Error(r.status);
    const j=await r.json();
    ESPN_LAST[slug]=Date.now();
    const lista=(j.events||[]).map(ev=>{
      const c=(ev.competitions||[])[0]||{},T=c.competitors||[];
      const h=T.find(x=>x.homeAway==="home"),a=T.find(x=>x.homeAway==="away"),st=ev.status||{},ty=st.type||{};
      if(!h||!a) return null;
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
  const byL={};J.forEach(j=>{(byL[j.liga]??=[]).push(j)});
  let x=`<div class="lead" style="padding-bottom:6px"><div class="k"><span style="color:var(--bad)">● Agora a decorrer</span></div><div class="big"><span class="n" style="font-size:clamp(90px,28vw,150px)">${J.length}</span></div><div class="cap">${J.length===1?"jogo":"jogos"} em direto nas ligas que o Radar acompanha</div></div>`;
  for(const l in byL){
    x+=`<h2>${esc(l)}</h2><div class="card">`+byL[l].map(j=>{
      const t=new Date(j.inicio_utc);
      const st=esp?(j.ht?"Intervalo":`<b style="color:var(--bad)">${esc(j.relogio)}</b>`):(j.estado==="HT"?"Intervalo":"Em jogo");
      const att=esp&&j.id?` data-ev="${esc(j.id)}" data-slug="${esc(j.slug)}" style="cursor:pointer"`:"";
      return `<div class="res"${att}><div class="m"><b>${esc(short(j.casa))}</b> <span class="sc">${j.golos_casa}–${j.golos_fora}</span> <b>${esc(short(j.fora))}</b><div class="muted">${st} · começou às ${fmtHour(t)}${att?` · <span style="color:var(--accent);font-weight:700">estatísticas ›</span>`:""}</div></div>${esp&&j.id?starBtn(j.id,j.slug,j.casa,j.fora):""}</div>`}).join("")+`</div>`;
  }
  x+=esp?renderTerminados(done,true):"";
  x+=`<div class="muted" style="margin:6px 0 14px">${esp?`Fonte: ESPN (não oficial). Atualiza sozinho de 8 em 8 segundos enquanto esta página estiver aberta.`:`Atualizado há ${age<1?"menos de 1":age} min. A lista atualiza de 10 em 10 minutos, por isso pode ter atraso.`}</div>`;
  return x;
}
function renderTerminados(done,inner){
  if(!done.length) return "";
  // Filtrar apenas jogos que terminaram hoje (fuso horário Lisboa)
  const todayKey = dayKey(new Date());
  const todayDone = done.filter(j => dayKey(new Date(j.inicio_utc)) === todayKey);
  if(!todayDone.length) return "";
  const rows=todayDone.map(j=>{const att=j.id?` data-ev="${esc(j.id)}" data-slug="${esc(j.slug)}" style="cursor:pointer"`:"";return `<div class="res"${att}><div class="m"><b>${esc(short(j.casa))}</b> <span class="sc">${j.golos_casa}–${j.golos_fora}</span> <b>${esc(short(j.fora))}</b><div class="muted">${esc(j.liga)} · terminado${att?` · <span style="color:var(--accent);font-weight:700">estatísticas ›</span>`:""}</div></div></div>`}).join("");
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
  const games=Object.values(ESPN_CACHE).flat().filter(g=>g.estado!=="post").sort((a,b)=>String(a.inicio_utc).localeCompare(String(b.inicio_utc)));
  const n=Object.keys(STARS).length;
  let x=`<h2>🔔 Avisos de golos</h2><div class="card"><div>${n?`A seguir <b>${n}</b> ${n===1?"jogo":"jogos"} com ★. ${PUSH_SUB?"Os avisos chegam a este telemóvel: golos, intervalo e fim de jogo.":"Falta ativar os avisos neste telemóvel."}`:"Toca na ☆ ao lado de um jogo para receberes avisos de golos, intervalo e fim de jogo."}</div>`;
  if(PUSH_MSG) x+=`<div class="muted" style="margin-top:8px;color:var(--bad)">${esc(PUSH_MSG)}</div>`;
  x+=!PUSH_SUB?`<button class="nbtn p" id="pushOn">Ativar avisos</button>`:`<button class="nbtn" id="pushTest">Enviar aviso de teste</button><button class="nbtn" id="pushOff">Desligar</button>`;
  if(games.length){
    const by={};games.forEach(g=>{(by[g.liga]??=[]).push(g)});
    x+=`<details id="notifList" style="margin-top:12px"${NOTIF_OPEN?" open":""}><summary><b>Escolher jogos</b> <span class="muted">(${games.length} hoje)</span></summary>`;
    for(const l in by) x+=`<div class="muted" style="margin:12px 0 2px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:11px">${esc(l)}</div>`+by[l].map(g=>`<div class="res"><div class="m"><b>${esc(short(g.casa))}</b> vs <b>${esc(short(g.fora))}</b><div class="muted">${g.estado==="in"?`<b style="color:var(--bad)">${esc(g.relogio)}</b> · ${g.golos_casa}–${g.golos_fora}`:fmtHour(new Date(g.inicio_utc))}</div></div>${starBtn(g.id,g.slug,g.casa,g.fora)}</div>`).join("");
    x+=`</details>`;
  }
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
  return nt+pl;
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
const EV_ICON=t=>{t=(t||"").toLowerCase();return t.includes("goal")?"⚽":t.includes("red")?"🟥":t.includes("yellow")?"🟨":t.includes("substitution")?"🔁":t.includes("penalty")?"🎯":"•"};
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
      const j=await r.json(),b=document.getElementById("fbody");if(b) b.innerHTML=fichaHtml(j);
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
  drawTicker();
}
function renderEpoca(S){
  if(!S.length) return empty("A corrida da época é publicada às segundas-feiras.");
  const leagues=[...new Set(S.map(r=>r.liga))];
  const st=renderEpoca.st||(renderEpoca.st={liga:leagues[0],met:"p_titulo"});
  if(!leagues.includes(st.liga)) st.liga=leagues[0];
  const rows=S.filter(r=>r.liga===st.liga),dates=[...new Set(rows.map(r=>r.data))].sort();
  const by={};rows.forEach(r=>{(by[r.equipa]??={})[r.data]=num(r[st.met])});
  const last=dates[dates.length-1],prev=dates[dates.length-2];
  const teams=Object.keys(by).sort((a,b)=>(by[b][last]??0)-(by[a][last]??0));
  const topN=st.met==="p_descida"?6:6;
  const ser=teams.slice(0,topN).map((t,i)=>({name:short(t),color:PAL[i%PAL.length],pts:dates.map(d=>by[t][d]??null)}));
  const mx=Math.max(.1,...ser.flatMap(s=>s.pts.filter(v=>v!=null)));
  const name={p_titulo:"campeão",p_champions:"Champions",p_descida:"descida"}[st.met];
  let h=`<select id="selL" aria-label="Liga">${leagues.map(l=>`<option ${l===st.liga?"selected":""}>${esc(l)}</option>`).join("")}</select>
   <select id="selM" aria-label="Métrica"><option value="p_titulo" ${st.met==="p_titulo"?"selected":""}>Ser campeão</option><option value="p_champions" ${st.met==="p_champions"?"selected":""}>Champions</option><option value="p_descida" ${st.met==="p_descida"?"selected":""}>Descer</option></select>`;
  if(teams.length&&by[teams[0]][last]!=null){const v0=by[teams[0]][last]*100;h+=`<div class="lead"><div class="k">Favorito a ${name} · ${esc(st.liga)}</div><div class="big"><span class="n">${v0<10?v0.toFixed(1):Math.round(v0)}</span><span class="p">%</span></div><div class="cap serif" style="font-family:var(--serif);font-weight:800;font-size:28px;color:var(--ink)">${esc(short(teams[0]))}</div></div>`}
  h+=`<div class="card"><b>Probabilidade de ${name}</b><div class="muted">Simulação semanal da época. Atualizado em ${new Date(last+"T12:00:00").toLocaleDateString("pt-PT",{day:"numeric",month:"long"})}.</div>${lineChart(ser,{yMin:0,yMax:[.04,.08,.2,.4,.8,1].find(v=>v>=mx)||1,labels:dates.map(d=>new Date(d+"T12:00:00").toLocaleDateString("pt-PT",{day:"numeric",month:"short"}))})}</div>`;
  h+=`<div class="card"><table><tr><th>Equipa</th><th>${name}</th><th>Δ semana</th><th>Pts esp.</th></tr>`+teams.map(t=>{
    const v=by[t][last],p=prev?by[t][prev]:null,d=(v!=null&&p!=null)?(v-p)*100:null;
    const pts=num(rows.find(r=>r.equipa===t&&r.data===last)?.pts_esperados);
    return `<tr><td>${esc(short(t))}</td><td>${v!=null?(v*100).toFixed(v<.1?1:0)+"%":"–"}</td><td class="${d>0.4?"ok":(d<-0.4?"no":"")}">${d==null?"–":(d>0.4?"▲ ":(d<-0.4?"▼ ":""))+Math.abs(d).toFixed(1)}</td><td>${pts??"–"}</td></tr>`}).join("")+`</table></div>`;
  return h;
}

function renderComo(){
  let qn=0;const q=(t,a)=>`<details class="card faq"><summary><span class="qn">${String(++qn).padStart(2,"0")}</span><b>${t}</b></summary><p class="muted" style="font-size:14.5px;margin:10px 0 0">${a}</p></details>`;
  return `<div class="lead" style="text-align:left"><div class="k">Radar do Golo · Manual de leitura</div><div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(34px,10vw,56px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Probabilidades honestas, <i style="color:var(--accent)">com as contas à vista.</i></div><div class="cap">Um bot de Telegram que analisa jogos todos os dias e um site que mostra se tem razão.</div></div>`+
  q("De onde vêm as percentagens?","De duas fontes: um modelo estatístico (golos esperados de cada equipa, a partir dos resultados desta e das últimas épocas) e o consenso das casas de apostas, depois de retirada a margem. O resultado final é sobretudo o mercado, com um toque do modelo, porque nos nossos testes o mercado é mais certeiro que o modelo sozinho.")+
  q("O bot dá conselhos de apostas?","Não. As sugestões são odds que ficam acima do consenso, e servem para medir se o bot encontra valor. Um palpite provável não é o mesmo que um bom negócio: quanto mais provável, mais baixa a odd. Aposta com responsabilidade.")+
  q("Como sei que não apagam os falhanços?","As previsões são gravadas num repositório público do GitHub antes dos jogos, com a hora de cada alteração. Qualquer pessoa pode ver o histórico completo.")+
  q("O que é a “confiança”?","Indica quantos jogos o modelo tem de cada equipa e se há sinais de incerteza: muitas baixas ou casas de apostas em desacordo fazem-na descer. Não muda as percentagens.")+
    q("O que é “o bot está afinado?”","Compara o que o bot diz com o que acontece. Se disser 60% muitas vezes e acontecer perto de 60% das vezes, está bem calibrado.")+
  q("E o ao vivo?","Para o jogo escolhido pelo grupo, a mensagem do Telegram atualiza-se durante o jogo com a probabilidade recalculada pelo resultado e pelo tempo que falta. Há um pequeno atraso em relação à televisão.")+
  q("Limites","Não conta lesões nem onzes (exceto lesões da Premier League), nem transferências, nem motivação. São estimativas estatísticas e podem falhar.");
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
  return Object.fromEntries(Object.entries(m).map(([l,v])=>[l,[...v].sort((a,b)=>short(a).localeCompare(short(b),"pt"))]));
}
function updateTeamBtn(){
  const b=document.getElementById("teamBtn"),t=getTeam();
  b.classList.toggle("on",!!t);
  b.textContent=t?("⭐ "+short(t)):"⭐ Equipa";
}
function openTeamDialog(first=false){
  const d=document.getElementById("dlg"),cur=getTeam(),idx=teamIndex(),ligas=Object.keys(idx).sort();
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
function botVsTeam(team){
  const R=(DATA.P||[]).filter(r=>r.estado==="resolvida"&&fin(r)&&(sameTeam(r.casa,team)||sameTeam(r.fora,team)));
  if(R.length<3) return "";
  const ok=R.filter(r=>argmax(fin(r))===resIdx(r)).length;
  let surpr=0,fail=0;
  for(const r of R){const home=sameTeam(r.casa,team),f=fin(r),mine=home?0:2,theirs=home?2:0,k=resIdx(r);
    if(k===mine&&argmax(f)===theirs) surpr++; if(k!==argmax(f)) fail++}
  return `<h2>O bot e a tua equipa</h2><div class="card"><div class="kpis"><div class="kpi"><div class="v">${ok}/${R.length}</div><div class="l">jogos em que o bot acertou</div></div><div class="kpi"><div class="v">${surpr}</div><div class="l">vezes que a tua equipa surpreendeu o bot</div></div></div><div class="muted">Contam só os jogos que o bot analisou.</div></div>`;
}
function teamPanel(team){
  let h="";
  // Todos os jogos futuros (analisados + outras ligas + fixtures completos da época)
  const now = Date.now();
  const futureAnalyzed = (DATA.P||[]).filter(r=>r.estado==="pendente"&&new Date(r.inicio_utc)>=now-3*3600e3&&(sameTeam(r.casa,team)||sameTeam(r.fora,team))).sort((a,b)=>a.inicio_utc.localeCompare(b.inicio_utc));
  const futureExtra = (DATA.X||[]).filter(r=>r.estado==="agendado"&&new Date(r.data)>=now-3*3600e3&&(sameTeam(r.casa,team)||sameTeam(r.fora,team))).sort((a,b)=>a.data.localeCompare(b.data));
  const futureFixtures = (DATA.F||[]).filter(r=>new Date(r.data_utc)>=now&&(sameTeam(r.casa,team)||sameTeam(r.fora,team))).sort((a,b)=>a.data_utc.localeCompare(b.data_utc));
  const allFuture = [...futureAnalyzed.map(r=>({...r, source:'analyzed'})), ...futureExtra.map(r=>({...r, source:'extra'})), ...futureFixtures.map(r=>({...r, source:'fixture'}))].sort((a,b)=>(a.inicio_utc||a.data||a.data_utc).localeCompare(b.inicio_utc||b.data||b.data_utc));

  // Estado para "Carregar mais"
  const teamState = window.__teamState || (window.__teamState = {});
  if(!teamState[team]) teamState[team] = {showAll: false};
  const showAll = teamState[team].showAll;
  const displayGames = showAll ? allFuture : allFuture.slice(0, 5);
  const hasMore = allFuture.length > 5 && !showAll;

  if(allFuture.length){
    h+=`<h2>Próximos jogos${hasMore ? ` (mostrando 5 de ${allFuture.length})` : ` (${allFuture.length})`}</h2>`;
    h+=`<div class="card">`+displayGames.map(r=>{
      const isAnalyzed = r.source==='analyzed';
      const isFixture = r.source==='fixture';
      const k = new Date(r.inicio_utc||r.data||r.data_utc);
      const iconHome = clubIconImg(r.casa, 28);
      const iconAway = clubIconImg(r.fora, 28);
      const liga = r.liga || '';
      const hasProbs = isAnalyzed && fin(r);
      const label = isAnalyzed ? ' (analisado)' : isFixture ? ' (calendário)' : '';
      return `<div class="res"><div class="m"><span class="team-block"><span class="team-icon">${iconHome}</span><span class="team-label"><b>${esc(short(r.casa))}</b></span></span> ${hasProbs?`<span class="sc" style="margin:0 8px">${fin(r).map(x=>Math.round(x*100)).join("/")}</span>`:''} <span class="team-block"><span class="team-icon">${iconAway}</span><span class="team-label"><b>${esc(short(r.fora))}</b></span></span><div class="muted">${fmtDay(k)} às ${fmtHour(k)} · ${esc(liga)}${label}</div></div>${hasProbs?`<div class="bar" style="margin-top:6px"><i class="h" style="width:${fin(r)[0]*100}%"></i><i class="d" style="width:${fin(r)[1]*100}%"></i><i class="a" style="width:${fin(r)[2]*100}%"></i></div><div class="probs" style="margin-top:4px"><span>🏠 ${pct(fin(r)[0])}</span><span>🤝 ${pct(fin(r)[1])}</span><span>✈️ ${pct(fin(r)[2])}</span></div>`:''}</div>`;
    }).join("")+`</div>`;

    if(hasMore){
      h+=`<div style="text-align:center;margin:12px 0"><button class="btn sec" onclick="toggleTeamGames('${escHtml(team)}')">Carregar mais (${allFuture.length - 5} jogos)</button></div>`;
    }
  } else {
    h+=`<h2>Próximos jogos</h2>`+empty("Sem jogos agendados para esta equipa.");
  }

  // Jogos passados (últimos 5)
  const L=lastGames(team, 5);
  if(L.length){
    const form=L.map(r=>{const home=sameTeam(r.casa,team),i=resIdx(r);const w=(home&&i===0)||(!home&&i===2);return i===1?"🟨":(w?"🟩":"🟥")}).join(" ");
    h+=`<h2>Forma recente</h2><div class="card"><div style="font-size:22px;letter-spacing:2px">${form}</div><div class="muted">Mais recente à esquerda. Só jogos analisados pelo bot.</div>`+L.map(r=>{
      const iconHome = clubIconImg(r.casa, 28);
      const iconAway = clubIconImg(r.fora, 28);
      return `<div class="res"><div class="m"><span class="team-block"><span class="team-icon">${iconHome}</span><span class="team-label"><b>${esc(short(r.casa))}</b></span></span> ${r.golos_casa}–${r.golos_fora} <span class="team-block"><span class="team-icon">${iconAway}</span><span class="team-label"><b>${esc(short(r.fora))}</b></span></span></div></div>`;
    }).join("")+`</div>`;
  }

  h+=botVsTeam(team);
  const S=teamSim(team);
  if(S) h+=`<h2>Corrida da época</h2><div class="kpis"><div class="kpi"><div class="v">${pct(num(S.p_titulo)||0)}</div><div class="l">ser campeão</div></div><div class="kpi"><div class="v">${pct(num(S.p_champions)||0)}</div><div class="l">Champions</div></div><div class="kpi"><div class="v">${pct(num(S.p_descida)||0)}</div><div class="l">descer</div></div><div class="kpi"><div class="v">${num(S.pts_esperados)??"–"}</div><div class="l">pontos esperados</div></div></div>`;
  return h;
}

// Toggle para carregar mais jogos
window.toggleTeamGames = function(team){
  const teamState = window.__teamState || (window.__teamState = {});
  if(!teamState[team]) teamState[team] = {showAll: false};
  teamState[team].showAll = !teamState[team].showAll;
  draw();
};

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
  return teamBanner(team)+teamPanel(team);
}
function bindTeamButtons(){const b=document.getElementById("pick");if(b)b.onclick=()=>openTeamDialog(false)}

/* ==================== FANTASY (Premier League MVP) ==================== */
// Configuração
const FANTASY_KEY = "radar_fantasy";
const BUDGET = 100.0; // milhões
const FORMATION_RULES = {GR: {min: 1, max: 1}, DEF: {min: 3, max: 5}, MED: {min: 2, max: 5}, AVA: {min: 1, max: 3}};
const MAX_PER_CLUB = 3;

// Ligas disponíveis no Fantasy (carregadas dinamicamente de ligas.json)
// Estrutura: {id_bzzoiro, nome, pais, epoca_atual, fantasy_id, fantasy_short}
// O array abaixo é fallback caso ligas.json não carregue
const FANTASY_LEAGUES = [
    {id: 39, name: "Premier League", short: "PL", fantasy_id: 39},
    {id: 140, name: "La Liga", short: "LL", fantasy_id: 140},
    {id: 135, name: "Serie A", short: "SA", fantasy_id: 135},
    {id: 78, name: "Bundesliga", short: "BL", fantasy_id: 78},
    {id: 61, name: "Ligue 1", short: "FL", fantasy_id: 61},
    {id: 94, name: "Liga Portugal", short: "LP", fantasy_id: 94},
    {id: 88, name: "Eredivisie", short: "ED", fantasy_id: 88}
];

// Positions mapping Bzzoiro -> Fantasy
const POS_MAP = {G: "GR", D: "DEF", M: "MED", A: "AVA"};

// Preços base por posição (médias de mercado, ajustados depois por rating)
const BASE_PRICES = {GR: 4.5, DEF: 5.0, MED: 6.5, AVA: 7.5};

// Pontuação fantasy
const FANTASY_POINTS = {
  appearance_1_59: 1,
  appearance_60_plus: 2,
  goal_GR: 6, goal_DEF: 6, goal_MED: 5, goal_AVA: 4,
  assist: 3,
  clean_sheet_GR: 4, clean_sheet_DEF: 4, clean_sheet_MED: 1,
  saves_3: 1, // 3 defesas = 1pt (GR)
  yellow_card: -1,
  red_card: -3,
  own_goal: -2,
  penalty_missed: -2,
  captain_multiplier: 2
};

// Cache dos dados estáticos (carregados dos ficheiros JSON do GitHub Actions)
let FANTASY_LEAGUES_CACHE = null;
let FANTASY_TEAMS_CACHE = null;
let FANTASY_PLAYERS_CACHE = null;

// ===== NORMALIZADORES DE DADOS (corrigem bug "undefined") =====
// Normaliza equipa do JSON (equipas.json)
function normalizeTeam(t) {
  return {
    id: t.id_bzzoiro,
    name: t.nome,
    shortName: t.short_name,
    leagueId: t.liga_id,
    normalizedName: t.nome_normalizado
  };
}

// Normaliza jogador do JSON (jogadores.json) - recebe team para shortName
function normalizePlayer(p, team) {
  return {
    id: p.id_bzzoiro,
    name: p.nome,
    position: POS_MAP[p.posicao_bz] || "MED",
    bzPosition: p.posicao_bz,
    teamId: p.equipa_id,
    teamName: p.equipa,
    teamShort: team?.shortName || "",
    leagueId: p.liga_id,
    jersey: p.camisola,
    nationality: p.nacionalidade,
    rating: p.rating,
    marketValue: p.valor_mercado,
    photo: p.tem_foto ? `https://sports.bzzoiro.com/img/player/${p.id_bzzoiro}/` : null,
    temFoto: p.tem_foto
  };
}

// Normaliza liga do JSON (ligas.json)
function normalizeLeague(l) {
  return {
    id: l.id_bzzoiro,
    name: l.nome,
    country: l.pais,
    currentSeason: l.epoca_atual,
    fantasyId: l.fantasy_id,
    fantasyShort: l.fantasy_short
  };
}

// Load fantasy team from localStorage
function loadFantasyTeam() {
  try {
    const data = localStorage.getItem(FANTASY_KEY);
    return data ? JSON.parse(data) : {players: [], captainId: null, budget: BUDGET, updated: null};
  } catch (e) {
    return {players: [], captainId: null, budget: BUDGET, updated: null};
  }
}

// Save fantasy team to localStorage
function saveFantasyTeam(team) {
  try {
    team.updated = new Date().toISOString();
    localStorage.setItem(FANTASY_KEY, JSON.stringify(team));
    return true;
  } catch (e) {
    console.error("Erro a guardar equipa fantasy:", e);
    return false;
  }
}

// Carrega ligas do ficheiro JSON estático (gerado pelo GitHub Actions)
async function loadLeaguesFromJSON() {
  if (FANTASY_LEAGUES_CACHE) return FANTASY_LEAGUES_CACHE;

  try {
    const base = ON_PAGES ? `https://raw.githubusercontent.com/${REPO}/main/jogadores/` : "jogadores/";
    const resp = await fetchWithTimeout(base + "ligas.json?t=" + Math.floor(Date.now()/60000), {}, 10000);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    FANTASY_LEAGUES_CACHE = data;
    return data;
  } catch (e) {
    console.warn("[Fantasy] Erro a carregar ligas.json:", e);
    return [];
  }
}

// Carrega equipas do ficheiro JSON estático
async function loadTeamsFromJSON(leagueId) {
  const cacheKey = `teams_${leagueId}`;
  if (FANTASY_TEAMS_CACHE && FANTASY_TEAMS_CACHE[cacheKey]) {
    return FANTASY_TEAMS_CACHE[cacheKey];
  }

  try {
    const base = ON_PAGES ? `https://raw.githubusercontent.com/${REPO}/main/jogadores/` : "jogadores/";
    const resp = await fetchWithTimeout(base + "equipas.json?t=" + Math.floor(Date.now()/60000), {}, 10000);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const allTeams = await resp.json();
    // Filtrar por liga
    const teams = allTeams.filter(t => t.liga_id === leagueId);
    if (!FANTASY_TEAMS_CACHE) FANTASY_TEAMS_CACHE = {};
    FANTASY_TEAMS_CACHE[cacheKey] = teams;
    return teams;
  } catch (e) {
    console.warn("[Fantasy] Erro a carregar equipas.json:", e);
    return [];
  }
}

// Carrega jogadores do ficheiro JSON estático
async function loadPlayersFromJSON(leagueId) {
  const cacheKey = `players_${leagueId}`;
  if (FANTASY_PLAYERS_CACHE && FANTASY_PLAYERS_CACHE[cacheKey]) {
    return FANTASY_PLAYERS_CACHE[cacheKey];
  }

  try {
    const base = ON_PAGES ? `https://raw.githubusercontent.com/${REPO}/main/jogadores/` : "jogadores/";
    const resp = await fetchWithTimeout(base + "jogadores.json?t=" + Math.floor(Date.now()/60000), {}, 10000);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const allPlayers = await resp.json();
    // Filtrar por liga
    const players = allPlayers.filter(p => p.liga_id === leagueId);
    if (!FANTASY_PLAYERS_CACHE) FANTASY_PLAYERS_CACHE = {};
    FANTASY_PLAYERS_CACHE[cacheKey] = players;
    return players;
  } catch (e) {
    console.warn("[Fantasy] Erro a carregar jogadores.json:", e);
    return [];
  }
}

// Verifica se os dados da Fantasy estão disponíveis
async function checkFantasyDataAvailable() {
  const leagues = await loadLeaguesFromJSON();
  return leagues.length > 0;
}

// Substitui loadLeagueTeams - lê do JSON estático + normaliza
async function loadLeagueTeams(leagueId) {
  console.log("[Fantasy] loadLeagueTeams called for leagueId:", leagueId);
  const teams = await loadTeamsFromJSON(leagueId);
  const normalized = teams.map(normalizeTeam);
  console.log("[Fantasy] loadLeagueTeams returned", normalized?.length, "teams for leagueId:", leagueId);
  return normalized;
}

// Load all teams for all fantasy leagues (do JSON)
async function loadAllLeagueTeams() {
  console.log("[Fantasy] loadAllLeagueTeams called");
  const allTeams = [];

  // Carregar ligas do JSON dinâmico (ligas.json)
  const leaguesFromJSON = await loadLeaguesFromJSON();
  console.log("[Fantasy] Ligas do JSON:", leaguesFromJSON?.length);

  // Usar ligas do JSON se disponíveis, senão fallback para FANTASY_LEAGUES
  const leaguesToUse = (leaguesFromJSON && leaguesFromJSON.length > 0) ? leaguesFromJSON : FANTASY_LEAGUES;

  for (const league of leaguesToUse) {
    // Normalizar liga
    const normLeague = normalizeLeague(league);
    const leagueId = normLeague.id;
    const leagueName = normLeague.name;
    const leagueShort = normLeague.fantasyShort;
    const fantasyId = normLeague.fantasyId;

    console.log("[Fantasy] Loading teams for", leagueName, "(Bzzoiro ID:", leagueId, ", Fantasy ID:", fantasyId, ")");
    const teams = await loadLeagueTeams(leagueId);
    console.log("[Fantasy] loadLeagueTeams returned", teams?.length, "teams for", leagueName);
    if (!teams || teams.length === 0) {
      console.warn("[Fantasy] No teams returned for", leagueName, "(ID:", leagueId, ")");
    }
    allTeams.push(...teams.map(t => ({...t, leagueId: fantasyId, leagueName: leagueName, leagueShort: leagueShort})));
  }
  console.log("[Fantasy] loadAllLeagueTeams returning", allTeams.length, "teams");
  return allTeams;
}

// Load all players from all fantasy leagues (do JSON)
async function loadAllLeaguePlayers() {
  console.log("[Fantasy] loadAllLeaguePlayers called");
  const teams = await loadAllLeagueTeams();
  console.log("[Fantasy] loadAllLeagueTeams returned", teams?.length, "teams");
  const allPlayers = [];

  for (const team of teams) {
    console.log("[Fantasy] Loading squad for", team.name, "(ID:", team.id, ")");
    const players = await loadPlayersFromJSON(team.leagueId);
    const teamPlayers = players.filter(p => p.equipa_id === team.id);
    console.log("[Fantasy] loadPlayersFromJSON returned", teamPlayers?.length, "players for", team.name);
    for (const p of teamPlayers) {
      const normalized = normalizePlayer(p, team);
      // Calculate price using normalized player
      const price = calculatePlayerPrice(normalized);
      allPlayers.push({...normalized, price});
    }
  }
  console.log("[Fantasy] loadAllLeaguePlayers returning", allPlayers.length, "players");
  return allPlayers;
}

// Mantém jogadorFoto para pedir fotos directamente à Bzzoiro (sem chave)
async function jogadorFoto(idBzzoiro, nome, equipa) {
  if (idBzzoiro) {
    return `https://sports.bzzoiro.com/img/player/${idBzzoiro}/`;
  }
  return null;
}

// Calculate player price based on position and rating
// player.position should already be Fantasy position (GR, DEF, MED, AVA)
function calculatePlayerPrice(player) {
  const pos = player.position || "MED"; // already normalized
  let price = BASE_PRICES[pos] || 5.0;

  // Adjust by rating (60-90 scale)
  if (player.rating) {
    const ratingFactor = (player.rating - 60) / 30; // 0 to 1
    price *= (0.7 + ratingFactor * 0.6); // 0.7 to 1.3
  }

  // Market value adjustment (handles both marketValue and market_value_eur)
  const mv = player.marketValue || player.market_value_eur;
  if (mv) {
    const mvMillions = mv / 1e6;
    price = Math.max(price, mvMillions * 0.5); // at least half market value
  }

  return Math.round(price * 10) / 10; // 1 decimal
}

// Calculate fantasy points for a player in a match
function calculateFantasyPoints(stat, playerPosition) {
  if (!stat || !stat.minutes_played || stat.minutes_played === 0) return 0;

  let pts = 0;
  const pos = playerPosition;
  const mins = stat.minutes_played;

  // Appearance
  if (mins >= 60) pts += FANTASY_POINTS.appearance_60_plus;
  else if (mins > 0) pts += FANTASY_POINTS.appearance_1_59;

  // Goals
  const goals = stat.goals || 0;
  if (goals > 0) {
    const goalPts = pos === "GR" ? FANTASY_POINTS.goal_GR :
                    pos === "DEF" ? FANTASY_POINTS.goal_DEF :
                    pos === "MED" ? FANTASY_POINTS.goal_MED : FANTASY_POINTS.goal_AVA;
    pts += goals * goalPts;
  }

  // Assists
  const assists = stat.goal_assist || 0;
  pts += assists * FANTASY_POINTS.assist;

  // Clean sheet (only if played 60+ mins)
  if (mins >= 60 && (stat.goals_conceded || 0) === 0) {
    if (pos === "GR" || pos === "DEF") pts += FANTASY_POINTS.clean_sheet_GR;
    else if (pos === "MED") pts += FANTASY_POINTS.clean_sheet_MED;
  }

  // Saves (3 saves = 1pt for GK)
  if (pos === "GR") {
    const saves = stat.saves || 0;
    pts += Math.floor(saves / 3) * FANTASY_POINTS.saves_3;
  }

  // Cards
  pts += (stat.yellow_card || 0) * FANTASY_POINTS.yellow_card;
  pts += (stat.red_card || 0) * FANTASY_POINTS.red_card;

  // Own goal
  pts += (stat.own_goal || 0) * FANTASY_POINTS.own_goal;

  // Penalty missed
  pts += (stat.penalty_missed || 0) * FANTASY_POINTS.penalty_missed;

  return pts;
}

// ==================== SUPABASE AUTH (Fantasy) ====================
let supabaseClient = null;
let currentUser = null;

async function initSupabase() {
  if (supabaseClient) return supabaseClient;
  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
    console.warn("[Supabase] Chaves não configuradas em config.js");
    return null;
  }
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    supabaseClient = createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

    // Verifica sessão atual
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) currentUser = session.user;

    // Listener para mudanças de auth
    supabaseClient.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      console.log("[Supabase] Auth state:", event, currentUser?.email);
      renderFantasyHub(); // Re-render para atualizar UI
    });

    return supabaseClient;
  } catch (e) {
    console.error("[Supabase] Erro a inicializar:", e);
    return null;
  }
}

async function loginWithGoogle() {
  const client = await initSupabase();
  if (!client) return;
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + window.location.pathname }
  });
  if (error) console.error("[Supabase] Login error:", error);
}

async function loginWithApple() {
  const client = await initSupabase();
  if (!client) return;
  const { error } = await client.auth.signInWithOAuth({
    provider: "apple",
    options: { redirectTo: window.location.origin + window.location.pathname }
  });
  if (error) console.error("[Supabase] Apple login error:", error);
}

async function signUpWithEmail(email, password, nickname) {
  const client = await initSupabase();
  if (!client) return { error: "Supabase não inicializado" };

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: { nickname },
      emailRedirectTo: window.location.origin + window.location.pathname
    }
  });

  if (error) return { error: error.message };

  // Se confirmação de email estiver desligada no Supabase, session já vem preenchida
  // Se estiver ligada, session será null até confirmar o email
  return { user: data.user, session: data.session, needsConfirmation: !data.session };
}

async function signInWithEmail(email, password) {
  const client = await initSupabase();
  if (!client) return { error: "Supabase não inicializado" };

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password
  });

  if (error) return { error: error.message };
  return { user: data.user, session: data.session };
}

async function logout() {
  const client = await initSupabase();
  if (!client) return;
  await client.auth.signOut();
  currentUser = null;
}

async function deleteAccount() {
  if (!confirm("Apagar a tua conta? Isto remove o teu perfil, equipas e dados de ligas. Não pode ser desfeito.")) return;
  if (!confirm("Tens a certeza? Todos os teus dados serão apagados permanentemente.")) return;

  const client = await initSupabase();
  if (!client || !currentUser) return;

  try {
    // Apaga dados do utilizador (RLS garante que só apaga o seu)
    await client.from("equipas_fantasy").delete().eq("utilizador", currentUser.id);
    await client.from("membros_liga").delete().eq("utilizador", currentUser.id);
    await client.from("perfis").delete().eq("id", currentUser.id);

    // Apaga utilizador do Auth via Edge Function (valida a sessão no servidor; só apaga a própria conta)
    const { data: sess } = await client.auth.getSession()
    const accessToken = sess && sess.session ? sess.session.access_token : ""
    if (!accessToken) throw new Error("Sessão expirada. Entra outra vez e tenta de novo.")
    const response = await fetch(`${window.SUPABASE_URL}/functions/v1/delete-user`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": window.SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${accessToken}`,
      },
      body: "{}",
    })

    const result = await response.json()
    if (!response.ok) {
      console.warn("[Supabase] Erro ao apagar auth user:", result.error)
    }

    currentUser = null
    localStorage.removeItem("radar_fantasy")
    renderFantasyHub()
    alert("Conta apagada com sucesso.")
  } catch (e) {
    console.error("[Supabase] Erro a apagar conta:", e)
    alert("Erro a apagar conta: " + e.message)
  }
}

async function ensureProfile(nickname) {
  const client = await initSupabase();
  if (!client || !currentUser) return false;

  const { error } = await client.from("perfis").upsert({
    id: currentUser.id,
    alcunha: nickname,
    criado_em: new Date().toISOString()
  }, { onConflict: "id" });

  if (error) {
    console.error("[Supabase] Erro a criar perfil:", error);
    return false;
  }
  return true;
}

async function syncTeamToSupabase(team) {
  const client = await initSupabase();
  if (!client || !currentUser) return false;

  const jornada = 1; // TODO: calcular jornada atual
  const { error } = await client.from("equipas_fantasy").upsert({
    utilizador: currentUser.id,
    jornada: jornada,
    jogadores: team.players.map(p => ({ id: p.id, name: p.name, position: p.position, price: p.price, teamId: p.teamId, teamName: p.teamName })),
    capitao: team.captainId,
    fechada_em: null
  }, { onConflict: "utilizador,jornada" });

  if (error) {
    console.error("[Supabase] Erro a sincronizar equipa:", error);
    return false;
  }
  return true;
}

async function loadTeamFromSupabase() {
  const client = await initSupabase();
  if (!client || !currentUser) return null;

  const jornada = 1; // TODO: calcular jornada atual
  const { data, error } = await client.from("equipas_fantasy")
    .select("*")
    .eq("utilizador", currentUser.id)
    .eq("jornada", jornada)
    .single();

  if (error || !data) return null;

  return {
    players: data.jogadores || [],
    captainId: data.capitao,
    budget: BUDGET,
    updated: data.fechada_em || data.created_at
  };
}

// ==================== FANTASY AUTH UI ====================
function renderFantasyAuth() {
  if (!currentUser) {
    return `
      <div class="card" style="margin-bottom:16px">
        <div style="text-align:center;margin-bottom:20px">
          <div style="font-size:32px;margin-bottom:8px">🔐</div>
          <div style="font-weight:700;font-size:18px;margin-bottom:4px">Entrar no Fantasy</div>
          <div class="muted" style="font-size:13px">Guarda a tua equipa na nuvem, acede em qualquer dispositivo e participa em ligas privadas.</div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          <button class="btn" onclick="openAuthModal('login')" style="display:inline-flex;align-items:center;justify-content:center;gap:10px">
            <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <span>Continuar com Google</span>
          </button>

          <button class="btn" onclick="loginWithApple()" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;background:#000;color:#fff;border-color:#000">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.56c-.96.64-1.75 1.5-2.74 2.17C12.04 22.69 7.92 22.5 6 21.35c-.2-.13-.39-.29-.58-.47C4.22 18.8 2.13 13.52 2.23 10.67c.02-.63.07-1.27.17-1.9.06-.35.16-.72.26-1.1.14-.55.3-1.03.48-1.42.03-.06.07-.12.1-.18.03-.07.07-.13.1-.2l.06-.12c.05-.1.13-.21.23-.32.15-.17.3-.32.47-.46.26-.23.53-.44.81-.63.5-.33.9-.68 1.23-1.1.2-.23.38-.46.53-.7.16-.25.29-.5.39-.75.13-.32.23-.66.29-1 .07-.43.09-.86.06-1.29-.03-.44-.1-.87-.2-1.29-.1-.42-.25-.83-.43-1.23-.22-.49-.47-.95-.76-1.37-.28-.4-.58-.78-.91-1.13-.33-.34-.69-.63-1.08-.87-.6-.35-1.23-.57-1.88-.61-.64-.05-1.25.19-1.77.53C7.58 3.48 8.81 3.26 9.88 3.17c.73-.06 1.48.03 2.22.25.76.22 1.5.56 2.19 1.02.69.45 1.32 1.02 1.84 1.68.58.73 1.01 1.56 1.25 2.47.16.62.23 1.26.22 1.92 0 .69-.08 1.36-.22 1.98-.17.77-.46 1.47-.88 2.05-.44.61-.97 1.09-1.58 1.45-.61.36-1.23.6-1.87.7-.81.11-1.6.05-2.28-.14-.66-.19-1.26-.5-1.77-.89-.44-.34-.79-.76-1.04-1.24-.26-.49-.37-1.02-.32-1.56.05-.5.2-1 .43-1.46.3-.59.74-1.08 1.29-1.44.61-.39 1.27-.64 1.97-.75.82-.12 1.65.02 2.46.39 1 .48 1.86 1.27 2.49 2.27.68 1.06 1.1 2.34 1.1 3.69 0 1.18-.24 2.29-.66 3.31-.53 1.29-1.27 2.42-2.16 3.3-.82.82-1.8 1.42-2.95 1.76z"/></svg>
            <span>Continuar com Apple</span>
          </button>

          <div style="display:flex;align-items:center;gap:10px;margin:10px 0">
            <div style="flex:1;border-top:1px solid var(--line)"></div>
            <span class="muted" style="font-size:12px;white-space:nowrap">ou</span>
            <div style="flex:1;border-top:1px solid var(--line)"></div>
          </div>

          <button class="btn sec" onclick="openAuthModal('login')" style="display:inline-flex;align-items:center;justify-content:center;gap:8px">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,14 22,22"/></svg>
            <span>Entrar com Email</span>
          </button>

          <button class="btn sec" onclick="openAuthModal('signup')" style="display:inline-flex;align-items:center;justify-content:center;gap:8px">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="15" y2="11"/></svg>
            <span>Criar conta</span>
          </button>
        </div>

        <div class="muted" style="margin-top:12px;font-size:12px;text-align:center">Sem spam. A tua alcunha é o único dado público.</div>
      </div>
    `;
  }

  // Utilizador logado
  return `
    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:44px;height:44px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px">${(currentUser.email || "U")[0].toUpperCase()}</div>
          <div>
            <div style="font-weight:700">${escHtml(currentUser.email)}</div>
            <div class="muted" style="font-size:12px">Alcunha: <span id="userNickname">a carregar...</span></div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn sec" onclick="syncLocalToSupabase()" title="Migra equipa do localStorage para a nuvem">☁️ Sincronizar</button>
          <button class="btn sec" onclick="logout()">🚪 Sair</button>
          <button class="btn sec" style="color:var(--bad)" onclick="deleteAccount()">🗑️ Apagar conta</button>
        </div>
      </div>
    </div>
  `;
}

async function loadUserNickname() {
  const client = await initSupabase();
  if (!client || !currentUser) return;
  const { data } = await client.from("perfis").select("alcunha").eq("id", currentUser.id).single();
  const el = document.getElementById("userNickname");
  if (el && data) el.textContent = data.alcunha || "—";
  else if (el) el.textContent = "—";
}

// ==================== AUTH MODAL ====================
let authModalMode = 'login'; // 'login' | 'signup'

function openAuthModal(mode) {
  authModalMode = mode;
  const dlg = document.getElementById("dlg");

  if (mode === 'login') {
    dlg.innerHTML = `
      <form class="news-modal-form" style="padding:24px" onsubmit="handleAuthSubmit(event)">
        <button class="btn sec" style="position:absolute;top:12px;right:12px" type="button" onclick="document.getElementById('dlg').close()">✕</button>
        <h2 style="margin:0 0 8px;text-align:center">Entrar na conta</h2>
        <p class="muted" style="text-align:center;margin-bottom:20px">Acede à tua equipa Fantasy e ligas privadas</p>

        <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px">
          <button class="btn" type="button" onclick="loginWithGoogle()" style="display:inline-flex;align-items:center;justify-content:center;gap:10px">
            <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <span>Continuar com Google</span>
          </button>
          <button class="btn" type="button" onclick="loginWithApple()" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;background:#000;color:#fff;border-color:#000">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.56c-.96.64-1.75 1.5-2.74 2.17C12.04 22.69 7.92 22.5 6 21.35c-.2-.13-.39-.29-.58-.47C4.22 18.8 2.13 13.52 2.23 10.67c.02-.63.07-1.27.17-1.9.06-.35.16-.72.26-1.1.14-.55.3-1.03.48-1.42.03-.06.07-.12.1-.18.03-.07.07-.13.1-.2l.06-.12c.05-.1.13-.21.23-.32.15-.17.3-.32.47-.46.26-.23.53-.44.81-.63.5-.33.9-.68 1.23-1.1.2-.23.38-.46.53-.7.16-.25.29-.5.39-.75.13-.32.23-.66.29-1 .07-.43.09-.86.06-1.29-.03-.44-.1-.87-.2-1.29-.1-.42-.25-.83-.43-1.23-.22-.49-.47-.95-.76-1.37-.28-.4-.58-.78-.91-1.13-.33-.34-.69-.63-1.08-.87-.6-.35-1.23-.57-1.88-.61-.64-.05-1.25.19-1.77.53C7.58 3.48 8.81 3.26 9.88 3.17c.73-.06 1.48.03 2.22.25.76.22 1.5.56 2.19 1.02.69.45 1.32 1.02 1.84 1.68.58.73 1.01 1.56 1.25 2.47.16.62.23 1.26.22 1.92 0 .69-.08 1.36-.22 1.98-.17.77-.46 1.47-.88 2.05-.44.61-.97 1.09-1.58 1.45-.61.36-1.23.6-1.87.7-.81.11-1.6.05-2.28-.14-.66-.19-1.26-.5-1.77-.89-.44-.34-.79-.76-1.04-1.24-.26-.49-.76-1.02-.76-1.56.05-.5.2-1 .43-1.46.3-.59.74-1.08 1.29-1.44.61-.39 1.27-.64 1.97-.75.82-.12 1.65.02 2.46.39 1 .48 1.86 1.27 2.49 2.27.68 1.06 1.1 2.34 1.1 3.69 0 1.18-.24 2.29-.66 3.31-.53 1.29-1.27 2.42-2.16 3.3-.82.82-1.8 1.42-2.95 1.76z"/></svg>
            <span>Continuar com Apple</span>
          </button>
        </div>

        <div style="display:flex;align-items:center;gap:10px;margin:16px 0">
          <div style="flex:1;border-top:1px solid var(--line)"></div>
          <span class="muted" style="font-size:12px;white-space:nowrap">ou entra com email</span>
          <div style="flex:1;border-top:1px solid var(--line)"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <label style="font-size:13px;color:var(--muted)">Email</label>
          <input type="email" id="authEmail" placeholder="tu@email.com" required autocomplete="email" style="width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">

          <label style="font-size:13px;color:var(--muted)">Palavra-passe</label>
          <input type="password" id="authPassword" placeholder="••••••••" required autocomplete="current-password" style="width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">

          <button class="btn" type="submit" style="margin-top:8px">Entrar</button>
        </div>

        <p class="muted" style="text-align:center;margin-top:16px;font-size:13px">Ainda não tens conta? <button type="button" class="btn sec" onclick="openAuthModal('signup')" style="background:none;border:none;padding:0;color:var(--accent);font-weight:700">Criar conta</button></p>

        <div id="authMsg" class="msg" style="min-height:20px;text-align:center"></div>
      </form>
    `;
  } else {
    dlg.innerHTML = `
      <form class="news-modal-form" style="padding:24px" onsubmit="handleAuthSubmit(event)">
        <button class="btn sec" style="position:absolute;top:12px;right:12px" type="button" onclick="document.getElementById('dlg').close()">✕</button>
        <h2 style="margin:0 0 8px;text-align:center">Criar conta</h2>
        <p class="muted" style="text-align:center;margin-bottom:20px">Junta-te ao Fantasy e cria as tuas ligas privadas</p>

        <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px">
          <button class="btn" type="button" onclick="loginWithGoogle()" style="display:inline-flex;align-items:center;justify-content:center;gap:10px">
            <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <span>Continuar com Google</span>
          </button>
          <button class="btn" type="button" onclick="loginWithApple()" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;background:#000;color:#fff;border-color:#000">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.56c-.96.64-1.75 1.5-2.74 2.17C12.04 22.69 7.92 22.5 6 21.35c-.2-.13-.39-.29-.58-.47C4.22 18.8 2.13 13.52 2.23 10.67c.02-.63.07-1.27.17-1.9.06-.35.16-.72.26-1.1.14-.55.3-1.03.48-1.42.03-.06.07-.12.1-.18.03-.07.07-.13.1-.2l.06-.12c.05-.1.13-.21.23-.32.15-.17.3-.32.47-.46.26-.23.53-.44.81-.63.5-.33.9-.68 1.23-1.1.2-.23.38-.46.53-.7.16-.25.29-.5.39-.75.13-.32.23-.66.29-1 .07-.43.09-.86.06-1.29-.03-.44-.1-.87-.2-1.29-.1-.42-.25-.83-.43-1.23-.22-.49-.47-.95-.76-1.37-.28-.4-.58-.78-.91-1.13-.33-.34-.69-.63-1.08-.87-.6-.35-1.23-.57-1.88-.61-.64-.05-1.25.19-1.77.53C7.58 3.48 8.81 3.26 9.88 3.17c.73-.06 1.48.03 2.22.25.76.22 1.5.56 2.19 1.02.69.45 1.32 1.02 1.84 1.68.58.73 1.01 1.56 1.25 2.47.16.62.23 1.26.22 1.92 0 .69-.08 1.36-.22 1.98-.17.77-.46 1.47-.88 2.05-.44.61-.97 1.09-1.58 1.45-.61.36-1.23.6-1.87.7-.81.11-1.6.05-2.28-.14-.66-.19-1.26-.5-1.77-.89-.44-.34-.79-.76-1.04-1.24-.26-.49-.76-1.02-.76-1.56.05-.5.2-1 .43-1.46.3-.59.74-1.08 1.29-1.44.61-.39 1.27-.64 1.97-.75.82-.12 1.65.02 2.46.39 1 .48 1.86 1.27 2.49 2.27.68 1.06 1.1 2.34 1.1 3.69 0 1.18-.24 2.29-.66 3.31-.53 1.29-1.27 2.42-2.16 3.3-.82.82-1.8 1.42-2.95 1.76z"/></svg>
            <span>Continuar com Apple</span>
          </button>
        </div>

        <div style="display:flex;align-items:center;gap:10px;margin:16px 0">
          <div style="flex:1;border-top:1px solid var(--line)"></div>
          <span class="muted" style="font-size:12px;white-space:nowrap">ou cria conta com email</span>
          <div style="flex:1;border-top:1px solid var(--line)"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <label style="font-size:13px;color:var(--muted)">Alcunha (3-20 chars, letras/números/espaço/_)</label>
          <input type="text" id="authNickname" placeholder="A tua alcunha" required minlength="3" maxlength="20" pattern="[\w\s]+" style="width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">

          <label style="font-size:13px;color:var(--muted)">Email</label>
          <input type="email" id="authEmail" placeholder="tu@email.com" required autocomplete="email" style="width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">

          <label style="font-size:13px;color:var(--muted)">Palavra-passe (mín. 6 chars)</label>
          <input type="password" id="authPassword" placeholder="••••••••" required minlength="6" autocomplete="new-password" style="width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">

          <label style="font-size:13px;color:var(--muted)">Confirmar palavra-passe</label>
          <input type="password" id="authPasswordConfirm" placeholder="••••••••" required minlength="6" autocomplete="new-password" style="width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">

          <button class="btn" type="submit" style="margin-top:8px">Criar conta</button>
        </div>

        <p class="muted" style="text-align:center;margin-top:16px;font-size:13px">Já tens conta? <button type="button" class="btn sec" onclick="openAuthModal('login')" style="background:none;border:none;padding:0;color:var(--accent);font-weight:700">Entrar</button></p>

        <div id="authMsg" class="msg" style="min-height:20px;text-align:center"></div>
      </form>
    `;
  }

  dlg.showModal();
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const msgEl = document.getElementById("authMsg");
  msgEl.textContent = "";
  msgEl.className = "msg";

  const email = document.getElementById("authEmail")?.value?.trim();
  const password = document.getElementById("authPassword")?.value;

  if (authModalMode === 'signup') {
    const nickname = document.getElementById("authNickname")?.value?.trim();
    const passwordConfirm = document.getElementById("authPasswordConfirm")?.value;

    if (!nickname) { msgEl.textContent = "Alcunha obrigatória"; msgEl.className = "msg err"; return; }
    if (nickname.length < 3 || nickname.length > 20 || !/^[\w\s]+$/.test(nickname)) { msgEl.textContent = "Alcunha inválida (3-20 chars, letras/números/espaço/_)"; msgEl.className = "msg err"; return; }
    if (!email) { msgEl.textContent = "Email obrigatório"; msgEl.className = "msg err"; return; }
    if (!password || password.length < 6) { msgEl.textContent = "Palavra-passe muito curta (mín. 6)"; msgEl.className = "msg err"; return; }
    if (password !== passwordConfirm) { msgEl.textContent = "Palavras-passe não coincidem"; msgEl.className = "msg err"; return; }

    msgEl.textContent = "A criar conta...";
    msgEl.className = "msg";

    const result = await signUpWithEmail(email, password, nickname);
    if (result.error) {
      msgEl.textContent = result.error;
      msgEl.className = "msg err";
      return;
    }

    if (result.needsConfirmation) {
      msgEl.textContent = "Conta criada! Verifica o teu email para confirmar.";
      msgEl.className = "msg ok";
      setTimeout(() => openAuthModal('login'), 3000);
    } else {
      msgEl.textContent = "Conta criada e sessão iniciada! ✅";
      msgEl.className = "msg ok";
      setTimeout(() => {
        document.getElementById('dlg').close();
        renderFantasyHub();
      }, 1500);
    }
  } else {
    if (!email) { msgEl.textContent = "Email obrigatório"; msgEl.className = "msg err"; return; }
    if (!password) { msgEl.textContent = "Palavra-passe obrigatória"; msgEl.className = "msg err"; return; }

    msgEl.textContent = "A entrar...";
    msgEl.className = "msg";

    const result = await signInWithEmail(email, password);
    if (result.error) {
      msgEl.textContent = result.error;
      msgEl.className = "msg err";
      return;
    }

    msgEl.textContent = "Sessão iniciada! ✅";
    msgEl.className = "msg ok";
    setTimeout(() => {
      document.getElementById('dlg').close();
      renderFantasyHub();
    }, 1000);
  }
}

async function syncLocalToSupabase() {
  const team = loadFantasyTeam();
  if (!team || !team.players.length) {
    alert("Nenhuma equipa local para sincronizar.");
    return;
  }
  if (!currentUser) {
    alert("Tens de estar logado para sincronizar.");
    return;
  }

  // Primeiro garante perfil (pede alcunha se não tiver)
  let nickname = prompt("Qual a tua alcunha? (3-20 caracteres, letras/números/espaço/_ )");
  if (!nickname) return;
  if (nickname.length < 3 || nickname.length > 20 || !/^[\w\s]+$/.test(nickname)) {
    alert("Alcunha inválida. 3-20 caracteres, só letras, números, espaço e _");
    return;
  }

  const ok = await ensureProfile(nickname);
  if (!ok) { alert("Erro a criar perfil."); return; }

  const synced = await syncTeamToSupabase(team);
  if (synced) {
    alert("Equipa sincronizada com a nuvem! ✅");
    loadUserNickname();
  } else {
    alert("Erro a sincronizar equipa.");
  }
}

// ==================== FANTASY - A Minha Equipa (sub-secção) ====================
async function renderFantasyMyTeam() {
  await initSupabase(); // Inicializa Supabase auth

  const team = loadFantasyTeam();

  // Carregar ligas do JSON primeiro (para popular filtro)
  const leaguesFromJSON = await loadLeaguesFromJSON();
  console.log("[Fantasy] Ligas do JSON:", leaguesFromJSON?.length);

  // Carregar jogadores se não estiverem em cache
  if (!window.FANTASY_ALL_PLAYERS || window.FANTASY_ALL_PLAYERS.length === 0) {
    document.getElementById("fantasy").innerHTML = `
      <div class="lead" style="text-align:center;padding:40px">
        <div style="font-size:32px">⚽</div>
        <div class="muted" style="margin-top:8px">A carregar jogadores de todas as ligas…</div>
        <div class="muted" style="margin-top:4px;font-size:12px">A ler ficheiros JSON (gerados pelo GitHub Actions)...</div>
      </div>
    `;
    try {
      console.log("[Fantasy] Calling loadAllLeaguePlayers...");
      window.FANTASY_ALL_PLAYERS = await loadAllLeaguePlayers();
      console.log("[Fantasy] loadAllLeaguePlayers returned", window.FANTASY_ALL_PLAYERS?.length, "players");
    } catch (e) {
      console.error("Erro ao carregar jogadores:", e);
      document.getElementById("fantasy").innerHTML = `
        <div class="lead" style="text-align:center;padding:40px">
          <div style="font-size:32px">⚠️</div>
          <div class="muted" style="margin-top:8px">Erro ao carregar jogadores</div>
          <div class="muted" style="margin-top:4px;font-size:12px">${escHtml(e.message || e)}</div>
          <button class="btn sec" style="margin-top:16px" onclick="renderFantasyHub()">Tentar novamente</button>
        </div>
      `;
      return;
    }
  }

  const players = window.FANTASY_ALL_PLAYERS || [];
  const myPlayerIds = new Set(team.players.map(p => p.id));
  const myCaptainId = team.captainId;
  const currentLeague = team.league || "all";

  // Filters
  const posFilter = document.getElementById("fantasyPosFilter")?.value || "all";
  const teamFilter = document.getElementById("fantasyTeamFilter")?.value || "all";
  const leagueFilter = document.getElementById("fantasyLeagueFilter")?.value || currentLeague;
  const searchFilter = document.getElementById("fantasySearch")?.value?.toLowerCase() || "";
  const showOnlyAvailable = document.getElementById("fantasyShowMine")?.checked || false;

  // Filter players
  let displayPlayers = players.filter(p => {
    if (posFilter !== "all" && p.position !== posFilter) return false;
    if (teamFilter !== "all" && p.teamName !== teamFilter) return false;
    if (leagueFilter !== "all" && p.leagueId !== leagueFilter) return false;
    if (searchFilter && !p.name.toLowerCase().includes(searchFilter)) return false;
    if (showOnlyAvailable && myPlayerIds.has(p.id)) return false;
    return true;
  });

  // Sort: my players first, then by position, then by price desc
  displayPlayers.sort((a, b) => {
    const aMine = myPlayerIds.has(a.id);
    const bMine = myPlayerIds.has(b.id);
    if (aMine !== bMine) return bMine - aMine;
    const posOrder = {GR: 0, DEF: 1, MED: 2, AVA: 3};
    if (posOrder[a.position] !== posOrder[b.position]) return posOrder[a.position] - posOrder[b.position];
    return b.price - a.price;
  });

  // Unique teams for filter
  const allTeams = [...new Set(players.map(p => p.teamName))].sort();
  const allLeagues = [...new Set(players.map(p => p.leagueShort))].sort();

  // Carrega nickname se logado
  if (currentUser) loadUserNickname();

  let h = `
    ${renderFantasyAuth()}
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy Multi-Liga · MVP</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Montar equipa</div>
      <div class="cap">Orçamento: <b>${(BUDGET - team.players.reduce((s,p)=>s+p.price,0)).toFixed(1)}M</b> / ${BUDGET}M · ${team.players.length}/11 jogadores${team.captainId ? ` · Capitão: ${esc(team.players.find(p=>p.id===team.captainId)?.name || "?")}` : ""}</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <label style="font-size:13px;color:var(--muted)">Liga</label>
        <select id="fantasyLeagueFilter" style="padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit">
          <option value="all">Todas as ligas</option>
          ${leaguesFromJSON?.map(l=>`<option value="${l.fantasy_id || l.id_bzzoiro || l.id}" ${leagueFilter == (l.fantasy_id || l.id_bzzoiro || l.id) ? "selected" : ""}>${l.nome || l.name} (${l.fantasy_short || l.short})</option>`).join("") || FANTASY_LEAGUES.map(l=>`<option value="${l.id}" ${leagueFilter === l.id ? "selected" : ""}>${l.name} (${l.short})</option>`).join("")}
        </select>
        <label style="font-size:13px;color:var(--muted)">Posição</label>
        <select id="fantasyPosFilter" style="padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit">
          <option value="all">Todas</option>
          <option value="GR">Guarda-redes</option>
          <option value="DEF">Defesa</option>
          <option value="MED">Médio</option>
          <option value="AVA">Avançado</option>
        </select>
        <label style="font-size:13px;color:var(--muted)">Equipa</label>
        <select id="fantasyTeamFilter" style="padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;max-width:180px">
          <option value="all">Todas</option>
          ${[...new Set(players.map(p=>p.teamName))].sort().map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join("")}
        </select>
        <input type="search" id="fantasySearch" placeholder="Procurar jogador..." style="flex:1;min-width:140px;padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit">
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--muted);cursor:pointer">
          <input type="checkbox" id="fantasyShowMine" ${!document.getElementById("fantasyShowMine")?.checked ? "" : "checked"}> Só disponíveis
        </label>
      </div>
    </div>

    <div class="card">
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px">
  `;

  for (const p of displayPlayers) {
    const isMine = myPlayerIds.has(p.id);
    const isCaptain = p.id === team.captainId;
    const currentSpent = team.players.reduce((s, pl) => s + pl.price, 0);
    const canAfford = p.price <= (BUDGET - currentSpent) || isMine;
    const posFull = {GR: "GR", DEF: "Defesa", MED: "Médio", AVA: "Avançado"}[p.position];

    // Count position
    const posCount = team.players.filter(x => x.position === p.position).length;
    const posLimit = FORMATION_RULES[p.position]?.max || 3;
    const atLimit = posCount >= posLimit && !isMine;
    const clubLimit = team.players.filter(x => x.teamId === p.teamId).length >= MAX_PER_CLUB && !isMine;

    const disabled = (!canAfford || atLimit || clubLimit) && !isMine;

    h += `
      <div class="card" style="padding:10px;display:flex;flex-direction:column;gap:6px;${isMine ? "border:2px solid var(--accent);" : ""}${disabled ? " opacity:0.5;" : ""}>
        ${p.photo ? `<img src="${escHtml(p.photo)}" alt="${esc(p.name)}" style="width:100%;height:80px;object-fit:cover;border-radius:8px;${p.temFoto ? "" : "display:none;"}" onerror="this.style.display='none'">` : `<div style="height:80px;background:var(--line);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:24px;font-weight:700">${p.name.charAt(0)}</div>`}
        <div style="font-weight:700;font-size:13px;line-height:1.2;color:var(--ink)">${esc(p.name)}</div>
        <div style="display:flex;gap:6px;font-size:11px;color:var(--muted);flex-wrap:wrap">
          <span style="background:var(--accent);color:#fff;padding:2px 6px;border-radius:4px">${p.position}</span>
          <span>${esc(p.teamShort)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto">
          <span style="font-weight:700;color:var(--accent)">${p.price.toFixed(1)}M</span>
          ${isCaptain ? `<span style="color:gold;font-weight:700">👑</span>` : ""}
        </div>
        <div style="display:flex;gap:6px">
          ${!isMine ? `
            <button class="btn ${disabled ? "sec" : ""}" style="flex:1;font-size:12px;padding:6px" ${disabled ? "disabled" : ""} onclick="fantasyAddPlayer('${p.id}')">
              ${isMine ? "✅ Na equipa" : "➕ Adicionar"}
            </button>
          ` : `
            <button class="btn sec" style="flex:1;font-size:12px;padding:6px" onclick="fantasyRemovePlayer('${p.id}')">❌ Remover</button>
            <button class="btn ${isCaptain ? "" : "sec"}" style="flex:1;font-size:12px;padding:6px" onclick="fantasySetCaptain('${p.id}')">${isCaptain ? "👑 Capitão" : "👑 Capitão"}</button>
          `}
        </div>
      </div>
    `;
  }

  h += `
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <h3 style="margin:0 0 12px">A minha equipa (${team.players.length}/11)</h3>
      ${team.players.length === 0 ? `<p class="muted" style="text-align:center;padding:20px">Ainda não tens jogadores. Adiciona da lista acima.</p>` : `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px">
        ${team.players.map(p => {
          const isCaptain = p.id === team.captainId;
          return `
            <div class="card" style="padding:10px;${isCaptain ? "border:2px solid gold;" : ""}">
              ${p.photo ? `<img src="${escHtml(p.photo)}" alt="${esc(p.name)}" style="width:100%;height:60px;object-fit:cover;border-radius:6px" onerror="this.style.display='none'">` : ""}
              <div style="font-weight:700;font-size:12px;margin:6px 0 2px">${esc(p.name)}${isCaptain ? " 👑" : ""}</div>
              <div style="font-size:11px;color:var(--muted)">${p.position} · ${p.teamShort}</div>
              <div style="font-weight:700;color:var(--accent);font-size:12px;margin-top:4px">${p.price.toFixed(1)}M</div>
              <div style="display:flex;gap:4px;margin-top:8px">
                ${p.id !== team.captainId ? `<button class="btn sec" style="flex:1;font-size:11px;padding:4px" onclick="fantasySetCaptain('${p.id}')">${isCaptain ? "👑 Capitão" : "👑 Capitão"}</button>` : ""}
                <button class="btn" style="flex:1;font-size:11px;padding:4px" onclick="fantasyRemovePlayer('${p.id}')">❌</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
      `}
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:center">
        <span style="align-self:center;font-size:13px;color:var(--muted)">Total: <b>${team.players.reduce((s,p)=>s+p.price,0).toFixed(1)}M</b> / ${BUDGET}M</span>
        <span style="align-self:center;font-size:13px;color:var(--muted)">${team.players.length}/11 jogadores</span>
      </div>
    </div>
  `;

  return h;
}

// ==================== FANTASY - Visão Geral (Dashboard) ====================
async function renderFantasyOverview() {
  const team = loadFantasyTeam();
  const history = getMatchdayHistory(team);
  const amigosData = loadAmigosData();
  const myLeagues = Object.entries(amigosData.leagues || {}).map(([code, l]) => ({ code, ...l }));
  const totalPoints = Object.values(history).reduce((s, md) => s + (md.totalPoints || 0), 0);
  const matchdaysPlayed = Object.keys(history).length;
  const avgPoints = matchdaysPlayed > 0 ? (totalPoints / matchdaysPlayed).toFixed(1) : 0;
  const currentSpent = team.players.reduce((s, p) => s + p.price, 0);
  const remainingBudget = (BUDGET - currentSpent).toFixed(1);

  // Próxima jornada (estimativa simples)
  const nextMatchday = matchdaysPlayed + 1;

  let h = `
    ${renderFantasyAuth()}
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy · Visão Geral</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Dashboard</div>
      <div class="cap">Resumo da tua atividade Fantasy</div>
    </div>

    <div class="kpis" style="margin-bottom:16px">
      <div class="kpi"><div class="v">${totalPoints.toFixed(1)}</div><div class="l">Pontos Totais</div></div>
      <div class="kpi"><div class="v">${matchdaysPlayed}</div><div class="l">Jornadas Jogadas</div></div>
      <div class="kpi"><div class="v">${avgPoints}</div><div class="l">Média/Jornada</div></div>
      <div class="kpi"><div class="v">${remainingBudget}M</div><div class="l">Orçamento Livre</div></div>
      <div class="kpi"><div class="v">${team.players.length}/11</div><div class="l">Plantel</div></div>
      <div class="kpi"><div class="v">${myLeagues.length}</div><div class="l">Ligas Privadas</div></div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <h3 style="margin:0 0 12px">Próximos Passos</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
        <button class="btn" onclick="switchFantasySubTab('my-team')">⚽ Gerir Equipa</button>
        <button class="btn sec" onclick="switchFantasySubTab('friends')">${myLeagues.length === 0 ? '➕ Criar Liga' : '👥 Ver Ligas'}</button>
        <button class="btn sec" onclick="switchFantasySubTab('standings')">📊 Classificações</button>
        <button class="btn sec" onclick="switchFantasySubTab('leagues')">🏆 Ligas Públicas</button>
      </div>
    </div>

    ${team.players.length > 0 ? `
    <div class="card" style="margin-bottom:16px">
      <h3 style="margin:0 0 12px">A tua Equipa (${team.players.length}/11)</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px">
        ${team.players.slice(0, 6).map(p => {
          const isCaptain = p.id === team.captainId;
          return `
            <div class="card" style="padding:10px;${isCaptain ? 'border:2px solid gold;' : ''}">
              ${p.photo ? `<img src="${escHtml(p.photo)}" alt="${esc(p.name)}" style="width:100%;height:60px;object-fit:cover;border-radius:6px" onerror="this.style.display='none'">` : ""}
              <div style="font-weight:700;font-size:12px;margin:6px 0 2px">${esc(p.name)}${isCaptain ? ' 👑' : ''}</div>
              <div style="font-size:11px;color:var(--muted)">${p.position} · ${p.teamShort}</div>
              <div style="font-weight:700;color:var(--accent);font-size:12px;margin-top:4px">${p.price.toFixed(1)}M</div>
            </div>
          `;
        }).join("")}
        ${team.players.length > 6 ? `<div class="card" style="padding:10px;display:flex;align-items:center;justify-content:center;color:var(--muted)"><small>+${team.players.length - 6} mais...</small></div>` : ''}
      </div>
      <div style="margin-top:12px;text-align:center">
        <button class="btn sec" onclick="switchFantasySubTab('my-team')">Ver Equipa Completa →</button>
      </div>
    </div>
    ` : `
    <div class="card" style="margin-bottom:16px;text-align:center;padding:30px">
      <div style="font-size:48px">⚽</div>
      <div class="muted" style="margin-top:8px">Ainda não tens equipa</div>
      <div class="muted" style="margin-top:4px;font-size:13px">Começa por montar o teu plantel de 11 jogadores</div>
      <button class="btn" style="margin-top:16px" onclick="switchFantasySubTab('my-team')">Montar Equipa</button>
    </div>
    `}

    ${myLeagues.length > 0 ? `
    <div class="card" style="margin-bottom:16px">
      <h3 style="margin:0 0 12px">As tuas Ligas Privadas (${myLeagues.length})</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">
        ${myLeagues.map(league => {
          const isCurrent = league.code === amigosData.currentLeague;
          const teamCount = league.teams ? Object.keys(league.teams).length : 0;
          return `
            <div class="card" style="padding:12px;${isCurrent ? 'border:2px solid var(--accent);' : ''}">
              <div style="font-weight:700;margin-bottom:4px">${esc(league.name)}</div>
              <div style="font-size:12px;color:var(--muted);margin-bottom:8px">
                Código: <b style="color:var(--accent);font-family:monospace">${league.code}</b> · ${teamCount} membros
              </div>
              <div style="display:flex;gap:6px">
                <button class="btn ${isCurrent ? '' : 'sec'}" style="flex:1;font-size:11px;padding:6px" onclick="switchFantasySubTab('friends');amigosSwitchLeague('${league.code}')">
                  ${isCurrent ? 'Ativa' : 'Entrar'}
                </button>
                <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosCopyCode('${league.code}')">📋 Código</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
    ` : ''}

    ${matchdaysPlayed > 0 ? `
    <div class="card">
      <h3 style="margin:0 0 12px">Últimas Jornadas</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">
        ${Object.keys(history).map(Number).sort((a,b)=>b-a).slice(0,5).map(md => {
          const mdData = history[md];
          return `
            <div class="card" style="padding:10px;text-align:center">
              <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.1em">Jornada ${md}</div>
              <div style="font-family:var(--serif);font-weight:800;font-size:28px;color:var(--accent);line-height:1">${mdData.totalPoints.toFixed(1)}</div>
              <div style="font-size:11px;color:var(--muted)">pts</div>
            </div>
          `;
        }).join("")}
      </div>
      <div style="margin-top:12px;text-align:center">
        <button class="btn sec" onclick="switchFantasySubTab('standings')">Ver Histórico Completo →</button>
      </div>
    </div>
    ` : ''}
  `;

  return h;
}

// ==================== FANTASY - Ligas Públicas ====================
async function renderFantasyLeagues() {
  // Para já, placeholder - futuramente ligar a rankings Supabase
  let h = `
    ${renderFantasyAuth()}
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy · Ligas Públicas</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Rankings Oficiais</div>
      <div class="cap">Classificações gerais por liga (dados do Supabase)</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div style="text-align:center;padding:40px">
        <div style="font-size:48px">🏆</div>
        <div class="muted" style="margin-top:8px">Em desenvolvimento</div>
        <div class="muted" style="margin-top:4px;font-size:13px">Rankings públicos serão alimentados pelo workflow fantasy_points.py</div>
        <div class="muted" style="margin-top:4px;font-size:13px">A correr às segundas-feiras 06:00 UTC</div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px">Ligas Disponíveis</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
        ${(window.FANTASY_ALL_LEAGUES || []).map(l => `
          <div class="card" style="padding:12px;text-align:center">
            <div style="font-weight:700">${esc(l.name)}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:4px">${esc(l.fantasyShort)}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  return h;
}

// ==================== FANTASY - Amigos (Ligas Privadas) ====================
async function renderFantasyFriends() {
  // Reutiliza a lógica existente de renderAmigosTab mas adaptada
  const amigosData = loadAmigosData();
  const currentLeague = amigosData.currentLeague;
  const myLeagues = Object.entries(amigosData.leagues || {}).map(([code, l]) => ({ code, ...l }));

  let h = `
    ${renderFantasyAuth()}
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy · Amigos</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Ligas Privadas</div>
      <div class="cap">Cria ligas com amigos. Só alcunha + código de 6 letras. Sem emails, sem contas.</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <button class="btn" id="amigosCreateBtn">➕ Criar Liga</button>
        <button class="btn sec" id="amigosJoinBtn">🔗 Entrar na Liga</button>
      </div>
    </div>
  `;

  if (myLeagues.length === 0) {
    h += `
      <div class="card">
        <div style="text-align:center;padding:30px">
          <div style="font-size:48px">🏆</div>
          <div class="muted" style="margin-top:8px">Ainda não tens ligas</div>
          <div class="muted" style="margin-top:4px;font-size:13px">Clica em "Criar Liga" ou "Entrar na Liga" para começar</div>
        </div>
      </div>
    `;
  } else {
    h += `
      <div class="card">
        <h3 style="margin:0 0 12px">As tuas Ligas (${myLeagues.length})</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px">
    `;
    for (const league of myLeagues) {
      const isCurrent = league.code === currentLeague;
      const teamCount = league.teams ? Object.keys(league.teams).length : 0;
      h += `
        <div class="card" style="padding:12px;${isCurrent ? 'border:2px solid var(--accent);' : ''}">
          <div style="font-weight:700;margin-bottom:4px">${esc(league.name)}</div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">
            Código: <b style="color:var(--accent);font-family:monospace">${league.code}</b> · ${teamCount} membros
          </div>
          <div style="display:flex;gap:6px;margin-top:8px">
            ${currentLeague === league.code ? `
              <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosLeaveLeague('${league.code}')">Sair</button>
            ` : `
              <button class="btn" style="flex:1;font-size:11px;padding:6px" onclick="amigosSwitchLeague('${league.code}')">Entrar</button>
              <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosLeaveLeague('${league.code}')">Sair</button>
            `}
            <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosCopyCode('${league.code}')">📋 Código</button>
          </div>
        </div>
      `;
    }
    h += `
        </div>
      </div>
    `;
  }

  if (currentLeague) {
    const league = loadAmigosData().leagues[currentLeague];
    if (league) {
      h += await renderAmigosLeagueDetail(currentLeague, league);
    }
  }

  // Bind events after render
  setTimeout(() => {
    document.getElementById("amigosCreateBtn")?.addEventListener("click", amigosCreateLeague);
    document.getElementById("amigosJoinBtn")?.addEventListener("click", amigosJoinLeague);
  }, 0);

  return h;
}

// ==================== FANTASY - Classificações ====================
async function renderFantasyStandings() {
  const team = loadFantasyTeam();
  const history = getMatchdayHistory(team);
  const amigosData = loadAmigosData();

  let h = `
    ${renderFantasyAuth()}
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy · Classificações</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Rankings</div>
      <div class="cap">Histórico de pontos por jornada e ligas privadas</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <label style="font-size:13px;color:var(--muted)">Jornada</label>
        <select id="fantasyMatchdaySelect" style="padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit">
          ${[...Array(38).keys()].map(i => i+1).map(md => `<option value="${md}" ${md === (Object.keys(history).map(Number).sort((a,b)=>b-a)[0] || 1) ? 'selected' : ''}>Jornada ${md}</option>`).join("")}
        </select>
        <button class="btn" style="flex:1" onclick="refreshMatchdayHistory()">Recalcular Todas</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <h3 style="margin:0 0 12px">Resumo da Época</h3>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px">
        <div class="kpi"><div class="v">${Object.values(history).reduce((s, md) => s + (md.totalPoints || 0), 0).toFixed(1)}</div><div class="l">Total Pontos</div></div>
        <div class="kpi"><div class="v">${Object.keys(history).length}</div><div class="l">Jornadas Jogadas</div></div>
        <div class="kpi"><div class="v">${Object.keys(history).length > 0 ? (Object.values(history).reduce((s, md) => s + (md.totalPoints || 0), 0) / Object.keys(history).length).toFixed(1) : 0}</div><div class="l">Média/Jornada</div></div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px">Detalhe por Jornada</h3>
  `;

  const sortedMatchdays = Object.keys(history).map(Number).sort((a, b) => b - a);

  for (const md of sortedMatchdays) {
    const mdData = history[md];
    h += `
      <details class="card" style="margin-bottom:8px">
        <summary style="display:flex;justify-content:space-between;cursor:pointer;padding:8px 0">
          <span style="font-weight:700">Jornada ${md}</summary>
          <span style="color:var(--accent);font-weight:700">${mdData.totalPoints.toFixed(1)} pts</span>
        </summary>
        <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">
    `;

    const playerPoints = mdData.playerPoints || {};
    for (const [pid, pdata] of Object.entries(playerPoints)) {
      const captainStar = pdata.isCaptain ? " 👑" : "";
      h += `
        <div class="card" style="padding:8px;font-size:12px">
          <div style="font-weight:700">${esc(pdata.playerName)}${captainStar}</div>
          <div style="display:flex;gap:12px;color:var(--muted);font-size:11px;margin-top:4px">
            <span>${pdata.position}</span>
            <span>${pdata.minutes}'</span>
            <span>${pdata.goals}⚽ ${pdata.assists}🎯</span>
            <span>${pdata.yellowCard}🟨 ${pdata.redCard}🟥</span>
            ${pdata.cleanSheet ? '<span style="color:var(--good)">🧤 Clean sheet</span>' : ''}
          </div>
          <div style="font-weight:700;color:var(--accent);margin-top:4px">${pdata.totalPoints.toFixed(1)} pts${pdata.isCaptain ? " (×2)" : ""}</div>
        </div>
      `;
    }

    h += `
        </div>
      </details>
    `;
  }

  h += `
      </div>
      <div style="text-align:center;margin-top:16px">
        <button class="btn" onclick="refreshMatchdayHistory()">Atualizar Histórico</button>
      </div>
    </div>
  `;

  // Ligações das ligas privadas
  const myLeagues = Object.entries(amigosData.leagues || {}).map(([code, l]) => ({ code, ...l }));
  if (myLeagues.length > 0) {
    h += `
      <div class="card" style="margin-top:16px">
        <h3 style="margin:0 0 12px">Classificações das Ligas Privadas</h3>
    `;
    for (const league of myLeagues) {
      h += `
        <details class="card" style="margin-bottom:8px">
          <summary style="font-weight:700;cursor:pointer;padding:8px 0">${esc(league.name)} (${league.code})</summary>
          <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px">
      `;
      for (const [teamId, tdata] of Object.entries(league.teams || {})) {
        h += `
          <div class="card" style="padding:8px;${tdata.teamId === amigosData.myTeamId ? 'border:2px solid var(--accent);' : ''}">
            <div style="font-weight:700;font-size:12px">${esc(tdata.nickname)}${tdata.teamId === amigosData.myTeamId ? ' 👤' : ''}</div>
            <div style="font-size:11px;color:var(--muted)">${tdata.teamData?.players?.length || 0}/11 jogadores</div>
            <div style="font-size:11px;color:var(--muted)">Pontos: ${tdata.totalPoints || 0}</div>
          </div>
        `;
      }
      h += `
          </div>
        </details>
      `;
    }
    h += `</div>`;
  }

  return h;
}

// ==================== FANTASY MATCHDAY SCORING ====================

// Matchday scoring state
let FANTASY_STATS_CACHE = {};
let FANTASY_MATCHDAY_LOCK = null; // matchday number that is locked

// Load player stats for a specific matchday — DESACTIVADO no browser
// Os stats de jornada não estão nos ficheiros JSON estáticos.
// Para activar: gerar ficheiro stats.json no GitHub Actions e ler daqui.
async function loadPlayerMatchdayStats(playerId, matchday) {
  console.warn("[Fantasy] loadPlayerMatchdayStats desactivado — stats de jornada não disponíveis no JSON estático");
  return null;
}

// Calculate fantasy points for a player in a specific match
function calculateMatchdayPoints(stat, playerPosition) {
  if (!stat || !stat.minutes_played || stat.minutes_played === 0) return 0;

  let pts = 0;
  const pos = playerPosition;
  const mins = stat.minutes_played;

  // Appearance
  if (mins >= 60) pts += FANTASY_POINTS.appearance_60_plus;
  else if (mins > 0) pts += FANTASY_POINTS.appearance_1_59;

  // Goals
  const goals = stat.goals || 0;
  if (goals > 0) {
    const goalPts = pos === "GR" ? FANTASY_POINTS.goal_GR :
                    pos === "DEF" ? FANTASY_POINTS.goal_DEF :
                    pos === "MED" ? FANTASY_POINTS.goal_MED : FANTASY_POINTS.goal_AVA;
    pts += goals * goalPts;
  }

  // Assists
  const assists = stat.goal_assist || 0;
  pts += assists * FANTASY_POINTS.assist;

  // Clean sheet (only if played 60+ mins)
  if (mins >= 60 && (stat.goals_conceded || 0) === 0) {
    if (pos === "GR" || pos === "DEF") pts += FANTASY_POINTS.clean_sheet_GR;
    else if (pos === "MED") pts += FANTASY_POINTS.clean_sheet_MED;
  }

  // Saves (3 saves = 1pt for GK)
  if (pos === "GR") {
    const saves = stat.saves || 0;
    pts += Math.floor(saves / 3) * FANTASY_POINTS.saves_3;
  }

  // Cards
  pts += (stat.yellow_card || 0) * FANTASY_POINTS.yellow_card;
  pts += (stat.red_card || 0) * FANTASY_POINTS.red_card;

  // Own goal
  pts += (stat.own_goal || 0) * FANTASY_POINTS.own_goal;

  // Penalty missed
  pts += (stat.penalty_missed || 0) * FANTASY_POINTS.penalty_missed;

  return pts;
}

// Calculate points for all players in a team for a specific matchday
async function calculateTeamMatchdayPoints(team, matchday) {
  let totalPoints = 0;
  const playerPoints = {};

  for (const player of team.players) {
    const stats = await loadPlayerMatchdayStats(player.id, matchday);
    if (stats && stats.length > 0) {
      // Find the stat for this matchday (simplified: take first match of the day)
      // In reality, we'd match by event_id and date
      for (const stat of stats) {
        const pts = calculateMatchdayPoints(stat, player.position);
        if (pts > 0 || stat.minutes_played > 0) {
          playerPoints[player.id] = {
            playerId: player.id,
            playerName: player.name,
            position: player.position,
            isCaptain: player.id === team.captainId,
            points: pts,
            minutes: stat.minutes_played,
            goals: stat.goals || 0,
            assists: stat.goal_assist || 0,
            yellowCard: stat.yellow_card || 0,
            redCard: stat.red_card || 0,
            cleanSheet: (stat.minutes_played >= 60 && (stat.goals_conceded || 0) === 0)
          };
          break; // Take first valid stat for this matchday
        }
      }
    }
  }

  // Apply captain multiplier
  for (const [pid, data] of Object.entries(playerPoints)) {
    let pts = data.points;
    if (data.isCaptain) pts *= FANTASY_POINTS.captain_multiplier;
    playerPoints[pid].totalPoints = pts;
    totalPoints += pts;
  }

  return { totalPoints, playerPoints };
}

// Get or initialize matchday history for a team
function getMatchdayHistory(team) {
  if (!team.matchdayHistory) team.matchdayHistory = {};
  return team.matchdayHistory;
}

// Save matchday results
function saveMatchdayResult(team, matchday, result) {
  const mdHistory = getMatchdayHistory(team);
  mdHistory[matchday] = {
    totalPoints: result.totalPoints,
    playerPoints: result.playerPoints,
    calculatedAt: new Date().toISOString()
  };
  saveFantasyTeam(team);
}

// Check if matchday is locked (first game of matchday has started)
async function checkMatchdayLock(matchday) {
  if (FANTASY_MATCHDAY_LOCK !== null) return FANTASY_MATCHDAY_LOCK >= matchday;

  // In a real implementation, we'd check if any game of this matchday has started
  // For now, we'll use a simple date-based approach
  // This would need to be enhanced with actual fixture data
  FANTASY_MATCHDAY_LOCK = 0; // No lock by default
  return false;
}

// Calculate all matchday points for a team up to current matchday
async function calculateAllMatchdays(team, maxMatchday = 38) {
  const mdHistory = getMatchdayHistory(team);
  const results = {};

  for (let md = 1; md <= maxMatchday; md++) {
    if (mdHistory[md]) {
      results[md] = mdHistory[md];
    } else {
      // Check if we can calculate this matchday
      const locked = await checkMatchdayLock(md);
      if (!locked) {
        const result = await calculateTeamMatchdayPoints(team, md);
        saveMatchdayResult(team, md, result);
        results[md] = result;
      }
    }
  }
  return results;
}

// Render matchday history tab
async function renderFantasyMatchdayTab() {
  const team = loadFantasyTeam();
  const history = getMatchdayHistory(team);

  let h = `
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy - Jornada a Jornada</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Histórico de Pontos</div>
      <div class="cap">Pontuação por jornada. Jornada bloqueia no início do primeiro jogo.</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <label style="font-size:13px;color:var(--muted)">Jornada</label>
        <select id="fantasyMatchdaySelect" style="padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit">
          ${[...Array(38).keys()].map(i => i+1).map(md => `<option value="${md}">Jornada ${md}</option>`).join("")}
        </select>
        <button class="btn" style="flex:1" onclick="calculateAllMatchdays()">Recalcular Todas</button>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px">Resumo da Época</h3>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px">
        <div class="kpi"><div class="v">${Object.values(mdHistory).reduce((s, md) => s + md.totalPoints, 0).toFixed(1)}</div><div class="l">Total Pontos</div></div>
        <div class="kpi"><div class="v">${Object.keys(mdHistory).length}</div><div class="l">Jornadas Jogadas</div></div>
        <div class="kpi"><div class="v">${Object.values(mdHistory).reduce((s, md) => s + md.totalPoints, 0) / Math.max(1, Object.keys(mdHistory).length).toFixed(1)}</div><div class="l">Média/Jornada</div></div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px">Detalhe por Jornada</h3>
  `;

  const mdHistory = getMatchdayHistory(loadFantasyTeam());
  const sortedMatchdays = Object.keys(mdHistory).map(Number).sort((a, b) => a - b);

  for (const md of sortedMatchdays) {
    const mdData = mdHistory[md];
    h += `
      <details class="card" style="margin-bottom:8px">
        <summary style="display:flex;justify-content:space-between;cursor:pointer;padding:8px 0">
          <span style="font-weight:700">Jornada ${md}</summary>
          <span style="color:var(--accent);font-weight:700">${mdData.totalPoints.toFixed(1)} pts</span>
        </summary>
        <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">
    `;

    const playerPoints = mdData.playerPoints || {};
    for (const [pid, pdata] of Object.entries(playerPoints)) {
      const captainStar = pdata.isCaptain ? " 👑" : "";
      h += `
        <div class="card" style="padding:8px;font-size:12px">
          <div style="font-weight:700">${esc(pdata.playerName)}${captainStar}</div>
          <div style="display:flex;gap:12px;color:var(--muted);font-size:11px;margin-top:4px">
            <span>${pdata.position}</span>
            <span>${pdata.minutes}'</span>
            <span>${pdata.goals}⚽ ${pdata.assists}🎯</span>
            <span>${pdata.yellowCard}🟨 ${pdata.redCard}🟥</span>
            ${pdata.cleanSheet ? '<span style="color:var(--good)">🧤 Clean sheet</span>' : ''}
          </div>
          <div style="font-weight:700;color:var(--accent);margin-top:4px">${pdata.totalPoints.toFixed(1)} pts${pdata.isCaptain ? " (×2)" : ""}</div>
        </div>
      `;
    }

    h += `
        </div>
      </details>
    `;
  }

  h += `
      </div>
      <div style="text-align:center;margin-top:16px">
        <button class="btn" onclick="refreshMatchdayHistory()">Atualizar Histórico</button>
      </div>
    `;

  document.getElementById("fantasy").innerHTML = h;

  // Bind matchday select
  document.getElementById("fantasyMatchdaySelect")?.addEventListener("change", () => {
    if (FANTASY_SUB_TAB === 'standings') renderFantasyHub();
  });
}

// Refresh matchday history
async function refreshMatchdayHistory() {
  const team = loadFantasyTeam();
  await calculateAllMatchdays(team);
  // Re-render the standings sub-tab
  if (FANTASY_SUB_TAB === 'standings') renderFantasyHub();
}

// Legacy - redirects to standings sub-tab
function showFantasyMatchdayTab() {
  switchFantasySubTab('standings');
}

function fantasyAddPlayer(playerId) {
  const team = loadFantasyTeam();
  const allPlayers = window.FANTASY_ALL_PLAYERS || [];
  const player = allPlayers.find(p => p.id === playerId);
  if (!player) return;

  // Check if already in team
  if (team.players.some(p => p.id === playerId)) return;

  // Check budget
  const currentSpent = team.players.reduce((s, p) => s + p.price, 0);
  if (currentSpent + player.price > BUDGET) return;

  // Check position limits
  const posCount = team.players.filter(p => p.position === player.position).length;
  const posLimit = FORMATION_RULES[player.position]?.max || 3;
  if (posCount >= posLimit) return;

  // Check club limit
  const clubCount = team.players.filter(p => p.teamId === player.teamId).length;
  if (clubCount >= MAX_PER_CLUB) return;

  team.players.push(player);
  saveFantasyTeam(team);
  renderFantasyHub();
}

function fantasyRemovePlayer(playerId) {
  const team = loadFantasyTeam();
  team.players = team.players.filter(p => p.id !== playerId);
  if (team.captainId === playerId) team.captainId = null;
  saveFantasyTeam(team);
  renderFantasyHub();
}

function fantasySetCaptain(playerId) {
  const team = loadFantasyTeam();
  team.captainId = team.captainId === playerId ? null : playerId;
  saveFantasyTeam(team);
  renderFantasyHub();
}

// ===== FANTASY HUB - Nova arquitetura unificada =====
let FANTASY_SUB_TAB = 'overview'; // 'overview' | 'my-team' | 'leagues' | 'friends' | 'standings'

function getFantasySubTabFromHash() {
  const hash = location.hash.slice(1);
  if (hash.startsWith('fantasy/')) return hash.split('/')[1];
  if (hash === 'fantasy') return 'overview';
  if (hash === 'fantasy-matchday') return 'standings';
  if (hash === 'amigos') return 'friends';
  return null;
}

function setFantasyHash(subTab) {
  const map = {
    'overview': 'fantasy/overview',
    'my-team': 'fantasy/my-team',
    'leagues': 'fantasy/leagues',
    'friends': 'fantasy/friends',
    'standings': 'fantasy/standings'
  };
  try { history.replaceState(null, '', '#' + (map[subTab] || 'fantasy')); } catch (e) {}
}

function updateFantasySubNavUI() {
  document.querySelectorAll('.fantasy-subnav button').forEach(btn => {
    const selected = btn.dataset.subtab === FANTASY_SUB_TAB;
    btn.setAttribute('aria-selected', selected);
  });
}

function switchFantasySubTab(subTab) {
  FANTASY_SUB_TAB = subTab;
  setFantasyHash(subTab);
  updateFantasySubNavUI();
  renderFantasyHub();
}

function bindFantasySubNav() {
  document.querySelectorAll('.fantasy-subnav button').forEach(btn => {
    btn.onclick = () => switchFantasySubTab(btn.dataset.subtab);
  });
}

// Ponto de entrada único para o Fantasy
async function renderFantasyHub() {
  const el = document.getElementById("fantasy");

  // Carregar dados se necessário
  if (!window.FANTASY_ALL_PLAYERS || !window.FANTASY_ALL_TEAMS || !window.FANTASY_ALL_LEAGUES) {
    el.innerHTML = `<div class="lead" style="text-align:center;padding:40px"><div style="font-size:32px">⚽</div><div class="muted" style="margin-top:8px">A carregar dados da Fantasy...</div></div>`;
    try {
      const leaguesFromJSON = await loadLeaguesFromJSON();
      window.FANTASY_ALL_LEAGUES = leaguesFromJSON.map(normalizeLeague);
      window.FANTASY_ALL_TEAMS = await loadAllLeagueTeams();
      window.FANTASY_ALL_PLAYERS = await loadAllLeaguePlayers();
    } catch (e) {
      console.error("Erro ao carregar dados Fantasy:", e);
      el.innerHTML = `<div class="lead" style="text-align:center;padding:40px"><div style="font-size:32px">⚠️</div><div class="muted" style="margin-top:8px">Erro ao carregar dados</div><div class="muted" style="margin-top:4px;font-size:12px">${escHtml(e.message || e)}</div><button class="btn sec" style="margin-top:16px" onclick="renderFantasyHub()">Tentar novamente</button></div>`;
      return;
    }
  }

  // Renderizar navegação secundária + conteúdo
  const subNav = `
    <nav class="fantasy-subnav" role="tablist" aria-label="Fantasy">
      <button role="tab" data-subtab="overview" aria-selected="${FANTASY_SUB_TAB==='overview'}">Visão Geral</button>
      <button role="tab" data-subtab="my-team" aria-selected="${FANTASY_SUB_TAB==='my-team'}">A Minha Equipa</button>
      <button role="tab" data-subtab="leagues" aria-selected="${FANTASY_SUB_TAB==='leagues'}">Ligas</button>
      <button role="tab" data-subtab="friends" aria-selected="${FANTASY_SUB_TAB==='friends'}">Amigos</button>
      <button role="tab" data-subtab="standings" aria-selected="${FANTASY_SUB_TAB==='standings'}">Classificações</button>
    </nav>
  `;

  let content = '';
  switch (FANTASY_SUB_TAB) {
    case 'overview': content = await renderFantasyOverview(); break;
    case 'my-team': content = await renderFantasyMyTeam(); break;
    case 'leagues': content = await renderFantasyLeagues(); break;
    case 'friends': content = await renderFantasyFriends(); break;
    case 'standings': content = await renderFantasyStandings(); break;
    default: content = await renderFantasyOverview();
  }

  el.innerHTML = subNav + content;
  bindFantasySubNav();

  // Bind filters for my-team tab
  if (FANTASY_SUB_TAB === 'my-team') {
    bindFantasyMyTeamFilters();
  }
}

// Bind filters para a sub-secção "A Minha Equipa"
function bindFantasyMyTeamFilters() {
  document.getElementById("fantasyPosFilter")?.addEventListener("change", renderFantasyMyTeam);
  document.getElementById("fantasyTeamFilter")?.addEventListener("change", renderFantasyMyTeam);
  document.getElementById("fantasyLeagueFilter")?.addEventListener("change", renderFantasyMyTeam);
  document.getElementById("fantasySearch")?.addEventListener("input", debounce(renderFantasyMyTeam, 300));
  document.getElementById("fantasyShowMine")?.addEventListener("change", renderFantasyMyTeam);
}

// Legacy function - redirects to new hub
async function renderFantasyTab() {
  renderFantasyHub();
}

function debounce(fn, ms) {
  let t; return (...args) => {clearTimeout(t); t=setTimeout(()=>fn(...args),ms)};
}

/* ---------- arranque ---------- */
let DATA={};

function drawTicker(){
  const P=DATA.P||[],items=[];
  try{
    const y=new Date(Date.now()-864e5),yk=dayKey(y);
    const R=P.filter(r=>r.estado==="resolvida"&&fin(r)&&dayKey(new Date(r.inicio_utc))===yk);
    if(R.length>=2){const ok=R.filter(r=>argmax(fin(r))===resIdx(r)).length;items.push(`Ontem o bot acertou <b>${ok}/${R.length}</b>`)}
    const A=P.filter(r=>r.estado==="resolvida"&&fin(r)).sort((a,b)=>a.inicio_utc.localeCompare(b.inicio_utc));
    let cur=0;for(const r of A){cur=argmax(fin(r))===resIdx(r)?cur+1:0}
    if(cur>=3) items.push(`Sequência de <b>${cur}</b> acertos`);
    const L=DATA.L; if(L&&!L.terminado&&(Date.now()-new Date(L.atualizado))<20*60e3) items.push(`<b>Ao vivo</b> ${esc(short(L.casa))} ${L.golos_casa}–${L.golos_fora} ${esc(short(L.fora))}`);
    const up=P.filter(r=>r.estado==="pendente"&&new Date(r.inicio_utc)>new Date()).length;
    if(up) items.push(`${up} jogos analisados à frente`);
  }catch(e){}
  const box=document.getElementById("ticker"),inn=document.getElementById("tickIn");
  if(!box||!inn) return;
  if(!items.length){box.style.display="none";return}
  const one=items.map(t=>`<span>${t}</span><span style="color:var(--accent)">●</span>`).join("");
  inn.innerHTML=one+one+one+one;box.style.display="flex";
}
function draw(){
  drawTicker();
  document.getElementById("hoje").innerHTML=renderHoje(DATA.P);
  document.getElementById("epoca").innerHTML=renderEpoca(DATA.S);
  document.getElementById("aovivo").innerHTML=renderAoVivo(DATA.L);
  document.getElementById("equipa").innerHTML=renderEquipa();
  document.getElementById("como").innerHTML=renderComo();
  document.getElementById("noticias").innerHTML=renderNoticias(DATA.N || {});
  bindTeamButtons();updateTeamBtn();
  const a=document.getElementById("selL"),b=document.getElementById("selM");
  if(a) a.onchange=()=>{renderEpoca.st.liga=a.value;draw()};
  if(b) b.onchange=()=>{renderEpoca.st.met=b.value;draw()};

  // Render fantasy hub if visible
  if (document.getElementById("fantasy").classList.contains("on")) {
    renderFantasyHub();
  }
}
let dnaLoaded=false;
async function loadDNA(){
  if(dnaLoaded) return;
  dnaLoaded=true;
  const el=document.getElementById("dna");
  if(!el) return;
  el.innerHTML='<div class="card" style="text-align:center;padding:40px"><div style="font-size:24px">🧬</div><div class="muted" style="margin-top:8px">A carregar Team DNA…</div></div>';
  try{
    const mod=await import("./dna/galaxy.js");
    if(mod.init) await mod.init();
  }catch(e){
    el.innerHTML='<div class="card"><div class="muted" style="color:var(--bad)">Erro a carregar Team DNA: '+esc(e.message||e)+'</div><button class="btn sec" onclick="loadDNA()">Tentar novamente</button></div>';
  }
}
document.querySelectorAll("nav button").forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll("nav button").forEach(b=>b.setAttribute("aria-selected",b===btn));
  document.querySelectorAll("section").forEach(s=>s.classList.toggle("on",s.id===btn.dataset.t));
  try{history.replaceState(null,"","#"+btn.dataset.t)}catch(e){}
  window.scrollTo(0,0);
  if(btn.dataset.t==="dna") loadDNA();
  if(btn.dataset.t==="fantasy") {
    // Inicializar sub-tab do hash se existir
    const hash = location.hash.slice(1);
    if (hash.startsWith('fantasy/')) {
      FANTASY_SUB_TAB = hash.split('/')[1];
    }
    renderFantasyHub();
  }
});
(async()=>{
  // Carrega dados principais + duelo_grupo (pode não existir) + fixtures + news_final de site/data/
  const [P,K,S,E,X,G,F]=await Promise.all([load("previsoes.csv"),load("sugestoes.csv"),load("simulacao.csv"),load("equipas.csv"),load("outras_ligas.csv"),load("duelo_grupo.csv"),load("fixtures.csv")]);
  // news_final.json está em site/data/ não em historico/
  let N={};
  try{const r=await fetchWithTimeout("site/data/news_final.json?t="+Math.floor(Date.now()/60000), {}, 10000); if(r.ok) N=await r.json();}catch(e){}
  DATA={P,K,S,E,X,G,F,N,L:await loadLive(),PL:await loadPlacar()};

  // Pré-carrega ícones de todas as equipas conhecidas
  const allTeams = new Set();
  [P,K,S,E,X].forEach(arr => {
    if (!arr) return;
    arr.forEach(r => {
      if (r.casa) allTeams.add(r.casa);
      if (r.fora) allTeams.add(r.fora);
      if (r.equipa) allTeams.add(r.equipa);
    });
  });
  preloadClubIcons(allTeams);

  draw();
  setInterval(()=>{if(!document.hidden) refreshLive()},60000);
  setInterval(()=>{const el=document.getElementById("aovivo");if(!document.hidden&&el&&el.offsetParent!==null) refreshPlacar()},8000);
  updateTeamBtn();initPush();
  let visto="";try{visto=localStorage.getItem("radar_visto")||""}catch(e){}
  if(!getTeam()&&!visto) openTeamDialog(true);
  const last=P.map(r=>r.enviado_em).filter(Boolean).sort().pop();
    document.getElementById("upd").textContent=last?"Última análise: "+new Date(last).toLocaleString("pt-PT",{dateStyle:"long",timeStyle:"short",timeZone:TZ}):"Ainda sem dados";
  const h=location.hash.slice(1);
  if (h.startsWith('fantasy')) {
    const subTab = h.split('/')[1];
    if (subTab) FANTASY_SUB_TAB = subTab;
    document.querySelector('nav button[data-t="fantasy"]').click();
  } else {
    const b=document.querySelector(`nav button[data-t="${h}"]`);if(b)b.click();
  }
})();

// ==================== AMIGOS - FANTASY LIGAS PRIVADAS ====================

const AMIGOS_WORKER_URL = "fantasy-leagues.mantovunascomercial.workers.dev"; // TODO: substituir pelo teu Worker URL
const AMIGOS_KEY = "radar_amigos";

// Load amigos data from localStorage
function loadAmigosData() {
  try {
    const data = localStorage.getItem("radar_amigos");
    return data ? JSON.parse(data) : { leagues: {}, currentLeague: null, myTeamId: null };
  } catch (e) {
    return { leagues: {}, currentLeague: null, myTeamId: null };
  }
}

function saveAmigosData(data) {
  try {
    data.updatedAt = new Date().toISOString();
    localStorage.setItem("radar_amigos", JSON.stringify(data));
    return true;
  } catch (e) {
    console.error("Erro a guardar dados amigos:", e);
    return false;
  }
}

async function amigosApi(endpoint, options = {}) {
  const url = `${AMIGOS_WORKER_URL}${endpoint}`;
  const opts = {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options
  };
  if (options.body && typeof options.body === 'object') {
    opts.body = JSON.stringify(options.body);
  }
  try {
    const resp = await fetchWithTimeout(url, opts, 10000);
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
    return data;
  } catch (e) {
    console.error('Amigos API error:', e);
    throw e;
  }
}

// Render Amigos tab
// Legacy - redirects to friends sub-tab
async function renderAmigosTab() {
  switchFantasySubTab('friends');
}


async function renderAmigosLeagueDetail(code, league) {
  const myTeamId = loadAmigosData().myTeamId;
  const myTeam = myTeamId ? league.teams[myTeamId] : null;

  let h = `
    <div class="card" style="margin-top:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <h3 style="margin:0">${esc(league.name)} <span style="font-size:12px;font-weight:400;color:var(--muted)">(${league.code})</span></h3>
        <button class="btn sec" onclick="amigosLeaveLeague('${code}')">Sair da Liga</button>
      </div>

      <div class="card" style="margin-bottom:12px">
        <h4 style="margin:0 0 8px">Classificação</h4>
  `;

  h += `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px">
  `;

  for (const [teamId, tdata] of Object.entries(league.teams)) {
    const isMe = tdata.teamId === loadAmigosData().myTeamId;
    h += `
      <div class="card" style="padding:8px;${tdata.teamId === loadAmigosData().myTeamId ? 'border:2px solid var(--accent);' : ''}">
        <div style="font-weight:700;font-size:12px">${esc(tdata.nickname)}${tdata.teamId === loadAmigosData().myTeamId ? ' 👤' : ''}</div>
        <div style="font-size:11px;color:var(--muted)">${tdata.teamData?.players?.length || 0}/11 jogadores</div>
        <div style="font-size:11px;color:var(--muted)">Pontos: ${tdata.totalPoints || 0}</div>
      </div>
    `;
  }

  h += `
        </div>
      </div>

      ${loadAmigosData().myTeamId && league.teams[loadAmigosData().myTeamId] ? `
        <div class="card" style="margin-top:12px">
          <h4 style="margin:0 0 8px">A tua Equipa</h4>
          <button class="btn" style="width:100%" onclick="amigosOpenTeamEditor()">Gerir Equipa</button>
        </div>
      ` : `
        <div class="card" style="margin-top:12px">
          <button class="btn" style="width:100%" onclick="amigosJoinLeague('${code}')">Entrar nesta Liga (criar equipa)</button>
        </div>
      `}
    </div>
  `;

  return h;
}

// Amigos actions
async function amigosCreateLeague() {
  const name = prompt("Nome da liga (3-50 chars):");
  if (!name || name.length < 3) return;

  try {
    const result = await amigosApi('/api/leagues/create', { method: 'POST', body: { name } });
    const amigosData = loadAmigosData();
    amigosData.leagues[result.code] = { code: result.code, name: name, teams: {} };
    amigosData.currentLeague = result.code;
    amigosData.myTeamId = result.teamId;
    saveAmigosData(amigosData);
    alert(`Liga criada! Código: ${result.code}`);
    renderFantasyHub();
  } catch (e) {
    alert('Erro: ' + e.message);
  }
}

async function amigosJoinLeague(code = null) {
  const codeInput = code || prompt("Código da liga (6 letras):");
  if (!codeInput) return;
  const nickname = prompt("Tua alcunha (2-20 chars):");
  if (!nickname) return;

  try {
    const result = await amigosApi('/api/leagues/join', {
      method: 'POST',
      body: { code: codeInput.toUpperCase(), nickname }
    });
    const amigosData = loadAmigosData();
    amigosData.leagues[result.leagueCode] = { code: result.leagueCode, name: 'Liga', teams: {} };
    amigosData.currentLeague = result.leagueCode;
    amigosData.myTeamId = result.teamId;
    saveAmigosData(amigosData);
    alert(`Entrou na liga!`);
    renderFantasyHub();
  } catch (e) {
    alert('Erro: ' + e.message);
  }
}

async function amigosSwitchLeague(code) {
  const amigosData = loadAmigosData();
  amigosData.currentLeague = code;
  saveAmigosData(amigosData);
  renderFantasyHub();
}

async function amigosLeaveLeague(code) {
  if (!confirm(`Sair da liga? Vais perder a tua equipa nesta liga.`)) return;

  const amigosData = loadAmigosData();
  delete amigosData.leagues[code];
  if (amigosData.currentLeague === code) {
    amigosData.currentLeague = null;
    amigosData.myTeamId = null;
  }
  saveAmigosData(amigosData);
  renderFantasyHub();
}

async function amigosCopyCode(code) {
  await navigator.clipboard.writeText(code);
  alert(`Código ${code} copiado!`);
}

async function amigosOpenTeamEditor() {
  // Open fantasy tab and switch to my-team sub-tab
  switchFantasySubTab('my-team');
}

/* ---------- aparecer ao fazer scroll ---------- */
(function(){
  if(!("IntersectionObserver" in window)||matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}),{threshold:.08});
  const SEL="section .card, section .kpi, section .cover, section .tbanner, section h2, section .game";
  let busy=false;
  function scan(){busy=false;document.querySelectorAll(SEL).forEach(el=>{if(el.dataset.rv)return;el.dataset.rv="1";el.classList.add("rv");io.observe(el)})}
  new MutationObserver(()=>{if(!busy){busy=true;requestAnimationFrame(scan)}}).observe(document.body,{childList:true,subtree:true});
  document.addEventListener("click",()=>setTimeout(scan,50));
  setTimeout(()=>document.querySelectorAll(".rv:not(.in)").forEach(el=>{const r=el.getBoundingClientRect();if(r.top<innerHeight&&r.bottom>0)el.classList.add("in")}),2500);
  scan();
})();
