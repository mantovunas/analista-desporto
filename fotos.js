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
