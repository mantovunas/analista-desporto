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
