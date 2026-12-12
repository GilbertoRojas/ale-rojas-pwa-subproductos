// Service worker de la versión web: guarda la app para que abra sin conexión.
// (En Android e iOS no se usa: Capacitor ya empaqueta los archivos dentro de la app.)
const CACHE = "ar-multiplataforma-v1";
const BASE = ["/", "/index.html", "/manifest.webmanifest", "/iconos/icono-192.png", "/iconos/icono-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if (req.mode === "navigate") {
    // Páginas: primero la red; si no hay conexión, la copia guardada.
    e.respondWith(fetch(req).then((r) => {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put("/", copia));
      return r;
    }).catch(() => caches.match("/")));
    return;
  }
  // Archivos (JS, CSS, íconos): la copia guardada y, en segundo plano, se actualiza.
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const guardada = await c.match(req);
    const red = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => guardada);
    return guardada || red;
  }));
});
