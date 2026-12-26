// Opens the counter page when there is no internet. It touches nothing else in the panel.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate" && u.pathname === "/app/pos") {
    // The live page always wins. The copy is used only when the network fails or is silent for 5 seconds.
    e.respondWith((async () => { const c = await caches.open("pos"); try { const r = await fetch(e.request, { signal: AbortSignal.timeout(5000) }); if (r.ok && !r.redirected) await c.put("/app/pos", r.clone()); return r; } catch { return (await c.match("/app/pos")) ?? Response.error(); } })());
  } else if (/^\/(assets|app\/media)\//.test(u.pathname)) {
    e.respondWith((async () => { const c = await caches.open("pos"), old = await c.match(e.request); if (old) return old; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })());
  }
});
