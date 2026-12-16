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
