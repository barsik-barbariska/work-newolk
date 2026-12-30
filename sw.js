/* service worker: оболочка приложения в кеше */
var CACHE='rabota-v1.2.0';
var ASSETS=['./','./index.html','./styles.css','./app.js','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];

self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(ASSETS); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ return k===CACHE?null:caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch',function(e){
  if(e.request.method!=='GET') return;
  var url=new URL(e.request.url);
  if(url.origin!==location.origin) return;
  e.respondWith(
    fetch(e.request,{cache:'reload'}).then(function(res){
      var copy=res.clone();
      caches.open(CACHE).then(function(c){ c.put(e.request,copy); });
      return res;
    }).catch(function(){
      return caches.match(e.request).then(function(hit){
        return hit || (e.request.mode==='navigate' ? caches.match('./index.html') : undefined);
      });
    })
  );
});
