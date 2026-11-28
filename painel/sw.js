// Radar do Golo — service worker (recebe as notificações de golos)
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>{
  let d={};
  try{d=e.data.json()}catch(_){d={title:"Radar do Golo",body:e.data?e.data.text():""}}
  e.waitUntil(self.registration.showNotification(d.title||"Radar do Golo",{body:d.body||"",tag:d.tag||undefined,icon:"icon-192.png",badge:"icon-192.png",data:{url:d.url||"./"}}));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  const url=(e.notification.data&&e.notification.data.url)||"./";
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(cs=>{
    for(const c of cs){if("focus" in c)return c.focus()}
    return self.clients.openWindow(url);
  }));
});
