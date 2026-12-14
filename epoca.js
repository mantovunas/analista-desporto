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
        box.insertAdjacentHTML("afterbegin",cartaoHtml(ent,liga,ch,id));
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
