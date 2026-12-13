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
      var cols='<th>Campeão</th>'+(ch.temTop!==false&&ch.topN?'<th>'+esc(ch.topN)+'</th>':'')+(ch.temDesc!==false?'<th>Descer</th>':'')+'<th>Pts esp.</th>';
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
        if(!/Liga dos|Liga Europa|Conferência/.test(liga)){try{ch=dadosChances(liga,ent)}catch(e){}}
        box.insertAdjacentHTML("afterbegin",cartaoHtml(ent,liga,ch,id));
        var card=document.getElementById(id+"c");
        if(card) card.querySelectorAll(".ep-seg button").forEach(function(b){b.onclick=function(){
          card.querySelectorAll(".ep-seg button").forEach(function(x){x.classList.toggle("on",x===b)});
          card.querySelectorAll("[data-p]").forEach(function(d){d.style.display=d.getAttribute("data-p")===b.getAttribute("data-v")?"":"none"});}});
      }catch(e){}
    },0);
    return `<div id="${id}">${base}</div>`;
  };
})();
