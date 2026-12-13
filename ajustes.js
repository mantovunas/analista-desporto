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
  function corFixa(t){try{return FIXAS[short(t).toLowerCase()]||null}catch(e){return null}}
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
