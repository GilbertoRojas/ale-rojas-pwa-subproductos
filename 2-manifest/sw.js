// Service worker mínimo del Subproducto 2.
// El tema de esta app es el manifiesto; el SW sólo guarda el catálogo
// para que también abra sin conexión una vez instalada.
const VERSION = "catalogo-v1";
const ARCHIVOS = [
  "/", "/index.html", "/app.js", "/salon.js", "/estilo.css", "/manifest.webmanifest",
  "/iconos/logo-160.png", "/iconos/icono-192.png", "/iconos/icono-512.png",
  "/iconos/icono-maskable-192.png", "/iconos/icono-maskable-512.png", "/iconos/favicon-48.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    for (const nombre of await caches.keys()) if (nombre !== VERSION) await caches.delete(nombre);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;

  // Páginas: primero la red (para ver cambios) y, sin conexión, la copia guardada.
  if (request.mode === "navigate") {
    evento.respondWith(fetch(request).catch(() => caches.match("/index.html")));
    return;
  }
  // Lo demás: primero la copia guardada; si no está, la red y se guarda.
  evento.respondWith((async () => {
    const guardada = await caches.match(request, { ignoreSearch: true });
    if (guardada) return guardada;
    const respuesta = await fetch(request);
    if (respuesta.ok) (await caches.open(VERSION)).put(request, respuesta.clone());
    return respuesta;
  })());
});
