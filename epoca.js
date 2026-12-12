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
    const N=2500,n=ent.length,nd=DESCE[liga]||0,nt=TOP[liga]||0;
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
  const pc=v=>v<0.005?"–":v<0.1?(v*100).toFixed(1)+"%":Math.round(v*100)+"%";

  function tabelaHtml(ent){
    const legenda=[],vistos=new Set();
    ent.forEach(e=>{if(e.nota&&e.cor&&!vistos.has(e.nota)){vistos.add(e.nota);legenda.push([e.cor,e.nota])}});
    const cor=c=>/^#?[0-9a-f]{6}$/i.test(c||"")?(c[0]=="#"?c:"#"+c):"transparent";
    return `<h2>Classificação</h2><div class="card"><table><tr><th>#</th><th style="text-align:left">Equipa</th><th>J</th><th>V</th><th>E</th><th>D</th><th>DG</th><th>Pts</th></tr>`+
      ent.map((e,i)=>{const dg=e.gm-e.gs;return `<tr><td style="border-left:4px solid ${cor(e.cor)};padding-left:6px">${i+1}</td><td style="text-align:left"><span class="team-block" style="flex-direction:row;gap:8px;align-items:center;justify-content:flex-start"><span class="team-icon">${clubIconImg(e.nome,20)}</span><span class="team-label">${esc(short(e.nome))}</span></span></td><td>${e.j}</td><td>${e.v}</td><td>${e.e}</td><td>${e.d}</td><td>${dg>0?"+":""}${dg}</td><td><b>${e.p}</b></td></tr>`}).join("")+
      `</table>${legenda.length?`<div class="muted" style="margin-top:8px;font-size:12px;display:flex;flex-wrap:wrap;gap:4px 12px">`+legenda.map(l=>`<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${cor(l[0])};margin-right:4px"></i>${esc(l[1])}</span>`).join("")+`</div>`:""}<div class="muted" style="margin-top:6px;font-size:12px">Classificação oficial (ESPN), atualizada ao abrir.</div></div>`;
  }
  function chancesHtml(liga,sim){
    const nd=DESCE[liga]||0,nt=TOP[liga]||0;
    const L=sim.slice().sort((a,b)=>b.tit-a.tit||b.pts-a.pts),fav=L[0];
    return `<h2>Chances até ao fim da época</h2><div class="card"><div class="muted" style="margin-bottom:6px">Estimativa do site: 2500 simulações dos jogos que faltam, com base nos golos marcados e sofridos por cada equipa. Não é garantia de nada.</div><div style="margin-bottom:8px">Favorito ao título: <b>${esc(short(fav.nome))}</b> (${pc(fav.tit)})</div><div style="overflow-x:auto"><table><tr><th style="text-align:left">Equipa</th><th>Campeão</th>${nt?`<th>Top ${nt}</th>`:""}${nd?`<th>Descer</th>`:""}<th>Pts esp.</th></tr>`+
      L.map(e=>`<tr><td style="text-align:left">${esc(short(e.nome))}</td><td><b>${pc(e.tit)}</b></td>${nt?`<td>${pc(e.top)}</td>`:""}${nd?`<td>${pc(e.desc)}</td>`:""}<td>${e.pts.toFixed(0)}</td></tr>`).join("")+`</table></div></div>`;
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
        [...box.querySelectorAll("h2")].filter(h=>/^Classificação/.test(h.textContent.trim())).forEach(h=>{const c=h.nextElementSibling;if(c&&c.classList.contains("card"))c.remove();h.remove()});
        let extra=tabelaHtml(ent);
        const temSim=(DATA.S||[]).some(r=>ligaCanon(r.liga)===liga);
        if(!temSim&&!/Liga dos|Liga Europa|Conferência/.test(liga)){try{const sim=simular(liga,ent);if(sim)extra+=chancesHtml(liga,sim)}catch(e){}}
        box.insertAdjacentHTML("afterbegin",extra);
      }catch(e){}
    },0);
    return `<div id="${id}">${base}</div>`;
  };
})();
