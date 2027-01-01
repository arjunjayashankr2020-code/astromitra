/* Rescue tombstone: old cached shell pointing here clears caches + SW, reloads once. */
(async()=>{try{if(sessionStorage.getItem("am-rescue"))return;sessionStorage.setItem("am-rescue","1");
if(window.caches){for(const k of await caches.keys())await caches.delete(k);}
if(navigator.serviceWorker){for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister();}
location.reload();}catch(e){}})();
