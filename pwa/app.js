/* AstroMitra rescue loader: old cached shells reference app.js.
   Clear caches, unregister stale service workers, reload once fresh. */
(function(){try{var k='am-rescue-093';if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');
var done=function(){location.replace(location.pathname+'?v=093');};
var jobs=[];if(window.caches)jobs.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(x){return caches.delete(x)}))}));
if(navigator.serviceWorker)jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister()}))}));
Promise.all(jobs).then(done,done);setTimeout(done,2500);}catch(e){location.reload();}})();
