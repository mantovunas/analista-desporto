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
