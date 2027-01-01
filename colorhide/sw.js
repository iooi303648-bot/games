// 설치한 앱이 빨리 열리고, 인터넷이 잠깐 끊겨도 혼자 하기는 열리게 합니다.
// 늘 새 버전을 먼저 받습니다. 사람마다 버전이 다르면 같이 할 때 어긋나기 때문입니다.
const BOX='colorhide-app',WAIT=6000;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==location.origin)return;
  const key=url.origin+url.pathname.replace(/index\.html$/,'');
  e.respondWith((async()=>{
    const box=await caches.open(BOX);
    const fresh=fetch(key,{cache:'no-cache'}).then(async r=>{if(r.ok&&!r.redirected)await box.put(key,r.clone()).catch(()=>{});return r;});
    e.waitUntil(fresh.catch(()=>{}));
    const old=await box.match(key);
    if(!old)return fresh;
    return Promise.race([fresh.then(r=>r.ok?r:old,()=>old),new Promise(ok=>setTimeout(ok,WAIT,old))]);
  })());
});
