/* Radar do Golo – completa resultados em falta das competições europeias (Champions, Europa, Conferência)
   com o placar da ESPN, porque o ficheiro do site só é atualizado de 2 em 2 dias. */
(function(){
  var SLUG={champions:"uefa.champions",europa:"uefa.europa",conference:"uefa.europa.conf"};
  function par(a,b){try{return sameTeam(a,b)||mesmo(a,b)}catch(e){return false}}
  function semPlacar(j){return j.golos_casa==null||j.golos_casa===""||j.golos_fora==null||j.golos_fora===""}
  async function preencher(){
    var comp=DATA&&DATA.J&&DATA.J.competicoes; if(!comp) return;
    var agora=Date.now(),tar={};
    Object.keys(comp).forEach(function(k){
      var slug=SLUG[k]; if(!slug) return;
      (comp[k].jogos||[]).forEach(function(j){
        var t=new Date(j.inicio_utc).getTime();
        if(isNaN(t)||t>agora-2.5*3600e3||t<agora-14*864e5||!semPlacar(j)) return;
        var d=new Date(t-(new Date(t).getUTCHours()<5?864e5:0)).toISOString().slice(0,10).replace(/-/g,"");
        (tar[slug+"|"+d]=tar[slug+"|"+d]||[]).push(j);
      });
    });
    var chaves=Object.keys(tar).slice(0,24),mudou=false;
    await Promise.all(chaves.map(async function(ch){
      var p=ch.split("|");
      try{
        var r=await fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/"+p[0]+"/scoreboard?dates="+p[1],{},10000);
        if(!r.ok) return;
        var js=await r.json();
        (js.events||[]).forEach(function(ev){
          var c=(ev.competitions||[])[0]; if(!c||!c.status||!c.status.type||c.status.type.state!=="post") return;
          var H=(c.competitors||[]).find(function(x){return x.homeAway==="home"}),A=(c.competitors||[]).find(function(x){return x.homeAway==="away"});
          if(!H||!A) return;
          tar[ch].forEach(function(j){
            if(par(j.casa,(H.team||{}).displayName)&&par(j.fora,(A.team||{}).displayName)&&H.score!=null&&A.score!=null){
              j.golos_casa=+H.score;j.golos_fora=+A.score;j.estado="terminado";mudou=true;
            }
          });
        });
      }catch(e){}
    }));
    if(mudou){try{_JB=null}catch(e){}try{draw()}catch(e){}}
  }
  var n=0,t=setInterval(function(){
    n++;
    if(typeof DATA!=="undefined"&&DATA&&DATA.J&&DATA.J.competicoes&&typeof getJogosBase==="function"){clearInterval(t);preencher()}
    else if(n>40) clearInterval(t);
  },500);
})();
