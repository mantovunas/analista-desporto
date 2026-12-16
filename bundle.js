/* ============================================================
   Radar do Golo - Bundled JavaScript
   Generated automatically - DO NOT EDIT DIRECTLY
   ============================================================ */

/* ==== config.js - Config & Constants ==== */
// Endereço do servidor de notificações (Cloudflare Worker).
// DEPOIS de criares o Worker no Cloudflare, substitui pelo TEU URL:
// window.PUSH_URL = "https://radar-golo.TUO-NOME.workers.dev";
window.PUSH_URL = "https://radar-golo.mantovunascomercial.workers.dev";

// Supabase (Fantasy) - chaves públicas (anon key é segura no browser, protegida por RLS)
window.SUPABASE_URL = "https://zpxnygxrunamgubnmhwi.supabase.co";
window.SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpweG55Z3hydW5hbWd1Ym5taHdpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyOTAwOTUsImV4cCI6MjExMTg2NjA5NX0.hPo_eyWigNvuuFDLEXegmsSOHE7F_3hHbPXEqR4Qwcc";

/* ==== fallbacks.js - Fallbacks & Utilities ==== */
/* Radar do Golo · rede de segurança.
   - Ficheiros de dados do site (.json/.csv): se a rede ou o GitHub falharem, usa a última cópia boa guardada no telemóvel.
   - ESPN: se o endereço principal falhar, tenta o endereço espelho da própria ESPN; se também falhar, usa a última resposta boa (até 24 h).
   - Nada disto muda o que vês quando tudo está a funcionar. */
(function () {
  if (!window.fetch || !window.caches) return;
  var orig = window.fetch.bind(window), NOME = "rg-dados-v1", ESPN = ["site.api.espn.com", "site.web.api.espn.com"], MAX_IDADE_ESPN = 24 * 3600e3;
  function urlDe(i) { try { return typeof i === "string" ? i : (i && i.url) || ""; } catch (e) { return ""; } }
  function metodo(i, init) { return String((init && init.method) || (i && i.method) || "GET").toUpperCase(); }
  async function guardar(chave, resp) {
    try {
      var c = await caches.open(NOME), h = new Headers(resp.headers); h.set("x-rg-t", String(Date.now()));
      var corpo = await resp.blob();
      await c.put(chave, new Response(corpo, { status: 200, headers: h }));
    } catch (e) { }
  }
  async function daCache(chave, idadeMax) {
    try {
      var c = await caches.open(NOME), r = await c.match(chave, { ignoreSearch: false });
      if (!r) return null;
      var t = +r.headers.get("x-rg-t") || 0;
      if (idadeMax && Date.now() - t > idadeMax) return null;
      return r;
    } catch (e) { return null; }
  }
  function semBust(u) { return u.replace(/([?&])(_?v|t|cb|_)=[^&]*&?/g, "$1").replace(/[?&]$/, ""); }

  window.fetch = async function (input, init) {
    var url = urlDe(input), m = metodo(input, init), u;
    if (m !== "GET" || !url) return orig(input, init);
    try { u = new URL(url, location.href); } catch (e) { return orig(input, init); }
    var mesmaOrigem = u.origin === location.origin, raw = u.hostname === "raw.githubusercontent.com", jsd = u.hostname === "cdn.jsdelivr.net";
    var ehDados = (mesmaOrigem || raw || jsd) && /\.(json|csv)$/i.test(u.pathname) && !/manifest/.test(u.pathname);
    var ehEspn = ESPN.indexOf(u.hostname) >= 0;
    if (!ehDados && !ehEspn) return orig(input, init);
    var chave = ehDados ? u.origin + u.pathname : u.href;   // dados do site: ignora o ?v= do cache-buster
    var ultimoErro = null;
    var tentativas;
    if (ehDados && raw) {   // espelhos dos mesmos ficheiros: raw.githubusercontent → jsDelivr → o próprio site
      var m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/([^/]+)\/(.*)$/);
      tentativas = [url];
      if (m) { tentativas.push("https://cdn.jsdelivr.net/gh/" + m[1] + "/" + m[2] + "@" + m[3] + "/" + m[4] + u.search); tentativas.push("https://" + m[1] + ".github.io/" + m[2] + "/" + m[4] + u.search); }
    } else tentativas = null;
    if (!tentativas) tentativas = ehEspn ? ESPN.map(function (h) { var x = new URL(u.href); x.hostname = h; return x.href; }) : [url];
    if (ehEspn) tentativas.sort(function (a, b) { return (a.indexOf(u.hostname) >= 0 ? 0 : 1) - (b.indexOf(u.hostname) >= 0 ? 0 : 1); });
    for (var i = 0; i < tentativas.length; i++) {
      try {
        var r = await orig(tentativas[i], init);
        if (r.ok) { guardar(chave, r.clone()); return r; }
        ultimoErro = r;
        if (r.status < 500 && r.status !== 429 && ehEspn) return r;   // 4xx da ESPN = esse recurso não existe, não adianta insistir
        if (ehDados && r.status === 404) break;
      } catch (e) { ultimoErro = e; if (init && init.signal && init.signal.aborted) throw e; }
    }
    var c = await daCache(chave, ehEspn ? MAX_IDADE_ESPN : 0);
    if (c) { try { window.__RG_DESATUALIZADO = (window.__RG_DESATUALIZADO || 0) + 1; } catch (e) { } return c; }
    if (ultimoErro instanceof Response) return ultimoErro;
    throw ultimoErro || new Error("rede indisponível");
  };
})();

/* ==== fotos.js - Photo Loading ==== */
/* Radar do Golo – fotos de jogadores a partir de várias fontes, com recurso automático à seguinte:
   1) ESPN (por id)  2) Bzzoiro (por nome, índice jogadores/fotos.json)  3) TheSportsDB (índice jogadores/fotos_tsdb.json)  4) inicial do nome */
(function(){
  var IDX=null,TS=null,P=null;
  function norm(s){return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim()}
  function fl(n){var t=norm(n).split(" ");return t.length>1?t[0]+" "+t[t.length-1]:""}
  // Cache-busting: timestamp muda a cada minuto (igual ao index.html)
  function cacheBust(u){return u+"?t="+Math.floor(Date.now()/60000)}
  function J(u){return fetch(cacheBust(u)).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}
  function carregar(){
    if(P) return P;
    P=Promise.all([J("jogadores/fotos.json"),J("jogadores/fotos_tsdb.json")]).then(function(r){IDX=r[0]||{};TS=r[1]||{};return true});
    return P;
  }
  function bz(nome,eq){
    if(!IDX||!nome) return null;
    var id=IDX["c:"+norm(nome)+"|"+norm(eq)]||IDX["n:"+norm(nome)]||IDX["f:"+fl(nome)];
    return id?"https://sports.bzzoiro.com/img/player/"+id+"/":null;
  }
  function tsdb(nome,eq){
    if(!TS||!nome) return null;
    return TS[norm(nome)+"|"+norm(eq)]||TS[norm(nome)]||null;
  }
  /* p = {nome, eq, espn (id ESPN, opcional), bz (id Bzzoiro, opcional)} */
  function urls(p){
    var u=[];
    if(p.espn) u.push("https://a.espncdn.com/i/headshots/soccer/players/full/"+p.espn+".png");
    if(p.bz) u.push("https://sports.bzzoiro.com/img/player/"+p.bz+"/");
    var b=bz(p.nome,p.eq); if(b&&u.indexOf(b)<0) u.push(b);
    var t=tsdb(p.nome,p.eq); if(t) u.push(t);
    return u;
  }
  function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  /* devolve <img> com cadeia de recurso; no fim troca por <span class=cls>I</span> */
  window.fotoImg=function(p,cls,style,semInicial){
    var u=urls(p),ini=semInicial?"":E((p.nome||"?").trim().charAt(0).toUpperCase());
    var span='<span class="'+E(cls||"")+'" style="'+E(style||"")+'">'+ini+'</span>';
    if(!u.length) return semInicial?"":span;
    return '<img class="'+E(cls||"")+'" style="'+E(style||"")+'" loading="lazy" alt="" referrerpolicy="no-referrer" src="'+E(u[0])+'" data-fu="'+E(JSON.stringify(u.slice(1)))+'" data-fi="'+ini+'" data-fc="'+E(cls||"")+'" data-fs="'+E(style||"")+'" onerror="fotoNext(this)">';
  };
  window.fotoNext=function(img){
    var rest=[];try{rest=JSON.parse(img.getAttribute("data-fu")||"[]")}catch(e){}
    if(rest.length){img.setAttribute("data-fu",JSON.stringify(rest.slice(1)));img.src=rest[0];return}
    if(!img.getAttribute("data-fi")){img.remove();return}
    var s=document.createElement("span");s.className=img.getAttribute("data-fc")||"";s.setAttribute("style",img.getAttribute("data-fs")||"");s.textContent=img.getAttribute("data-fi")||"?";
    img.replaceWith(s);
  };
  window.FOTOS={pronto:carregar,urls:urls};
  // começa a carregar os índices quando o telemóvel está livre (não atrasa a abertura do site)
  (window.requestIdleCallback||function(f){setTimeout(f,2500)})(carregar);
})();

/* ==== ajustes.js - Adjustments ==== */
/* Radar do Golo – ajustes visuais: botões das ligas alinhados e cor do clube tirada do próprio emblema */
(function(){
  var st=document.createElement("style");
  st.textContent=
    "#ligasFilterChips{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px!important;overflow:visible!important;padding:4px 0!important}"+
    "@media(min-width:560px){#ligasFilterChips{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}}"+
    "#ligasFilterChips .liga-chip{width:100%;min-height:42px;display:flex;align-items:center;justify-content:center;text-align:center;white-space:normal!important;line-height:1.15;padding:8px 10px!important;box-sizing:border-box}";
  document.head.appendChild(st);

  /* cores oficiais só para clubes em que o emblema engana (nome exato, em minúsculas) */
  var FIXAS={"benfica":"#e30613","sporting":"#00945e","porto":"#003c8f","braga":"#c8102e","arsenal":"#ef0107","chelsea":"#034694","liverpool":"#c8102e","man. united":"#da291c","man. city":"#6cabdd","tottenham":"#132257","real madrid":"#2c3e7a","barcelona":"#a50044","atlético de madrid":"#cb3524","bayern de munique":"#dc052d","bayern":"#dc052d","dortmund":"#fde100","psg":"#004170","juventus":"#111111","inter":"#0068a8","milan":"#fb090b","napoli":"#12a0d7"};
  var cache={};

  /* cores dos clubes (cor principal do equipamento), por nome normalizado. "=" no início = nome exato */
  var COR_RAW="=benfica #e30613|sport lisboa e benfica #e30613|=sporting #00945e|=sporting cp #00945e|sporting clube de portugal #00945e|sporting lisbon #00945e|sporting lisboa #00945e|sporting clube de braga #c8102e|=braga #c8102e|=porto #003c8f|fc porto #003c8f|vitoria sc #1a1a1a|vitoria guimaraes #1a1a1a|santa clara #c8102e|arouca #f2c200|gil vicente #c8102e|famalicao #003a8c|estrela da amadora #c8102e|moreirense #0a8a3c|nacional #1a1a1a|rio ave #0b8a3d|casa pia #1a1a1a|estoril #f2c200|maritimo #0a7a3c|tondela #00a650|boavista #1a1a1a|"+
  "arsenal #ef0107|aston villa #670e36|bournemouth #da291c|brentford #e30613|brighton #0057b8|burnley #6c1d45|chelsea #034694|crystal palace #1b458f|everton #003399|fulham #1a1a1a|leeds #1d428a|liverpool #c8102e|manchester city #6cabdd|man city #6cabdd|manchester united #da291c|man united #da291c|newcastle #241f20|nottingham forest #dd0000|sunderland #eb172b|tottenham #132257|west ham #7a263a|wolverhampton #fdb913|wolves #fdb913|hull city #f5a12d|ipswich #0044aa|coventry #59cbe8|leicester #003090|southampton #d71920|luton #f78f1e|sheffield united #ee2737|west bromwich #122f67|norwich #00a650|watford #fbee23|middlesbrough #e30613|"+
  "real madrid #1e3a8a|barcelona #a50044|atletico de madrid #cb3524|atletico madrid #cb3524|betis #0bb363|sevilla #d71920|athletic #ee2523|real sociedad #0067b1|villarreal #f1c40f|alaves #0761af|racing de santander #00a650|racing club de santander #00a650|osasuna #d91a21|deportivo la coruna #0b3a8c|rayo vallecano #d71920|espanyol #007fc8|valencia #f28c1c|celta #8ac3ee|getafe #005999|elche #00843d|malaga #0a5ba8|mallorca #e20613|girona #ef3340|las palmas #ffd700|granada #d71920|cadiz #ffd100|almeria #d71920|"+
  "lazio #87d8f7|=roma #8e1f2f|as roma #8e1f2f|internazionale #0068a8|=inter #0068a8|=milan #fb090b|ac milan #fb090b|como #0b5ba8|juventus #1a1a1a|bologna #a21c26|napoli #12a0d7|atalanta #1e71b8|genoa #a3212a|cagliari #a01d2c|torino #8a1538|monza #d71920|lecce #f4b400|fiorentina #5f2e8f|sassuolo #00a651|venezia #f08a00|udinese #1a1a1a|parma #f2c200|verona #f2c200|empoli #0072bc|sampdoria #0072bc|"+
  "borussia dortmund #fde100|dortmund #fde100|bayern #dc052d|leverkusen #e32221|freiburg #c00000|leipzig #dd0741|frankfurt #e1000f|werder #1d9053|augsburg #ba3733|stuttgart #e32219|koln #ed1c24|mainz #c3141e|hamburg #0a3a8c|paderborn #0057b8|hoffenheim #1961b5|schalke #004d9d|union berlin #eb1923|monchengladbach #0a8a3c|gladbach #0a8a3c|wolfsburg #65b32e|heidenheim #e2001a|bochum #005ca9|st pauli #6b4423|"+
  "paris saint germain #004170|psg #004170|marseille #2faee0|lyonnais #0a3a8c|=lyon #0a3a8c|monaco #e41b17|rennais #e2001a|rennes #e2001a|lille #e01e13|brest #e2001a|toulouse #4b2a85|lens #f5c400|=nice #d71920|ogc nice #d71920|lorient #f58220|strasbourg #0a6ebd|auxerre #0070b8|angers #1a1a1a|le havre #00a3e0|nantes #ffd100|reims #e2001a|metz #8a1538|troyes #0a3a8c|hamburger #0a3a8c|brestois #e2001a|levante #b3121d|frosinone #f2c200";
  var COR_LISTA=COR_RAW.split("|").map(function(x){var m=x.match(/^(=?)(.+) (#[0-9a-f]{6})$/);return m?{ex:!!m[1],k:m[2],c:m[3]}:null}).filter(Boolean).sort(function(a,b){return b.k.length-a.k.length});
  function nn(t){return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|ac|rc|rcd|ca|sl|club|clube|de|1|1909|1907|1913|1899|1901|04|05|07|09|29|98|96|46)\b/g," ").replace(/\s+/g," ").trim()}
  function corFixa(t){
    try{
      var n=nn(t);if(/(^| )(b|ii|u\d\d)$/.test(n))return null;
      for(var i=0;i<COR_LISTA.length;i++){var e=COR_LISTA[i],k=nn(e.k);if(e.ex?n===k:(" "+n+" ").indexOf(" "+k+" ")>=0)return e.c}
      return FIXAS[short(t).toLowerCase()]||null;
    }catch(e){return null}
  }

  window.teamColor=function(t){return corFixa(t)||cache[t]||null};

  function hsl(r,g,b){r/=255;g/=255;b/=255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,s=0,h=0,d=mx-mn;
    if(d){s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60}return[h,s,l]}
  function hex(n){return "#"+[n>>16&255,n>>8&255,n&255].map(function(x){return ("0"+x.toString(16)).slice(-2)}).join("")}

  /* cor dominante do emblema: ignora transparente, branco e cinzentos; escolhe a mais frequente/saturada (média real do grupo de cores) */
  function corDoEmblema(t){
    return new Promise(function(res){
      var u;try{u=clubIconUrl(t)}catch(e){return res(null)}
      var im=new Image();
      im.onload=function(){
        try{
          var W=40,c=document.createElement("canvas");c.width=W;c.height=W;var x=c.getContext("2d");x.drawImage(im,0,0,W,W);
          var d=x.getImageData(0,0,W,W).data,B={};
          for(var i=0;i<d.length;i+=4){
            if(d[i+3]<200) continue;
            var r=d[i],g=d[i+1],b=d[i+2],q=hsl(r,g,b);
            if(q[2]>.88||q[2]<.08) continue;
            var k=((r>>5)<<6)|((g>>5)<<3)|(b>>5),w=q[1]<.2?.15:1+q[1]*2;
            var o=B[k]||(B[k]={w:0,n:0,r:0,g:0,b:0});o.w+=w;o.n++;o.r+=r;o.g+=g;o.b+=b;
          }
          var best=null;for(var kk in B){if(!best||B[kk].w>best.w)best=B[kk]}
          if(!best||best.n<6) return res(null);
          res(hex((Math.round(best.r/best.n)<<16)|(Math.round(best.g/best.n)<<8)|Math.round(best.b/best.n)));
        }catch(e){res(null)}
      };
      im.onerror=function(){res(null)};im.src=u;
    });
  }

  function pintar(){
    var b=document.querySelector("#equipa .tbanner:not([data-cor])");if(!b)return;
    var team=typeof getTeam==="function"?getTeam():"";if(!team)return;
    b.setAttribute("data-cor","1");
    var fixa=corFixa(team);
    function aplicar(c){
      if(!c)return;cache[team]=c;
      var ink=typeof inkOn==="function"?inkOn(c):"#fff";
      b.style.background=c;b.style.color=ink;
      var p=b.querySelector("#pick");if(p){p.style.color=ink;p.style.borderColor=ink}
    }
    if(fixa) aplicar(fixa); else corDoEmblema(team).then(aplicar);
  }
  new MutationObserver(function(){setTimeout(pintar,0)}).observe(document.body,{childList:true,subtree:true});
  pintar();
})();

/* ==== noticias-pt.js - News ==== */
/* Radar do Golo – Notícias 100% PT-PT, com tema certo.
   Corre antes de desenhar as notícias: esconde o que não está em português de Portugal
   (inglês, espanhol, brasileiro), tira lixo dos subtítulos e volta a escolher o tema
   (Premier League, Transferências, Seleções…) pelo conteúdo e pelo clube. */
(function () {
  
  var ES = "el los las una unos unas y pero también porque según esta este fue han sus del más su tras está ha ser sobre entre desde donde cuando hasta muy como después año años partido equipo jugador rueda prensa nuevo nueva vuelve puerta dice ante contra en resumen primera segunda final jornada gana pierde".split(" ");
  var EN = "the and with will has have his her their after against which said says of to in is for on as at by from was were be are it this that how what could would not but about over into up out he she they who more than new before keeping isn't".split(" ");
  var PT = "de o a os as que não um uma do da dos das para com em na no nos nas foi é se por mais ao à pelo pela são já mas como ter tem após sobre entre até também seu sua seus suas pelos pelas está estão ser será vai vão há muito".split(" ");
  var BR = /\b(gol|gols|golaço|time|times|torcida|torcedor|técnico|rodada|placar|elenco|goleiro|atacante|zagueiro|fenômeno|equipe|rebaixamento|campeonato brasileiro|brasileirão)\b/i;
  var NAOFUT = /\b(futebol americano|cr[ií]quete|lan[cç]ador|nata[cç][aã]o|piscina|primeiro-ministro|NBA|NFL|NHL|MLB|WNBA|Celtics|Grizzlies|Lakers|Warriors|Spurs|Knicks|Super Bowl|Fórmula 1|MotoGP|andebol|basquetebol|ténis|ténis de mesa|voleibol|hóquei|ciclismo|Volta a Portugal|G20|eleições)\b/i;
  var set = function (a) { var o = {}; a.forEach(function (x) { o[x] = 1 }); return o };
  var sES = set(ES), sEN = set(EN), sPT = set(PT);

  function toks(t) { return (t.toLowerCase().match(/[a-záéíóúâêôãõàç']+/g) || []) }
  function linguaPT(t) {
    if (/[ñ¿¡]/.test(t)) return false;
    var w = toks(t); if (w.length < 3) return true;
    var es = 0, en = 0, pt = 0;
    w.forEach(function (x) { if (sES[x]) es++; if (sEN[x]) en++; if (sPT[x]) pt++ });
    var n = w.length;
    if (es >= 2 && es >= pt * .7) return false;
    if (en >= 2 && en >= pt * .7) return false;
    if (n <= 8 && pt === 0 && (en >= 1 || es >= 1)) return false;
    return true;
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\b(fc|cf|sc|cd|ac|as|ss|sl|sk|clube|club|de|do|da|futebol|sad|sporting clube)\b/g, " ").replace(/\s+/g, " ").trim() }

  var CAT_DE_LIGA = { "Liga Portugal": "portugal", "Liga Portugal 2": "portugal", "Taça de Portugal": "portugal", "Taça da Liga": "portugal", "Premier League": "premier_league", "La Liga": "la_liga", "Serie A": "serie_a", "Bundesliga": "bundesliga", "Ligue 1": "ligue_1", "Liga dos Campeões": "champions_league", "Liga Europa": "europa_league", "Liga Conferência": "europa_league" };
  var PRINC = { "Liga Portugal": 1, "Premier League": 1, "La Liga": 1, "Serie A": 1, "Bundesliga": 1, "Ligue 1": 1 };

  var _mapa = null;
  function mapaClubes() {
    if (_mapa) return _mapa;
    var cont = {};
    try {
      var rows = [].concat((DATA.G || []), (DATA.X || []));
      rows.forEach(function (r) {
        if (!PRINC[r.liga]) return;
        [r.casa, r.fora].forEach(function (t) { var k = norm(t); if (k) (cont[k] = cont[k] || {})[r.liga] = 1 });
      });
    } catch (e) { }
    if (Object.keys(cont).length) _mapa = cont;
    return cont;
  }
  function ligaDoClube(nome) {
    var m = mapaClubes(), k = norm(nome); if (!k) return "";
    var f = m[k];
    if (!f) { // nome parcial (ex.: "Porto" vs "FC Porto"): só aceita se der uma única liga
      var achados = {};
      Object.keys(m).forEach(function (c) { if (c === k || c.split(" ").indexOf(k) > -1 || (k.split(" ").length > 1 && c.indexOf(k) > -1)) Object.keys(m[c]).forEach(function (l) { achados[l] = 1 }) });
      f = achados;
    }
    var ls = Object.keys(f || {}); return ls.length === 1 ? ls[0] : "";
  }

  function limparTexto(t, titulo) {
    t = String(t || "");
    if (titulo && t.indexOf(titulo) === 0) t = t.slice(titulo.length);
    t = t.replace(/\s*(Envolve|Tópicos:)[^.]*\.?/g, " ").replace(/\s*Fonte:\s*[^.]*\.?\s*$/g, "").replace(/\s+/g, " ").trim();
    return t.replace(/^[\s.:;·|-]+/, "");
  }
  function subtituloLixo(s) { return !s || /·\s*\||^\s*\|/.test(s) || /\|\s*(Liga|Premier|La Liga|Serie|Bundesliga|Ligue)/.test(s) || /^(Internacional|Real Madrid|Barcelona)\b.*·/.test(s) }

  function categoria(n, txt) {
    if (/\b(feminin[oa]s?|femenin[oa]s?|women)\b/i.test(txt)) return ["futebol_feminino", ""];
    var tit = n.title || "", RS = /\b(sele[cç][aã]o|sele[cç][oõ]es|mundial|nations league|liga das na[cç][oõ]es|convocat[oó]ria|roberto mart[ií]nez)\b/ig;
    if (/\b(taça de portugal|liga betclic|liga portugal|campeonato de portugal)\b/i.test(tit)) return ["portugal", "Liga Portugal"];
    if (RS.test(tit) || (txt.match(RS) || []).length >= 2) return ["selecoes", ""];
    if (/\b(transfer[eê]ncia|refor[cç]o|empr[eé]stimo|rescis[aã]o|cl[aá]usula|contrata[cç][aã]o|contratar|mercado de (inverno|ver[aã]o)|renova[cç][aã]o|renova[rç]|pretendente|proposta|negoceia|assinou|assina por|vai assinar|interesse (do|de|em))\b/i.test(txt)) return ["transferencias", ""];
    if (/\bchampions\b|liga dos campe[oõ]es/i.test(txt)) return ["champions_league", "Liga dos Campeões"];
    if (/liga europa|liga confer[eê]ncia|europa league|conference league/i.test(txt)) return ["europa_league", "Liga Europa"];
    var ligas = {};
    (n.clubs || []).forEach(function (c) { var l = ligaDoClube(c); if (l) ligas[l] = (ligas[l] || 0) + 1 });
    // clubes citados no título valem mais
    var best = "", bv = 0;
    Object.keys(ligas).forEach(function (l) { if (ligas[l] > bv) { bv = ligas[l]; best = l } });
    if (best) return [CAT_DE_LIGA[best] || "internacional", best];
    if (/\b(taça de portugal|liga portugal|liga 2|liga 3)\b/i.test(txt)) return ["portugal", "Liga Portugal"];
    if (n.league && !CAT_DE_LIGA[n.league]) return ["internacional", n.league];
    return ["ultimas_noticias", n.league || ""];
  }

  function processar(lista) {
    var out = [];
    (lista || []).forEach(function (n) {
      var txt = (n.title || "") + ". " + (n.summary || n.subtitle || "");
      if (NAOFUT.test(n.title || "")) return;
      if (n.processed_by === "fallback" || !n.processed_by) {
        if (!linguaPT(txt)) return;
        if (BR.test(txt) || /brasil/i.test(n.source || "")) return;
      } else if (!linguaPT(txt)) return;
      var m = Object.assign({}, n);
      if (m.url && !/^https?:\/\//i.test(m.url)) m.url = "#";
      if (m.image_url && !/^https:\/\//i.test(m.image_url)) m.image_url = "";
      m.summary = limparTexto(n.summary, n.title);
      m.subtitle = subtituloLixo(n.subtitle) ? "" : limparTexto(n.subtitle, n.title);
      if (m.subtitle && m.summary && m.subtitle === m.summary) m.subtitle = "";
      if (m.content) m.content = limparTexto(m.content, n.title) || m.summary;
      var c = categoria(m, (m.title || "") + " " + (m.summary || ""));
      m.category = c[0]; if (c[1]) m.league = c[1];
      out.push(m);
    });
    return out;
  }

  window.__NPT = { linguaPT: linguaPT, processar: processar };

  var orig = window.renderNoticias;
  if (typeof orig === "function") {
    window.renderNoticias = function (d) {
      try {
        if (d && d.news && !d.__pt) {
          d = Object.assign({}, d, { news: processar(d.news), filters: {}, __pt: 1 });
          d.total = d.news.length;
        }
      } catch (e) { console.warn("noticias-pt:", e) }
      return orig(d);
    };
  }
})();

/* ==== perfil.js - Profile ==== */
/* Radar do Golo – perfil da conta: alcunha, equipa favorita sincronizada, palavra-passe, sair/apagar */
(function(){
  var $=function(i){return document.getElementById(i)};
  var E=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
  function user(){try{return typeof currentUser!=="undefined"?currentUser:null}catch(e){return null}}
  var P=null,syncedFor=null,aplicar=false;

  async function rpc(n,a){
    var c=await window.initSupabase(); if(!c) throw new Error("Sem ligação ao servidor.");
    var r=await c.rpc(n,a||{}); if(r.error) throw new Error(r.error.message||"Erro"); return r.data;
  }
  function msg(t,ok){var m=$("pfMsg");if(m){m.textContent=t;m.style.color=ok?"#1f9d55":"#d64545"}}

  /* ---- equipa favorita: sobe para a conta quando a mudas, desce quando entras ---- */
  var setTeamOrig=window.setTeam;
  if(typeof setTeamOrig==="function"){
    window.setTeam=function(t){
      setTeamOrig(t);
      if(!aplicar&&user()){rpc("fg_guardar_favorita",{p_equipa:t||""}).then(function(){if(P)P.equipa_favorita=t||null}).catch(function(){})}
    };
  }
  async function sync(){
    var u=user(); if(!u||syncedFor===u.id) return;
    syncedFor=u.id;
    try{
      P=await rpc("fg_meu_perfil");
      var loc=typeof getTeam==="function"?getTeam():"";
      if(P&&P.equipa_favorita&&P.equipa_favorita!==loc){
        aplicar=true; try{setTeamOrig(P.equipa_favorita)}finally{aplicar=false}
        try{draw()}catch(e){}
      }else if(P&&!P.equipa_favorita&&loc){
        rpc("fg_guardar_favorita",{p_equipa:loc}).catch(function(){});
      }
    }catch(e){syncedFor=null}
  }
  var uaOrig=window.updateUserAvatar;
  window.updateUserAvatar=function(){
    if(typeof uaOrig==="function") uaOrig.apply(this,arguments);
    if(!user()){syncedFor=null;P=null}
    ligarAvatar(); sync();
  };
  function ligarAvatar(){
    ["userAvatarCircle","userName"].forEach(function(id){var el=$(id);if(el&&!el.dataset.pf){el.dataset.pf="1";el.style.cursor="pointer";el.title="O meu perfil";el.addEventListener("click",abrir)}});
  }

  /* ---- janela de perfil ---- */
  async function abrir(){
    var u=user(),d=$("dlg"); if(!u||!d) return;
    if(!P){try{P=await rpc("fg_meu_perfil")}catch(e){P={}}}
    var nome=P.alcunha||(u.email||"?").split("@")[0];
    var eq=(typeof getTeam==="function"&&getTeam())||"";
    var desde=P.criado_em?new Date(P.criado_em).toLocaleDateString("pt-PT",{day:"numeric",month:"long",year:"numeric"}):"";
    d.innerHTML='<form id="pfForm" style="padding:22px;max-width:380px;position:relative" novalidate>'+
      '<button type="button" class="btn sec" style="position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;padding:0" aria-label="Fechar" onclick="document.getElementById(\'dlg\').close()">✕</button>'+
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px"><div style="width:52px;height:52px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:22px">'+E(String(nome).charAt(0).toUpperCase())+'</div><div><div style="font-weight:800;font-size:19px">'+E(nome)+'</div><div class="muted" style="font-size:13px">'+E(u.email||"")+(desde?'<br>Conta criada a '+E(desde):'')+'</div></div></div>'+
      '<label class="muted">Alcunha (3-20: letras, números, _ . -)</label><div style="display:flex;gap:8px;margin:4px 0 12px"><input class="fg-inp" id="pfNick" maxlength="20" value="'+E(P.alcunha||"")+'" style="flex:1"><button class="btn" type="button" id="pfNickGo">Guardar</button></div>'+
      '<label class="muted">Equipa favorita (guardada na conta)</label><div style="display:flex;gap:8px;align-items:center;margin:4px 0 12px"><div style="flex:1;font-weight:700">'+(eq?'⭐ '+E(typeof short==="function"?short(eq):eq):'<span class="muted">Ainda não escolheste</span>')+'</div><button class="btn sec" type="button" id="pfTeam">'+(eq?"Mudar":"Escolher")+'</button></div>'+
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px"><button class="btn sec" type="button" id="pfPass">Mudar palavra-passe (enviar email)</button><button class="btn sec" type="button" id="pfOut">Terminar sessão</button><button class="btn sec" type="button" id="pfDel" style="color:#d64545;border-color:#d64545">Apagar conta</button></div>'+
      '<div id="pfMsg" style="text-align:center;min-height:20px;margin-top:10px;font-size:14px"></div></form>';
    $("pfForm").onsubmit=function(e){e.preventDefault()};
    $("pfNickGo").onclick=async function(){
      var n=$("pfNick").value.trim();
      try{var r=await rpc("fg_mudar_alcunha",{p_alcunha:n});P.alcunha=r.alcunha;msg("Alcunha guardada ✅",true);
        try{updateUserAvatar()}catch(e){}}catch(e){msg(erroTxt(e))}
    };
    $("pfTeam").onclick=function(){d.close();var t=document.querySelector('[data-t="equipa"]');if(t)t.click();window.scrollTo(0,0);setTimeout(function(){var b=$("pick")||$("teamBtn");if(b&&b.offsetParent)b.click()},200)};
    $("pfPass").onclick=async function(){
      try{var c=await window.initSupabase();var r=await c.auth.resetPasswordForEmail(u.email,{redirectTo:location.origin+location.pathname});
        if(r.error) throw r.error; msg("Enviámos um email para "+u.email+" ✅",true)}catch(e){msg(erroTxt(e))}
    };
    $("pfOut").onclick=function(){d.close();window.logout()};
    $("pfDel").onclick=function(){d.close();window.deleteAccount()};
    if(!d.open) d.showModal();
  }
  function erroTxt(e){var m=String((e&&e.message)||e||"");if(/rate|limit/i.test(m))return"Demasiados pedidos. Tenta daqui a pouco.";return m||"Algo correu mal. Tenta outra vez."}

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){ligarAvatar();sync()});else{ligarAvatar();sync()}
  window.abrirPerfil=abrir;
})();

/* ==== equipa.js - Team ==== */
/* Radar do Golo · "A minha equipa": escolha de equipa nova (grelha de emblemas + pesquisa)
   e troca rápida entre as equipas usadas recentemente. */
(function () {
  
  var REC = "radar_equipas_recentes";
  function lerRec() { try { return JSON.parse(localStorage.getItem(REC) || "[]").filter(Boolean).slice(0, 5); } catch (e) { return []; } }
  function gravaRec(t) { if (!t) return; var l = lerRec().filter(function (x) { return x !== t; }); l.unshift(t); try { localStorage.setItem(REC, JSON.stringify(l.slice(0, 5))); } catch (e) { } }

  var setOrig = window.setTeam;
  window.setTeam = function (t) { setOrig(t); gravaRec(t); };
  try { var a = getTeam(); if (a) gravaRec(a); } catch (e) { }


  /* Lista de clubes por liga só com os clubes da época atual (a lista do bot traz clubes descidos/antigos) */
  var TAM = { "Premier League": 20, "La Liga": 20, "Serie A": 20, "Bundesliga": 18, "Ligue 1": 18, "Liga Portugal": 18, "Eredivisie": 18, "Championship": 24, "Brasileirão": 20 };
  var teamIndexOrig = window.teamIndex;
  window.teamIndex = function () {
    var idx = teamIndexOrig(), real = {}, hoje = new Date(), ano = hoje.getUTCMonth() >= 6 ? hoje.getUTCFullYear() : hoje.getUTCFullYear() - 1, corte = Date.UTC(ano, 6, 1);
    try { getJogosBase().forEach(function (j) { var t = Date.parse(j.inicio_utc || j.data_utc || j.data || ""); if (t && t < corte) return; (real[j.liga] = real[j.liga] || []).push(j.casa, j.fora); }); } catch (e) { }
    var chave = function (t) { var u = ""; try { u = clubIconUrl(t); } catch (e) { } return /_sem_emblema/.test(u) || !u ? "n:" + normalizaEquipa(t) : u; };
    Object.keys(idx).forEach(function (l) {
      var N = TAM[l], R = real[l]; if (!N || !R) return;
      var uniq = [], vis = {}; R.forEach(function (t) { if (!t) return; var k = chave(t), n = "n:" + normalizaEquipa(t); if (vis[k] || vis[n]) return; vis[k] = vis[n] = 1; uniq.push(t); });
      /* junta variantes do mesmo clube: "PSV" / "PSV Eindhoven", "Como" / "Como 1907", "Zwolle" / "PEC Zwolle" */
      var GEN = /^(paris|manchester|real|atletico|sporting|inter|union|olympique|borussia|west|sheffield|nottingham|athletic|racing|dynamo|aston|milan|madrid|united|city|newcastle united)$/;
      var tk = function (t) { return normalizaEquipa(t).split(" ").filter(Boolean); };
      uniq = uniq.filter(function (a) { var ta = tk(a); if (ta.length !== 1 || GEN.test(ta[0])) return true; return !uniq.some(function (b) { if (b === a) return false; var tb = tk(b); return tb.length > ta.length && tb.indexOf(ta[0]) > -1; }); });
      if (uniq.length >= Math.ceil(N * 0.85)) {
        var out = uniq.slice();
        idx[l] = out.sort(function (a, b) { return short(a).localeCompare(short(b), "pt"); });
      }
    });
    return idx;
  };

  var css = document.createElement("style");
  css.textContent = [
    /* banner */
    ".tbanner{border-radius:22px;padding:20px 22px 22px!important}",
    ".tbanner:after{content:'';position:absolute;inset:0;background:radial-gradient(120% 90% at 100% 0%,rgba(255,255,255,.22),transparent 55%);pointer-events:none}",
    ".tbanner>*{position:relative;z-index:1}",
    ".tb-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
    ".tb-sw{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
    ".tb-chip{width:38px;height:38px;border-radius:50%;border:2px solid transparent;background:rgba(255,255,255,.9);display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;transition:transform .15s,border-color .15s}",
    ".tb-chip:hover{transform:translateY(-2px) scale(1.06)}.tb-chip.on{border-color:currentColor;box-shadow:0 0 0 2px rgba(255,255,255,.55)}",
    ".tb-chip .club-icon-wrap,.tb-chip img{width:24px!important;height:24px!important}",
    ".tb-btn{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:9px 16px;font:inherit;font-size:13px;font-weight:800;letter-spacing:.02em;cursor:pointer;background:rgba(255,255,255,.18);backdrop-filter:blur(6px);border:1.5px solid currentColor;color:inherit;transition:background .15s,transform .15s}",
    ".tb-btn:hover{background:rgba(255,255,255,.32);transform:translateY(-1px)}",
    "@media(min-width:900px){.tbanner{padding:26px 34px 30px!important}.tbanner .team-name-large{font-size:clamp(44px,5vw,72px)}.tbanner .team-logo-right .club-icon,.tbanner .team-logo-right img{width:190px!important;height:190px!important}}",
    /* seletor */
    "dialog#dlg:has(.tp){width:min(94vw,780px)!important;max-height:90dvh!important;padding:0!important;overflow:hidden!important}",
    ".tp{display:flex;flex-direction:column;max-height:90dvh}",
    ".tp-h{padding:20px 22px 10px}.tp-h h3{margin:0;font-family:var(--serif);font-size:26px;letter-spacing:-.02em}",
    ".tp-s{margin:12px 0 0;position:relative}.tp-s input{width:100%;box-sizing:border-box;padding:13px 16px 13px 42px;border-radius:14px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:16px}",
    ".tp-s:before{content:'🔎';position:absolute;left:14px;top:50%;transform:translateY(-50%);font-size:16px}",
    ".tp-l{flex:0 0 auto;min-height:52px;display:flex;gap:8px;overflow-x:auto;padding:10px 22px;scrollbar-width:none}.tp-l::-webkit-scrollbar{display:none}",
    ".tp-l button{flex:0 0 auto;white-space:nowrap;line-height:1.2;height:36px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:8px 14px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}",
    ".tp-l button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}",
    ".tp-g{flex:1;overflow-y:auto;padding:6px 22px 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;align-content:start;min-height:200px}",
    "@media(min-width:640px){.tp-g{grid-template-columns:repeat(5,1fr)}}",
    ".tp-t{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 6px 10px;border-radius:16px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font:inherit;transition:transform .15s,border-color .15s,box-shadow .15s}",
    ".tp-t:hover{transform:translateY(-2px);border-color:var(--ink)}",
    ".tp-t.on{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 25%,transparent);background:color-mix(in srgb,var(--accent) 7%,var(--card))}",
    ".tp-t span.n{font-size:12px;font-weight:800;line-height:1.15;text-align:center;overflow-wrap:anywhere}",
    ".tp-t small{font-size:10px;color:var(--muted);margin-top:-4px}",
    ".tp-f{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:14px 22px;border-top:1px solid var(--line);background:var(--card)}",
    ".tp-f .sel{font-weight:800;font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".tp-f .ctas{display:flex;gap:8px;margin:0}",
    "@media(max-width:560px){.tp-f{flex-wrap:wrap}.tp-f .sel{flex:1 0 100%}.tp-f .ctas{flex:1 0 100%}.tp-f .ctas .btn{flex:1}}",
    ".tp-vazio{grid-column:1/-1;text-align:center;color:var(--muted);padding:30px 0}"
  ].join("\n");
  document.head.appendChild(css);

  window.teamBanner = function (team) {
    var c = teamColor(team) || "#141210", ink = inkOn(c);
    var icon = clubIconImg(team, 160, { noBg: true, noWrap: true, radius: 0, shadow: false });
    var rec = lerRec().filter(function (t) { return t !== team; }).slice(0, 4);
    var chips = rec.map(function (t) { return '<button class="tb-chip" data-team="' + esc(t) + '" title="' + esc(short(t)) + '" aria-label="Mudar para ' + esc(short(t)) + '">' + clubIconImg(t, 24) + "</button>"; }).join("");
    return '<div class="tbanner" style="background:' + c + ";color:" + ink + ';min-height:180px">' +
      '<div class="tb-top"><div class="tk">A tua equipa</div><div class="tb-sw">' + chips + '<button class="tb-btn" id="pick" type="button">⇄ Trocar de equipa</button></div></div>' +
      '<div class="tn-banner"><div class="team-info-left"><div class="team-name-large">' + esc(short(team)) + '</div></div><div class="team-logo-right">' + icon + "</div></div></div>";
  };

  window.bindTeamButtons = function () {
    var b = document.getElementById("pick"); if (b) b.onclick = function () { openTeamDialog(false); };
    document.querySelectorAll(".tb-chip").forEach(function (x) {
      x.onclick = function () { setTeam(x.dataset.team); try { updateTeamBtn(); } catch (e) { } draw(); };
    });
  };

  window.openTeamDialog = function (first) {
    var d = document.getElementById("dlg"), cur = getTeam(), idx = teamIndex(), ligas = Object.keys(idx).sort(ligaCmp);
    var sel = cur, ligaSel = ligas.find(function (l) { return idx[l].some(function (t) { return t === cur || (cur && mesmo(t, cur)); }); }) || ligas[0] || "", q = "";
    if (!ligas.length) {
      d.innerHTML = '<div class="tp"><div class="tp-h"><h3>A tua equipa favorita</h3><p class="muted">As equipas aparecem assim que houver dados de jogos.</p></div><div class="tp-f"><span></span><div class="ctas"><button class="btn sec" id="tc" type="button">Fechar</button></div></div></div>';
      d.querySelector("#tc").onclick = function () { d.close(); }; if (!d.open) d.showModal(); return;
    }
    d.innerHTML = '<form method="dialog" class="tp" id="tf"><div class="tp-h"><h3>' + (first ? "Bem-vindo ao Radar do Golo 👋" : "Escolhe a tua equipa") + "</h3>" +
      '<div class="muted" style="margin-top:4px;font-size:13px">' + (first ? "Vês aqui o próximo jogo, a forma e as hipóteses na época. " : "") + 'Fica guardada neste dispositivo.</div>' +
      '<div class="tp-s"><input id="tq" type="search" placeholder="Procurar clube…" autocomplete="off"></div></div>' +
      '<div class="tp-l" id="tl"></div><div class="tp-g" id="tg"></div>' +
      '<div class="tp-f"><span class="sel" id="ts"></span><div class="ctas">' + (cur ? '<button class="btn sec" type="button" id="tr">Remover</button>' : "") +
      '<button class="btn sec" type="button" id="tc">' + (first ? "Agora não" : "Fechar") + '</button><button class="btn" type="submit" id="tk">Guardar</button></div></div></form>';
    var nl = d.querySelector("#tl"), ng = d.querySelector("#tg"), ns = d.querySelector("#ts"), nk = d.querySelector("#tk");
    function pinta() {
      nl.innerHTML = ligas.map(function (l) { return '<button type="button" data-l="' + esc(l) + '" class="' + (!q && l === ligaSel ? "on" : "") + '">' + esc(l) + "</button>"; }).join("");
      var lista;
      if (q) {
        var nq = q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), vistos = {}; lista = [];
        ligas.forEach(function (l) { idx[l].forEach(function (t) { var n = (t + " " + short(t)).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); if (n.indexOf(nq) > -1 && !vistos[t]) { vistos[t] = 1; lista.push([t, l]); } }); });
      } else lista = (idx[ligaSel] || []).map(function (t) { return [t, ligaSel]; });
      ng.innerHTML = lista.length ? lista.map(function (p) { return '<button type="button" class="tp-t ' + (p[0] === sel || (sel && mesmo(p[0], sel)) ? "on" : "") + '" data-t="' + esc(p[0]) + '"><span class="team-icon">' + clubIconImg(p[0], 44) + '</span><span class="n">' + esc(short(p[0])) + "</span>" + (q ? "<small>" + esc(p[1]) + "</small>" : "") + "</button>"; }).join("") : '<div class="tp-vazio">Nenhum clube encontrado.</div>';
      ns.textContent = sel ? "⭐ " + short(sel) : "Escolhe um clube"; nk.disabled = !sel;
    }
    nl.onclick = function (e) { var b = e.target.closest("button[data-l]"); if (!b) return; ligaSel = b.dataset.l; q = ""; d.querySelector("#tq").value = ""; pinta(); };
    function guarda() { if (!sel) return; setTeam(sel); try { localStorage.setItem("radar_visto", "1"); } catch (e) { } d.close(); try { updateTeamBtn(); } catch (e) { } draw(); var nb = document.querySelector('nav button[data-t="equipa"]'); if (nb) nb.click(); }
    ng.onclick = function (e) { var b = e.target.closest("button[data-t]"); if (!b) return; sel = b.dataset.t; pinta(); };
    ng.ondblclick = function (e) { var b = e.target.closest("button[data-t]"); if (b) { sel = b.dataset.t; guarda(); } };
    d.querySelector("#tq").oninput = function (e) { q = e.target.value.trim(); pinta(); };
    d.querySelector("#tc").onclick = function () { if (first) { try { localStorage.setItem("radar_visto", "1"); } catch (e) { } } d.close(); };
    var tr = d.querySelector("#tr"); if (tr) tr.onclick = function () { setTeam(""); d.close(); try { updateTeamBtn(); } catch (e) { } draw(); };
    d.querySelector("#tf").onsubmit = function (e) { e.preventDefault(); guarda(); };
    pinta(); if (!d.open) d.showModal();
    try { var on = nl.querySelector("button.on"); if (on) nl.scrollLeft = on.offsetLeft - 22; } catch (e) { }
  };
})();

/* ==== liga23.js - League ==== */
/* Radar do Golo · Liga Portugal 2, Liga 3 e taças portuguesas "quase ao vivo" (+ estatísticas da TheSportsDB quando existirem).
   A ESPN não cobre estas ligas. Em vez de esperar pelo ficheiro que se atualiza de hora a hora,
   o site pergunta diretamente à TheSportsDB (chave pública gratuita) de minuto a minuto,
   só enquanto há jogos destas ligas a decorrer ou prestes a começar (poupa pedidos).
   - mostra os jogos em "Ao vivo" (minuto ESTIMADO pela hora de início, porque a fonte grátis não dá o minuto)
   - quando o jogo acaba, o resultado entra logo nas listas (Hoje, Ligas, Época). */
(function () {
  var LIGAS = [["Liga Portugal 2", 4662], ["Liga 3", 5216], ["Taça de Portugal", 4510], ["Taça da Liga", 4509]];
  var NOMES = LIGAS.map(function (l) { return l[0]; });
  var ult = 0, ocupado = false, SLUG = "tsdb-liga23";

  function inicio(r) { return new Date(r.inicio_utc || r.data_utc || r.data); }
  function dia(d) { return d.toISOString().slice(0, 10); }
  function janelaAtiva() {
    try {
      var agora = Date.now();
      return getJogosBase().some(function (j) {
        if (NOMES.indexOf(j.liga) < 0) return false;
        var t = +new Date(j.inicio_utc);
        return agora > t - 15 * 60e3 && agora < t + 3 * 3600e3;
      });
    } catch (e) { return false; }
  }
  function minutoEstimado(t) {
    var m = Math.floor((Date.now() - t) / 60e3);
    if (m < 0) return "";
    if (m <= 46) return "≈" + Math.max(1, m) + "'";
    if (m <= 62) return "Intervalo";
    return "≈" + Math.min(m - 15, 95) + "'";
  }
  function procurar(nome, ev) {
    var rows = [].concat(DATA.X || []);
    var d = ev.dateEvent;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.liga !== nome) continue;
      if (String(r.data_utc || r.data || "").slice(0, 10) !== d && Math.abs(inicio(r) - new Date(ev.strTimestamp + "Z")) > 20 * 3600e3) continue;
      if (mesmo(r.casa, ev.strHomeTeam) && mesmo(r.fora, ev.strAwayTeam)) return r;
    }
    return null;
  }

  async function ciclo() {
    if (ocupado) return; ocupado = true; ult = Date.now();
    try {
      var vivos = [], mudou = false, hoje = new Date(), ontem = new Date(Date.now() - 864e5);
      var dias = [dia(hoje)]; if (hoje.getUTCHours() < 4) dias.push(dia(ontem));
      for (var li = 0; li < LIGAS.length; li++) {
        var nome = LIGAS[li][0], id = LIGAS[li][1];
        for (var di = 0; di < dias.length; di++) {
          var r;
          try { r = await fetchWithTimeout("https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=" + dias[di] + "&l=" + id, {}, 9000); } catch (e) { continue; }
          if (!r.ok) continue;
          var j = await r.json();
          (j.events || []).forEach(function (ev) {
            if (!ev.strHomeTeam || !ev.strAwayTeam) return;
            var ts = ev.strTimestamp ? new Date(ev.strTimestamp + (/Z|[+-]\d\d:?\d\d$/.test(ev.strTimestamp) ? "" : "Z")) : null;
            var st = String(ev.strStatus || "").toLowerCase();
            var fim = /finished|^ft$|aet|pen/.test(st);
            var gc = parseInt(ev.intHomeScore, 10), gf = parseInt(ev.intAwayScore, 10), tem = !isNaN(gc) && !isNaN(gf);
            var row = procurar(nome, ev); if (row && ev.idEvent) row.tsid = ev.idEvent;
            if (fim && tem) {
              if (row && (row.estado !== "terminado" || +row.golos_casa !== gc || +row.golos_fora !== gf)) { row.estado = "terminado"; row.golos_casa = gc; row.golos_fora = gf; mudou = true; }
              return;
            }
            var decorre = ts && Date.now() >= +ts && Date.now() < +ts + 3 * 3600e3 && !/postp|cancel|abandon|not started|^ns$/.test(st) && (tem || /1h|2h|ht|live|in play|half/.test(st));
            var espnJa = Object.keys(ESPN_CACHE).some(function (k) { return k !== SLUG && (ESPN_CACHE[k] || []).some(function (g) { return g.estado === "in" && mesmo(g.casa, ev.strHomeTeam) && mesmo(g.fora, ev.strAwayTeam); }); });
            if (decorre && !espnJa) {
              var ht = /ht|half/.test(st) || minutoEstimado(+ts) === "Intervalo";
              vivos.push({ liga: nome, casa: ev.strHomeTeam, fora: ev.strAwayTeam, golos_casa: tem ? gc : 0, golos_fora: tem ? gf : 0,
                id: undefined, tsid: ev.idEvent, slug: SLUG, estado: "in", ht: ht, relogio: minutoEstimado(+ts) || "Em jogo", inicio_utc: ts.toISOString() });
              if (row && tem && (row.golos_casa !== gc || row.golos_fora !== gf)) { row.golos_casa = gc; row.golos_fora = gf; row.estado = "ao vivo"; mudou = true; }
            }
          });
        }
      }
      ESPN_CACHE[SLUG] = vivos;
      if (vivos.length) { ESPN_LIVE.add(SLUG); } else { ESPN_LIVE.delete(SLUG); }
      if (mudou) { window.__JBRESET && window.__JBRESET(); window.draw && window.draw(); }
      else if (vivos.length && window.loadPlacarAgora) window.loadPlacarAgora();
    } catch (e) { console.warn("liga23:", e); }
    ocupado = false;
  }

  function tick() {
    var ativa = janelaAtiva();
    if (ativa && Date.now() - ult >= 60e3) ciclo();
    else if (!ativa && Date.now() - ult >= 15 * 60e3 && document.visibilityState === "visible") { if (ESPN_CACHE[SLUG] && ESPN_CACHE[SLUG].length) ESPN_CACHE[SLUG] = []; }
  }
  function arranca() {
    if (typeof DATA === "undefined" || !DATA || !DATA.X) { setTimeout(arranca, 1500); return; }
    setInterval(tick, 20e3); tick();
  }

  /* ---------- estatísticas / lances / onze da TheSportsDB (ficha do jogo) ---------- */
  var NOMEST = { "shots on goal": "Remates à baliza", "shots off goal": "Remates ao lado", "total shots": "Remates", "blocked shots": "Remates bloqueados", "ball possession": "Posse de bola", "corner kicks": "Cantos", "fouls": "Faltas", "yellow cards": "Amarelos", "red cards": "Vermelhos", "offsides": "Foras de jogo", "goalkeeper saves": "Defesas", "total passes": "Passes", "passes accurate": "Passes certos", "passes %": "Passes certos %" };
  var TS = "https://www.thesportsdb.com/api/v1/json/123/";
  async function tsGet(p) { try { var r = await fetchWithTimeout(TS + p, {}, 9000); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }
  window.__tsdbFicha = async function (id, casa, fora) {
    var out = { live: "", onze: "" };
    var res = await Promise.all([tsGet("lookupeventstats.php?id=" + id), tsGet("lookuptimeline.php?id=" + id), tsGet("lookuplineup.php?id=" + id)]);
    var st = (res[0] && res[0].eventstats) || [], tl = (res[1] && res[1].timeline) || [], lu = (res[2] && res[2].lineup) || [];
    if (tl.length) {
      tl = tl.filter(function (e) { return /goal|card|pen|subst/i.test((e.strTimeline || "") + (e.strTimelineDetail || "")); }).sort(function (a, b) { return (parseInt(a.intTime, 10) || 0) - (parseInt(b.intTime, 10) || 0); });
      var ic = function (e) { var t = ((e.strTimeline || "") + " " + (e.strTimelineDetail || "")).toLowerCase(); return /red/.test(t) ? "🟥" : /yellow/.test(t) ? "🟨" : /goal|pen/.test(t) ? "⚽" : /subst/.test(t) ? "🔁" : "•"; };
      out.live += '<h2>Lances</h2><div class="card">' + tl.map(function (e) {
        var lado = String(e.strHome || "").toLowerCase() === "yes" ? casa : fora;
        return '<div class="fev"><b>' + esc((e.intTime || "") + (e.intTime ? "'" : "")) + "</b><span>" + ic(e) + " " + esc(e.strPlayer || "") + ' <span class="muted">(' + esc(short(lado)) + ")</span></span></div>";
      }).join("") + "</div>";
    }
    if (st.length) {
      out.live += '<h2>Estatísticas</h2><div class="card">' + st.map(function (x) {
        var nome = NOMEST[String(x.strStat || "").toLowerCase()] || x.strStat, va = x.intHome, vb = x.intAway, na = parseFloat(va) || 0, nb = parseFloat(vb) || 0, tot = na + nb, pc = tot > 0 ? na / tot * 100 : 50;
        return '<div class="fst"><div class="r"><span>' + esc(va) + "</span><span>" + esc(nome) + "</span><span>" + esc(vb) + '</span></div><div class="b"><i style="width:' + pc.toFixed(0) + '%;background:#2b6cff"></i><i style="width:' + (100 - pc).toFixed(0) + '%;background:#ff7a2b"></i></div></div>';
      }).join("") + '<div class="muted" style="margin-top:8px;font-size:12px">Azul: ' + esc(short(casa)) + " · Laranja: " + esc(short(fora)) + ". Fonte: TheSportsDB, pode ter atraso.</div></div>";
    }
    if (lu.length) {
      var col = function (h) { return lu.filter(function (p) { return (String(p.strHome || "").toLowerCase() === "yes") === h && String(p.strSubstitute || "").toLowerCase() !== "yes"; }).map(function (p) { return "<div>" + esc((p.intSquadNumber ? p.intSquadNumber + " · " : "") + (p.strPlayer || "")) + "</div>"; }).join(""); };
      var A = col(true), B = col(false);
      if (A || B) out.onze = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:13px;padding:6px 0"><div><b>' + esc(short(casa)) + "</b>" + A + "</div><div><b>" + esc(short(fora)) + "</b>" + B + "</div></div>";
    }
    return out;
  };
  window.__liga23 = { ciclo: ciclo };
  setTimeout(arranca, 4000);
})();

/* ==== tacas.js - Cups ==== */
/* Radar do Golo · Taças nacionais + eliminatórias europeias.
   1) Vai buscar os calendários/resultados à ESPN (por taça, em blocos de datas) e junta-os aos jogos do site (DATA.X),
      por isso aparecem em Jogos, Época, Ligas, ficha, etc. como qualquer outra competição.
   2) Desenha o "quadro" das eliminatórias (oitavos, quartos, meias-finais, final), com jogos de ida e volta agrupados.
   Se a ESPN falhar, usa a última cópia guardada no telemóvel; se não houver, o quadro usa o que o site já tem (ex.: TheSportsDB). */
(function () {
  var CUPS = [
    { liga: "Taça de Portugal", slugs: ["por.taca.portugal"], tsdb: 4510 },
    { liga: "Taça da Liga", slugs: ["por.taca.portugal"], tsdb: 4509 },
    { liga: "Taça de Inglaterra", slugs: ["eng.fa"] },
    { liga: "Taça da Liga Inglesa", slugs: ["eng.league_cup"] },
    { liga: "Taça de Espanha", slugs: ["esp.copa_del_rey"] },
    { liga: "Taça de Itália", slugs: ["ita.coppa_italia"] },
    { liga: "Taça da Alemanha", slugs: ["ger.dfb_pokal"] },
    { liga: "Taça de França", slugs: ["fra.coupe_de_france"] },
    { liga: "Liga dos Campeões", slugs: ["uefa.champions"], ko: true },
    { liga: "Liga Europa", slugs: ["uefa.europa"], ko: true },
    { liga: "Liga Conferência", slugs: ["uefa.europa.conf"], ko: true }
  ];
  var NOMES = {}; CUPS.forEach(function (c) { NOMES[c.liga] = c; });
  var KEY = "tc_v1_", TTL = 3 * 3600e3;

  function ymd(d) { return d.getUTCFullYear() + ("0" + (d.getUTCMonth() + 1)).slice(-2) + ("0" + d.getUTCDate()).slice(-2); }
  function epocaAno() { var n = new Date(); return n.getMonth() >= 6 ? n.getFullYear() : n.getFullYear() - 1; }
  function blocos(ko) {
    var a = epocaAno(), ini = ko ? new Date(Date.UTC(a + 1, 0, 10)) : new Date(Date.UTC(a, 6, 25)), fim = new Date(Date.UTC(a + 1, 5, 30)), out = [], c = ini;
    while (c < fim) { var e = new Date(c.getTime() + 100 * 864e5); if (e > fim) e = fim; out.push(ymd(c) + "-" + ymd(e)); c = new Date(e.getTime() + 864e5); }
    return out;
  }

  /* ---------- fase (texto da ESPN → português) ---------- */
  function fasePT(t) {
    t = String(t || "").toLowerCase();
    if (!t) return "";
    if (/third|3rd place|terceiro/.test(t)) return "Disputa do 3.º lugar";
    if (/semi/.test(t)) return "Meias-finais";
    if (/quarter|quartos/.test(t)) return "Quartos de final";
    if (/round of 16|last 16|oitavos|1\/8/.test(t)) return "Oitavos de final";
    if (/round of 32|last 32|1\/16/.test(t)) return "16-avos de final";
    if (/play-?off/.test(t)) return "Play-off";
    if (/^final$|\bfinal\b/.test(t)) return "Final";
    var m = t.match(/(?:round|ronda|fase|eliminat\w+)\s*(?:of\s*)?(\d+)|(\d+)(?:st|nd|rd|th)\s*round/);
    if (m) return "Ronda " + (m[1] || m[2]);
    if (/preliminary|qualif/.test(t)) return "Pré-eliminatória";
    if (/league phase|group|matchday|jornada/.test(t)) return "";
    return "";
  }
  function faseDoEvento(ev) {
    var c = (ev.competitions || [])[0] || {}, c1 = [];
    (c.notes || ev.notes || []).forEach(function (n) { c1.push(n.headline || n.text || ""); });
    c1.push((c.type && (c.type.text || c.type.abbreviation)) || "", (ev.season && ev.season.slug) || "", ev.shortName && /final|round/i.test(ev.shortName) ? ev.shortName : "");
    for (var i = 0; i < c1.length; i++) { var f = fasePT(c1[i]); if (f) return f; }
    return "";
  }

  function parseEv(ev, cup, slug) {
    var c = (ev.competitions || [])[0]; if (!c) return null;
    var H = null, A = null; (c.competitors || []).forEach(function (x) { if (x.homeAway === "home") H = x; else if (x.homeAway === "away") A = x; });
    if (!H || !A) return null;
    var st = (ev.status || c.status || {}).type || {}, state = st.state || "pre";
    var nm = function (x) { return (x.team && (x.team.displayName || x.team.name)) || ""; };
    var o = { id: String(ev.id), slug: slug, liga: cup.liga, data: ev.date, casa: nm(H), fora: nm(A), jornada: faseDoEvento(ev),
      estado: state === "post" ? "terminado" : state === "in" ? "ao vivo" : "agendado", golos_casa: "", golos_fora: "" };
    if (state !== "pre") { o.golos_casa = parseInt(H.score, 10); o.golos_fora = parseInt(A.score, 10); if (isNaN(o.golos_casa)) { o.golos_casa = ""; o.golos_fora = ""; } }
    if (!o.casa || !o.fora || /winner|loser|vencedor|tbd/i.test(o.casa + o.fora)) return null;
    return o;
  }


  /* plano B (TheSportsDB, chave pública): calendário e resultados da taça se a ESPN não trouxer jogos futuros */
  async function viaTSDB(cup) {
    var a = epocaAno(), out = [], base = "https://www.thesportsdb.com/api/v1/json/123/";
    var urls = ["eventsnextleague.php?id=" + cup.tsdb, "eventspastleague.php?id=" + cup.tsdb, "eventsseason.php?id=" + cup.tsdb + "&s=" + a + "-" + (a + 1)];
    for (var i = 0; i < urls.length; i++) {
      try {
        var r = await fetchWithTimeout(base + urls[i], {}, 9000); if (!r.ok) continue;
        var j = await r.json();
        (j.events || []).forEach(function (ev) {
          if (!ev.strHomeTeam || !ev.strAwayTeam) return;
          var ts = ev.strTimestamp || (ev.dateEvent ? ev.dateEvent + "T" + (ev.strTime || "12:00:00") : ""); if (!ts) return;
          if (!/Z|[+-]\d\d:?\d\d$/.test(ts)) ts += "+00:00";
          var est = String(ev.strStatus || "").toLowerCase(), fim = /finished|^ft$|aet|pen/.test(est);
          var gc = parseInt(ev.intHomeScore, 10), gf = parseInt(ev.intAwayScore, 10);
          var o = { id: "ts" + ev.idEvent, liga: cup.liga, data: ts, casa: ev.strHomeTeam, fora: ev.strAwayTeam, jornada: "",
            estado: fim ? "terminado" : "agendado", golos_casa: "", golos_fora: "" };
          if (fim && !isNaN(gc) && !isNaN(gf)) { o.golos_casa = gc; o.golos_fora = gf; }
          if (!out.some(function (x) { return x.id === o.id; })) out.push(o);
        });
      } catch (e) { }
    }
    return out;
  }

  async function buscar(cup) {
    var ck = KEY + cup.liga;
    try { var c = JSON.parse(localStorage.getItem(ck) || "null"); if (c && Date.now() - c.t < TTL) return c.d; } catch (e) { }
    var out = [], ok = false;
    for (var s = 0; s < cup.slugs.length && !out.length; s++) {
      var slug = cup.slugs[s], bl = blocos(cup.ko);
      for (var b = 0; b < bl.length; b++) {
        try {
          var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + slug + "/scoreboard?dates=" + bl[b] + "&limit=400", {}, 9000);
          if (!r.ok) { if (r.status >= 400 && b === 0) break; continue; }
          var j = await r.json(); ok = true;
          (j.events || []).forEach(function (ev) { var o = parseEv(ev, cup, slug); if (o) out.push(o); });
        } catch (e) { }
      }
    }
    if (cup.tsdb && !out.some(function (x) { return new Date(x.data) > Date.now(); })) { var ex = await viaTSDB(cup); ex.forEach(function (g) { if (!out.some(function (x) { return x.data.slice(0, 10) === g.data.slice(0, 10) && mesmo(x.casa, g.casa) && mesmo(x.fora, g.fora); })) out.push(g); }); }
    if (out.length) { try { localStorage.setItem(ck, JSON.stringify({ t: Date.now(), d: out })); } catch (e) { } return out; }
    try { var old = JSON.parse(localStorage.getItem(ck) || "null"); if (old) return old.d; } catch (e) { }   // última cópia boa
    return [];
  }

  async function carregar() {
    for (var i = 0; i < 60 && !(typeof DATA !== "undefined" && DATA && DATA.G); i++) await new Promise(function (r) { setTimeout(r, 500); });
    if (typeof DATA === "undefined" || !DATA) return;
    DATA.X = DATA.X || [];
    var pend = 0, timer = null;
    function refresca() { clearTimeout(timer); timer = setTimeout(function () { try { window.__JBRESET && window.__JBRESET(); window.draw && window.draw(); } catch (e) { } }, 400); }
    function junta(g) {
      var dia = String(g.data).slice(0, 10);
      var dup = DATA.X.find(function (x) { return x.liga === g.liga && String(x.data || x.data_utc || "").slice(0, 10) === dia && mesmo(x.casa, g.casa) && mesmo(x.fora, g.fora); });
      if (!g.inicio_utc) { try { g.inicio_utc = new Date(g.data).toISOString(); } catch (e) { } }
      if (!dup) { DATA.X.push(g); return 1; }
      var mud = 0;
      if (g.jornada && !/^\d*$/.test(String(g.jornada)) && (!dup.jornada || /^\d+$/.test(String(dup.jornada)))) { dup.jornada = g.jornada; mud = 1; }
      if (g.estado === "terminado" && g.golos_casa !== "" && dup.estado !== "terminado") { dup.estado = "terminado"; dup.golos_casa = g.golos_casa; dup.golos_fora = g.golos_fora; mud = 1; }
      return mud;
    }
    CUPS.forEach(function (c) {
      buscar(c).then(function (lst) {
        var novos = 0;
        lst.forEach(function (g) { novos += junta(g); });
        if (novos) refresca();
      }).catch(function () { });
    });
    /* calendário de reforço (site/data/tacas_calendario.json): garante todos os jogos e a fase certa */
    fetchWithTimeout("site/data/tacas_calendario.json?v=" + Date.now(), {}, 8000).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.jogos) return;
      var n = 0; j.jogos.forEach(function (g) { g.estado = g.estado || "agendado"; g.golos_casa = g.golos_casa == null ? "" : g.golos_casa; g.golos_fora = g.golos_fora == null ? "" : g.golos_fora; n += junta(Object.assign({}, g)); });
      if (n) refresca();
    }).catch(function () { });
  }

  /* ---------- quadro de eliminatórias ---------- */
  var ORDEM = ["Pré-eliminatória", "Ronda 1", "Ronda 2", "Ronda 3", "Ronda 4", "Ronda 5", "Ronda 6", "Play-off", "16-avos de final", "Oitavos de final", "Quartos de final", "Meias-finais", "Disputa do 3.º lugar", "Final"];
  function inferir(jogos) {
    /* sem fase na fonte: NÃO adivinha "Final"/"Meias-finais". Agrupa por blocos de datas e usa o mês como título */
    var MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    var js = jogos.slice().sort(function (a, b) { return new Date(a.inicio_utc) - new Date(b.inicio_utc); }), cl = [], ult = null;
    js.forEach(function (j) { var t = +new Date(j.inicio_utc); if (ult === null || t - ult > 6 * 864e5) cl.push([]); cl[cl.length - 1].push(j); ult = t; });
    cl.forEach(function (g) { var d = new Date(g[0].inicio_utc), f = "Jogos de " + MES[d.getMonth()] + " " + d.getFullYear(); g.forEach(function (j) { if (!j._fase) j._fase = f; }); });
    return js;
  }
  function eliminatorias(liga) {
    var todos = getJogosBase().filter(function (j) { return j.liga === liga; });
    var ko = todos.filter(function (j) { return j.jornada && !/^\d+$/.test(String(j.jornada)); });
    if (!ko.length && !(NOMES[liga] && !NOMES[liga].ko)) return [];   // europa: sem eliminatórias ainda
    var base = ko.length ? ko : todos;
    var comFase = base.filter(function (j) { return fasePT(j.jornada) || ORDEM.indexOf(j.jornada) >= 0; });
    comFase.forEach(function (j) { j._fase = ORDEM.indexOf(j.jornada) >= 0 ? j.jornada : fasePT(j.jornada); });
    if (comFase.length < base.length) base = inferir(base);
    var porFase = {};
    base.forEach(function (j) { if (!j._fase) return; (porFase[j._fase] = porFase[j._fase] || []).push(j); });
    return Object.keys(porFase).sort(function (a, b) { var ia = ORDEM.indexOf(a), ib = ORDEM.indexOf(b); if (ia < 0 && ib < 0) return 0; return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib); }).map(function (f) {
      var ties = {};
      porFase[f].forEach(function (j) { var k = [nr(j.casa), nr(j.fora)].sort().join("|"); (ties[k] = ties[k] || []).push(j); });
      var arr = Object.keys(ties).map(function (k) { var g = ties[k].sort(function (a, b) { return new Date(a.inicio_utc) - new Date(b.inicio_utc); }); return { jogos: g }; });
      arr.sort(function (a, b) { return new Date(a.jogos[0].inicio_utc) - new Date(b.jogos[0].inicio_utc); });
      return { fase: f, ties: arr };
    });
  }
  function agg(t) {
    var a = t.jogos[0], eqA = a.casa, eqB = a.fora, ga = 0, gb = 0, feitos = 0;
    t.jogos.forEach(function (j) { if (!temPlacar(j)) return; feitos++; if (sameTeam(j.casa, eqA)) { ga += +j.golos_casa; gb += +j.golos_fora; } else { gb += +j.golos_casa; ga += +j.golos_fora; } });
    var acabou = feitos === t.jogos.length, venc = acabou && ga !== gb ? (ga > gb ? "A" : "B") : "";
    return { eqA: eqA, eqB: eqB, ga: ga, gb: gb, feitos: feitos, acabou: acabou, venc: venc };
  }
  function tieHtml(t, final) {
    var g = agg(t), d = new Date(t.jogos[0].inicio_utc), dia = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "short", timeZone: TZ }).format(d).replace(".", "");
    var mostra = g.feitos > 0;
    function lin(eq, gols, w) { return '<div class="tq-l' + (w ? " w" : "") + '"><span class="team-icon">' + clubIconImg(eq, 24) + '</span><span class="tq-n">' + esc(short(eq)) + '</span><b>' + (mostra ? gols : "") + '</b></div>'; }
    var legs = t.jogos.length > 1 ? '<div class="tq-m">' + t.jogos.map(function (j, i) { return (i + 1) + '.ª mão ' + (temPlacar(j) ? j.golos_casa + "–" + j.golos_fora : fmtHour(new Date(j.inicio_utc))); }).join(" · ") + '</div>' : "";
    return '<div class="tq' + (final ? " tq-final" : "") + '"><div class="tq-d">' + (final ? "🏆 " : "") + esc(dia) + (g.acabou ? " · Terminado" : "") + '</div>' + lin(g.eqA, g.ga, g.venc === "A") + lin(g.eqB, g.gb, g.venc === "B") + legs + '</div>';
  }
  var CSS = ".tq-wrap{margin:6px 0 18px}.tq-fase{display:flex;align-items:center;gap:8px;margin:16px 0 8px}.tq-fase b{font-size:12px;letter-spacing:.12em;text-transform:uppercase;background:var(--ink);color:var(--bg);border-radius:999px;padding:4px 12px}.tq-fase i{flex:1;height:1px;background:var(--line)}" +
    ".tq-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.tq{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px}.tq-final{border:2px solid #d9a300;box-shadow:0 0 0 3px rgba(217,163,0,.15)}" +
    ".tq-d{font-size:12px;color:var(--ink);opacity:.75;margin-bottom:6px}.tq-l{display:flex;align-items:center;gap:8px;padding:3px 0}.tq-l .team-icon{width:24px;height:24px;flex:none;display:flex;align-items:center;justify-content:center}.tq-n{flex:1;min-width:0;font-weight:600;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tq-l b{font-size:17px;font-variant-numeric:tabular-nums;min-width:18px;text-align:right}.tq-l.w .tq-n,.tq-l.w b{font-weight:800}.tq-l:not(.w) .tq-n{opacity:.9}.tq-m{font-size:12px;color:var(--ink);opacity:.7;margin-top:6px;border-top:1px dashed var(--line);padding-top:5px}" +
    ".tq-ca{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 0}.tq-ca span{font-size:12px;border:1px solid var(--line);border-radius:999px;padding:3px 10px;color:var(--ink);opacity:.85}.tq-ca span.on{background:var(--ink);color:var(--bg);opacity:1}";
  (function () { var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); })();

  window.tacaQuadro = function (liga) {
    try {
      var F = eliminatorias(liga); if (!F.length) return "";
      var agora = Date.now(), atual = F.findIndex(function (f) { return f.ties.some(function (t) { return !agg(t).acabou; }); });
      var cam = '<div class="tq-ca">' + F.map(function (f, i) { return '<span class="' + (i === atual ? "on" : "") + '">' + esc(f.fase) + '</span>'; }).join("") + '</div>';
      return '<div class="tq-wrap"><h2>Eliminatórias</h2>' + cam + F.map(function (f) {
        var fin = f.fase === "Final";
        return '<div class="tq-fase"><b>' + esc(f.fase) + '</b><i></i></div><div class="tq-grid">' + f.ties.map(function (t) { return tieHtml(t, fin); }).join("") + '</div>';
      }).join("") + '</div>';
    } catch (e) { return ""; }
  };
  window.TACAS = { nomes: Object.keys(NOMES), eliminatorias: eliminatorias, parseEv: parseEv, fasePT: fasePT };
  carregar();
})();

/* ==== epoca.js - Season ==== */
/* Radar do Golo – aba Época: classificação oficial (ESPN) em todas as ligas
   + estimativa de chances (campeão / top / descida) quando o bot não tem simulação.
   Se a ESPN falhar, fica a classificação calculada pelo site (como antes). */
(function(){
  const SLUG={"Premier League":"eng.1","La Liga":"esp.1","Serie A":"ita.1","Bundesliga":"ger.1","Ligue 1":"fra.1","Liga Portugal":"por.1",
    "Eredivisie":"ned.1","Championship":"eng.2","Liga Portugal 2":"por.2","Liga Turca":"tur.1","Liga Belga":"bel.1","2. Bundesliga":"ger.2",
    "Brasileirão":"bra.1","Liga dos Campeões":"uefa.champions","Liga Europa":"uefa.europa","Liga Conferência":"uefa.europa.conf"};
  const DESCE={"Premier League":3,"La Liga":3,"Serie A":3,"Bundesliga":2,"Ligue 1":2,"Liga Portugal":2,"Eredivisie":2,"Championship":3,"Liga Portugal 2":2,"Liga Turca":4,"2. Bundesliga":2,"Brasileirão":4};
  const TOP={"Premier League":4,"La Liga":4,"Serie A":4,"Bundesliga":4,"Ligue 1":3,"Liga Portugal":2,"Eredivisie":2};
  const KEY="ep_stand_v1_";
  const orig=window.epocaExtra;

  async function standings(slug){
    try{const c=JSON.parse(sessionStorage.getItem(KEY+slug)||"null");if(c&&Date.now()-c.t<15*60e3)return c.d}catch(e){}
    const r=await fetchWithTimeout("https://site.api.espn.com/apis/v2/sports/soccer/"+slug+"/standings",{},9000);
    if(!r.ok) throw new Error("http "+r.status);
    const j=await r.json();
    const ent=[];
    (j.children||[]).forEach(ch=>((ch.standings||{}).entries||[]).forEach(e=>{
      const S={};(e.stats||[]).forEach(s=>S[s.name]=s.value);
      if(S.gamesPlayed==null) return;
      ent.push({nome:(e.team||{}).displayName||(e.team||{}).name||"",j:S.gamesPlayed|0,v:S.wins|0,e:S.ties|0,d:S.losses|0,
        gm:S.pointsFor|0,gs:S.pointsAgainst|0,p:S.points|0,cor:(e.note||{}).color||"",nota:(e.note||{}).description||""});
    }));
    if(ent.length<8) throw new Error("poucos dados");
    ent.sort((a,b)=>b.p-a.p||(b.gm-b.gs)-(a.gm-a.gs)||b.gm-a.gm);
    try{sessionStorage.setItem(KEY+slug,JSON.stringify({t:Date.now(),d:ent}))}catch(e){}
    return ent;
  }
  function poisson(l){const L=Math.exp(-l);let k=0,p=1;do{k++;p*=Math.random()}while(p>L);return k-1}

  function simular(liga,ent){
    const agora=Date.now();
    const fut=getJogosBase().filter(j=>j.liga===liga&&!temPlacar(j)&&new Date(j.inicio_utc)>agora-3*3600e3);
    if(!fut.length) return null;
    const idx=n=>ent.findIndex(e=>mesmo(e.nome,n));
    const jogos=[];let falhas=0;
    fut.forEach(j=>{const a=idx(j.casa),b=idx(j.fora);if(a<0||b<0||a===b){falhas++;return}jogos.push([a,b])});
    if(!jogos.length||falhas>fut.length*0.2) return null;
    const J=ent.reduce((s,e)=>s+e.j,0),G=ent.reduce((s,e)=>s+e.gm,0);
    if(J<ent.length*3) return null;
    const mu=G/J,k=4;
    const att=ent.map(e=>((e.gm+k*mu)/(e.j+k))/mu),def=ent.map(e=>((e.gs+k*mu)/(e.j+k))/mu);
    const N=2500,n=ent.length,nd=EURO(liga)?Math.max(0,n-24):(DESCE[liga]||0),nt=EURO(liga)?8:(TOP[liga]||0);
    const tit=new Array(n).fill(0),top=new Array(n).fill(0),desc=new Array(n).fill(0),pts=new Array(n).fill(0);
    for(let s=0;s<N;s++){
      const P=ent.map(e=>e.p),D=ent.map(e=>e.gm-e.gs);
      for(const [a,b] of jogos){
        const x=poisson(mu*att[a]*def[b]*1.12),y=poisson(mu*att[b]*def[a]/1.12);
        if(x>y)P[a]+=3;else if(x<y)P[b]+=3;else{P[a]++;P[b]++}
        D[a]+=x-y;D[b]+=y-x;
      }
      const o=[...Array(n).keys()].sort((i,j)=>P[j]-P[i]||D[j]-D[i]||Math.random()-.5);
      tit[o[0]]++;for(let i=0;i<nt&&i<n;i++)top[o[i]]++;for(let i=0;i<nd;i++)desc[o[n-1-i]]++;
      for(let i=0;i<n;i++)pts[i]+=P[i];
    }
    return ent.map((e,i)=>({nome:e.nome,tit:tit[i]/N,top:top[i]/N,desc:desc[i]/N,pts:pts[i]/N}));
  }

  /* simulação genérica sobre uma classificação "ent" e jogos [a,b] por jogar */
  function simCore(ent,jogos,N,nt,nd){
    const J=ent.reduce((s,e)=>s+e.j,0),G=ent.reduce((s,e)=>s+e.gm,0),n=ent.length;
    if(!jogos.length||J<n*3||!G) return null;
    const mu=G/J,k=4;
    const att=ent.map(e=>((e.gm+k*mu)/(e.j+k))/mu),def=ent.map(e=>((e.gs+k*mu)/(e.j+k))/mu);
    const tit=new Array(n).fill(0),top=new Array(n).fill(0),desc=new Array(n).fill(0);
    for(let s=0;s<N;s++){
      const P=ent.map(e=>e.p),D=ent.map(e=>e.gm-e.gs);
      for(const [a,b] of jogos){
        const x=poisson(mu*att[a]*def[b]*1.12),y=poisson(mu*att[b]*def[a]/1.12);
        if(x>y)P[a]+=3;else if(x<y)P[b]+=3;else{P[a]++;P[b]++}
        D[a]+=x-y;D[b]+=y-x;
      }
      const o=[...Array(n).keys()].sort((i,j)=>P[j]-P[i]||D[j]-D[i]||Math.random()-.5);
      tit[o[0]]++;for(let i=0;i<nt&&i<n;i++)top[o[i]]++;for(let i=0;i<nd;i++)desc[o[n-1-i]]++;
    }
    return ent.map((e,i)=>({tit:tit[i]/N,top:top[i]/N,desc:desc[i]/N}));
  }
  const EURO=l=>/^Liga dos|^Liga Europa|Conferência/.test(l);
  /* evolução semanal reconstruída: para cada segunda-feira passada, classificação com os jogos até aí e simulação do resto */
  function historico(liga,ent,metrica){
    const jogos=getJogosBase().filter(j=>j.liga===liga&&j.inicio_utc);
    const idx=n=>ent.findIndex(e=>mesmo(e.nome,n));
    const G=jogos.map(j=>({a:idx(j.casa),b:idx(j.fora),t:new Date(j.inicio_utc).getTime(),ok:temPlacar(j),x:+j.golos_casa,y:+j.golos_fora})).filter(g=>g.a>=0&&g.b>=0&&g.a!==g.b);
    if(G.length<10) return null;
    const euro=EURO(liga),n=ent.length;
    const nt=euro?(liga==="Liga dos Campeões"?8:8):(TOP[liga]||0),nd=euro?Math.max(0,n-24):(DESCE[liga]||0);
    const hoje=new Date();hoje.setHours(0,0,0,0);
    const d0=new Date(hoje);d0.setDate(d0.getDate()-((d0.getDay()+6)%7));      // segunda-feira desta semana
    const datas=[];for(let i=7;i>=1;i--){const d=new Date(d0);d.setDate(d.getDate()-7*i);datas.push(d)}
    const out=[];
    datas.forEach(d=>{
      const T=d.getTime()+86400e3;
      const E=ent.map(e=>({nome:e.nome,j:0,v:0,e:0,d:0,gm:0,gs:0,p:0}));
      G.forEach(g=>{if(g.ok&&g.t<T){const A=E[g.a],B=E[g.b];A.j++;B.j++;A.gm+=g.x;A.gs+=g.y;B.gm+=g.y;B.gs+=g.x;if(g.x>g.y)A.p+=3;else if(g.x<g.y)B.p+=3;else{A.p++;B.p++}}});
      const fut=G.filter(g=>g.t>=T).map(g=>[g.a,g.b]);
      const r=simCore(E,fut,500,nt,nd);
      if(r) out.push({d:d,r:r});
    });
    return out;
  }
  function cartaoHistorico(liga,ent,ch,metrica){
    const H=historico(liga,ent,metrica);
    if(!H||H.length<1) return "";
    const key=EURO(liga)?"top":"tit",nome=EURO(liga)?"ficar no top 8":"ser campeão";
    const rows=ch.rows.map(r=>r.tit||0);
    const ord=rows.map((v,i)=>i).sort((a,b)=>rows[b]-rows[a]).slice(0,6);
    const ser=ord.map((i,k)=>({name:short(ent[i].nome),color:PAL[k%PAL.length],pts:H.map(h=>h.r[i][key]).concat([rows[i]])}));
    const mx=Math.max(.1,...ser.flatMap(s=>s.pts));
    const labels=H.map(h=>h.d.getDate()+"/"+(h.d.getMonth()+1)).concat(["hoje"]);
    return '<div class="card"><b>Probabilidade de '+nome+'</b><div class="muted" style="font-size:13px">Evolução semanal reconstruída pelo site com os resultados já conhecidos (estimativa).</div>'+lineChart(ser,{yMin:0,yMax:[.04,.08,.2,.4,.8,1].find(v=>v>=mx)||1,labels:labels})+'</div>';
  }
  const pc=v=>v<0.005?"–":v<0.1?(v*100).toFixed(1)+"%":Math.round(v*100)+"%";

  var CSS=".ep-seg{display:flex;gap:6px;margin:0 0 10px}.ep-seg button{flex:1;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit;font-size:14px;font-weight:700;padding:8px 6px;border-radius:999px;cursor:pointer}.ep-seg button.on{background:var(--ink);color:var(--bg,#fff);border-color:var(--ink)}"+
    ".ep-t{width:100%;border-collapse:collapse;table-layout:fixed}.ep-t th,.ep-t td{text-align:center;padding:7px 2px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}"+
    ".ep-t{font-size:13px}.ep-t th{font-size:10.5px;color:var(--muted);font-weight:600}.ep-t td.pos{width:30px;border-left:4px solid transparent}.ep-t th.eq,.ep-t td.eq{text-align:left}"+
    ".ep-eq{display:flex;align-items:center;gap:8px;min-width:0}.ep-lg{flex:none;width:24px;height:24px;display:flex;align-items:center;justify-content:center}.ep-lg .team-icon,.ep-lg img{display:flex;align-items:center;justify-content:center;width:22px;height:22px;max-width:22px;max-height:22px;object-fit:contain}"+
    ".ep-nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;font-size:14px}";
  (function(){var st=document.createElement("style");st.textContent=CSS;document.head.appendChild(st)})();

  function eqCell(nome){return '<div class="ep-eq"><span class="ep-lg">'+clubIconImg(nome,22)+'</span><span class="ep-nm">'+esc(short(nome))+'</span></div>'}
  function corBorda(c){return /^#?[0-9a-f]{6}$/i.test(c||"")?(c[0]=="#"?c:"#"+c):"transparent"}

  function dadosChances(liga,ent){
    var S=(DATA.S||[]).filter(function(r){return ligaCanon(r.liga)===liga});
    if(S.length){
      var last=S.map(function(r){return r.data}).sort().pop(), L=S.filter(function(r){return r.data===last});
      var res=ent.map(function(e){var r=L.find(function(x){return mesmo(e.nome,x.equipa)});
        return r?{nome:e.nome,tit:num(r.p_titulo)||0,top:num(r.p_champions)||0,desc:num(r.p_descida)||0,pts:num(r.pts_esperados)}:null});
      if(res.filter(Boolean).length>=ent.length*0.8) return {rows:res.map(function(x,i){return x||{nome:ent[i].nome,tit:0,top:0,desc:0,pts:null}}),topN:"Champions",nota:"Simulação semanal do bot ("+new Date(last+"T12:00:00").toLocaleDateString("pt-PT",{day:"numeric",month:"long"})+")."};
    }
    var sim=null;try{sim=simular(liga,ent)}catch(e){}
    if(!sim) return null;
    if(EURO(liga)){var nn=ent.length;return {rows:ent.map(function(e){var x=sim.find(function(y){return y.nome===e.nome});return {nome:x.nome,tit:x.top,top:0,desc:x.desc,pts:x.pts}}),topN:"",temTop:false,labTit:"Top 8",labDesc:"Eliminado",simples:true,nota:"Estimativa do site: 2500 simulações dos jogos que faltam na fase de liga. Top 8 = passa direto aos oitavos; Eliminado = fora dos 24 primeiros. Não é uma previsão oficial."}}
    return {rows:ent.map(function(e){return sim.find(function(x){return x.nome===e.nome})}),topN:TOP[liga]?"Top "+TOP[liga]:"",nota:"Estimativa do site: 2500 simulações dos jogos que faltam, com base nos golos marcados e sofridos. Não é garantia de nada.",temTop:!!TOP[liga],temDesc:!!DESCE[liga]};
  }

  function cartaoHtml(ent,liga,ch,id){
    var legenda=[],vistos={};
    ent.forEach(function(e){if(e.nota&&e.cor&&!vistos[e.nota]){vistos[e.nota]=1;legenda.push([e.cor,e.nota])}});
    var h='<h2>Classificação</h2><div class="card" id="'+id+'c">';
    if(ch) h+='<div class="ep-seg"><button type="button" class="on" data-v="t">Classificação</button><button type="button" data-v="c">Chances</button></div>';
    h+='<div data-p="t"><table class="ep-t"><colgroup><col style="width:30px"><col><col style="width:22px"><col style="width:22px"><col style="width:22px"><col style="width:22px"><col style="width:32px"><col style="width:30px"></colgroup><tr><th>#</th><th class="eq">Equipa</th><th>J</th><th>V</th><th>E</th><th>D</th><th>DG</th><th>Pts</th></tr>'+
      ent.map(function(e,i){var dg=e.gm-e.gs;return '<tr><td class="pos" style="border-left-color:'+corBorda(e.cor)+'">'+(i+1)+'</td><td class="eq">'+eqCell(e.nome)+'</td><td>'+e.j+'</td><td>'+e.v+'</td><td>'+e.e+'</td><td>'+e.d+'</td><td>'+(dg>0?"+":"")+dg+'</td><td><b>'+e.p+'</b></td></tr>'}).join("")+
      '</table>'+(legenda.length?'<div class="muted" style="margin-top:8px;font-size:12px;display:flex;flex-wrap:wrap;gap:4px 12px">'+legenda.map(function(l){return '<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:'+corBorda(l[0])+';margin-right:4px"></i>'+esc(l[1])+'</span>'}).join("")+'</div>':'')+
      '<div class="muted" style="margin-top:6px;font-size:12px">Classificação oficial (ESPN), atualizada ao abrir.</div></div>';
    if(ch){
      var R=ch.rows.map(function(r,i){return Object.assign({pos:i+1},r)}).sort(function(a,b){return b.tit-a.tit||b.top-a.top||b.pts-a.pts});
      var cols='<th>'+(ch.labTit||'Campeão')+'</th>'+(ch.temTop!==false&&ch.topN?'<th>'+esc(ch.topN)+'</th>':'')+(ch.temDesc!==false?'<th>'+(ch.labDesc||'Descer')+'</th>':'')+'<th>Pts esp.</th>';
      h+='<div data-p="c" style="display:none"><table class="ep-t"><colgroup><col style="width:28px"><col><col style="width:46px">'+(ch.temTop!==false&&ch.topN?'<col style="width:46px">':'')+(ch.temDesc!==false?'<col style="width:44px">':'')+'<col style="width:34px"></colgroup><tr><th>#</th><th class="eq">Equipa</th>'+cols+'</tr>'+
        R.map(function(e,i){return '<tr><td class="pos">'+(i+1)+'</td><td class="eq">'+eqCell(e.nome)+'</td><td><b>'+pc(e.tit)+'</b></td>'+(ch.temTop!==false&&ch.topN?'<td>'+pc(e.top)+'</td>':'')+(ch.temDesc!==false?'<td>'+pc(e.desc)+'</td>':'')+'<td>'+(e.pts!=null?Math.round(e.pts):"–")+'</td></tr>'}).join("")+
        '</table><div class="muted" style="margin-top:8px;font-size:12px">'+esc(ch.nota)+'</div></div>';
    }
    return h+'</div>';
  }

  window.epocaExtra=function(liga){
    let base="";try{base=orig?orig(liga):""}catch(e){base=""}
    const slug=SLUG[liga];
    if(!slug) return base;
    const id="epX"+Math.random().toString(36).slice(2,8);
    setTimeout(async()=>{
      try{
        const ent=await standings(slug);
        const box=document.getElementById(id); if(!box) return;
        // tira a classificação calculada e a tabela de probabilidades antigas: fica um único cartão
        [...box.querySelectorAll("h2")].filter(function(h){return /^Classificação/.test(h.textContent.trim())}).forEach(function(h){var c=h.nextElementSibling;if(c&&c.classList.contains("card"))c.remove();h.remove()});
        var root=box.parentElement;
        if(root) [...root.querySelectorAll(".card")].forEach(function(c){var t=c.querySelector("table");if(t&&/Δ semana/.test(t.textContent)&&!box.contains(c))c.remove()});
        var ch=null;
        try{ch=dadosChances(liga,ent)}catch(e){}
        box.insertAdjacentHTML("beforeend",cartaoHtml(ent,liga,ch,id));
        if(ch&&!/^Simulação semanal/.test(ch.nota||"")){
          setTimeout(function(){try{
            var hc=cartaoHistorico(liga,ent,ch,"tit");
            var c0=document.getElementById(id+"c");
            if(hc&&c0&&!document.getElementById(id+"h")){var h2=c0.previousElementSibling;(h2&&h2.tagName==="H2"?h2:c0).insertAdjacentHTML("beforebegin",'<div id="'+id+'h"><h2>Probabilidades</h2>'+hc+'</div>')}
          }catch(e){}},30);
        }
        var card=document.getElementById(id+"c");
        if(card) card.querySelectorAll(".ep-seg button").forEach(function(b){b.onclick=function(){
          card.querySelectorAll(".ep-seg button").forEach(function(x){x.classList.toggle("on",x===b)});
          card.querySelectorAll("[data-p]").forEach(function(d){d.style.display=d.getAttribute("data-p")===b.getAttribute("data-v")?"":"none"});}});
      }catch(e){}
    },0);
    return `<div id="${id}">${base}</div>`;
  };
  /* quadro de eliminatórias das taças e das fases finais europeias */
  const prevEx=window.epocaExtra;
  window.epocaExtra=function(liga){
    let h="";try{h=prevEx?prevEx(liga):""}catch(e){}
    try{if(window.TACAS&&TACAS.nomes.indexOf(liga)>=0) h+=tacaQuadro(liga)}catch(e){}
    return h;
  };
})();

/* ==== resultados.js - Results ==== */
/* Radar do Golo – completa resultados em falta com o placar da ESPN.
   Os ficheiros de calendário (CSV) só são atualizados de tempos a tempos, por isso jogos já terminados
   (ontem, anteontem…) ficavam sem resultado. Aqui perguntamos à ESPN, dia a dia, e preenchemos
   os jogos que já deviam ter acabado: ligas principais, outras ligas com cobertura ESPN, taças e competições europeias. */
(function () {
  var SLUG_LIGA = {
    "Liga Portugal": "por.1", "Premier League": "eng.1", "Championship": "eng.2", "La Liga": "esp.1", "Serie A": "ita.1",
    "Bundesliga": "ger.1", "2. Bundesliga": "ger.2", "Ligue 1": "fra.1", "Eredivisie": "ned.1", "Liga Turca": "tur.1", "Liga Belga": "bel.1",
    "Taça de Portugal": "por.taca.portugal", "Taça de Inglaterra": "eng.fa", "Taça da Liga Inglesa": "eng.league_cup",
    "Taça de Espanha": "esp.copa_del_rey", "Taça de Itália": "ita.coppa_italia", "Taça da Alemanha": "ger.dfb_pokal", "Taça de França": "fra.coupe_de_france",
    "Liga dos Campeões": "uefa.champions", "Liga Europa": "uefa.europa", "Liga Conferência": "uefa.europa.conf"
  };
  var SLUG_COMP = { champions: "uefa.champions", europa: "uefa.europa", conference: "uefa.europa.conf" };
  function par(a, b) { try { return sameTeam(a, b) || mesmo(a, b); } catch (e) { return false; } }
  function vazio(v) { return v == null || v === ""; }
  function semPlacar(j) { return vazio(j.golos_casa) || vazio(j.golos_fora); }
  function quando(j) { return new Date(j.inicio_utc || j.data_utc || j.data).getTime(); }
  function ymd(t) { return new Date(t).toISOString().slice(0, 10).replace(/-/g, ""); }

  var correndo = false;
  async function preencher() {
    if (correndo) return; correndo = true;
    try {
      var agora = Date.now(), tar = {}, linhas = [];
      function junta(slug, j) {
        var t = quando(j);
        if (!slug || isNaN(t) || t > agora - 2.2 * 3600e3 || t < agora - 10 * 864e5) return;
        if (!semPlacar(j) && (j.estado === "terminado" || j.estado === "resolvida")) return;
        if (!semPlacar(j) && j.estado !== "agendado" && j.estado !== "") return;
        // jogos depois da meia-noite UTC contam para o dia anterior na ESPN
        var dias = [ymd(t)]; if (new Date(t).getUTCHours() < 5) dias.push(ymd(t - 864e5));
        dias.forEach(function (d) { (tar[slug + "|" + d] = tar[slug + "|" + d] || []).push(j); });
      }
      [].concat(DATA.G || [], DATA.X || []).forEach(function (j) { junta(SLUG_LIGA[j.liga], j); });
      var comp = DATA.J && DATA.J.competicoes;
      if (comp) Object.keys(comp).forEach(function (k) { (comp[k].jogos || []).forEach(function (j) { junta(SLUG_COMP[k], j); }); });
      var chaves = Object.keys(tar).slice(0, 60), mudou = false, i = 0;
      async function trabalha() {
        while (i < chaves.length) {
          var ch = chaves[i++], p = ch.split("|");
          try {
            var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + p[0] + "/scoreboard?dates=" + p[1] + "&limit=300", {}, 10000);
            if (!r.ok) continue;
            var js = await r.json();
            (js.events || []).forEach(function (ev) {
              var c = (ev.competitions || [])[0]; if (!c || !c.status || !c.status.type || c.status.type.state !== "post") return;
              var H = (c.competitors || []).find(function (x) { return x.homeAway === "home"; }), A = (c.competitors || []).find(function (x) { return x.homeAway === "away"; });
              if (!H || !A || H.score == null || A.score == null) return;
              tar[ch].forEach(function (j) {
                if (par(j.casa, (H.team || {}).displayName) && par(j.fora, (A.team || {}).displayName)) {
                  if (semPlacar(j) || j.estado !== "terminado") { j.golos_casa = +H.score; j.golos_fora = +A.score; j.estado = "terminado"; mudou = true; }
                }
              });
            });
          } catch (e) { }
        }
      }
      await Promise.all([trabalha(), trabalha(), trabalha(), trabalha()]);
      if (mudou) { try { window.__JBRESET && window.__JBRESET(); } catch (e) { } try { _JB = null; } catch (e) { } try { draw(); } catch (e) { } }
    } finally { correndo = false; }
  }
  window.__preencherResultados = preencher;
  var n = 0, t = setInterval(function () {
    n++;
    if (typeof DATA !== "undefined" && DATA && DATA.G && typeof getJogosBase === "function") { clearInterval(t); setTimeout(preencher, 1500); setInterval(preencher, 8 * 60e3); }
    else if (n > 60) clearInterval(t);
  }, 500);
})();

/* ==== anuncios.js - Ads ==== */
/* Radar do Golo · espaços de anúncios.
   Por defeito ficam ESCONDIDOS (não ocupam espaço). Para ligar: preencher ADS.cliente (o teu ca-pub-...) e pôr ADS.ligado = true.
   Os espaços são colocados automaticamente entre os cartões de cada aba (sem estragar a leitura), com altura reservada para o site não "saltar". */
(function () {
  var ADS = window.ADS = Object.assign({
    ligado: false,                 // mude para true quando a conta de anúncios estiver aprovada
    cliente: "",                   // ex.: "ca-pub-1234567890123456"
    bloco: ""                      // ID do bloco de anúncios (data-ad-slot) do AdSense
  }, window.ADS || {});
  /* aba → depois de quantos cartões entra cada anúncio */
  var POS = { hoje: [5, 14], aovivo: [4], equipa: [3], epoca: [3], ligas: [4, 14], fantasy: [], homem: [3], noticias: [4, 10, 16] };
  var carregado = false;
  var st = document.createElement("style"); st.textContent = ".ad-auto{grid-column:1/-1}"; document.head.appendChild(st);

  function slot(n) {
    var d = document.createElement("div"); d.className = "ad-slot ad-auto"; d.setAttribute("data-slot", "auto-" + n);
    var i = document.createElement("div"); i.className = "ad-in";
    if (ADS.ligado && ADS.cliente && ADS.bloco) {
      i.innerHTML = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + ADS.cliente + '" data-ad-slot="' + ADS.bloco + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    }
    d.appendChild(i); return d;
  }
  function carregarScript() {
    if (carregado || !(ADS.ligado && ADS.cliente)) return; carregado = true;
    var s = document.createElement("script"); s.async = true; s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(ADS.cliente);
    document.head.appendChild(s);
  }
  function melhorLista(sec) {
    var cont = new Map(), melhor = null, n = 0;
    sec.querySelectorAll(".card,.game,.jl,.tq,.news-card").forEach(function (c) {
      var p = c.parentElement; if (!p) return;
      var k = (cont.get(p) || 0) + 1; cont.set(p, k); if (k > n) { n = k; melhor = p; }
    });
    return n >= 3 ? melhor : null;
  }
  function colocar(id) {
    var sec = document.getElementById(id); if (!sec || !POS[id] || !POS[id].length) return;
    sec.querySelectorAll(".ad-auto").forEach(function (a) { a.remove(); });
    var lista = melhorLista(sec); if (!lista) return;
    var filhos = Array.prototype.filter.call(lista.children, function (c) { return c.classList && (c.classList.contains("card") || c.classList.contains("game") || c.classList.contains("jl") || c.classList.contains("tq") || c.classList.contains("news-card")); });
    POS[id].forEach(function (p, k) { if (filhos.length > p + 1) lista.insertBefore(slot(id + k), filhos[p]); });
    if (ADS.ligado) { carregarScript(); sec.querySelectorAll(".ad-auto ins.adsbygoogle").forEach(function (x) { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { } }); }
  }
  var T = {};
  function agenda(id) { clearTimeout(T[id]); T[id] = setTimeout(function () { colocar(id); }, 250); }
  function vigiar() {
    Object.keys(POS).forEach(function (id) {
      var sec = document.getElementById(id); if (!sec || sec._ad) return; sec._ad = 1;
      new MutationObserver(function (ms) {
        if (ms.every(function (m) { return Array.prototype.every.call(m.addedNodes, function (n) { return n.classList && n.classList.contains("ad-auto"); }) && Array.prototype.every.call(m.removedNodes, function (n) { return n.classList && n.classList.contains("ad-auto"); }); })) return;
        agenda(id);
      }).observe(sec, { childList: true, subtree: true });
      agenda(id);
    });
  }
  (document.readyState === "loading" ? document.addEventListener.bind(document, "DOMContentLoaded") : function (f) { f(); })(vigiar);
})();

/* ==== pesquisa.js - Search ==== */
/* Radar do Golo – lupa de pesquisa: clubes, jogadores (milhares) e ligas */
(function(){
  const norm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
  const POS={GR:"Guarda-redes",DEF:"Defesa",MED:"Médio",AVA:"Avançado"};
  const POSN={GK:"GR",G:"GR",D:"DEF",M:"MED",F:"AVA",GR:"GR",DEF:"DEF",MED:"MED",AVA:"AVA"};
  let CAT=null,loading=null,hist=[];

  const css=`
#srchBtn{position:absolute;right:0;top:0;width:36px;height:34px;border:1.5px solid var(--ink,#111);border-radius:999px;background:transparent;color:var(--ink,#111);font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center}
@media(min-width:561px){#loginBtn,#userAvatar{right:46px!important}}
@media(max-width:560px){#srchBtn{position:static;margin-left:auto}.mast-top{gap:8px}}
#srch{position:fixed;inset:0;z-index:9000;background:var(--bg,#f3efe8);overflow-y:auto;-webkit-overflow-scrolling:touch;display:none}
#srch.on{display:block}
#srch .sx{max-width:720px;margin:0 auto;padding:12px 16px 60px}
#srch .sbar{position:sticky;top:0;background:var(--bg,#f3efe8);padding:8px 0;z-index:2;display:flex;gap:8px}
#srch input{flex:1;min-width:0;font:inherit;font-size:17px;padding:11px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card,#fff);color:var(--ink)}
#srch .sx-close{border:0;background:transparent;font-size:15px;font-weight:700;color:var(--accent);cursor:pointer;padding:0 6px}
#srch .chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}
#srch .chip{border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit;font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;cursor:pointer}
#srch .chip.on{background:var(--ink);color:var(--bg,#fff)}
#srch .sh{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:14px 0 4px}
#srch .sr{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid var(--line);cursor:pointer}
#srch .sr .ic{flex:none;width:30px;display:flex;justify-content:center}
#srch .sr .tx{flex:1;min-width:0}
#srch .sr .a{font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#srch .sr .b{font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#srch .back{border:0;background:transparent;color:var(--accent);font:inherit;font-weight:700;font-size:15px;padding:8px 0;cursor:pointer}
#srch .hd{display:flex;align-items:center;gap:14px;margin:6px 0 10px}
#srch .hd .nm{font-family:var(--serif);font-weight:800;font-size:26px;line-height:1.05}
#srch .hd .ph{flex:none}
#srch .kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px;margin:10px 0}
#srch .kp div{border:1px solid var(--line);border-radius:10px;padding:8px 10px}
#srch .kp b{display:block;font-size:18px}#srch .kp span{font-size:12px;color:var(--muted)}
#srch .acts{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}`;
  const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);

  function ensureUI(){
    if(document.getElementById("srch")) return;
    const top=document.querySelector(".mast-top");
    if(top&&!document.getElementById("srchBtn")){
      const b=document.createElement("button");b.id="srchBtn";b.type="button";b.setAttribute("aria-label","Pesquisar");b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
      b.onclick=abrir;const tb=document.getElementById("teamBtn");
      if(tb&&tb.nextSibling) top.insertBefore(b,tb.nextSibling);else top.appendChild(b);
    }
    const d=document.createElement("div");d.id="srch";d.setAttribute("role","dialog");d.setAttribute("aria-label","Pesquisa");
    d.innerHTML=`<div class="sx"><div class="sbar"><input id="srchQ" type="search" placeholder="Clube, jogador ou liga…" autocomplete="off" enterkeyhint="search"><button class="sx-close" type="button" id="srchX">Fechar</button></div><div id="srchBody"></div></div>`;
    document.body.appendChild(d);
    document.getElementById("srchX").onclick=fechar;
    document.getElementById("srchQ").addEventListener("input",()=>{hist=[];lista()});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&d.classList.contains("on"))fechar()});
    d.addEventListener("click",onClick);
  }
  function abrir(){ensureUI();const d=document.getElementById("srch");d.classList.add("on");document.body.style.overflow="hidden";
    carregar().then(()=>{if(!hist.length)lista()}).catch(()=>{});lista();setTimeout(()=>document.getElementById("srchQ").focus(),50)}
  function fechar(){const d=document.getElementById("srch");if(d)d.classList.remove("on");document.body.style.overflow=""}
  window.abrirPesquisa=abrir;


  /* ---------- clubes: junta "Man. City" / "Manchester City FC", "Club Brugge" / "Club Brugge KV", etc. ---------- */
  const EUL=/Liga dos Campe|Liga Europa|Confer/;
  const FAM_ALIAS={"pro league":"liga belga","brasileirao serie a":"brasileirao","liga profesional de futbol":"liga argentina","liga de primera":"liga chilena"};
  const fam=l=>{const k=norm(l);return FAM_ALIAS[k]||k};
  const STOPC=new Set("fc cf ac as ss ssc afc sc rc rcd cd ud sd club calcio de la le the fk sk bv vfl vfb sv tsg fsv us og fcsb ca ao sl vv da do dos del di e and kv ksk krc kaa kvc rsc rcs ogc aj es acf gfc hsc bsc tsv sco osc losc fbpa fbc ec se cr af gd cs fcsb sad cp clube clubes".split(" "));
  const MARC=new Set("b ii iii u17 u18 u19 u20 u21 u23 women feminino fem reservas".split(" "));
  const srt=x=>x.split(" ").sort().join(" ");
  const NUNCA=[["milan","inter milan"],["guangzhou","guangzhou city"],["sydney","western sydney wanderers"],["rangers","queens park rangers"],["racing","racing santander"],["racing","racing club france"],["barcelona","espanyol barcelona"],["brugge","cercle brugge"],["paris","paris saint germain"],["red star","red star belgrade"],["inter","inter d escaldes"],["inter","inter turku"],["inter","inter miami"],["union","union berlin"],["real","real madrid"],["atletico","atletico madrid"],["sporting","sporting braga"],["sporting","sporting charleroi"],["sporting","sporting covilha"]].map(([x,y])=>[srt(x),srt(y)]);
  const NOMEALIAS={"psg":"paris saint germain","paris sg":"paris saint germain","man city":"manchester city","man united":"manchester united","man utd":"manchester united","inter milan":"inter","internazionale":"inter","internazionale milano":"inter","bayern munique":"bayern munich","bayern munchen":"bayern munich","fc bayern munchen":"bayern munich","sporting cp":"sporting","sporting clube de portugal":"sporting","sporting lisbon":"sporting","wolves":"wolverhampton wanderers","spurs":"tottenham hotspur","sport lisboa e benfica":"benfica","olympique lyonnais":"lyon","atletico de madrid":"atletico madrid","paris saint germain fc":"paris saint germain"};
  function toks(n){let nn=norm(n);nn=NOMEALIAS[nn]||nn;const t=nn.split(" ").filter(Boolean);const marc=t.filter(w=>MARC.has(w)).sort().join(",");const core=t.filter(w=>!STOPC.has(w)&&!MARC.has(w)&&!/^\\d+$/.test(w));return {core:core.length?core:t.filter(w=>!MARC.has(w)),marc}}
  const nuncaPar=(a,b)=>NUNCA.some(([x,y])=>(a===x&&b===y)||(a===y&&b===x));
  function unirClubes(raw){
    const E=raw.map(r=>{const t=toks(r.nome);return {r,core:t.core,key:t.core.slice().sort().join(" "),marc:t.marc,fams:new Set([...r.ligas].filter(l=>!EUL.test(l)).map(fam)),eu:[...r.ligas].every(l=>EUL.test(l))}});
    const pai=E.map((_,i)=>i),find=i=>pai[i]===i?i:(pai[i]=find(pai[i]));
    const uniao=(a,b)=>{a=find(a);b=find(b);if(a!==b)pai[b]=a};
    const compat=(x,y)=>x.marc===y.marc&&(x.eu||y.eu||!x.fams.size||!y.fams.size||[...x.fams].some(f=>y.fams.has(f)));
    // 1) mesmo núcleo do nome
    const porKey=new Map();E.forEach((x,i)=>{if(!x.key)return;(porKey.get(x.key)||porKey.set(x.key,[]).get(x.key)).push(i)});
    porKey.forEach(L=>{for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)if(compat(E[L[i]],E[L[j]]))uniao(L[i],L[j])});
    // 2) um nome é parte do outro (ex.: "Braga" ⊂ "Sporting Clube de Braga") — só se for o único candidato possível
    const keys=[...porKey.keys()];
    const cand=new Map();
    keys.forEach(a=>{const ta=new Set(a.split(" "));keys.forEach(b=>{if(a===b||nuncaPar(a,b))return;const tb=b.split(" ");if(tb.length>ta.size&&[...ta].every(w=>tb.includes(w))){
      const ok=porKey.get(a).some(i=>porKey.get(b).some(j=>compat(E[i],E[j])));if(ok)(cand.get(a)||cand.set(a,[]).get(a)).push(b)}})});
    cand.forEach((L,a)=>{
      const rel=(x,y)=>{const tx=x.split(" "),ty=y.split(" ");return tx.every(w=>ty.includes(w))||ty.every(w=>tx.includes(w))};
      if(!L.every((x,i)=>L.every((y,j)=>i===j||rel(x,y)))) return;      // vários clubes possíveis → não arriscar
      L.forEach(b=>porKey.get(a).forEach(i=>porKey.get(b).forEach(j=>{if(compat(E[i],E[j]))uniao(i,j)})));
    });
    const G=new Map();E.forEach((x,i)=>{const g=find(i);(G.get(g)||G.set(g,[]).get(g)).push(x)});
    return [...G.values()].map(L=>{
      const ord=L.slice().sort((a,b)=>b.r.n-a.r.n||a.r.nome.length-b.r.nome.length);
      const lig=[...new Set(L.flatMap(x=>[...x.r.ligas]))];
      const tot={};L.forEach(x=>Object.keys(x.r.cont||{}).forEach(l=>{tot[l]=(tot[l]||0)+x.r.cont[l]}));
      const totT={};L.forEach(x=>Object.keys(x.r.contT||{}).forEach(l=>{totT[l]=(totT[l]||0)+x.r.contT[l]}));
      const dom=Object.keys(totT).filter(l=>!EUL.test(l)).sort((a,b)=>(totT[b]||0)-(totT[a]||0));   // só ligas confirmadas por jogos reais (o catálogo Bzzoiro tem clubes de outras divisões/épocas)
      const pais=(L.find(x=>x.r.pais)||{r:{}}).r.pais||"";
      const nomes=[...new Set(L.map(x=>norm(x.r.nome)))];
      return {nome:ord[0].r.nome,k:norm(ord[0].r.nome),ks:nomes,liga:dom[0]||(Object.keys(totT).length?Object.keys(totT)[0]:""),pais,nomes};
    });
  }

  /* ---------- catálogo (carrega só quando se abre a lupa) ---------- */
  function carregar(){
    if(CAT) return Promise.resolve(CAT);
    if(loading) return loading;
    const J=u=>fetchWithTimeout(u,{},20000).then(r=>r.ok?r.json():null).catch(()=>null);
    loading=Promise.all([J("fantasy/jogadores_fantasy.json"),J("jogadores/jogadores.json"),J("jogadores/equipas.json"),J("jogadores/ligas.json"),J("jogadores/valores.json")]).then(([fa,jj,eq,lg,vals])=>{
      window.__VAL=vals||{};
      const ligaPorId={};(lg||[]).forEach(l=>ligaPorId[l.id_bzzoiro]=l.nome);
      const P=[],vistos=new Set();
      ((fa&&fa.jogadores)||[]).forEach(p=>{const k=norm(p.n)+"|"+norm(p.eq);vistos.add(k);
        P.push({nome:p.n,k:norm(p.n),pos:p.pos,eq:p.eq,liga:p.liga,preco:p.pr,forma:p.f,cam:p.cam,espn:p.id})});
      (jj||[]).forEach(p=>{const k=norm(p.nome)+"|"+norm(p.equipa);if(vistos.has(k))return;vistos.add(k);
        P.push({nome:p.nome,k:norm(p.nome),pos:POSN[p.posicao]||POSN[p.posicao_bz]||"",eq:p.equipa,liga:ligaPorId[p.liga_id]||"",bz:p.id_bzzoiro,cam:p.camisola,idade:p.idade,nac:p.nacionalidade,valor:p.valor_mercado,rating:p.rating})});
      // clubes: os do site (com jogos) + os do catálogo, com as variantes do mesmo clube juntas numa só entrada
      const RAW=new Map();
      const addC=(n,l,conf,pais)=>{if(!n)return;const o=RAW.get(n)||{nome:n,ligas:new Set(),cont:{},contT:{},n:0,pais:""};o.n++;if(pais&&!o.pais)o.pais=pais;if(l){o.ligas.add(l);o.cont[l]=(o.cont[l]||0)+1;if(conf)o.contT[l]=(o.contT[l]||0)+1}RAW.set(n,o)};
      getJogosBase().forEach(j=>{addC(j.casa,j.liga,true);addC(j.fora,j.liga,true)});
      const PAISPT={"Argentina":"Argentina","Australia":"Austrália","Austria":"Áustria","Belgium":"Bélgica","Brazil":"Brasil","China":"China","Chile":"Chile","Czech Republic":"Chéquia","Czechia":"Chéquia","Denmark":"Dinamarca","England":"Inglaterra","Finland":"Finlândia","France":"França","Germany":"Alemanha","Italy":"Itália","Netherlands":"Países Baixos","Portugal":"Portugal","Spain":"Espanha","Turkey":"Turquia","Scotland":"Escócia","Switzerland":"Suíça","Greece":"Grécia","USA":"EUA"};const paisPorId={};(lg||[]).forEach(l=>paisPorId[l.id_bzzoiro]=PAISPT[l.pais]||l.pais||"");
      (eq||[]).forEach(e=>addC(e.nome,ligaPorId[e.liga_id],false,paisPorId[e.liga_id]));
      P.forEach(p=>addC(p.eq,p.liga));
      const CL=unirClubes([...RAW.values()]);
      const byNome=new Map();CL.forEach(c=>c.nomes.forEach(n=>byNome.set(n,c)));
      const ligas=new Set(getJogosBase().map(j=>j.liga));(lg||[]).forEach(l=>ligas.add(l.nome));
      P.forEach(p=>{const c=byNome.get(norm(p.eq));if(c){if(c.liga)p.liga=c.liga;else if(p.bz)p.liga=""}});
      const vistoP=new Set();const P2=P.filter(p=>{const c=byNome.get(norm(p.eq));const k=p.k+"|"+(c?c.k:norm(p.eq));if(vistoP.has(k))return false;vistoP.add(k);return true});
      CAT={P:P2,C:CL,byNome,L:[...ligas].filter(Boolean).sort(ligaCmp)};window.__CAT=CAT;
      return CAT;
    });
    return loading;
  }

  /* ---------- lista de resultados ---------- */
  let filtro="tudo";
  function lista(){
    const body=document.getElementById("srchBody");if(!body)return;
    const q=norm(document.getElementById("srchQ").value);
    const chips=`<div class="chips">${[["tudo","Tudo"],["clubes","Clubes"],["jogadores","Jogadores"],["ligas","Ligas"]].map(([k,t])=>`<button class="chip ${filtro===k?"on":""}" data-f="${k}" type="button">${t}</button>`).join("")}</div>`;
    if(!CAT){body.innerHTML=chips+`<div class="muted" style="padding:16px 0">A carregar a base de dados…</div>`;return}
    if(q.length<2){body.innerHTML=chips+`<div class="muted" style="padding:8px 0">Escreve pelo menos 2 letras. Tens ${CAT.P.length.toLocaleString("pt-PT")} jogadores, ${CAT.C.length.toLocaleString("pt-PT")} clubes e ${CAT.L.length} ligas.</div>`+atalhos();return}

    // Garantir que o índice de fotos está carregado antes de mostrar jogadores
    if (window.FOTOS && window.FOTOS.pronto) {
        window.FOTOS.pronto().then(() => renderResults(q, chips)).catch(() => renderResults(q, chips));
    } else {
        renderResults(q, chips);
    }
}

function renderResults(q, chips){
    const body=document.getElementById("srchBody");if(!body)return;
    const ws=q.split(" ");
    const score=(k,nome)=>{if(!ws.every(w=>k.includes(w)))return 0;return k===q?100:k.startsWith(q)?80:k.split(" ").some(w=>w.startsWith(ws[0]))?60:40};
    const cl=filtro==="tudo"||filtro==="clubes"?CAT.C.map(c=>[Math.max(...c.ks.map(k=>score(k))),c]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,filtro==="clubes"?40:6).map(x=>x[1]):[];
    const lg=filtro==="tudo"||filtro==="ligas"?CAT.L.filter(l=>norm(l).includes(q)).slice(0,10):[];
    const jg=filtro==="tudo"||filtro==="jogadores"?CAT.P.map(p=>{let v=score(p.k);if(!v&&q.length>=3&&ws.every(w=>(p.k+" "+norm(p.eq)).includes(w)))v=20;return [v?v+(p.espn?1:0):0,p]}).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,filtro==="jogadores"?60:12).map(x=>x[1]):[];
    let h=chips;
    if(lg.length) h+=`<div class="sh">Ligas</div>`+lg.map(l=>`<div class="sr" data-liga="${esc(l)}"><span class="ic">🏆</span><div class="tx"><div class="a">${esc(l)}</div><div class="b">Ver classificação e chances</div></div></div>`).join("");
    if(cl.length) h+=`<div class="sh">Clubes</div>`+cl.map(c=>`<div class="sr" data-clube="${esc(c.nome)}"><span class="ic">${clubIconImg(c.nome,28)}</span><div class="tx"><div class="a">${esc(short(c.nome))}</div><div class="b">${esc(c.liga||c.pais||"")}</div></div></div>`).join("");
    if(jg.length) h+=`<div class="sh">Jogadores</div>`+jg.map(p=>`<div class="sr" data-jog="${CAT.P.indexOf(p)}"><span class="ic">${foto(p,30)}</span><div class="tx"><div class="a">${esc(p.nome)}</div><div class="b">${esc(POS[p.pos]||"")}${p.pos?" · ":""}${esc(short(p.eq||""))}${p.liga?" · "+esc(p.liga):""}</div></div></div>`).join("");
    if(!lg.length&&!cl.length&&!jg.length) h+=`<div class="muted" style="padding:16px 0">Nada encontrado para “${esc(document.getElementById("srchQ").value)}”.</div>`;
    body.innerHTML=h;
  }

  function renderResults(q, chips){
    const body=document.getElementById("srchBody");if(!body)return;
    const ws=q.split(" ");
    const score=(k,nome)=>{if(!ws.every(w=>k.includes(w)))return 0;return k===q?100:k.startsWith(q)?80:k.split(" ").some(w=>w.startsWith(ws[0]))?60:40};
    const cl=filtro==="tudo"||filtro==="clubes"?CAT.C.map(c=>[Math.max(...c.ks.map(k=>score(k))),c]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,filtro==="clubes"?40:6).map(x=>x[1]):[];
    const lg=filtro==="tudo"||filtro==="ligas"?CAT.L.filter(l=>norm(l).includes(q)).slice(0,10):[];
    const jg=filtro==="tudo"||filtro==="jogadores"?CAT.P.map(p=>{let v=score(p.k);if(!v&&q.length>=3&&ws.every(w=>(p.k+" "+norm(p.eq)).includes(w)))v=20;return [v?v+(p.espn?1:0):0,p]}).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,filtro==="jogadores"?60:12).map(x=>x[1]):[];
    let h=chips;
    if(lg.length) h+=`<div class="sh">Ligas</div>`+lg.map(l=>`<div class="sr" data-liga="${esc(l)}"><span class="ic">🏆</span><div class="tx"><div class="a">${esc(l)}</div><div class="b">Ver classificação e chances</div></div></div>`).join("");
    if(cl.length) h+=`<div class="sh">Clubes</div>`+cl.map(c=>`<div class="sr" data-clube="${esc(c.nome)}"><span class="ic">${clubIconImg(c.nome,28)}</span><div class="tx"><div class="a">${esc(short(c.nome))}</div><div class="b">${esc(c.liga||c.pais||"")}</div></div></div>`).join("");
    if(jg.length) h+=`<div class="sh">Jogadores</div>`+jg.map(p=>`<div class="sr" data-jog="${CAT.P.indexOf(p)}"><span class="ic">${foto(p,30)}</span><div class="tx"><div class="a">${esc(p.nome)}</div><div class="b">${esc(POS[p.pos]||"")}${p.pos?" · ":""}${esc(short(p.eq||""))}${p.liga?" · "+esc(p.liga):""}</div></div></div>`).join("");
    if(!lg.length&&!cl.length&&!jg.length) h+=`<div class="muted" style="padding:16px 0">Nada encontrado para “${esc(document.getElementById("srchQ").value)}”.</div>`;
    body.innerHTML=h;
  }
  function sorteio(arr,n){const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a.slice(0,n)}
  const TOP5=["Premier League","La Liga","Serie A","Bundesliga","Ligue 1","Liga Portugal"];
  function atalhos(){
    const ligasH=l=>`<div class="sr" data-liga="${esc(l)}"><span class="ic">🏆</span><div class="tx"><div class="a">${esc(l)}</div></div></div>`;
    const clubesH=n=>sorteio(CAT.C.filter(c=>TOP5.includes(c.liga)),n).map(c=>`<div class="sr" data-clube="${esc(c.nome)}"><span class="ic">${clubIconImg(c.nome,28)}</span><div class="tx"><div class="a">${esc(short(c.nome))}</div><div class="b">${esc(c.liga||c.pais||"")}</div></div></div>`).join("");
    const jogH=n=>{const i=CAT.P.filter(p=>p.espn&&TOP5.includes(p.liga));return sorteio(i.length>20?i:CAT.P,n).map(p=>`<div class="sr" data-jog="${CAT.P.indexOf(p)}"><span class="ic">${foto(p,30)}</span><div class="tx"><div class="a">${esc(p.nome)}</div><div class="b">${esc(POS[p.pos]||"")}${p.pos?" · ":""}${esc(short(p.eq||""))}</div></div></div>`).join("")};
    const top=TOP5.filter(l=>CAT.L.includes(l));
    if(filtro==="clubes") return `<div class="sh">Sugestões de clubes</div>`+clubesH(8);
    if(filtro==="jogadores") return `<div class="sh">Sugestões de jogadores</div>`+jogH(8);
    if(filtro==="ligas") return `<div class="sh">Ligas</div>`+(CAT.L.length?sorteio(CAT.L,10).sort(ligaCmp).map(ligasH).join(""):top.map(ligasH).join(""));
    return `<div class="sh">Ligas</div>`+top.slice(0,3).map(ligasH).join("")+`<div class="sh">Clubes</div>`+clubesH(3)+`<div class="sh">Jogadores</div>`+jogH(3);
  }
  const foto=(p,s)=>window.fotoImg?fotoImg({nome:p.nome,eq:p.eq,espn:p.espn,bz:p.bz},"",`width:${s}px;height:${s}px;border-radius:50%;object-fit:cover;background:#ddd;display:flex;align-items:center;justify-content:center;font-size:${Math.round(s*.4)}px;font-weight:800;color:#555;flex:none`):"👤";

  /* ---------- detalhe ---------- */
  function ver(html){hist.push(html);document.getElementById("srchBody").innerHTML=`<button class="back" data-back="1" type="button">‹ Voltar</button>`+html;document.getElementById("srch").scrollTop=0}
  function voltar(){hist.pop();if(hist.length){document.getElementById("srchBody").innerHTML=`<button class="back" data-back="1" type="button">‹ Voltar</button>`+hist[hist.length-1]}else lista();document.getElementById("srch").scrollTop=0}

  async function clube(nome){
    // Aguardar índice de fotos carregar para garantir fotos corretas
    if (window.FOTOS && window.FOTOS.pronto) {
        await window.FOTOS.pronto();
    }
    const ent=CAT.byNome.get(norm(nome));if(ent)nome=ent.nome;
    const jog=CAT.P.filter(p=>sameTeam(p.eq,nome)||(ent&&ent.nomes.includes(norm(p.eq))));
    let h=`<div class="hd"><span>${clubIconImg(nome,64)}</span><div><div class="nm">${esc(short(nome))}</div><div class="muted">${esc((ent||{}).liga||(ent||{}).pais||"")}</div></div></div>`;
    h+=`<div class="acts"><button class="btn" data-fav="${esc(nome)}" type="button">⭐ Escolher como a minha equipa</button></div>`;
    try{h+=teamPanel(nome)}catch(e){}
    if(jog.length){
      h+=`<h2>Plantel (${jog.length})</h2>`;
      ["GR","DEF","MED","AVA",""].forEach(pp=>{const L=jog.filter(p=>(p.pos||"")===pp);if(!L.length)return;
        h+=`<div class="sh">${POS[pp]||"Outros"}s</div>`+L.sort((a,b)=>(+a.cam||99)-(+b.cam||99)).map(p=>`<div class="sr" data-jog="${CAT.P.indexOf(p)}"><span class="ic">${foto(p,28)}</span><div class="tx"><div class="a">${esc(p.nome)}</div><div class="b">${p.cam?"#"+esc(p.cam)+" · ":""}${esc(p.nac||"")}${p.idade?" · "+esc(p.idade)+" anos":""}</div></div></div>`).join("")});
    }
    ver(h);
  }
  const eur=v=>v>=1e6?"€"+(v/1e6).toFixed(v>=1e7?0:1).replace(".",",")+" M":"€"+Math.round(v/1e3)+" mil";
  function valorDe(p){const L=(window.__VAL||{})[p.k];if(!L||!L.length)return null;const c=norm(p.eq||"");return L.find(x=>x.e&&c&&(x.e===c||x.e.includes(c)||c.includes(x.e)))||(L.length===1?L[0]:null)}
  const PE={GP:"Jogos",APP:"Jogos",G:"Golos",A:"Assistências",SH:"Remates",ST:"Rem. enq.",YC:"Amarelos",RC:"Vermelhos",SV:"Defesas"};
  async function espnStats(p){
    const box=document.getElementById("pjEspn");if(!box||!p.espn)return;
    try{
      const r=await fetchWithTimeout("https://site.web.api.espn.com/apis/common/v3/sports/soccer/all/athletes/"+p.espn+"/overview",{},10000);
      if(!r.ok)return;const js=await r.json(),st=js.statistics;if(!st||!st.labels||!st.splits||!st.splits.length)return;
      const sp=st.splits[0],cells=[];
      st.labels.forEach((l,i)=>{if(PE[l]&&sp.stats&&sp.stats[i]!==undefined&&sp.stats[i]!=="-")cells.push(`<div><b>${esc(sp.stats[i])}</b><span>${PE[l]}</span></div>`)});
      if(!cells.length)return;
      const b=document.getElementById("pjEspn");if(b)b.innerHTML=`<div class="sh">Estatísticas da época</div><div class="kp">${cells.join("")}</div><div class="muted" style="font-size:12px;margin-top:4px">Fonte: ESPN.</div>`;
    }catch(e){}
  }
  async function jogador(p){
    // Aguardar índice de fotos carregar para garantir fotos corretas
    if (window.FOTOS && window.FOTOS.pronto) {
        await window.FOTOS.pronto();
    }
    const club=p.eq,tb=p.liga?calcTabela(p.liga):null;
    let pos="";if(tb&&tb.L){const i=tb.L.findIndex(e=>sameTeam(e.nome,club));if(i>=0)pos=`${i+1}.º · ${tb.L[i].p} pts`}
    const prox=getJogosBase().filter(j=>!temPlacar(j)&&new Date(j.inicio_utc)>Date.now()-3*3600e3&&(sameTeam(j.casa,club)||sameTeam(j.fora,club))).sort((a,b)=>new Date(a.inicio_utc)-new Date(b.inicio_utc))[0];
    const colegas=CAT.P.filter(x=>x!==p&&sameTeam(x.eq,club)&&x.pos===p.pos).slice(0,6);
    let h=`<div class="hd">${foto(p,72)}<div><div class="nm">${esc(p.nome)}</div><div class="muted">${esc(POS[p.pos]||"Jogador")} · ${esc(short(club||""))}</div></div></div><div class="kp">`;
    const kp=(v,l)=>v!==undefined&&v!==null&&v!==""?`<div><b>${esc(v)}</b><span>${l}</span></div>`:"";
    h+=kp(p.cam?"#"+p.cam:"","camisola")+kp(p.idade,"anos")+kp(p.nac,"nacionalidade")+kp(p.liga,"liga")+kp(pos,"clube na liga")+kp(p.preco!=null?p.preco.toFixed(1)+" M":"","preço no Fantasy")+kp(p.rating,"rating")+kp(p.valor,"valor de mercado");
    {const V=valorDe(p);if(V){h+=kp(eur(V.v),"valor de mercado")+kp(V.m?eur(V.m):"","máximo de carreira")+kp(V.h?V.h+" cm":"","altura")+kp(V.p?{l:"esquerdo",r:"direito",b:"ambos"}[V.p]:"","pé preferido")+kp(V.c?new Date(V.c).toLocaleDateString("pt-PT",{month:"long",year:"numeric"}):"","contrato até")}}
    h+=`</div><div id="pjEspn"></div>`;
    if(prox){const k=new Date(prox.inicio_utc),casa=sameTeam(prox.casa,club);
      h+=`<div class="card"><b>Próximo jogo do ${esc(short(club))}</b><div style="margin-top:6px">${esc(short(prox.casa))} vs ${esc(short(prox.fora))}</div><div class="muted">${fmtDay(k)} às ${fmtHour(k)} · ${esc(prox.liga)} · ${casa?"em casa":"fora"}</div></div>`}
    h+=`<div class="acts"><button class="btn" data-clube="${esc(club||"")}" type="button">Ver ficha do ${esc(short(club||""))}</button></div>`;
    if(colegas.length) h+=`<div class="sh">Outros ${(POS[p.pos]||"jogadores").toLowerCase()}s do clube</div>`+colegas.map(x=>`<div class="sr" data-jog="${CAT.P.indexOf(x)}"><span class="ic">${foto(x,28)}</span><div class="tx"><div class="a">${esc(x.nome)}</div></div></div>`).join("");
    h+=`<div class="muted" style="margin-top:12px;font-size:12px">Dados dos plantéis: ESPN e Bzzoiro. Valores de mercado: dataset aberto do Transfermarkt (podem estar desatualizados). Podem ter pequenos atrasos ou lacunas.</div>`;
    ver(h);espnStats(p);
  }
  function liga(l){
    try{(renderEpoca.st||(renderEpoca.st={met:"p_titulo"})).liga=l}catch(e){}
    try{draw()}catch(e){}
    fechar();
    const t=document.querySelector('[data-t="epoca"]');if(t)t.click();
    window.scrollTo(0,0);
  }

  function onClick(e){
    const t=e.target.closest("[data-f],[data-liga],[data-clube],[data-jog],[data-back],[data-fav]");if(!t)return;
    if(t.dataset.f){filtro=t.dataset.f;lista();return}
    if(t.dataset.back){voltar();return}
    if(t.dataset.liga){liga(t.dataset.liga);return}
    if(t.dataset.clube){clube(t.dataset.clube);return}
    if(t.dataset.jog){const p=CAT.P[+t.dataset.jog];if(p)jogador(p);return}
    if(t.dataset.fav){setTeam(t.dataset.fav);try{updateTeamBtn()}catch(x){}t.textContent="✓ A tua equipa";try{draw()}catch(x){}
      const tab=document.querySelector('[data-t="equipa"]');if(tab){fechar();tab.click()}}
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ensureUI);else ensureUI();
})();

/* ==== ficha.js - Match Details ==== */
/* ============================================================
   Radar do Golo - cartão de jogo (telemóvel) + FICHA DO JOGO
   Carregado depois do script principal do index.html.
   Substitui gameCard() e acrescenta openJogo() (onze, H2H, tabela, texto, forma).
   ============================================================ */
(function () {
  
  function par(a, b) { return sameTeam(a, b) || mesmo(a, b); }
  var css = [
    ".game{cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".game .mrow{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px;margin:10px 0 12px}",
    ".game .tm{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;min-width:0}",
    ".game .tn{font-weight:800;font-size:15px;line-height:1.15;overflow-wrap:anywhere;font-family:var(--sans,inherit)}",
    ".game .mid{text-align:center;min-width:64px}.game .mid .t{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1}",
    ".game .mid .s{font-size:11px;margin-top:4px;color:var(--muted)}.game .mid.live .t{color:var(--bad)}",
    ".game .more{margin-top:10px;font-size:12px;font-weight:700;color:var(--accent)}",
    ".liga-h{margin:22px 0 8px!important;font-size:15px!important;font-weight:800!important;color:var(--ink)!important;letter-spacing:.02em;text-transform:uppercase;padding-bottom:6px;border-bottom:2px solid var(--ink)}",
    ".fj h2{margin:22px 0 8px}.fj .tabc{width:100%;border-collapse:collapse;font-size:13px}.fj .tabc td,.fj .tabc th{padding:6px 3px;text-align:center;border-bottom:1px solid var(--line)}",
    ".fj .tabc td.e,.fj .tabc th.e{text-align:left}.fj .tabc tr.sel{background:rgba(109,74,255,.14);font-weight:800}",
    ".fj .forma{display:flex;gap:5px}.fj .forma span{min-width:26px;text-align:center;padding:3px 0;border-radius:6px;color:#fff;font-weight:700;font-size:12px}",
    ".fj .head{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;text-align:center;margin:8px 0 4px}",
    ".fj .head .tn{font-weight:800;font-size:18px;line-height:1.1}.fj .head .big{font-size:34px;font-weight:800;font-variant-numeric:tabular-nums}",
    ".fj .txt{line-height:1.55;font-size:15px}.fj .h2h{display:flex;justify-content:space-around;text-align:center;margin:8px 0}.fj .h2h b{display:block;font-size:26px}",
    ".fj .pbar{display:flex;height:10px;border-radius:6px;overflow:hidden;margin:8px 0 4px}.fj .pbar i{display:block;height:100%}",
    ".game .probs{display:grid!important;grid-template-columns:repeat(3,1fr);text-align:center;gap:4px;margin-top:6px}.game .probs span{display:block;text-align:center}",
    ".game .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:8px}.game .more{text-align:center}.game .top .star{font-size:22px;padding:0 2px 0 6px;margin:-4px -2px -4px 0}",
    ".fj .prow{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;gap:4px;font-weight:700;margin-top:4px}.fj .prow span{display:block}",
    ".fth{display:flex;align-items:center;gap:8px;margin:14px 0 4px;font-weight:800}.fth small{margin-left:auto;font-weight:700;color:var(--muted)}",
    ".fpt{position:relative;width:100%;max-width:440px;aspect-ratio:4/5;margin:6px auto 4px;border-radius:12px;overflow:hidden;border:2px solid rgba(255,255,255,.55);background:repeating-linear-gradient(0deg,#2f8f55 0,#2f8f55 12.5%,#2a8250 12.5%,#2a8250 25%)}",
    ".fpt:before{content:'';position:absolute;left:50%;bottom:0;width:46%;height:17%;border:2px solid rgba(255,255,255,.55);border-bottom:0;transform:translateX(-50%)}",
    ".fpt:after{content:'';position:absolute;left:50%;top:-18%;width:30%;aspect-ratio:1;border:2px solid rgba(255,255,255,.55);border-radius:50%;transform:translateX(-50%)}",
    ".fpp{position:absolute;transform:translate(-50%,-50%);width:22%;display:flex;flex-direction:column;align-items:center;text-align:center}",
    ".fpp .c{position:relative;width:34px;height:34px;border-radius:50%;background:#16202b;color:#fff;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}",
    ".fpp.a .c{background:#d9531e}.fpp .c img{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover;background:#ddd}",
    ".fpp .n{margin-top:3px;max-width:100%;font-size:11px;font-weight:800;color:#fff;background:rgba(0,0,0,.45);padding:1px 6px;border-radius:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".fpp .bd{position:absolute;top:-7px;right:-12px;font-size:12px;line-height:1;white-space:nowrap}.fpp .bo{position:absolute;bottom:-5px;left:-14px;font-size:9px;font-weight:800;color:#fff;background:#d64545;border-radius:6px;padding:0 3px}",
    ".fsub{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;font-size:13px}.fsub div{padding:3px 0;border-bottom:1px solid var(--line)}",
    ".fst{padding:9px 0;border-bottom:1px solid var(--line)}.fst .r{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;font-weight:800;gap:6px}.fst .r span:nth-child(2){font-weight:600;color:var(--muted);font-size:13px;text-align:center}.fst .r span:last-child{text-align:right}",
    ".fst .b{display:flex;height:6px;border-radius:4px;overflow:hidden;margin-top:5px;background:var(--line)}.fst .b i{display:block;height:100%}",
    ".fev{display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px;align-items:baseline}.fev b{min-width:34px}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var COR = { V: "#1f9d55", E: "#8a8f98", D: "#d64545" };

  /* estado do jogo a partir da ESPN (DATA.PL) ou do placar gravado */
  function estadoObj(r) {
    var ini = r.inicio_utc || r.data_utc || r.data, k = new Date(ini);
    if (isNaN(k.getTime())) return null;
    var dk = dayKey(k);
    var j = ((DATA.PL && DATA.PL.jogos) || []).find(function (x) { return dayKey(new Date(x.inicio_utc)) === dk && par(x.casa, r.casa) && par(x.fora, r.fora); });
    if (j && j.estado === "in") return { t: "in", placar: j.golos_casa + "–" + j.golos_fora, rel: j.ht ? "Intervalo" : (j.relogio || "Em jogo"), j: j };
    if (j && j.estado === "post") return { t: "post", placar: j.golos_casa + "–" + j.golos_fora, rel: "Terminado", j: j };
    if (temPlacar(r) || (r.estado === "resolvida" && r.golos_casa !== "" && r.golos_casa != null)) return { t: "post", placar: r.golos_casa + "–" + r.golos_fora, rel: "Terminado", j: j };
    return { t: "pre", placar: null, rel: "", j: j, k: k };
  }

  function attrs(r) {
    var ini = r.inicio_utc || r.data_utc || r.data;
    return ' data-fj="1" data-casa="' + esc(r.casa) + '" data-fora="' + esc(r.fora) + '" data-liga="' + esc(r.liga || "") + '" data-ini="' + esc(ini || "") + '"';
  }

  window.gameCard = function (r) {
    var f = fin(r);
    var raw = r.inicio_utc || r.data_utc || r.data, k = raw ? new Date(raw) : null;
    if (!k || isNaN(k.getTime())) return "";
    var e = estadoObj(r) || { t: "pre" };
    var conf = { alta: "🟢 confiança alta", "média": "🟡 confiança média", baixa: "🔴 confiança baixa" }[r.confianca] || "";
    var mid = e.t === "pre" ? '<div class="t">' + fmtHour(k) + "</div>"
      : '<div class="t">' + e.placar + '</div><div class="s">' + (e.t === "in" ? "● " : "") + esc(e.rel) + "</div>";
    return '<div class="card game"' + attrs(r) + ">" +
      '<div class="top"><span>' + (e.t === "in" ? '<span style="color:var(--bad);font-weight:700">● Em direto</span>' : e.t === "post" ? "Terminado" : "🕗 " + fmtHour(k)) + "</span><span style=\"display:flex;align-items:center;gap:4px\">" + esc(r.liga || "") + (e.j && e.j.id ? starBtn(e.j.id, e.j.slug, r.casa, r.fora) : "") + "</span></div>" +
      '<div class="mrow"><div class="tm"><span class="team-icon">' + clubIconImg(r.casa, 36) + '</span><span class="tn">' + esc(short(r.casa)) + "</span></div>" +
      '<div class="mid ' + (e.t === "in" ? "live" : "") + '">' + (e.t === "pre" ? '<div class="s" style="margin:0 0 4px">vs</div>' : "") + mid + "</div>" +
      '<div class="tm"><span class="team-icon">' + clubIconImg(r.fora, 36) + '</span><span class="tn">' + esc(short(r.fora)) + "</span></div></div>" +
      (f ? (      '<div class="bar" role="img" aria-label="probabilidades casa, empate, fora"><i class="h" style="width:' + f[0] * 100 + '%"></i><i class="d" style="width:' + f[1] * 100 + '%"></i><i class="a" style="width:' + f[2] * 100 + '%"></i></div>' +
      '<div class="probs"><span>🏠 ' + pct(f[0]) + "</span><span>🤝 " + pct(f[1]) + "</span><span>✈️ " + pct(f[2]) + "</span></div>" ) : '') +
      '<div class="chips">' + (conf ? '<span class="chip">' + conf + "</span>" : "") +
      (num(r.xg_casa) ? '<span class="chip">⚽ ' + num(r.xg_casa).toFixed(1) + "–" + num(r.xg_fora).toFixed(1) + "</span>" : "") + "</div>" +
      '<div class="more">Ver ficha do jogo ›</div></div>';
  };

  /* ---------- dados auxiliares ---------- */
  function jogosEquipa(team) {
    return getJogosBase().filter(function (j) { return temPlacar(j) && (sameTeam(j.casa, team) || sameTeam(j.fora, team)); })
      .sort(function (a, b) { return new Date(b.inicio_utc) - new Date(a.inicio_utc); });
  }
  function resDe(g, team) {
    var casa = sameTeam(g.casa, team), a = +g.golos_casa, b = +g.golos_fora, m = casa ? a : b, s = casa ? b : a;
    return { r: m > s ? "V" : m < s ? "D" : "E", casa: casa, m: m, s: s };
  }
  function formaHtml(team) {
    var L = jogosEquipa(team).slice(0, 5);
    if (!L.length) return '<div class="muted">Sem jogos recentes registados.</div>';
    var pts = 0;
    var chips = L.slice().reverse().map(function (g) { var x = resDe(g, team); pts += x.r === "V" ? 3 : x.r === "E" ? 1 : 0; return '<span title="' + esc(g.liga) + '" style="background:' + COR[x.r] + '">' + x.r + "</span>"; }).join("");
    return { html: '<div class="forma">' + chips + '</div><div class="tiny muted" style="margin-top:4px">' + pts + " pts em " + L.length + " jogos</div>", pts: pts, n: L.length };
  }
  function h2h(a, b) {
    return getJogosBase().filter(function (j) { return temPlacar(j) && ((sameTeam(j.casa, a) && sameTeam(j.fora, b)) || (sameTeam(j.casa, b) && sameTeam(j.fora, a))); })
      .sort(function (x, y) { return new Date(y.inicio_utc) - new Date(x.inicio_utc); });
  }
  function posNaTabela(tb, team) {
    if (!tb || !tb.L) return null;
    var i = tb.L.findIndex(function (e) { return sameTeam(e.nome, team); });
    return i < 0 ? null : { pos: i + 1, e: tb.L[i] };
  }
  function ord(n) { return n + ".º"; }

  function textoJogo(casa, fora, liga, k, g, f, r, tb, fc, ff, H) {
    var p = [];
    var dia = new Intl.DateTimeFormat("pt-PT", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(k);
    p.push(short(casa) + " recebe " + short(fora) + " para " + liga + (g && g.jornada && /^\d+$/.test(String(g.jornada)) ? " (jornada " + g.jornada + ")" : "") + ", " + dia + ", às " + fmtHour(k) + ".");
    var pc = posNaTabela(tb, casa), pf = posNaTabela(tb, fora);
    if (pc && pf) {
      p.push(short(casa) + " é " + ord(pc.pos) + " classificado com " + pc.e.p + " pontos; " + short(fora) + " é " + ord(pf.pos) + " com " + pf.e.p + "." +
        (Math.abs(pc.e.p - pf.e.p) <= 3 ? " Estão separados por muito pouco." : " Há " + Math.abs(pc.e.p - pf.e.p) + " pontos de diferença."));
    }
    if (fc && fc.n && ff && ff.n) {
      p.push("Nos últimos jogos, " + short(casa) + " somou " + fc.pts + " pontos em " + fc.n + " e " + short(fora) + " somou " + ff.pts + " em " + ff.n + ".");
    }
    if (f) {
      var i = f.indexOf(Math.max.apply(null, f)), fav = i === 0 ? short(casa) : i === 2 ? short(fora) : null;
      p.push("O modelo dá " + pct(f[0]) + " à vitória do " + short(casa) + ", " + pct(f[1]) + " ao empate e " + pct(f[2]) + " à vitória do " + short(fora) + (fav ? " — " + fav + " parte como favorito." : " — jogo muito equilibrado."));
      if (r && num(r.xg_casa) && num(r.xg_fora)) p.push("Esperam-se cerca de " + (num(r.xg_casa) + num(r.xg_fora)).toFixed(1).replace(".", ",") + " golos no total.");
    }
    if (H.length) {
      var v = 0, e = 0, d = 0; H.forEach(function (x) { var q = resDe(x, casa).r; if (q === "V") v++; else if (q === "E") e++; else d++; });
      p.push("Nos " + H.length + " confronto" + (H.length > 1 ? "s" : "") + " registados, " + short(casa) + " ganhou " + v + ", houve " + e + " empate" + (e === 1 ? "" : "s") + " e " + short(fora) + " ganhou " + d + ".");
    }
    return p.join(" ");
  }

  function tabelaHtml(tb, casa, fora) {
    if (!tb || !tb.L) return '<div class="muted">A classificação desta competição ainda não está completa.</div>';
    var rows = tb.L.map(function (e, i) {
      var sel = sameTeam(e.nome, casa) || sameTeam(e.nome, fora);
      return '<tr class="' + (sel ? "sel" : "") + '"><td>' + (i + 1) + '</td><td class="e"><span class="team-icon" style="vertical-align:middle">' + clubIconImg(e.nome, 18) + "</span> " + esc(short(e.nome)) + "</td><td>" + e.j + "</td><td>" + e.v + "</td><td>" + e.e + "</td><td>" + e.d + "</td><td>" + (e.gm - e.gs > 0 ? "+" : "") + (e.gm - e.gs) + "</td><td><b>" + e.p + "</b></td></tr>";
    }).join("");
    return '<table class="tabc"><tr><th>#</th><th class="e">Equipa</th><th>J</th><th>V</th><th>E</th><th>D</th><th>DG</th><th>Pts</th></tr>' + rows + "</table>";
  }

  /* ---------- a ficha ---------- */
  window.openJogo = async function (casa, fora, liga, iniISO) {
    closeFicha();
    var k = new Date(iniISO);
    var f0 = document.createElement("div"); f0.id = "ficha";
    f0.innerHTML = '<div class="fx fj"><button class="btn" id="fclose">← Voltar</button><div id="fjbody"><p class="muted">A carregar…</p></div></div>';
    document.body.appendChild(f0); document.body.style.overflow = "hidden";
    document.getElementById("fclose").onclick = closeFicha;

    var lg = ligaCanon(liga), g = getJogosBase().find(function (j) { return par(j.casa, casa) && par(j.fora, fora) && Math.abs(new Date(j.inicio_utc) - k) < 36 * 36e5; }) || { casa: casa, fora: fora, liga: lg, inicio_utc: iniISO };
    var pr = (DATA.P || []).find(function (r) { return sameTeam(r.casa, casa) && sameTeam(r.fora, fora) && Math.abs(new Date(r.inicio_utc) - k) < 36 * 36e5; }) || null;
    if (!pr) { try { var x = applyStatisticalPredictions([{ casa: casa, fora: fora, liga: lg, inicio_utc: iniISO }]); pr = x && x[0] || null; } catch (e) { } }
    var f = pr ? fin(pr) : null;
    var es = estadoObj(Object.assign({}, g, { casa: casa, fora: fora, inicio_utc: iniISO })) || { t: "pre" };
    var tb = null; try { tb = calcTabela(lg); } catch (e) { }
    var fc = formaHtml(casa), ff = formaHtml(fora), H = h2h(casa, fora);

    var h = '<div class="muted" style="margin-top:6px">' + esc(lg) + " · " + new Intl.DateTimeFormat("pt-PT", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(k) + "</div>" +
      '<div class="head"><div><span class="team-icon">' + clubIconImg(casa, 56) + '</span><div class="tn">' + esc(short(casa)) + "</div></div>" +
      '<div>' + (es.t === "pre" ? '<div class="big">' + fmtHour(k) + "</div>" : '<div class="big">' + es.placar + '</div><div class="tiny" style="color:' + (es.t === "in" ? "var(--bad)" : "var(--muted)") + '">' + (es.t === "in" ? "● " : "") + esc(es.rel) + "</div>") + "</div>" +
      '<div><span class="team-icon">' + clubIconImg(fora, 56) + '</span><div class="tn">' + esc(short(fora)) + "</div></div></div>";

    if (es.t !== "pre") h += '<div id="fjLive"></div>';
    h += '<h2>Resumo</h2><div class="card txt">' + esc(textoJogo(casa, fora, lg, k, g, f, pr, tb, fc, ff, H)) + "</div>";

    if (f) {
      h += '<h2>Probabilidades</h2><div class="card"><div class="pbar"><i style="width:' + f[0] * 100 + '%;background:#2b6cff"></i><i style="width:' + f[1] * 100 + '%;background:#9aa0a6"></i><i style="width:' + f[2] * 100 + '%;background:#ff7a2b"></i></div>' +
        '<div class="prow"><span>' + esc(short(casa)) + " " + pct(f[0]) + "</span><span>Empate " + pct(f[1]) + "</span><span>" + esc(short(fora)) + " " + pct(f[2]) + "</span></div>" +
        '<div class="chips" style="margin-top:8px">' + (pr && num(pr.xg_casa) ? '<span class="chip">⚽ xG ' + num(pr.xg_casa).toFixed(1).replace(".", ",") + "–" + num(pr.xg_fora).toFixed(1).replace(".", ",") + "</span>" : "") +
        (pr && num(pr.pO25) !== null ? '<span class="chip">+2,5 golos ' + pct(num(pr.pO25)) + "</span>" : "") + (pr && num(pr.pBTTS) !== null ? '<span class="chip">Ambas marcam ' + pct(num(pr.pBTTS)) + "</span>" : "") + "</div></div>";
    }

    h += '<h2>Forma recente</h2><div class="card">' +
      [[casa, fc], [fora, ff]].map(function (t) { return '<div style="display:flex;align-items:center;gap:10px;padding:6px 0"><span class="team-icon">' + clubIconImg(t[0], 24) + '</span><b style="flex:1;min-width:0">' + esc(short(t[0])) + '</b><div>' + (t[1].html || t[1]) + "</div></div>"; }).join("") + "</div>";

    h += "<h2>Frente a frente</h2>";
    if (H.length) {
      var v = 0, e = 0, d = 0; H.forEach(function (x) { var q = resDe(x, casa).r; if (q === "V") v++; else if (q === "E") e++; else d++; });
      h += '<div class="card"><div class="h2h"><div><b>' + v + "</b><span class=\"muted\">" + esc(short(casa)) + '</span></div><div><b>' + e + '</b><span class="muted">Empates</span></div><div><b>' + d + "</b><span class=\"muted\">" + esc(short(fora)) + "</span></div></div>" +
        H.slice(0, 5).map(function (x) { return '<div class="res"><div class="m"><b>' + esc(short(x.casa)) + "</b> " + x.golos_casa + "–" + x.golos_fora + " <b>" + esc(short(x.fora)) + '</b><div class="muted">' + esc(x.liga) + " · " + new Date(x.inicio_utc).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }) + "</div></div></div>"; }).join("") + "</div>";
    } else h += '<div class="card muted">Sem confrontos diretos registados nos dados desta época.</div>';

    h += "<h2>Classificação · " + esc(lg) + '</h2><div class="card" style="overflow-x:auto">' + tabelaHtml(tb, casa, fora) + "</div>";
    h += '<h2>Onze inicial</h2><div id="fjOnze" class="card muted">A procurar onze…</div>';
    h += '<div class="muted" style="margin:12px 0 28px;font-size:12px">Textos e previsões gerados automaticamente a partir dos dados do site. Onzes: ESPN (não oficial).</div>';
    var body = document.getElementById("fjbody"); if (!body) return; body.innerHTML = h;

    // ESPN: onzes + (se o jogo já começou) lances e estatísticas, a atualizar sozinhos enquanto decorre
    var ev = es.j;
    if (!ev) ev = ((DATA.PL && DATA.PL.jogos) || []).find(function (x) { return par(x.casa, casa) && par(x.fora, fora); });
    var vezes = 0;
    async function lerEspn() {
      var box = document.getElementById("fjOnze"); if (!box) { clearInterval(FICHA_T); return; }
      var tsid = (ev && ev.tsid) || (g && g.tsid);
      if (tsid && !(ev && ev.id) && window.__tsdbFicha) {
        var T = await window.__tsdbFicha(tsid, casa, fora);
        var lv0 = document.getElementById("fjLive");
        if (lv0) lv0.innerHTML = T.live || '<div class="card muted" style="margin-top:12px">Para este jogo ainda não há estatísticas em direto (a fonte gratuita nem sempre as tem em jogos destas competições).</div>';
        box = document.getElementById("fjOnze"); if (!box) return;
        box.classList.remove("muted"); box.innerHTML = T.onze || '<span class="muted">Onze ainda não disponível para este jogo.</span>';
        vezes++; return;
      }
      if (!ev || !ev.id) { box.innerHTML = "O onze é divulgado cerca de 1 hora antes do jogo. Volta nessa altura."; return; }
      try {
        var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + ev.slug + "/summary?event=" + ev.id, {}, 10000);
        if (!r.ok) throw new Error(r.status);
        var js = await r.json(), R = js.rosters || [];
        var rh = R.find(function (x) { return x.homeAway === "home"; }), ra = R.find(function (x) { return x.homeAway === "away"; });
        var lv = document.getElementById("fjLive");
        if (lv) { var lh = liveHtml(js, casa, fora); lv.innerHTML = lh || '<div class="card muted" style="margin-top:12px">As estatísticas ainda não estão disponíveis. Voltam a aparecer em poucos minutos.</div>'; }
        var px = await pitchHtml(rh, ra, short(casa), short(fora), js);
        box = document.getElementById("fjOnze"); if (!box) return;
        box.classList.remove("muted");
        box.innerHTML = px ? px + suplentes(rh, ra, short(casa), short(fora)) : '<span class="muted">O onze ainda não foi divulgado. Costuma sair cerca de 1 hora antes do jogo.</span>';
        if (px) box.style.padding = "8px 0 30px";
      } catch (e) {
        if (!vezes) { var b2 = document.getElementById("fjOnze"); if (b2) b2.innerHTML = "Não foi possível obter o onze agora."; }
      }
      vezes++;
    }
    await lerEspn();
    if (es.t === "in") FICHA_T = setInterval(lerEspn, 20000);
  };


  /* ============================================================
     Onzes (campo) + lances e estatísticas do jogo
     ============================================================ */
  var STAT_X = [["possessionPct", "Posse de bola (%)"], ["totalShots", "Remates"], ["shotsOnTarget", "Remates à baliza"], ["blockedShots", "Remates bloqueados"], ["wonCorners", "Cantos"],
    ["foulsCommitted", "Faltas"], ["offsides", "Foras de jogo"], ["saves", "Defesas"], ["totalPasses", "Passes"], ["accuratePasses", "Passes certos"], ["passPct", "Precisão de passe"],
    ["totalCrosses", "Cruzamentos"], ["totalLongBalls", "Bolas longas"], ["tackleCount", "Desarmes"], ["effectiveTackles", "Desarmes certos"], ["interceptions", "Intercepções"],
    ["totalClearance", "Cortes"], ["yellowCards", "Cartões amarelos"], ["redCards", "Cartões vermelhos"]];

  function ultimoNome(p) {
    var a = p.athlete || {}, n = a.shortName || a.displayName || "";
    n = String(n).trim(); if (!n) return "";
    var t = n.split(/\s+/);
    return /^[A-ZÀ-Ý]\.$/.test(t[0]) && t.length > 1 ? t.slice(1).join(" ") : (t.length > 2 ? t.slice(-1)[0] : n);
  }
  function emblemas(p) {
    var g = 0, y = 0, r = 0, minOut = "";
    (p.plays || []).forEach(function (x) {
      if (x.scoringPlay && !x.ownGoal) g++;
      if (x.yellowCard) y++;
      if (x.redCard) r++;
      if (x.substitution && p.subbedOut) minOut = (x.clock && x.clock.displayValue) || minOut;
    });
    var s = ""; for (var i = 0; i < g; i++) s += "⚽"; if (y) s += "🟨"; if (r) s += "🟥";
    return { bd: s, out: p.subbedOut ? (minOut || "↓") : "" };
  }
  function campoEquipa(r, away, nome, formacao) {
    var rows = lineRows(r); if (!rows) return "";
    var k = rows.length, h = "";
    rows.forEach(function (row, ri) {
      var y = k > 1 ? 90 - ri * (79 / (k - 1)) : 50;
      row.forEach(function (p, i) {
        var x = (i + 0.5) / row.length * 100, a = p.athlete || {}, em = emblemas(p);
        var foto = window.fotoImg ? fotoImg({ nome: a.displayName || a.fullName || "", eq: nome, espn: a.id }, "", "position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover;background:#ddd", true) : "";
        h += '<div class="fpp ' + (away ? "a" : "") + '" style="left:' + x.toFixed(1) + "%;top:" + y.toFixed(1) + '%"><div class="c">' + esc(p.jersey || "") + foto +
          (em.bd ? '<span class="bd">' + em.bd + "</span>" : "") + (em.out ? '<span class="bo">↓' + esc(String(em.out).replace("'", "")) + "'</span>" : "") + '</div><div class="n">' + esc(ultimoNome(p)) + "</div></div>";
      });
    });
    return '<div class="fth"><span class="team-icon">' + clubIconImg(nome, 24) + "</span><span>" + esc(nome) + "</span>" + (formacao ? "<small>" + esc(formacao) + "</small>" : "") + '</div><div class="fpt">' + h + "</div>";
  }
  window.pitchHtml = async function (rh, ra, hn, an) {
    var a = campoEquipa(rh, false, hn, rh && rh.formation), b = campoEquipa(ra, true, an, ra && ra.formation);
    return a || b ? a + b : "";
  };
  window.suplentes = function (rh, ra, hn, an) {
    function col(r, n) {
      var ps = ((r && r.roster) || []).filter(function (p) { return !p.starter; });
      if (!ps.length) return "";
      return "<div><b>" + esc(n) + '</b><div class="muted" style="margin-top:4px">' + ps.map(function (p) {
        var a = p.athlete || {}, ent = "";
        if (p.subbedIn) { var pl = (p.plays || []).find(function (x) { return x.substitution; }); ent = ' <span style="color:#1f9d55;font-weight:700">↑' + esc(pl && pl.clock ? pl.clock.displayValue : "") + "</span>"; }
        return '<div style="padding:3px 0;border-bottom:1px solid var(--line)">' + (p.jersey ? esc(p.jersey) + " · " : "") + esc(a.shortName || a.displayName || "") + ent + "</div>";
      }).join("") + "</div></div>";
    }
    var A = col(rh, hn), B = col(ra, an);
    return A || B ? '<details open class="card" style="margin-top:10px"><summary><b>Suplentes ▾</b></summary><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px;font-size:13px">' + A + B + "</div></details>" : "";
  };
  function liveHtml(js, casa, fora) {
    var h = "";
    var comp = ((js.header || {}).competitions || [{}])[0] || {}, C = comp.competitors || [];
    var Hc = C.find(function (x) { return x.homeAway === "home"; }) || {};
    var ev = (js.keyEvents || []).filter(function (e) { return e && e.type && /goal|card|penalty|red|yellow/i.test(e.type.text || "") && !/shootout/i.test(e.type.text || ""); });
    if (ev.length) {
      h += "<h2>Lances</h2><div class=\"card\">" + ev.map(function (e) {
        var casaLado = e.team && Hc.team && String(e.team.id) === String(Hc.team.id);
        var txt = String(e.shortText || e.text || "").replace(/\s*(Goal|Yellow Card|Red Card|Penalty).*$/i, "").trim();
        return '<div class="fev"><b>' + esc((e.clock && e.clock.displayValue) || "") + "</b><span>" + EV_ICON((e.type || {}).text) + " " + esc(txt) + ' <span class="muted">(' + esc(short(casaLado ? casa : fora)) + ")</span></span></div>";
      }).join("") + "</div>";
    }
    var T = (js.boxscore || {}).teams || [];
    var tid = function (x) { return String(((x || {}).team || {}).id); };
    var TH = T.find(function (t) { return tid(t) === String((Hc.team || {}).id); }) || T[0], TA = T.find(function (t) { return t !== TH; });
    if (TH && TA) {
      var mp = function (t) { var o = {}; (t.statistics || []).forEach(function (s) { o[s.name] = s; }); return o; }, a = mp(TH), b = mp(TA);
      var rows = STAT_X.filter(function (x) { return a[x[0]] && b[x[0]]; });
      if (rows.length) {
        h += "<h2>Estatísticas</h2><div class=\"card\">" + rows.map(function (x) {
          var va = a[x[0]].displayValue, vb = b[x[0]].displayValue, na = parseFloat(va) || 0, nb = parseFloat(vb) || 0, tot = na + nb, pc = tot > 0 ? na / tot * 100 : 50;
          return '<div class="fst"><div class="r"><span>' + esc(va) + "</span><span>" + x[1] + "</span><span>" + esc(vb) + '</span></div><div class="b"><i style="width:' + pc.toFixed(0) + '%;background:#2b6cff"></i><i style="width:' + (100 - pc).toFixed(0) + '%;background:#ff7a2b"></i></div></div>';
        }).join("") + '<div class="muted" style="margin-top:8px;font-size:12px">Azul: ' + esc(short(casa)) + " · Laranja: " + esc(short(fora)) + ". Fonte: ESPN, atualiza sozinho durante o jogo.</div></div>";
      }
    }
    return h;
  }

  /* ============================================================
     AO VIVO: todos os jogos de hoje; passam a "ao vivo" quando começam
     ============================================================ */
  [["por.2", "Liga Portugal 2"], ["ger.2", "2. Bundesliga"], ["tur.1", "Liga Turca"], ["bel.1", "Liga Belga"], ["sco.1", "Liga Escocesa"], ["usa.1", "MLS"], ["arg.1", "Liga Argentina"]]
    .forEach(function (x) { if (!ESPN.some(function (e) { return e[0] === x[0]; })) ESPN.push(x); });

  function jogosHoje() {
    var hoje = dayKey(new Date()), out = [];
    var dkS = function (v) { try { return dayKey(new Date(v)); } catch (e) { return ""; } };
    var base = getJogosBase().filter(function (j) { return dkS(j.inicio_utc) === hoje && !["adiado", "cancelado"].includes(j.estado || ""); });
    var espn = ((DATA.PL && DATA.PL.jogos) || []).filter(function (x) { return dkS(x.inicio_utc) === hoje; });
    base.forEach(function (j) {
      var e = espn.find(function (x) { return par(x.casa, j.casa) && par(x.fora, j.fora); });
      out.push({ liga: ligaCanon(j.liga), casa: j.casa, fora: j.fora, inicio_utc: j.inicio_utc, e: e || null, base: j });
    });
    espn.forEach(function (x) {
      if (!out.some(function (o) { return o.e === x || (sameTeam(o.casa, x.casa) && sameTeam(o.fora, x.fora)); }))
        out.push({ liga: ligaCanon(x.liga), casa: x.casa, fora: x.fora, inicio_utc: x.inicio_utc, e: x, base: null });
    });
    return out.sort(function (a, b) { return new Date(a.inicio_utc) - new Date(b.inicio_utc); });
  }
  function estadoDe(o) {
    if (o.e && o.e.estado === "in") return { t: "in", placar: o.e.golos_casa + "–" + o.e.golos_fora, rel: o.e.ht ? "Intervalo" : (o.e.relogio || "Em jogo") };
    if (o.e && o.e.estado === "post") return { t: "post", placar: o.e.golos_casa + "–" + o.e.golos_fora, rel: "Terminado" };
    if (o.base && temPlacar(o.base)) return { t: "post", placar: o.base.golos_casa + "–" + o.base.golos_fora, rel: "Terminado" };
    return { t: "pre", rel: fmtHour(new Date(o.inicio_utc)) };
  }
  function linhaViva(o, st) {
    var t = st.t, ev = o.e && o.e.id ? ' data-ev="' + esc(o.e.id) + '" data-slug="' + esc(o.e.slug) + '"' : "";
    var a = ev || attrs({ casa: o.casa, fora: o.fora, liga: o.liga, inicio_utc: o.inicio_utc });
    var mid = t === "pre" ? '<div class="t">' + st.rel + "</div>" : '<div class="t">' + st.placar + '</div><div class="s">' + (t === "in" ? "● " : "") + esc(st.rel) + "</div>";
    return '<div class="card game lv"' + a + ' style="padding:10px 12px;margin-bottom:8px"><div class="mrow" style="margin:0"><div class="tm"><span class="team-icon">' + clubIconImg(o.casa, 28) + '</span><span class="tn" style="font-size:14px">' + esc(short(o.casa)) + "</span></div>" +
      '<div class="mid ' + (t === "in" ? "live" : "") + '">' + mid + '</div><div class="tm"><span class="team-icon">' + clubIconImg(o.fora, 28) + '</span><span class="tn" style="font-size:14px">' + esc(short(o.fora)) + "</span></div></div>" +
      (o.e && o.e.id ? '<div style="text-align:right;margin-top:2px">' + starBtn(o.e.id, o.e.slug, o.casa, o.fora) + "</div>" : "") + "</div>";
  }
  function grupo(titulo, lista, cor) {
    if (!lista.length) return "";
    var por = {}; lista.forEach(function (x) { (por[x.o.liga] = por[x.o.liga] || []).push(x); });
    return '<h2' + (cor ? ' style="color:' + cor + '"' : "") + ">" + titulo + " (" + lista.length + ")</h2>" +
      Object.keys(por).sort(ligaCmp).map(function (l) { return '<h3 class="liga-h">' + esc(l) + "</h3>" + por[l].map(function (x) { return linhaViva(x.o, x.s); }).join(""); }).join("");
  }
  window.renderAoVivo = function (L) {
    var nt = ""; try { nt = renderNotif(); } catch (e) { }
    var J = jogosHoje().map(function (o) { return { o: o, s: estadoDe(o) }; });
    var vivos = J.filter(function (x) { return x.s.t === "in"; }), prox = J.filter(function (x) { return x.s.t === "pre" && (function (d) { return d <= 30 * 60000 && d > -10 * 60000; })(new Date(x.o.inicio_utc) - Date.now()); }), fim = J.filter(function (x) { return x.s.t === "post"; });
    var h = '<div class="lead" style="padding-bottom:6px"><div class="k">' + (vivos.length ? '<span style="color:var(--bad)">● Agora a decorrer</span>' : "Jogos de hoje") + '</div><div class="big"><span class="n" style="font-size:clamp(90px,28vw,150px)">' + (vivos.length || prox.length) + '</span></div><div class="cap">' +
      (vivos.length ? (vivos.length === 1 ? "jogo em direto" : "jogos em direto") + " · " + J.length + " hoje" : (prox.length === 1 ? "jogo a começar" : "jogos a começar")) + "</div></div>";
    if (!vivos.length && !prox.length) h += empty("Neste momento não há jogos a decorrer nem a começar nos próximos 30 minutos. Vê os jogos de hoje e de amanhã na aba Jogos.");
    h += grupo("● A decorrer agora", vivos, "var(--bad)") + grupo("A começar em menos de 30 minutos", prox);
    h += '<div class="muted" style="margin:6px 0 14px">Só jogos a decorrer ou a começar em menos de 30 minutos. Passam a ao vivo sozinhos quando começam e atualizam de 8 em 8 segundos. Toca num jogo para ver a ficha. Fonte: ESPN (não oficial).</div>';
    return nt + h;
  };

  var drawOrig = window.draw;
  if (drawOrig) window.draw = function () { var r = drawOrig.apply(this, arguments);
    try { var e = document.querySelector("#dstrip .on"); if (e) e.parentNode.scrollLeft = e.offsetLeft - e.parentNode.clientWidth / 2 + e.offsetWidth / 2; } catch (x) { } return r; };
  var rnOrig = window.rerenderNotif;
  window.rerenderNotif = function () {
    if (rnOrig) rnOrig();
    document.querySelectorAll("button.star[data-star]").forEach(function (b) { var d = b.dataset; if (b.closest("#aovivo")) return; b.outerHTML = starBtn(d.star, d.slug, d.casa, d.fora, b.classList.contains("big")); });
  };
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("button")) return;
    var c = e.target.closest && e.target.closest("[data-fj]");
    if (!c || e.target.closest("[data-ev]")) return;
    openJogo(c.dataset.casa, c.dataset.fora, c.dataset.liga, c.dataset.ini);
  });
})();

/* ==== fantasy/fantasy.js - Fantasy ==== */
/* ============================================================
   Radar do Golo - FANTASY (login, equipa, ligas privadas, classificações)
   Ficheiro carregado DEPOIS do script principal do index.html e
   substitui as funções antigas do Fantasy (renderFantasyHub, openAuthModal, ...).
   Fala com o Supabase só através de funções seguras (RPC) criadas em supabase_fantasy.sql.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- constantes ---------- */
  var MINS = { GR: 1, DEF: 3, MED: 2, AVA: 1 };
  var MAXS = { GR: 1, DEF: 5, MED: 5, AVA: 3 };
  var POS_NOME = { GR: "Guarda-redes", DEF: "Defesas", MED: "Médios", AVA: "Avançados" };
  var POS_ORDEM = ["GR", "DEF", "MED", "AVA"];
  var MAX_CLUBE = 3, N_TOTAL = 11, ORC_DEFAULT = 100;

  var FG = {
    cat: null, byId: {}, orc: ORC_DEFAULT, rondasCat: [],
    ronda: null,                // {id, bloqueio, fim} editável
    rondaRef: null,             // última ronda já fechada (para ver equipas)
    draft: null, guardada: null, sujo: false,
    aba: "inicio", erroCat: null,
    f: { pos: "", clube: "", liga: "", q: "", ord: "pr", n: 30 },
    ligas: null, ligaAberta: null, classLiga: {}, geral: null, hist: null, perfil: null,
    tick: null, msg: ""
  };
  window.__FG = FG;

  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function agora() { return Date.now(); }
  function fmtData(iso) {
    try {
      return new Date(iso).toLocaleString("pt-PT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" });
    } catch (e) { return iso; }
  }
  function sb() { return (typeof supabaseClient !== "undefined") ? supabaseClient : null; }
  function user() { return (typeof currentUser !== "undefined") ? currentUser : null; }
  function setUser(u) { try { currentUser = u; } catch (e) { } }

  /* ---------- estilos ---------- */
  var css = [
    ".fg{padding-top:12px}.fg h3{margin:0 0 8px;font-size:16px}",
    ".fg .row{display:flex;align-items:center;gap:8px}.fg .sp{flex:1}.fg .tiny{font-size:11px;color:var(--muted)}",
    ".fg-bar{height:8px;background:var(--line);border-radius:6px;overflow:hidden;margin:6px 0}.fg-bar>i{display:block;height:100%;background:var(--good)}",
    ".fg-bar.over>i{background:var(--bad)}",
    ".fg-slot{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;margin:6px 0;background:var(--card)}",
    ".fg-slot.vazio{border-style:dashed;color:var(--muted)}",
    ".fg-slot b{font-size:14px}.fg-pr{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}",
    ".fg-cap{border:1px solid var(--accent);color:var(--accent);background:transparent;border-radius:50%;width:26px;height:26px;font-weight:800;cursor:pointer;font-size:12px;padding:0}",
    ".fg-cap.on{background:var(--accent);color:#fff}",
    ".fg-x{border:0;background:transparent;color:var(--bad);font-size:18px;cursor:pointer;padding:0 4px}",
    ".fg-pl{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}",
    ".fg-pl:last-child{border-bottom:0}",
    ".fg-fc{position:absolute;top:4px;left:50%;margin-left:-12px;width:24px;height:24px;border-radius:50%;object-fit:cover;background:#ddd;border:1.5px solid #fff}",
    ".fg-ph{width:34px;height:34px;border-radius:50%;background:var(--line);object-fit:cover;flex:0 0 34px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--muted)}",
    ".fg-pos{font-size:10px;font-weight:800;padding:1px 6px;border-radius:6px;background:var(--line);color:var(--ink)}",
    ".fg-add{border:1px solid var(--accent);background:transparent;color:var(--accent);border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer}",
    ".fg-add:disabled{opacity:.35;cursor:not-allowed}",
    ".fg select,.fg input[type=text],.fg input[type=search]{font:inherit;font-size:14px;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink);min-width:0}",
    ".fg-filtros{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}.fg-filtros input{grid-column:1/-1}",
    ".fg-tbl{width:100%;border-collapse:collapse;font-size:14px}.fg-tbl td,.fg-tbl th{padding:8px 4px;border-bottom:1px solid var(--line);text-align:left}",
    ".fg-tbl td.n,.fg-tbl th.n{text-align:right;font-variant-numeric:tabular-nums}.fg-tbl tr.eu{background:rgba(109,74,255,.08);font-weight:700}",
    ".fg-aviso{padding:10px 12px;border-radius:10px;background:rgba(217,163,0,.12);border:1px solid var(--draw);font-size:13px;margin-bottom:10px}",
    ".fg-ok{padding:10px 12px;border-radius:10px;background:rgba(31,138,76,.1);border:1px solid var(--good);font-size:13px;margin-bottom:10px}",
    ".fg-err{padding:10px 12px;border-radius:10px;background:rgba(201,55,44,.1);border:1px solid var(--bad);font-size:13px;margin-bottom:10px}",
    ".fg-code{font-family:monospace;font-size:20px;font-weight:800;letter-spacing:.2em}",
    ".fg-link{background:none;border:0;color:var(--accent);font:inherit;font-weight:700;cursor:pointer;padding:0;text-decoration:underline}",
    ".fg-inp{width:100%;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);box-sizing:border-box}",
    ".fg-pitch{background:linear-gradient(#2f8f4e,#277a42);border-radius:14px;padding:14px 6px;margin-bottom:10px;border:2px solid rgba(255,255,255,.35);background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 40px,transparent 40px 80px),linear-gradient(#2f8f4e,#277a42)}",
    ".fg-line{display:flex;justify-content:space-evenly;align-items:flex-start;margin:4px 0 16px}.fg-line:last-child{margin-bottom:2px}",
    ".fg-sl{background:none;border:0;color:#fff;display:flex;flex-direction:column;align-items:center;width:78px;flex:none;cursor:pointer;padding:0;font:inherit}",
    ".fg-shirt{position:relative;display:block;width:66px;height:60px;line-height:0;filter:drop-shadow(0 3px 4px rgba(0,0,0,.4))}.fg-shirt svg{width:100%;height:100%}",
    ".fg-crest{position:absolute;left:50%;top:15px;width:19px;height:19px;margin-left:-9px;object-fit:contain;line-height:0}.fg-crest img{width:100%;height:100%;object-fit:contain}",
    ".fg-sl.cap .fg-shirt{filter:drop-shadow(0 0 5px #ffd60a) drop-shadow(0 3px 4px rgba(0,0,0,.4))}",
    ".fg-sl.vazio .fg-shirt svg path.cor{fill:rgba(255,255,255,.14)!important;stroke:#fff;stroke-dasharray:4 3}",
    ".fg-plus{font-size:26px;color:#fff;line-height:1;font-weight:400}",
    ".fg-c{position:absolute;right:-3px;top:-3px;background:#ffd60a;color:#000;border-radius:50%;width:20px;height:20px;font-size:11px;font-weight:800;line-height:20px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.4)}",
    ".fg-nm{font-size:12px;font-weight:800;color:#111;background:#fff;border-radius:6px 6px 0 0;width:74px;box-sizing:border-box;padding:3px 4px 1px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:-3px;position:relative}.fg-sl.vazio .fg-nm{background:rgba(255,255,255,.85);border-radius:6px;color:#2a2a2a;margin-top:2px}",
    ".fg-pc{font-size:10px;font-weight:700;background:#e8e6df;color:#333;border-radius:0 0 6px 6px;width:74px;box-sizing:border-box;text-align:center;padding:1px 4px 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    "#loginBtn{position:absolute;right:0;padding:4px 10px;font-size:11px;font-weight:700}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* ---------- mensagens de erro em português ---------- */
  function erroPT(e) {
    var m = String((e && (e.message || e.error_description || e.msg)) || e || "");
    var l = m.toLowerCase();
    if (l.indexOf("invalid login") >= 0) return "Email ou palavra-passe errados.";
    if (l.indexOf("already registered") >= 0 || l.indexOf("already been registered") >= 0) return "Já existe uma conta com este email. Tenta entrar.";
    if (l.indexOf("not confirmed") >= 0) return "Ainda não confirmaste o email. Abre o email que te enviámos (vê também o spam) e clica na ligação.";
    if (l.indexOf("rate limit") >= 0 || l.indexOf("too many") >= 0 || l.indexOf("security purposes") >= 0) return "Demasiadas tentativas/emails seguidos. Espera alguns minutos e tenta outra vez.";
    if (l.indexOf("password should") >= 0 || l.indexOf("weak") >= 0) return "A palavra-passe é fraca. Usa pelo menos 8 caracteres com letras e números.";
    if (l.indexOf("valid email") >= 0 || l.indexOf("invalid email") >= 0) return "Esse email não parece válido.";
    if (l.indexOf("failed to fetch") >= 0 || l.indexOf("networkerror") >= 0 || l.indexOf("load failed") >= 0) return "Sem ligação ao servidor. Verifica a internet e tenta outra vez.";
    if (l.indexOf("jwt") >= 0 || l.indexOf("not authenticated") >= 0) return "A sessão expirou. Entra outra vez.";
    if (l.indexOf("does not exist") >= 0 || l.indexOf("could not find the function") >= 0 || l.indexOf("schema cache") >= 0) return "A base de dados do Fantasy ainda não está instalada (falta correr o ficheiro supabase_fantasy.sql no Supabase).";
    return m || "Ocorreu um erro. Tenta outra vez.";
  }
  async function rpc(nome, args) {
    var c = await initSupabase();
    if (!c) throw new Error("Sem ligação ao servidor.");
    var r = await c.rpc(nome, args || {});
    if (r.error) throw new Error(r.error.message || "Erro");
    return r.data;
  }

  /* ---------- Supabase (substitui o antigo) ---------- */
  var _initP = null;
  window.initSupabase = function () {
    if (sb()) return Promise.resolve(sb());
    if (_initP) return _initP;
    _initP = (async function () {
      if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) { console.warn("[Fantasy] Falta SUPABASE_URL/ANON_KEY em config.js"); return null; }
      try {
        var mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm").catch(function(){return import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")});
        var c = mod.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
        supabaseClient = c;
        var s = await c.auth.getSession();
        if (s && s.data && s.data.session) setUser(s.data.session.user);
        c.auth.onAuthStateChange(function (ev, session) {
          setUser(session ? session.user : null);
          if (ev === "PASSWORD_RECOVERY") { setTimeout(function () { abrirNovaSenha(); }, 50); }
          if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "USER_UPDATED") {
            FG.perfil = null; FG.ligas = null; FG.geral = null; FG.hist = null; FG.guardada = null; FG.classLiga = {};
            try { updateUserAvatar(); } catch (e) { }
            if (ev === "SIGNED_OUT") { FG.draft = lerRascunho(); }
            if (fantasyVisivel()) { setTimeout(function () { renderFantasyHub(); }, 0); }
          }
        });
        return c;
      } catch (e) { console.error("[Fantasy] Erro a ligar ao Supabase:", e); _initP = null; return null; }
    })();
    return _initP;
  };
  function fantasyVisivel() { var s = $("fantasy"); return !!(s && s.classList.contains("on")); }

  /* ---------- cabeçalho (avatar / botão Entrar) ---------- */
  window.updateUserAvatar = function () {
    var u = user();
    var av = $("userAvatar"), lo = $("logoutBtn"), tb = $("teamBtn"), lb = $("loginBtn");
    var md = $("mastDate"); if (md) md.style.visibility = (u && window.innerWidth < 520) ? "hidden" : "";
    if (u) {
      var nome = (FG.perfil && FG.perfil.alcunha) || (u.user_metadata && (u.user_metadata.alcunha || u.user_metadata.nickname)) || (u.email || "?").split("@")[0];
      var c = $("userAvatarCircle"), n = $("userName");
      if (c) c.textContent = String(nome).charAt(0).toUpperCase();
      if (n) n.textContent = nome;
      if (av) av.style.display = "flex";
      if (lo) { lo.style.display = "inline-flex"; lo.onclick = function () { window.logout(); }; }
      if (tb) tb.style.display = "none";
      if (lb) lb.style.display = "none";
    } else {
      if (av) av.style.display = "none";
      if (tb) tb.style.display = "inline-flex";
      if (lb) { lb.style.display = "inline-flex"; lb.onclick = function () { openAuthModal("login"); }; }
    }
  };

  window.logout = async function () {
    var c = await initSupabase();
    try { if (c) await c.auth.signOut(); } catch (e) { }
    setUser(null); FG.perfil = null;
    try { updateUserAvatar(); } catch (e) { }
    if (fantasyVisivel()) renderFantasyHub();
  };

  window.deleteAccount = async function () {
    if (!confirm("Apagar a tua conta? Isto remove o teu perfil, equipas e ligas. Não pode ser desfeito.")) return;
    if (!confirm("Tens a certeza? Todos os teus dados serão apagados para sempre.")) return;
    var c = await initSupabase(); if (!c || !user()) return;
    try {
      var s = await c.auth.getSession();
      var tk = s && s.data && s.data.session ? s.data.session.access_token : "";
      if (!tk) throw new Error("Sessão expirada. Entra outra vez e tenta de novo.");
      var r = await fetch(window.SUPABASE_URL + "/functions/v1/delete-user", {
        method: "POST", headers: { "Content-Type": "application/json", apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + tk }, body: "{}"
      });
      if (!r.ok) throw new Error("Não foi possível apagar a conta. Tenta mais tarde.");
      try { await c.auth.signOut(); } catch (e) { }
      setUser(null); FG.perfil = null;
      alert("Conta apagada.");
      try { updateUserAvatar(); } catch (e) { }
      renderFantasyHub();
    } catch (e) { alert(erroPT(e)); }
  };

  /* ---------- janela de login / criar conta ---------- */
  var authModo = "login";
  window.openAuthModal = function (modo) {
    authModo = modo || "login";
    var d = $("dlg"); if (!d) return;
    var login = authModo === "login", reset = authModo === "reset";
    var titulo = reset ? "Recuperar palavra-passe" : login ? "Entrar na conta" : "Criar conta";
    var sub = reset ? "Enviamos-te um email com uma ligação para escolheres uma nova." : login ? "Acede à tua equipa Fantasy e às tuas ligas." : "Cria a tua conta grátis para jogar Fantasy e ligas com amigos.";
    var google = window.GOOGLE_LOGIN === true
      ? '<button type="button" class="btn sec" style="width:100%;margin-bottom:12px" onclick="loginWithGoogle()">Continuar com Google</button><div class="muted" style="text-align:center;margin-bottom:10px">ou com email</div>' : "";
    var sg = authModo === "signup";
    function campo(id, lbl, tipo, ac, extra) { return '<label class="au-f"><span>' + lbl + '</span><input class="fg-inp" id="' + id + '" type="' + tipo + '" autocomplete="' + ac + '" ' + (extra || "") + '></label>'; }
    function pw(id, lbl, ac) { return '<label class="au-f"><span>' + lbl + '</span><div class="au-pw"><input class="fg-inp" id="' + id + '" type="password" autocomplete="' + ac + '"><button type="button" class="au-eye" data-eye="' + id + '" aria-label="Mostrar palavra-passe">👁</button></div></label>'; }
    var ic = reset ? "🔑" : login ? "👋" : "⚽";
    d.innerHTML = '<form id="fgAuth" novalidate>' +
      '<button type="button" class="au-x" aria-label="Fechar" onclick="document.getElementById(\'dlg\').close()">✕</button>' +
      '<div class="au-head"><div class="au-ic">' + ic + '</div><h2>' + titulo + '</h2><p>' + sub + '</p></div>' + (reset ? "" : google) +
      (sg ? campo("auNick", "Alcunha", "text", "nickname", 'maxlength="20" placeholder="3 a 20 caracteres"') : "") +
      campo("auEmail", "Email", "email", "email", 'placeholder="tu@email.com"') +
      (reset ? "" : sg ? '<div class="au-2">' + pw("auPass", "Palavra-passe", "new-password") + pw("auPass2", "Repetir", "new-password") + '</div><div class="au-dica">Mínimo 8 caracteres.</div>' : pw("auPass", "Palavra-passe", "current-password")) +
      '<button class="btn au-go" type="submit" id="auGo">' + (reset ? "Enviar email" : login ? "Entrar" : "Criar conta grátis") + '</button>' +
      '<div id="authMsg" class="msg au-msg"></div>' +
      '<div class="au-foot">' +
      (login ? '<button type="button" class="fg-link" data-m="reset">Esqueci-me da palavra-passe</button><span>Ainda não tens conta? <button type="button" class="fg-link" data-m="signup">Criar conta</button></span>'
        : '<span>Já tens conta? <button type="button" class="fg-link" data-m="login">Entrar</button></span>') + '</div></form>' +
      '<style>dialog#dlg:has(#fgAuth){height:fit-content!important;max-height:92dvh!important}#fgAuth{position:relative;padding:26px 22px 20px;width:min(360px,calc(100vw - 32px));box-sizing:border-box}#fgAuth .au-x{position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;border:0;background:var(--bg);color:var(--ink);cursor:pointer}' +
      '#fgAuth .au-head{text-align:center;margin-bottom:14px}#fgAuth .au-ic{width:48px;height:48px;margin:0 auto 8px;border-radius:50%;background:var(--ink);display:flex;align-items:center;justify-content:center;font-size:22px}#fgAuth h2{margin:0;font-size:21px;border:0;padding:0}#fgAuth .au-head p{margin:4px 0 0;font-size:13px;color:var(--muted)}' +
      '#fgAuth .au-f{display:block;margin-bottom:10px}#fgAuth .au-f span{display:block;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}#fgAuth .fg-inp{width:100%;box-sizing:border-box;margin:0;padding:11px 12px;font-size:16px}' +
      '#fgAuth .au-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#fgAuth .au-pw{position:relative}#fgAuth .au-pw .fg-inp{padding-right:38px}#fgAuth .au-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;font-size:15px;cursor:pointer;opacity:.6;padding:6px}' +
      '#fgAuth .au-dica{font-size:11.5px;color:var(--muted);margin:-4px 0 8px}#fgAuth .au-go{width:100%;padding:13px;margin-top:4px}#fgAuth .au-msg{text-align:center;min-height:0;margin:8px 0 0;font-size:13px}#fgAuth .au-msg:empty{display:none}' +
      '#fgAuth .au-foot{display:flex;flex-direction:column;gap:8px;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}</style>';
    d.querySelectorAll("[data-eye]").forEach(function (b) { b.onclick = function () { var i = $(b.getAttribute("data-eye")); i.type = i.type === "password" ? "text" : "password"; }; });
    d.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { openAuthModal(b.getAttribute("data-m")); }; });
    $("fgAuth").onsubmit = enviarAuth;
    if (!d.open) d.showModal();
  };

  function amsg(t, ok) { var m = $("authMsg"); if (m) { m.textContent = t; m.className = "msg " + (ok ? "ok" : "err"); } }

  async function enviarAuth(ev) {
    ev.preventDefault();
    var email = ($("auEmail").value || "").trim(), pass = $("auPass") ? $("auPass").value : "";
    var go = $("auGo");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return amsg("Escreve um email válido.");
    var c = await initSupabase();
    if (!c) return amsg("Não foi possível ligar ao servidor. Tenta mais tarde.");
    go.disabled = true;
    try {
      if (authModo === "reset") {
        var rr = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (rr.error) throw rr.error;
        return amsg("Se esse email tiver conta, enviámos uma ligação para criares nova palavra-passe.", true);
      }
      if (authModo === "login") {
        if (!pass) return amsg("Escreve a palavra-passe.");
        amsg("A entrar…", true);
        var r = await c.auth.signInWithPassword({ email: email, password: pass });
        if (r.error) throw r.error;
        setUser(r.data.user);
        amsg("Sessão iniciada ✅", true);
        setTimeout(function () { $("dlg").close(); try { updateUserAvatar(); updateTeamBtn(); } catch (e) { } renderFantasyHub(); }, 600);
        return;
      }
      var nick = ($("auNick").value || "").trim(), p2 = $("auPass2").value;
      if (!/^[A-Za-z0-9_.\-]{3,20}$/.test(nick)) return amsg("Alcunha inválida: 3 a 20 caracteres, só letras, números, _ . -");
      if (pass.length < 8) return amsg("A palavra-passe precisa de pelo menos 8 caracteres.");
      if (pass !== p2) return amsg("As palavras-passe não coincidem.");
      amsg("A verificar alcunha…", true);
      var livre = await c.rpc("fg_alcunha_livre", { p_alcunha: nick });
      if (livre.error) throw livre.error;
      if (livre.data === false) return amsg("Essa alcunha já está a ser usada. Escolhe outra.");
      amsg("A criar conta…", true);
      var s = await c.auth.signUp({ email: email, password: pass, options: { data: { alcunha: nick, nickname: nick }, emailRedirectTo: location.origin + location.pathname } });
      if (s.error) throw s.error;
      if (s.data && s.data.user && s.data.user.identities && s.data.user.identities.length === 0) return amsg("Já existe uma conta com este email. Tenta entrar.");
      if (s.data && s.data.session) {
        setUser(s.data.session.user);
        amsg("Conta criada ✅ Já estás dentro!", true);
        setTimeout(function () { $("dlg").close(); try { updateUserAvatar(); updateTeamBtn(); } catch (e) { } renderFantasyHub(); }, 900);
      } else {
        amsg("Conta criada! Abre o email que te enviámos (vê o spam) e clica na ligação para confirmar. Depois entra.", true);
      }
    } catch (e) { amsg(erroPT(e)); }
    finally { if (go) go.disabled = false; }
  }
  window.handleAuthSubmit = enviarAuth;
  window.loginWithGoogle = async function () {
    var c = await initSupabase(); if (!c) return;
    var r = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
    if (r.error) amsg(erroPT(r.error));
  };

  function abrirNovaSenha() {
    var d = $("dlg"); if (!d) return;
    d.innerHTML = '<form id="fgNew" style="padding:22px;max-width:360px"><h2 style="margin:0 0 6px;font-size:21px">Nova palavra-passe</h2>' +
      '<p class="muted" style="margin:0 0 12px">Escolhe a tua nova palavra-passe (mín. 8 caracteres).</p>' +
      '<input class="fg-inp" id="np1" type="password" autocomplete="new-password" style="margin-bottom:10px"><input class="fg-inp" id="np2" type="password" autocomplete="new-password" placeholder="Repetir" style="margin-bottom:10px">' +
      '<button class="btn" type="submit" style="width:100%;padding:13px">Guardar</button><div id="authMsg" class="msg" style="text-align:center"></div></form>';
    $("fgNew").onsubmit = async function (e) {
      e.preventDefault();
      var a = $("np1").value, b = $("np2").value;
      if (a.length < 8) return amsg("Mínimo 8 caracteres.");
      if (a !== b) return amsg("As palavras-passe não coincidem.");
      try {
        var c = await initSupabase(); var r = await c.auth.updateUser({ password: a });
        if (r.error) throw r.error;
        amsg("Palavra-passe alterada ✅", true);
        setTimeout(function () { $("dlg").close(); }, 900);
      } catch (er) { amsg(erroPT(er)); }
    };
    if (!d.open) d.showModal();
  }

  /* ---------- catálogo ---------- */
  async function carregarCatalogo() {
    if (FG.cat) return;
    var urls = ["fantasy/jogadores_fantasy.json?t=" + Math.floor(agora() / 600000), "fantasy/jogadores_fantasy.json?v=" + agora(),
      "https://cdn.jsdelivr.net/gh/mantovunas/analista-desporto@main/fantasy/jogadores_fantasy.json"], j = null, ult = "";
    for (var ui = 0; ui < urls.length && !j; ui++) {
      try {
        var r = await fetch(urls[ui], { cache: ui === 0 ? "default" : "no-store" });
        if (!r.ok) { ult = "HTTP " + r.status; continue; }
        var tx = await r.text();
        j = JSON.parse(tx);
      } catch (e) { ult = String(e && e.message || e); j = null; }
    }
    if (!j) throw new Error("Não consegui carregar a lista de jogadores (" + ult + "). Tenta outra vez dentro de instantes.");
    if (!j.jogadores || !j.jogadores.length) throw new Error("Catálogo vazio.");
    FG.cat = j.jogadores; FG.orc = j.orcamento || ORC_DEFAULT; FG.rondasCat = j.rondas || [];
    FG.byId = {}; FG.cat.forEach(function (p) { FG.byId[p.id] = p; });
    FG.clubes = {}; FG.cat.forEach(function (p) { (FG.clubes[p.liga] = FG.clubes[p.liga] || {})[p.eq] = 1; });
  }
  async function carregarRonda() {
    var rr = null;
    try { rr = await rpc("fg_ronda_atual"); } catch (e) { rr = null; }
    if (!rr) {
      var fut = (FG.rondasCat || []).filter(function (r) { return new Date(r.bloqueio).getTime() > agora(); }).sort(function (a, b) { return a.bloqueio < b.bloqueio ? -1 : 1; });
      rr = fut[0] || null;
    }
    FG.ronda = rr;
    var pas = (FG.rondasCat || []).filter(function (r) { return new Date(r.bloqueio).getTime() <= agora(); }).sort(function (a, b) { return a.id < b.id ? 1 : -1; });
    FG.rondaRef = pas[0] ? pas[0].id : null;
  }

  /* ---------- rascunho / validação (formação com 11 posições) ---------- */
  var FORMACOES = ["4-3-3", "4-4-2", "3-5-2", "4-5-1", "3-4-3", "5-3-2", "5-4-1", "5-2-3"];
  function slotsPos(f) {
    var p = f.split("-").map(Number), a = ["GR"], i;
    for (i = 0; i < p[0]; i++) a.push("DEF");
    for (i = 0; i < p[1]; i++) a.push("MED");
    for (i = 0; i < p[2]; i++) a.push("AVA");
    return a;
  }
  function novoDraft(f) { return { f: f || "4-3-3", slots: [null, null, null, null, null, null, null, null, null, null, null], cap: null }; }
  function draftDeIds(ids, cap) {
    var cnt = { DEF: 0, MED: 0, AVA: 0 };
    ids.forEach(function (id) { var p = FG.byId[id]; if (p && cnt[p.pos] !== undefined) cnt[p.pos]++; });
    var f = cnt.DEF + "-" + cnt.MED + "-" + cnt.AVA; if (FORMACOES.indexOf(f) < 0) f = "4-3-3";
    var d = novoDraft(f), pos = slotsPos(f);
    ids.forEach(function (id) {
      var p = FG.byId[id]; if (!p) return;
      for (var i = 0; i < 11; i++) if (pos[i] === p.pos && d.slots[i] == null) { d.slots[i] = id; break; }
    });
    d.cap = ids.indexOf(cap) >= 0 ? cap : null;
    return d;
  }
  function idsDraft() { return FG.draft.slots.filter(function (x) { return x != null; }); }
  function chaveRasc() { return "fg_rascunho2_" + (FG.ronda ? FG.ronda.id : "x"); }
  function lerRascunho() {
    try {
      var o = JSON.parse(lsGet(chaveRasc()) || "null");
      if (o && FORMACOES.indexOf(o.f) >= 0 && Array.isArray(o.slots) && o.slots.length === 11) {
        var pos = slotsPos(o.f), ok = true;
        o.slots = o.slots.map(function (id, i) { var p = id != null ? FG.byId[id] : null; return p && p.pos === pos[i] ? id : null; });
        if (o.cap != null && o.slots.indexOf(o.cap) < 0) o.cap = null;
        return o;
      }
    } catch (e) { }
    return novoDraft();
  }
  function guardarRascunho() { lsSet(chaveRasc(), JSON.stringify(FG.draft)); FG.sujo = true; }
  function jogs() { return idsDraft().map(function (i) { return FG.byId[i]; }).filter(Boolean); }
  function resumo(ignorar) {   // ignorar = índice de slot a não contar (para trocas)
    var pos = { GR: 0, DEF: 0, MED: 0, AVA: 0 }, cl = {}, custo = 0, L = [];
    FG.draft.slots.forEach(function (id, i) {
      if (id == null || i === ignorar) return;
      var p = FG.byId[id]; if (!p) return;
      L.push(p); pos[p.pos]++; cl[p.eq] = (cl[p.eq] || 0) + 1; custo += p.pr;
    });
    return { L: L, pos: pos, cl: cl, custo: Math.round(custo * 10) / 10 };
  }
  function motivoSlot(i, p) {   // "" = pode escolher
    if (slotsPos(FG.draft.f)[i] !== p.pos) return "Posição errada";
    var r = resumo(i);
    if (idsDraft().indexOf(p.id) >= 0 && FG.draft.slots[i] !== p.id) return "Já está na equipa";
    if ((r.cl[p.eq] || 0) >= MAX_CLUBE) return "Máx. " + MAX_CLUBE + " do mesmo clube";
    if (r.custo + p.pr > FG.orc + 1e-9) return "Sem orçamento";
    return "";
  }
  function problemas() {
    var r = resumo(), out = [];
    if (r.L.length !== N_TOTAL) out.push("Faltam " + (N_TOTAL - r.L.length) + " jogadores.");
    if (!FG.draft.cap || idsDraft().indexOf(FG.draft.cap) < 0) out.push("Toca num jogador e escolhe o capitão (C).");
    if (r.custo > FG.orc) out.push("Orçamento ultrapassado.");
    return out;
  }
  function fechada() { return !FG.ronda || new Date(FG.ronda.bloqueio).getTime() <= agora(); }

  /* ---------- ações da equipa ---------- */
  function escolherSlot(i, id) {
    var p = FG.byId[id]; if (!p || motivoSlot(i, p)) return;
    var antigo = FG.draft.slots[i]; if (antigo != null && FG.draft.cap === antigo) FG.draft.cap = null;
    FG.draft.slots[i] = id; guardarRascunho(); FG.msg = ""; fecharDlg(); pintarEquipa();
  }
  function tirarSlot(i) {
    var id = FG.draft.slots[i]; if (FG.draft.cap === id) FG.draft.cap = null;
    FG.draft.slots[i] = null; guardarRascunho(); FG.msg = ""; fecharDlg(); pintarEquipa();
  }
  function capSlot(i) { FG.draft.cap = FG.draft.slots[i]; guardarRascunho(); fecharDlg(); pintarEquipa(); }
  function mudarFormacao(f) {
    var vel = FG.draft, pos0 = slotsPos(vel.f), pos1 = slotsPos(f), d = novoDraft(f), usados = {};
    var porPos = { GR: [], DEF: [], MED: [], AVA: [] };
    vel.slots.forEach(function (id, i) { if (id != null) porPos[pos0[i]].push(id); });
    for (var i = 0; i < 11; i++) { var q = porPos[pos1[i]]; if (q && q.length) d.slots[i] = q.shift(); }
    d.cap = d.slots.indexOf(vel.cap) >= 0 ? vel.cap : null;
    FG.draft = d; guardarRascunho(); FG.msg = ""; pintarEquipa();
  }
  function limparEq() { if (!idsDraft().length || confirm("Limpar a equipa?")) { FG.draft = novoDraft(FG.draft.f); guardarRascunho(); FG.msg = ""; pintarEquipa(); } }
  function fecharDlg() { var d = $("dlg"); if (d && d.open) d.close(); }

  async function guardarEq() {
    if (!user()) { openAuthModal("login"); return; }
    var pr = problemas(); if (pr.length) { FG.msg = '<div class="fg-aviso">' + E(pr[0]) + "</div>"; pintarEquipa(); return; }
    try {
      await rpc("fg_guardar_equipa", { p_ronda: FG.ronda.id, p_jogadores: idsDraft(), p_capitao: FG.draft.cap });
      FG.guardada = { jogadores: idsDraft(), capitao: FG.draft.cap }; FG.sujo = false; FG.hist = null;
      FG.msg = '<div class="fg-ok">Equipa guardada para a ronda ' + E(FG.ronda.id) + " ✅ Podes mudá-la até ao 1.º jogo.</div>";
    } catch (e) { FG.msg = '<div class="fg-err">' + E(erroPT(e)) + "</div>"; }
    pintarEquipa();
  }

  /* ---------- UI: estrutura do hub ---------- */
  var ABAS = [["inicio", "Início"], ["equipa", "A minha equipa"], ["ligas", "Ligas"], ["class", "Classificação"], ["regras", "Regras"]];
  function subnav() {
    return '<nav class="fantasy-subnav" role="tablist" aria-label="Fantasy">' + ABAS.map(function (a) {
      return '<button role="tab" data-fg="' + a[0] + '" aria-selected="' + (FG.aba === a[0]) + '">' + a[1] + "</button>";
    }).join("") + "</nav>";
  }
  function ligarSubnav(el) {
    el.querySelectorAll("[data-fg]").forEach(function (b) { b.onclick = function () { FG.aba = b.getAttribute("data-fg"); renderFantasyHub(); window.scrollTo(0, 0); }; });
  }
  function bannerLogin() {
    if (user()) return "";
    return '<div class="card" style="padding:18px 16px;text-align:center"><b style="font-size:18px">Joga Fantasy grátis</b>' +
      '<div class="muted" style="margin:6px auto 16px;max-width:360px;line-height:1.45">Cria conta para guardar a equipa e jogar com amigos. Podes montar a equipa já, sem conta.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:360px;margin:0 auto"><button class="btn sec" id="fgBLogin" style="width:100%">Entrar</button><button class="btn" id="fgBSign" style="width:100%">Criar conta</button></div></div>';
  }

  window.renderFantasyHub = async function () {
    var el = $("fantasy"); if (!el) return;
    if (FG.tick) { clearInterval(FG.tick); FG.tick = null; }
    if (!FG.cat && !FG.erroCat) el.innerHTML = '<div class="fg"><div class="muted" style="text-align:center;padding:40px">A carregar Fantasy…</div></div>';
    try { await initSupabase(); } catch (e) { }
    try { await carregarCatalogo(); FG.erroCat = null; } catch (e) { FG.erroCat = e.message; }
    if (FG.erroCat) {
      el.innerHTML = '<div class="fg"><div class="card"><b>Fantasy indisponível por agora</b><div class="muted" style="margin-top:6px">' + E(FG.erroCat) + '</div><button class="btn sec" style="margin-top:10px" id="fgRetry">Tentar outra vez</button></div></div>';
      var rb = $("fgRetry"); if (rb) rb.onclick = function () { FG.erroCat = null; renderFantasyHub(); };
      return;
    }
    var primeira = !FG.ronda;
    await carregarRonda();
    if (user() && !FG.perfil) { try { FG.perfil = await rpc("fg_meu_perfil"); try { updateUserAvatar(); } catch (e) { } } catch (e) { } }
    if (FG.ronda && (primeira || FG.draftRonda !== FG.ronda.id)) {
      FG.draftRonda = FG.ronda.id; FG.draft = lerRascunho(); FG.guardada = null; FG.sujo = false;
    }
    if (user() && FG.ronda && !FG.guardada) {
      try {
        var g = await rpc("fg_minha_equipa", { p_ronda: FG.ronda.id });
        if (g) { FG.guardada = g; if (!FG.sujo) FG.draft = draftDeIds((g.jogadores || []).slice(), g.capitao); }
      } catch (e) { }
    }
    var corpo = "";
    if (FG.aba === "inicio") corpo = await abaInicio();
    else if (FG.aba === "equipa") corpo = abaEquipa();
    else if (FG.aba === "ligas") corpo = await abaLigas();
    else if (FG.aba === "class") corpo = await abaClass();
    else corpo = abaRegras();
    el.innerHTML = '<div class="fg">' + subnav() + '<div style="padding-top:12px">' + corpo + "</div></div>";
    ligarSubnav(el);
    var a = $("fgBLogin"); if (a) a.onclick = function () { openAuthModal("login"); };
    var b = $("fgBSign"); if (b) b.onclick = function () { openAuthModal("signup"); };
    if (FG.aba === "equipa") ligarEquipa();
    if (FG.aba === "ligas") ligarLigas();
    if (FG.aba === "inicio") ligarInicio();
    if (FG.aba === "class") ligarClass();
    iniciarTick();
  };
  window.renderFantasyTab = function () { return renderFantasyHub(); };

  function iniciarTick() {
    var c = $("fgCount"); if (!c || !FG.ronda) return;
    function t() {
      var ms = new Date(FG.ronda.bloqueio).getTime() - agora();
      if (ms <= 0) { c.textContent = "A ronda fechou"; clearInterval(FG.tick); FG.tick = null; return; }
      var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
      c.textContent = (d ? d + "d " : "") + h + "h " + m + "m " + (d ? "" : s + "s");
    }
    t(); FG.tick = setInterval(t, 1000);
  }

  /* ---------- aba Início ---------- */
  async function abaInicio() {
    var h = bannerLogin();
    if (!FG.ronda) {
      h += '<div class="card"><b>Sem ronda aberta</b><div class="muted">Não há jogos agendados nas ligas do Fantasy. Volta quando houver jornada.</div></div>';
    } else {
      var f = fechada();
      h += '<div class="card"><div class="muted">Ronda ' + E(FG.ronda.id) + "</div>" +
        (f ? '<div style="font-size:20px;font-weight:800">A ronda já fechou</div><div class="muted">A próxima abre quando houver novo calendário.</div>'
          : '<div class="muted">Fecha em</div><div id="fgCount" style="font-size:28px;font-weight:800;font-variant-numeric:tabular-nums"></div><div class="tiny">1.º jogo: ' + E(fmtData(FG.ronda.bloqueio)) + "</div>") +
        '<div style="margin-top:10px">' + (FG.guardada ? '<span class="fg-ok" style="display:inline-block;padding:4px 10px;margin:0">Equipa guardada ✅</span>' : '<span class="fg-aviso" style="display:inline-block;padding:4px 10px;margin:0">Ainda não guardaste a equipa</span>') + "</div>" +
        '<button class="btn" id="fgIrEq" style="margin-top:12px;width:100%">' + (f ? "Ver a minha equipa" : "Montar / editar equipa") + "</button></div>";
    }
    if (user()) {
      var al = (FG.perfil && FG.perfil.alcunha) || "—";
      h += '<div class="card"><h3>A minha conta</h3><div class="row"><div class="sp"><div class="muted">Email</div><div>' + E(user().email) + '</div></div></div>' +
        '<div class="row" style="margin-top:8px"><div class="sp"><div class="muted">Alcunha</div><b>' + E(al) + '</b></div><button class="btn sec" id="fgAlc">Mudar</button></div>' +
        '<div class="row" style="margin-top:12px;gap:8px"><button class="btn sec" id="fgSair">Sair</button><button class="btn sec" id="fgApagar" style="color:var(--bad);border-color:var(--bad)">Apagar conta</button></div></div>';
      try { if (!FG.hist) FG.hist = await rpc("fg_historico"); } catch (e) { FG.hist = []; }
      if (FG.hist && FG.hist.length) {
        h += '<div class="card"><h3>As minhas rondas</h3><table class="fg-tbl"><tr><th>Ronda</th><th class="n">Custo</th><th class="n">Pontos</th></tr>' +
          FG.hist.map(function (r) { return "<tr><td>" + E(r.ronda) + '</td><td class="n">' + r.custo + ' M</td><td class="n">' + (r.calculada ? r.pontos : "—") + "</td></tr>"; }).join("") + "</table></div>";
      }
    }
    return h;
  }
  function ligarInicio() {
    var a = $("fgIrEq"); if (a) a.onclick = function () { FG.aba = "equipa"; renderFantasyHub(); };
    var s = $("fgSair"); if (s) s.onclick = function () { logout(); };
    var d = $("fgApagar"); if (d) d.onclick = function () { deleteAccount(); };
    var m = $("fgAlc"); if (m) m.onclick = async function () {
      var n = prompt("Nova alcunha (3-20: letras, números, _ . -):", (FG.perfil && FG.perfil.alcunha) || "");
      if (!n) return;
      try { var r = await rpc("fg_mudar_alcunha", { p_alcunha: n }); FG.perfil = { alcunha: r.alcunha }; try { updateUserAvatar(); } catch (e) { } renderFantasyHub(); }
      catch (e) { alert(erroPT(e)); }
    };
  }

  /* ---------- aba Equipa (campo) ---------- */
  function foto(p) {
    if (window.fotoImg) return fotoImg({ nome: p.n, eq: p.eq, espn: p.id }, "fg-ph");
    return '<span class="fg-ph">' + E((p.n || "?").charAt(0)) + "</span>";
  }
  function abaEquipa() {
    if (!FG.ronda) return '<div class="card"><b>Sem ronda aberta</b><div class="muted">Ainda não há jornada para montar equipa.</div></div>';
    return bannerLogin() + '<div id="fgEq"></div>';
  }
  function ligarEquipa() { pintarEquipa(); }
  function camisola(c) {
    var ink = "#fff"; try { ink = inkOn(c); } catch (e) { }
    return '<svg viewBox="0 0 66 60" aria-hidden="true"><path class="cor" d="M22 3L3 14l7 15 8-4v32h30V25l8 4 7-15L44 3c-2 5-6 7-11 7s-9-2-11-7z" fill="' + c + '" stroke="rgba(0,0,0,.45)" stroke-width="1.6" stroke-linejoin="round"/><path d="M22 3c2 5 6 7 11 7s9-2 11-7" fill="none" stroke="' + ink + '" stroke-width="2.4" opacity=".9"/><path d="M3 14l7 15M63 14l-7 15" stroke="' + ink + '" stroke-width="3" opacity=".35"/></svg>';
  }
  var CAMISOLA = '<svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true"><path d="M20 6l-14 8 6 14 6-3v31h24V25l6 3 6-14-14-8c-2 5-6 7-12 7S22 11 20 6z" fill="currentColor" stroke="rgba(0,0,0,.35)" stroke-width="2" stroke-linejoin="round"/></svg>';
  function ultimoNome(n) { var t = String(n || "").trim().split(/\s+/); return t.length > 1 ? t[t.length - 1] : t[0]; }

  function pintarEquipa() {
    var box = $("fgEq"); if (!box) return;
    var r = resumo(), f = fechada(), pc = Math.min(100, r.custo / FG.orc * 100), pr = problemas(), pos = slotsPos(FG.draft.f);
    var h = FG.msg || "";
    if (f) h += '<div class="fg-aviso">A ronda ' + E(FG.ronda.id) + " já fechou. Só podes ver a equipa.</div>";
    h += '<div class="card"><div class="row"><b>Ronda ' + E(FG.ronda.id) + '</b><span class="sp"></span><span class="tiny">' + (f ? "Fechada" : 'fecha em <span id="fgCount"></span>') + "</span></div>" +
      '<div class="row" style="margin-top:6px"><span class="muted">Orçamento</span><span class="sp"></span><span class="fg-pr">' + r.custo.toFixed(1) + " / " + FG.orc + ' M</span></div><div class="fg-bar ' + (r.custo > FG.orc ? "over" : "") + '"><i style="width:' + pc + '%"></i></div>' +
      '<div class="row tiny"><span>' + r.L.length + "/" + N_TOTAL + ' jogadores · restam ' + Math.max(0, FG.orc - r.custo).toFixed(1) + ' M</span><span class="sp"></span>' +
      (f ? "<span>" + E(FG.draft.f) + "</span>" : '<select id="fgForm" aria-label="Formação">' + FORMACOES.map(function (x) { return '<option' + (x === FG.draft.f ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select>") + "</div></div>";
    // campo: linha de cima = avançados
    var linhas = ["AVA", "MED", "DEF", "GR"];
    h += '<div class="fg-pitch">';
    linhas.forEach(function (k) {
      h += '<div class="fg-line">';
      pos.forEach(function (pp, i) {
        if (pp !== k) return;
        var id = FG.draft.slots[i], p = id != null ? FG.byId[id] : null;
        var cor = "#6d4aff"; try { if (p && typeof teamColor === "function") cor = teamColor(p.eq) || cor; } catch (e) { }
        h += '<button class="fg-sl ' + (p ? "cheio" : "vazio") + (p && FG.draft.cap === id ? " cap" : "") + '" data-slot="' + i + '" ' + (f && !p ? "disabled" : "") + ' aria-label="' + (p ? E(p.n) : "Escolher " + k) + '">' +
          '<span class="fg-shirt">' + (p ? camisola(cor) + '<span class="fg-crest">' + (typeof clubIconImg === "function" ? clubIconImg(p.eq, 19) : "") + "</span>" : camisola("#fff") + '<b class="fg-plus" style="position:absolute;left:0;right:0;top:50%;transform:translateY(-55%);text-align:center">+</b>') + (p && FG.draft.cap === id ? '<b class="fg-c">C</b>' : "") + "</span>" +
          '<span class="fg-nm">' + (p ? E(ultimoNome(p.n)) : k) + "</span>" + (p ? '<span class="fg-pc">' + p.pr.toFixed(1) + " · " + E(p.eq.length > 11 ? p.eq.slice(0, 10) + "…" : p.eq) + "</span>" : "") + "</button>";
      });
      h += "</div>";
    });
    h += "</div>";
    if (!f) {
      h += '<div class="card"><div class="row" style="gap:8px"><button class="btn" id="fgSave" style="flex:1">' + (user() ? "Guardar equipa" : "Entrar para guardar") + '</button><button class="btn sec" id="fgClear">Limpar</button></div>' +
        (pr.length ? '<div class="tiny" style="margin-top:8px">' + E(pr[0]) + "</div>" : "") + '<div class="tiny" style="margin-top:6px">Toca num círculo vazio para escolher o jogador. Toca num jogador para trocar, remover ou fazer capitão.</div></div>';
    }
    box.innerHTML = h;
    box.querySelectorAll("[data-slot]").forEach(function (b) { b.onclick = function () { abrirEscolha(+b.getAttribute("data-slot")); }; });
    var s = $("fgSave"); if (s) s.onclick = guardarEq;
    var c = $("fgClear"); if (c) c.onclick = limparEq;
    var fo = $("fgForm"); if (fo) fo.onchange = function () { mudarFormacao(fo.value); };
    iniciarTick();
  }

  /* ---------- janela de escolha de jogador ---------- */
  var ESC = { i: 0, q: "", clube: "", ord: "pr", n: 40 };
  function abrirEscolha(i) {
    if (fechada()) return;
    ESC = { i: i, q: "", clube: "", ord: "pr", n: 40 };
    var d = $("dlg"); if (!d) return;
    var k = slotsPos(FG.draft.f)[i], atual = FG.draft.slots[i] != null ? FG.byId[FG.draft.slots[i]] : null;
    var clubes = {}; FG.cat.forEach(function (p) { if (p.pos === k) clubes[p.eq] = 1; });
    d.innerHTML = '<div class="fg" style="padding:16px;width:min(420px,92vw);box-sizing:border-box;position:relative"><button class="btn sec" style="position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;padding:0" aria-label="Fechar" onclick="document.getElementById(\'dlg\').close()">✕</button>' +
      "<h3>Escolher " + E(POS_NOME[k].toLowerCase()) + "</h3>" +
      (atual ? '<div class="fg-slot"><div class="sp"><b>' + E(atual.n) + '</b><div class="tiny">' + E(atual.eq) + '</div></div><button class="btn sec" id="esCap">' + (FG.draft.cap === atual.id ? "É capitão" : "Capitão") + '</button><button class="btn sec" id="esRem" style="color:var(--bad);border-color:var(--bad)">Remover</button></div>' : "") +
      '<div class="fg-filtros"><input type="search" id="esQ" placeholder="Procurar por nome…" autocomplete="off"><select id="esClube"><option value="">Todos os clubes</option>' +
      Object.keys(clubes).sort().map(function (c) { return "<option>" + E(c) + "</option>"; }).join("") + '</select><select id="esOrd"><option value="pr">Preço ↓</option><option value="pra">Preço ↑</option><option value="n">Nome</option></select></div>' +
      '<div id="esLista" style="max-height:52vh;overflow:auto"></div></div>';
    $("esQ").oninput = function () { ESC.q = this.value; ESC.n = 40; listaEscolha(); };
    $("esClube").onchange = function () { ESC.clube = this.value; ESC.n = 40; listaEscolha(); };
    $("esOrd").onchange = function () { ESC.ord = this.value; listaEscolha(); };
    var c = $("esCap"); if (c) c.onclick = function () { capSlot(i); };
    var rm = $("esRem"); if (rm) rm.onclick = function () { tirarSlot(i); };
    listaEscolha();
    if (!d.open) d.showModal();
  }
  function listaEscolha() {
    var k = slotsPos(FG.draft.f)[ESC.i], q = ESC.q.trim().toLowerCase();
    var norm = function (s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }, nq = norm(q);
    var L = FG.cat.filter(function (p) { return p.pos === k && (!ESC.clube || p.eq === ESC.clube) && (!nq || norm(p.n).indexOf(nq) >= 0); });
    if (ESC.ord === "pr") L.sort(function (a, b) { return b.pr - a.pr || a.n.localeCompare(b.n); });
    else if (ESC.ord === "pra") L.sort(function (a, b) { return a.pr - b.pr || a.n.localeCompare(b.n); });
    else L.sort(function (a, b) { return a.n.localeCompare(b.n); });
    var vis = L.slice(0, ESC.n), h = "";
    vis.forEach(function (p) {
      var mot = motivoSlot(ESC.i, p);
      h += '<div class="fg-pl">' + foto(p) + '<div class="sp"><b style="font-size:14px">' + E(p.n) + '</b><div class="tiny">' + E(p.eq) + (mot ? " · " + E(mot) : "") + '</div></div><span class="fg-pr">' + p.pr.toFixed(1) + '</span><button class="fg-add" data-esc="' + p.id + '" ' + (mot ? "disabled" : "") + ">Escolher</button></div>";
    });
    if (!L.length) h = '<div class="muted" style="padding:12px 0">Nenhum jogador encontrado.</div>';
    if (L.length > vis.length) h += '<button class="btn sec" id="esMais" style="width:100%;margin-top:8px">Mostrar mais (' + (L.length - vis.length) + ")</button>";
    var el = $("esLista"); el.innerHTML = h;
    el.querySelectorAll("[data-esc]").forEach(function (b) { b.onclick = function () { escolherSlot(ESC.i, +b.getAttribute("data-esc")); }; });
    var m = $("esMais"); if (m) m.onclick = function () { ESC.n += 40; listaEscolha(); };
  }

  /* ---------- aba Ligas ---------- */
  async function abaLigas() {
    if (!user()) return bannerLogin() + '<div class="card"><b>Ligas privadas</b><div class="muted">Cria uma liga com um código e desafia os teus amigos. Precisas de conta.</div></div>';
    try { if (!FG.ligas) FG.ligas = await rpc("fg_minhas_ligas"); } catch (e) { return '<div class="fg-err">' + E(erroPT(e)) + "</div>"; }
    var h = '<div class="card"><h3>Criar liga</h3><div class="row" style="gap:8px"><input type="text" id="lgNome" maxlength="30" placeholder="Nome da liga" class="sp"><button class="btn" id="lgCriar">Criar</button></div>' +
      '<h3 style="margin-top:14px">Entrar numa liga</h3><div class="row" style="gap:8px"><input type="text" id="lgCod" maxlength="6" placeholder="Código (6 letras)" class="sp" style="text-transform:uppercase"><button class="btn" id="lgEntrar">Entrar</button></div><div id="lgMsg"></div></div>';
    if (!FG.ligas.length) h += '<div class="card muted">Ainda não estás em nenhuma liga.</div>';
    FG.ligas.forEach(function (l) {
      var aberta = FG.ligaAberta === l.id;
      h += '<div class="card"><div class="row"><div class="sp"><b>' + E(l.nome) + "</b>" + (l.dono ? " 👑" : "") + '<div class="tiny">' + l.membros + ' jogador(es) · código <span class="fg-code" style="font-size:14px">' + E(l.codigo) + '</span></div></div><button class="btn sec" data-abrir="' + l.id + '">' + (aberta ? "Fechar" : "Classificação") + "</button></div>";
      if (aberta) {
        var c = FG.classLiga[l.id];
        h += c ? tabelaClass(c, true) : '<div class="muted" style="padding:8px 0">A carregar…</div>';
        h += '<div class="row" style="margin-top:10px;gap:8px"><button class="btn sec" data-conv="' + E(l.codigo) + '|' + E(l.nome) + '">Convidar amigos</button><button class="btn sec" data-sair="' + l.id + '" style="color:var(--bad);border-color:var(--bad)">Sair da liga</button></div>';
      }
      h += "</div>";
    });
    return h;
  }
  function tabelaClass(rows, ver) {
    if (!rows.length) return '<div class="muted">Sem jogadores.</div>';
    return '<table class="fg-tbl"><tr><th>#</th><th>Jogador</th><th class="n">Última</th><th class="n">Total</th></tr>' + rows.map(function (r, i) {
      return '<tr class="' + (r.eu ? "eu" : "") + '"><td>' + (i + 1) + "</td><td>" + E(r.alcunha) + (ver && FG.rondaRef ? ' <button class="fg-link" data-ver="' + r.utilizador + '" style="font-size:11px">equipa</button>' : "") + '</td><td class="n">' + (r.ultima == null ? "—" : r.ultima) + '</td><td class="n">' + r.pontos + "</td></tr>";
    }).join("") + "</table>";
  }
  function lmsg(t, ok) { var m = $("lgMsg"); if (m) m.innerHTML = '<div class="' + (ok ? "fg-ok" : "fg-err") + '" style="margin-top:8px">' + E(t) + "</div>"; }
  function ligarLigas() {
    var c = $("lgCriar"); if (c) c.onclick = async function () {
      try { var r = await rpc("fg_criar_liga", { p_nome: $("lgNome").value }); FG.ligas = null; FG.ligaAberta = r.id; FG.classLiga = {}; await renderFantasyHub(); lmsg("Liga criada! Código: " + r.codigo, true); }
      catch (e) { lmsg(erroPT(e)); }
    };
    var en = $("lgEntrar"); if (en) en.onclick = async function () {
      try { var r = await rpc("fg_entrar_liga", { p_codigo: $("lgCod").value }); FG.ligas = null; FG.ligaAberta = r.id; await renderFantasyHub(); lmsg(r.ja_membro ? "Já estavas nesta liga." : "Entraste na liga " + r.nome + " ✅", true); }
      catch (e) { lmsg(erroPT(e)); }
    };
    document.querySelectorAll("[data-abrir]").forEach(function (b) {
      b.onclick = async function () {
        var id = b.getAttribute("data-abrir");
        if (FG.ligaAberta === id) { FG.ligaAberta = null; return renderFantasyHub(); }
        FG.ligaAberta = id; delete FG.classLiga[id]; renderFantasyHub();
        try { FG.classLiga[id] = await rpc("fg_classificacao_liga", { p_liga: id }); } catch (e) { FG.classLiga[id] = []; }
        renderFantasyHub();
      };
    });
    if (FG.ligaAberta && !FG.classLiga[FG.ligaAberta]) {
      var id = FG.ligaAberta;
      rpc("fg_classificacao_liga", { p_liga: id }).then(function (r) { FG.classLiga[id] = r; renderFantasyHub(); }).catch(function () { FG.classLiga[id] = []; });
    }
    document.querySelectorAll("[data-sair]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm("Sair desta liga?")) return;
        try { await rpc("fg_sair_liga", { p_liga: b.getAttribute("data-sair") }); FG.ligas = null; FG.ligaAberta = null; renderFantasyHub(); } catch (e) { alert(erroPT(e)); }
      };
    });
    document.querySelectorAll("[data-conv]").forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute("data-conv").split("|"), txt = "Junta-te à minha liga \"" + p[1] + "\" no Fantasy do Radar do Golo! Código: " + p[0] + " — " + location.origin + location.pathname + "#fantasy";
        if (navigator.share) navigator.share({ text: txt }).catch(function () { });
        else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { alert("Convite copiado!"); }, function () { prompt("Copia o convite:", txt); });
        else prompt("Copia o convite:", txt);
      };
    });
    ligarVer();
  }
  function ligarVer() {
    document.querySelectorAll("[data-ver]").forEach(function (b) {
      b.onclick = async function () {
        try {
          var r = await rpc("fg_ver_equipa", { p_ronda: FG.rondaRef, p_utilizador: b.getAttribute("data-ver") });
          if (!r) return alert("Este jogador não tinha equipa na ronda " + FG.rondaRef + ".");
          var d = $("dlg");
          d.innerHTML = '<div style="padding:20px;max-width:380px;position:relative"><button class="btn sec" style="position:absolute;top:8px;right:8px;width:32px;height:32px;border-radius:50%;padding:0" onclick="document.getElementById(\'dlg\').close()">✕</button><h3>' + E(r.alcunha) + " · " + E(r.ronda) + "</h3>" +
            (r.jogadores || []).map(function (p) { return '<div class="fg-pl"><span class="fg-pos">' + p.posicao + '</span><div class="sp">' + E(p.nome) + (p.id === r.capitao ? " ©" : "") + '<div class="tiny">' + E(p.equipa || "") + '</div></div><b>' + (p.pontos == null ? "—" : p.pontos) + "</b></div>"; }).join("") + "</div>";
          d.showModal();
        } catch (e) { alert(erroPT(e)); }
      };
    });
  }

  /* ---------- aba Classificação ---------- */
  async function abaClass() {
    try { if (!FG.geral) FG.geral = await rpc("fg_classificacao_geral", { p_limite: 50 }); } catch (e) { return '<div class="fg-err">' + E(erroPT(e)) + "</div>"; }
    return bannerLogin() + '<div class="card"><h3>Classificação geral</h3>' + (FG.geral.length ? tabelaClass(FG.geral, false) : '<div class="muted">Ainda ninguém tem pontos. A primeira ronda calcula-se depois de todos os jogos terminarem.</div>') + "</div>";
  }
  function ligarClass() { }

  /* ---------- aba Regras ---------- */
  function abaRegras() {
    return '<div class="card"><h3>Como se joga</h3><ol style="padding-left:18px;line-height:1.5"><li>Escolhe <b>11 jogadores</b> com um orçamento de <b>' + ORC_DEFAULT + ' M</b>.</li><li>Formação livre: 1 guarda-redes, 3–5 defesas, 2–5 médios, 1–3 avançados.</li><li>No máximo <b>3 jogadores do mesmo clube</b>.</li><li>Escolhe um <b>capitão</b>: os pontos dele valem a dobrar.</li><li>Podes mudar a equipa até ao <b>1.º jogo da ronda</b>. Depois fica fechada.</li><li>Cada ronda é uma semana (segunda a domingo).</li></ol></div>' +
      '<div class="card"><h3>Pontos</h3><table class="fg-tbl"><tr><td>Jogar 1–59 min</td><td class="n">1</td></tr><tr><td>Jogar 60+ min</td><td class="n">2</td></tr><tr><td>Golo (GR/DEF · MED · AVA)</td><td class="n">6 · 5 · 4</td></tr><tr><td>Assistência</td><td class="n">3</td></tr><tr><td>Baliza a zero (GR/DEF · MED, 60+ min)</td><td class="n">4 · 1</td></tr><tr><td>Cada 3 defesas (GR)</td><td class="n">1</td></tr><tr><td>Cartão amarelo</td><td class="n">−1</td></tr><tr><td>Cartão vermelho</td><td class="n">−3</td></tr><tr><td>Autogolo</td><td class="n">−2</td></tr><tr><td>Penálti falhado</td><td class="n">−2</td></tr></table></div>' +
      '<div class="card"><h3>Ligas incluídas</h3><div class="muted">' + E(((FG.cat && FG.cat.length) ? Object.keys(FG.clubes || {}).join(" · ") : "")) + '</div><div class="tiny" style="margin-top:6px">Os preços dependem da posição, da força da equipa e da forma recente.</div></div>';
  }

  /* ---------- arranque ---------- */
  document.addEventListener("DOMContentLoaded", function () { });
  (function boot() {
    var h = document.querySelector(".mast-top");
    if (h && !$("loginBtn")) { var b = document.createElement("button"); b.id = "loginBtn"; b.className = "btn sec"; b.textContent = "Entrar"; b.style.display = "none"; h.appendChild(b); }
    initSupabase().then(function () { try { updateUserAvatar(); } catch (e) { } });
    try { updateUserAvatar(); } catch (e) { }
    if (location.hash === "#fantasy" || /^#fantasy/.test(location.hash)) { /* o clique no menu trata de renderizar */ }
  })();
})();

/* ==== homem.js - Human ==== */
/* Radar do Golo · aba "Homem do jogo": cartas de jogador, pódio, votação a partir do minuto 70, hall da fama.
   Usa: DATA.PL (ESPN), ESPN /summary (jogadores), Supabase (hj_votar, hj_resumo, hj_meus, hj_historico), fotoImg, teamColor, openAuthModal. */
(function () {
  var MIN_ABRE = 70, H_FECHA = 30, SLUGS = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"];
  var ST = { vista: "hoje", resumo: {}, meus: {}, aberto: null, sel: null, cand: {}, erro: "", hist: [], ult: 0 };
  var T = null;
  var POS = { G: "GR", GK: "GR", D: "DEF", CD: "DEF", CB: "DEF", LB: "DEF", RB: "DEF", M: "MED", CM: "MED", DM: "MED", AM: "MED", F: "AVA", FW: "AVA", ST: "AVA", LW: "AVA", RW: "AVA", CF: "AVA" };

  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function sec() { return document.getElementById("homem"); }
  function user() { return (typeof currentUser !== "undefined") ? currentUser : null; }
  function ini(j) { return new Date(j.inicio_utc); }
  function cor(eq) { try { return (typeof teamColor === "function" && teamColor(eq)) || "#2b2b2b"; } catch (e) { return "#2b2b2b"; } }
  function tinta(c) { try { return inkOn(c); } catch (e) { return "#fff"; } }
  function foto(p, cls) { return window.fotoImg ? fotoImg({ nome: p.nome || p.jogador, eq: p.eq || p.equipa, espn: p.id || p.jogador_id }, cls || "hj-ph") : ""; }
  function hojeKey() { return dayKey(new Date()); }
  function ontemKey() { return dayKey(new Date(Date.now() - 86400000)); }

  function elegiveis() {
    var jogos = (typeof DATA !== "undefined" && DATA.PL && DATA.PL.jogos) || [], now = Date.now();
    return jogos.filter(function (j) {
      if (!j.id || !j.inicio_utc || SLUGS.indexOf(j.slug) < 0) return false;
      var t = ini(j).getTime();
      return (j.estado === "in" || j.estado === "post") && now >= t + MIN_ABRE * 60000 && now <= t + H_FECHA * 3600000;
    }).sort(function (a, b) { var la = a.estado === "in" ? 0 : 1, lb = b.estado === "in" ? 0 : 1; return la - lb || ini(b) - ini(a); });
  }
  async function cliente() { return (window.initSupabase ? await window.initSupabase() : null); }

  async function carregarVotos() {
    var ids = elegiveis().map(function (j) { return String(j.id); });
    try {
      var c = await cliente(); if (!c) { ST.erro = "Sem ligação ao servidor."; return; }
      if (ids.length) {
        var r = await c.rpc("hj_resumo", { p_jogos: ids });
        if (r.error) throw new Error(r.error.message);
        var m = {}; (r.data || []).forEach(function (x) { (m[x.jogo_id] = m[x.jogo_id] || []).push(x); });
        ST.resumo = m;
        if (user()) { var q = await c.rpc("hj_meus", { p_jogos: ids }); if (!q.error) { var mm = {}; (q.data || []).forEach(function (x) { mm[x.jogo_id] = x.jogador_id; }); ST.meus = mm; } } else ST.meus = {};
      }
      ST.erro = "";
    } catch (e) {
      var l = String(e.message || e).toLowerCase();
      ST.erro = (l.indexOf("hj_resumo") >= 0 || l.indexOf("schema cache") >= 0 || l.indexOf("does not exist") >= 0)
        ? "As votações ainda não estão instaladas (falta correr o ficheiro supabase_homem.sql no Supabase)." : "Não foi possível carregar os votos agora. Tenta daqui a pouco.";
    }
  }
  async function carregarHistorico() {
    try { var c = await cliente(); if (!c) return; var r = await c.rpc("hj_historico", { p_dias: 7 }); if (!r.error) ST.hist = r.data || []; } catch (e) { }
  }

  async function candidatos(j) {
    var k = String(j.id); if (ST.cand[k]) return ST.cand[k];
    var r = await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/" + j.slug + "/summary?event=" + j.id, {}, 10000);
    if (!r.ok) throw new Error("espn");
    var js = await r.json(), out = [];
    (js.rosters || []).forEach(function (R) {
      var eq = (R.team && (R.team.displayName || R.team.name)) || (R.homeAway === "home" ? j.casa : j.fora);
      (R.roster || []).forEach(function (p) {
        if (!(p.starter || p.subbedIn) || !p.athlete) return;
        var pa = p.position && (p.position.abbreviation || p.position.name) || "";
        var gols = 0, am = 0, vm = 0;
        (p.plays || []).forEach(function (pl) { if (pl.scoringPlay || /goal/i.test((pl.type && pl.type.text) || "")) gols++; if (pl.yellowCard) am++; if (pl.redCard) vm++; });
        out.push({ id: String(p.athlete.id), nome: p.athlete.shortName || p.athlete.displayName || "?", eq: eq, pos: POS[String(pa).toUpperCase()] || String(pa).slice(0, 3).toUpperCase(), n: p.jersey || (p.athlete && p.athlete.jersey) || "", casa: R.homeAway === "home", g: gols, a: am, v: vm });
      });
    });
    ST.cand[k] = out; return out;
  }

  function total(rows) { return (rows || []).reduce(function (s, x) { return s + Number(x.votos || 0); }, 0); }
  function pc(n, t) { return t ? Math.round(n * 100 / t) : 0; }
  function sorted(rows) { return (rows || []).slice().sort(function (a, b) { return Number(b.votos) - Number(a.votos); }); }

  /* ---------- carta de jogador ---------- */
  function carta(p, o) {
    o = o || {}; var c = cor(p.eq || p.equipa), ink = tinta(c), nome = p.nome || p.jogador;
    var emo = (p.g ? "⚽".repeat(Math.min(p.g, 3)) : "") + (p.v ? "🟥" : p.a ? "🟨" : "");
    return '<' + (o.tag || "div") + (o.attrs ? " " + o.attrs : "") + ' class="hj-c ' + (o.cls || "") + '" style="--c:' + c + ';--t:' + ink + '">' +
      '<div class="hj-c-top"><b>' + E(p.pos || o.pos || "") + '</b><span>' + E(p.n || "") + '</span></div>' +
      '<div class="hj-c-ph">' + foto(p, "hj-ph hj-ph-c") + '</div>' +
      '<div class="hj-c-n">' + E(nome) + '</div>' +
      '<div class="hj-c-e">' + E((typeof short === "function" ? short(p.eq || p.equipa || "") : (p.eq || p.equipa || ""))) + '</div>' +
      (o.rodape ? '<div class="hj-c-f">' + o.rodape + '</div>' : (emo ? '<div class="hj-c-f">' + emo + '</div>' : '')) +
      (o.selo ? '<i class="hj-selo">' + o.selo + '</i>' : '') + '</' + (o.tag || "div") + '>';
  }

  /* pódio dos 3 mais votados de um jogo */
  function podio(rows, meu) {
    var t = total(rows), s = sorted(rows).slice(0, 3);
    if (!s.length) return '<div class="muted" style="text-align:center;padding:10px 0">Ainda ninguém votou — sê o primeiro! 🗳️</div>';
    var ordem = s.length === 3 ? [1, 0, 2] : s.length === 2 ? [1, 0] : [0];
    return '<div class="hj-pod">' + ordem.map(function (i) {
      var x = s[i], eu = meu && String(meu) === String(x.jogador_id);
      return '<div class="hj-pod-i p' + (i + 1) + '"><div class="hj-medal">' + ["🥇", "🥈", "🥉"][i] + '</div>' +
        carta({ nome: x.jogador, eq: x.equipa, id: x.jogador_id }, { cls: "peq" + (eu ? " eu" : ""), rodape: '<b>' + pc(Number(x.votos), t) + '%</b> · ' + x.votos, selo: eu ? "O teu voto" : "" }) + '</div>';
    }).join("") + '</div><div class="muted" style="text-align:center;font-size:12px;margin-top:6px">' + t + (t === 1 ? " voto" : " votos") + '</div>';
  }

  function barrasRestantes(rows, meu) {
    var t = total(rows), s = sorted(rows).slice(3, 8); if (!s.length) return "";
    return '<div style="margin-top:10px">' + s.map(function (x) {
      var p = pc(Number(x.votos), t);
      return '<div class="hj-bar' + (meu && String(meu) === String(x.jogador_id) ? " eu" : "") + '"><div class="hj-fill" style="width:' + p + '%"></div><div class="hj-in">' + foto({ jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id }) + '<span class="hj-n">' + E(x.jogador) + '</span><b>' + p + '%</b></div></div>';
    }).join("") + '</div>';
  }

  function cartaoJogo(j) {
    var k = String(j.id), rows = ST.resumo[k] || [], meu = ST.meus[k], vivo = j.estado === "in";
    var est = vivo ? '<span class="hj-live">● ' + E(j.ht ? "Intervalo" : (j.relogio || "Ao vivo")) + '</span>' : '<span class="muted">Terminado</span>';
    var h = '<div class="card hj-jogo" data-j="' + E(k) + '"><div class="hj-top"><span class="muted">' + E(j.liga || "") + '</span>' + est + '</div>' +
      '<div class="hj-score"><span>' + E(short(j.casa)) + '</span><b>' + E(j.golos_casa) + '–' + E(j.golos_fora) + '</b><span>' + E(short(j.fora)) + '</span></div>' + podio(rows, meu) + barrasRestantes(rows, meu);
    if (ST.aberto === k) {
      var c = ST.cand[k];
      h += '<div class="hj-esc"><div class="hj-esc-t">' + (meu ? "Mudar o teu voto" : "Quem foi o homem do jogo?") + '</div>';
      if (!c) h += '<div class="muted" style="text-align:center;padding:14px">A abrir o baralho…</div>';
      else if (!c.length) h += '<div class="muted" style="text-align:center;padding:14px">Os jogadores ainda não estão disponíveis. Tenta daqui a pouco.</div>';
      else {
        [true, false].forEach(function (casa) {
          h += '<div class="hj-eq">' + E(short(casa ? j.casa : j.fora)) + '</div><div class="hj-baralho">' +
            c.filter(function (p) { return p.casa === casa; }).map(function (p) {
              return carta(p, { tag: "button", attrs: 'type="button" data-v="' + E(p.id) + '"', cls: (ST.sel === p.id ? "sel " : "") + (String(meu) === p.id ? "meu" : ""), selo: ST.sel === p.id ? "✓" : "" });
            }).join("") + '</div>';
        });
        var escolhido = ST.sel && c.find(function (p) { return p.id === ST.sel; });
        h += '<div class="hj-barra"><button type="button" class="btn" data-confirmar="1"' + (escolhido ? "" : " disabled") + '>' + (escolhido ? "Votar em " + E(escolhido.nome) : "Escolhe uma carta") + '</button><button type="button" class="btn sec" data-fechar="1">Cancelar</button></div>';
      }
      h += '</div>';
    } else h += '<button type="button" class="btn" data-abrir="1" style="margin-top:12px;width:100%">' + (meu ? "🔁 Mudar o meu voto" : "🗳️ Votar") + '</button>';
    return h + '</div>';
  }

  function resumoDia(lista) {
    var agg = {}, tj = [];
    lista.forEach(function (j) {
      var rows = ST.resumo[String(j.id)] || [], t = total(rows);
      rows.forEach(function (x) { var key = x.jogador_id, o = agg[key] = agg[key] || { jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id, votos: 0 }; o.votos += Number(x.votos); });
      var top = sorted(rows)[0]; if (top) tj.push({ j: j, top: top, p: pc(Number(top.votos), t) });
    });
    return { rank: Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.votos - a.votos; }), tj: tj };
  }

  function heroDia(rd, n) {
    var r0 = rd.rank[0]; if (!r0) return '<div class="card muted" style="text-align:center">👑 O homem do dia ainda não tem votos.</div>';
    var c = cor(r0.equipa);
    return '<div class="hj-hero" style="--c:' + c + ';--t:' + tinta(c) + '"><div class="hj-hero-k">👑 Homem do dia</div>' +
      '<div class="hj-hero-b">' + carta({ nome: r0.jogador, eq: r0.equipa, id: r0.jogador_id }, { cls: "grande brilho", rodape: "<b>" + r0.votos + "</b> " + (r0.votos === 1 ? "voto" : "votos") }) + '</div>' +
      (rd.rank.length > 1 ? '<div class="hj-hero-s">A seguir: ' + rd.rank.slice(1, 4).map(function (x) { return E(x.jogador) + " (" + x.votos + ")"; }).join(" · ") + '</div>' : '') +
      '<button type="button" class="btn sec hj-share" data-share="' + E(r0.jogador) + '">📤 Partilhar</button></div>';
  }

  function hallDaFama() {
    var porDia = {};
    ST.hist.forEach(function (x) { (porDia[x.dia] = porDia[x.dia] || {})[x.jogador_id] = (porDia[x.dia][x.jogador_id] || { jogador: x.jogador, equipa: x.equipa, jogador_id: x.jogador_id, votos: 0 }); porDia[x.dia][x.jogador_id].votos += Number(x.votos); });
    var dias = Object.keys(porDia).sort().reverse();
    if (!dias.length) return '<div class="card muted" style="text-align:center">O hall da fama começa a encher quando houver votos. 🏆</div>';
    return '<div class="hj-hall">' + dias.map(function (d) {
      var top = Object.keys(porDia[d]).map(function (k) { return porDia[d][k]; }).sort(function (a, b) { return b.votos - a.votos; })[0];
      var dt = new Date(d + "T12:00:00");
      return '<div class="hj-hall-i"><div class="hj-hall-d">' + E(new Intl.DateTimeFormat("pt-PT", { weekday: "short", day: "numeric", month: "short" }).format(dt)) + '</div>' +
        carta({ nome: top.jogador, eq: top.equipa, id: top.jogador_id }, { cls: "peq", rodape: "<b>" + top.votos + "</b> votos" }) + '</div>';
    }).join("") + '</div>';
  }

  function render() {
    var el = sec(); if (!el) return; css();
    var todos = elegiveis(), alvo = ST.vista === "ontem" ? ontemKey() : hojeKey();
    var lista = todos.filter(function (j) { return dayKey(ini(j)) === alvo; });
    var h = '<div class="card hj-intro"><h2 style="margin:0 0 4px">🏅 Homem do jogo</h2><div class="muted" style="font-size:13px">Abre o baralho e vota no melhor de cada jogo a partir do minuto 70. Podes mudar o voto até 30 horas depois do início.</div>' +
      '<div class="hj-tabs">' + [["hoje", "Hoje"], ["ontem", "Ontem"], ["hall", "🏆 Hall da fama"]].map(function (t) { return '<button type="button" class="chip' + (ST.vista === t[0] ? " on" : "") + '" data-vista="' + t[0] + '">' + t[1] + '</button>'; }).join("") + '</div></div>';
    if (!user() && ST.vista !== "hall") h += '<div class="card" style="border-left:4px solid var(--accent)">Para votar precisas de uma conta (é grátis). <button type="button" class="btn" data-login="1" style="margin-left:6px">Entrar</button></div>';
    if (ST.erro) h += '<div class="card muted">' + E(ST.erro) + '</div>';
    if (ST.vista === "hall") h += '<h2>🏆 Hall da fama · últimos 7 dias</h2>' + hallDaFama();
    else if (!lista.length) h += '<div class="card muted" style="text-align:center">' + (ST.vista === "hoje" ? "Ainda não há jogos com votação aberta. A votação abre ao minuto 70 de cada jogo. ⏱️" : "Ontem não houve jogos com votação.") + '</div>';
    else {
      var rd = resumoDia(lista);
      h += heroDia(rd, lista.length);
      if (rd.tj.length) h += '<h2>Mais votado de cada jogo</h2><div class="hj-carrossel">' + rd.tj.map(function (x) {
        return '<div class="hj-car-i"><div class="hj-car-j">' + E(short(x.j.casa)) + ' ' + E(x.j.golos_casa) + '–' + E(x.j.golos_fora) + ' ' + E(short(x.j.fora)) + '</div>' +
          carta({ nome: x.top.jogador, eq: x.top.equipa, id: x.top.jogador_id }, { cls: "peq", rodape: "<b>" + x.p + "%</b>" }) + '</div>';
      }).join("") + '</div>';
      h += '<h2>Jogos</h2>' + lista.map(cartaoJogo).join("");
    }
    el.innerHTML = h;
  }

  function confete() {
    var b = document.createElement("div"); b.className = "hj-confete";
    var cs = ["#ffd60a", "#34c759", "#ff453a", "#0a84ff", "#ff9f0a", "#bf5af2"];
    for (var i = 0; i < 36; i++) { var s = document.createElement("i"); s.style.cssText = "left:" + Math.random() * 100 + "%;background:" + cs[i % cs.length] + ";animation-delay:" + Math.random() * .4 + "s;transform:rotate(" + Math.random() * 360 + "deg)"; b.appendChild(s); }
    document.body.appendChild(b); setTimeout(function () { b.remove(); }, 2200);
    try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) { }
  }

  function css() {
    if (document.getElementById("hjCss")) return;
    var st = document.createElement("style"); st.id = "hjCss"; st.textContent =
      '#homem .hj-jogo{margin-top:12px}#homem .hj-top{display:flex;justify-content:space-between;font-size:13px}#homem .hj-live{color:var(--accent);font-weight:800}' +
      '#homem .hj-score{display:flex;align-items:center;justify-content:center;gap:12px;margin:8px 0 14px;font-weight:700}#homem .hj-score b{font-size:22px}' +
      '#homem .hj-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}' +
      '#homem .hj-ph{width:30px;height:30px;border-radius:50%;object-fit:cover;background:#ddd;display:inline-flex;align-items:center;justify-content:center;font-weight:800;flex:none}' +
      /* carta */
      '#homem .hj-c{position:relative;display:flex;flex-direction:column;align-items:center;width:112px;padding:8px 6px 8px;border-radius:16px;border:2px solid rgba(255,255,255,.35);background:linear-gradient(165deg,var(--c) 0%,#121212 150%);color:var(--t);font:inherit;text-align:center;cursor:default;box-shadow:0 6px 16px rgba(0,0,0,.25);overflow:hidden;transition:transform .18s ease,box-shadow .2s ease}' +
      '#homem button.hj-c{cursor:pointer}#homem button.hj-c:active{transform:scale(.96)}' +
      '#homem .hj-c::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);transform:translateX(-120%);transition:transform .7s}' +
      '#homem .hj-c:hover::after,#homem .hj-c.brilho::after{transform:translateX(120%)}#homem .hj-c.brilho::after{animation:hjbrilho 3s ease-in-out infinite}' +
      '@keyframes hjbrilho{0%,60%{transform:translateX(-120%)}100%{transform:translateX(120%)}}' +
      '#homem .hj-c-top{display:flex;justify-content:space-between;width:100%;font-size:11px;font-weight:800;letter-spacing:.05em;opacity:.95}' +
      '#homem .hj-c-ph{margin:4px 0}#homem .hj-ph-c{width:64px;height:64px;border:2px solid rgba(255,255,255,.8);color:#222;font-size:22px}' +
      '#homem .hj-c-n{font-weight:800;font-size:13px;line-height:1.1;min-height:28px;display:flex;align-items:center;justify-content:center}#homem .hj-c-e{font-size:10.5px;opacity:.85}' +
      '#homem .hj-c-f{margin-top:4px;font-size:11px;background:rgba(0,0,0,.3);border-radius:999px;padding:2px 8px}' +
      '#homem .hj-c.peq{width:96px}#homem .hj-c.peq .hj-ph-c{width:52px;height:52px}#homem .hj-c.grande{width:170px;padding:12px 10px}#homem .hj-c.grande .hj-ph-c{width:100px;height:100px}#homem .hj-c.grande .hj-c-n{font-size:18px;min-height:40px}' +
      '#homem .hj-c.sel{transform:translateY(-6px) scale(1.04);border-color:#ffd60a;box-shadow:0 0 0 3px rgba(255,214,10,.5),0 10px 22px rgba(0,0,0,.35)}#homem .hj-c.meu{border-color:#34c759}' +
      '#homem .hj-c.eu{border-color:#34c759;box-shadow:0 0 0 2px rgba(52,199,89,.5),0 6px 16px rgba(0,0,0,.25)}' +
      '#homem .hj-selo{position:absolute;top:6px;right:6px;background:#ffd60a;color:#111;font-style:normal;font-weight:800;font-size:10px;border-radius:999px;padding:1px 7px}#homem .hj-c.eu .hj-selo{background:#34c759;color:#fff;top:auto;bottom:34px;right:50%;transform:translateX(50%);white-space:nowrap}' +
      /* pódio */
      '#homem .hj-pod{display:flex;justify-content:center;align-items:flex-end;gap:8px}#homem .hj-pod-i{display:flex;flex-direction:column;align-items:center}#homem .hj-pod-i.p1{margin-bottom:14px}#homem .hj-medal{font-size:22px;margin-bottom:2px}' +
      '@media(max-width:380px){#homem .hj-c.peq{width:88px}#homem .hj-pod{gap:4px}}' +
      /* baralho */
      '#homem .hj-esc{margin-top:12px;border-top:1px dashed var(--line);padding-top:10px}#homem .hj-esc-t{font-weight:800;text-align:center;margin-bottom:4px}#homem .hj-eq{font-weight:800;margin:12px 0 8px;font-size:13px;text-align:center}' +
      '#homem .hj-baralho{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#homem .hj-baralho .hj-c{width:96px}#homem .hj-baralho .hj-ph-c{width:52px;height:52px}' +
      '#homem .hj-barra{position:sticky;bottom:10px;display:flex;gap:8px;justify-content:center;margin-top:14px;padding:8px;border-radius:16px;background:var(--card);box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:3}' +
      /* barras */
      '#homem .hj-bar{position:relative;border:1px solid var(--line);border-radius:12px;margin-bottom:6px;overflow:hidden}#homem .hj-bar.eu{border-color:var(--accent)}#homem .hj-fill{position:absolute;inset:0 auto 0 0;background:var(--accent);opacity:.18;transition:width .6s ease}' +
      '#homem .hj-in{position:relative;display:flex;align-items:center;gap:8px;padding:6px 10px}#homem .hj-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      /* herói */
      '#homem .hj-hero{margin-top:12px;border-radius:24px;padding:14px 12px 16px;text-align:center;color:var(--t);background:radial-gradient(circle at 50% 0%,var(--c),#101010 130%);box-shadow:0 10px 28px rgba(0,0,0,.3)}' +
      '#homem .hj-hero-k{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}#homem .hj-hero-b{display:flex;justify-content:center;margin:12px 0 8px}#homem .hj-hero-s{font-size:12.5px;opacity:.9;margin-bottom:10px}#homem .hj-share{background:rgba(255,255,255,.18)!important;color:inherit!important;border-color:rgba(255,255,255,.5)!important}' +
      /* carrossel e hall */
      '#homem .hj-carrossel,#homem .hj-hall{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:14px 8px;justify-items:center;padding:4px 0 12px}' +
      '#homem .hj-car-i,#homem .hj-hall-i{display:flex;flex-direction:column;align-items:center;gap:6px}#homem .hj-car-j,#homem .hj-hall-d{font-size:11.5px;color:var(--muted);font-weight:700;text-transform:capitalize}' +
      /* confete */
      '.hj-confete{position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden}.hj-confete i{position:absolute;top:-12px;width:9px;height:14px;border-radius:2px;animation:hjcai 1.9s ease-in forwards}@keyframes hjcai{to{top:105%;transform:translateX(40px) rotate(720deg)}}' +
      '@media (prefers-reduced-motion:reduce){#homem .hj-c::after{display:none}.hj-confete{display:none}}';
    document.head.appendChild(st);
  }

  async function votar(j, id) {
    var c = (ST.cand[String(j.id)] || []).find(function (p) { return p.id === id; }); if (!c) return;
    if (!user()) { if (window.openAuthModal) openAuthModal("login"); return; }
    try {
      var cl = await cliente();
      var r = await cl.rpc("hj_votar", { p_jogo: String(j.id), p_inicio: ini(j).toISOString(), p_jogador_id: c.id, p_jogador: c.nome, p_equipa: c.eq, p_liga: j.liga || "", p_casa: j.casa, p_fora: j.fora });
      if (r.error) throw new Error(r.error.message);
      ST.aberto = null; ST.sel = null; await carregarVotos(); render(); confete();
    } catch (e) {
      var m = String(e.message || e); if (/not authenticated|jwt|login/i.test(m)) { openAuthModal("login"); return; }
      alert(m.length < 120 ? m : "Não foi possível guardar o voto. Tenta outra vez.");
    }
  }

  function ligar() {
    var el = sec(); if (!el || el._hj) return; el._hj = 1;
    el.addEventListener("click", async function (ev) {
      var t = ev.target.closest("button"); if (!t) return;
      if (t.dataset.vista) { ST.vista = t.dataset.vista; if (ST.vista === "hall") await carregarHistorico(); render(); return; }
      if (t.dataset.login) { if (window.openAuthModal) openAuthModal("login"); return; }
      if (t.dataset.share) {
        var txt = "👑 " + t.dataset.share + " é o homem do dia no Radar do Golo! Vota também: " + location.origin + location.pathname;
        try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); t.textContent = "✅ Copiado"; } } catch (e) { }
        return;
      }
      var card = t.closest(".hj-jogo"), j = card && elegiveis().find(function (x) { return String(x.id) === card.dataset.j; });
      if (t.dataset.fechar) { ST.aberto = null; ST.sel = null; render(); return; }
      if (t.dataset.abrir && j) {
        if (!user()) { if (window.openAuthModal) openAuthModal("login"); return; }
        ST.aberto = String(j.id); ST.sel = ST.meus[String(j.id)] || null; render();
        try { await candidatos(j); } catch (e) { ST.cand[String(j.id)] = []; }
        render(); return;
      }
      if (t.dataset.v && j) { ST.sel = t.dataset.v; render(); return; }
      if (t.dataset.confirmar && j && ST.sel) votar(j, ST.sel);
    });
  }

  async function abrir() {
    ligar(); render();
    await carregarVotos(); render();
    clearInterval(T);
    T = setInterval(async function () {
      var s = sec(); if (!s || !s.classList.contains("on")) { clearInterval(T); return; }
      if (ST.aberto || ST.vista === "hall") return;
      await carregarVotos(); render();
    }, 30000);
  }

  function arrancar() {
    var b = document.querySelector('nav button[data-t="homem"]'); if (!b) return;
    b.addEventListener("click", function () { setTimeout(abrir, 0); });
    if (location.hash === "#homem") b.click();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrancar); else arrancar();
  window.HOMEM = { render: render, elegiveis: elegiveis };
})();
