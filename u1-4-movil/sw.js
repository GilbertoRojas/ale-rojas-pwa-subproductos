// Guarda los archivos de la app para que abra rápido y sin señal en el celular.
const CACHE = "ar-movil-v1";
const ARCHIVOS = ["/", "/index.html", "/estilo.css", "/app.js", "/salon.js", "/vendor/qrcode.js",
  "/manifest.webmanifest", "/iconos/icono-192.png", "/iconos/logo-160.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request).then((g) => g || caches.match("/"))));
});
