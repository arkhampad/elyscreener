// ElyScreener app shell: makes the site installable and keeps it opening when the network is slow.
// Data (/api) always comes fresh from the network; pages and files fall back to the last copy.
const C = "es-v17";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(["/", "/styles.css?v=17", "/askai.css?v=17"]).catch(() => {}))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("/"))));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close(); const coin = e.notification.data?.coin;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((ws) => { const url = coin ? `/#coin=${coin}` : "/"; for (const w of ws) { w.focus(); return w.navigate ? w.navigate(url) : null; } return self.clients.openWindow(url); }));
});
