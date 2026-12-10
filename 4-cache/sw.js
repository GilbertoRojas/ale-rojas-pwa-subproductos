// ------------------------------------------------------------------
// Service worker del Subproducto 4 · API Cache
// Tres cachés, tres estrategias:
//   ar-precios-shell-v1  → precarga en install, se sirve "cache first"
//   ar-precios-datos     → precios.json "network first"
//   ar-precios-galeria   → imágenes "stale-while-revalidate"
// ------------------------------------------------------------------
const VERSION = "v1";
const SHELL = `ar-precios-shell-${VERSION}`;
const DATOS = "ar-precios-datos";
const GALERIA = "ar-precios-galeria";
const PRECARGA = [
  "/", "/index.html", "/app.js", "/salon.js", "/estilo.css", "/manifest.webmanifest",
  "/iconos/logo-160.png", "/iconos/icono-192.png", "/iconos/favicon-48.png",
];

self.addEventListener("install", (evento) => {
  // caches.open() + cache.addAll(): todo o nada; si un archivo falla, no se instala.
  evento.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECARGA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    // caches.keys() + caches.delete(): borra el shell de versiones anteriores.
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith("ar-precios-shell-") && nombre !== SHELL) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate") {
    evento.respondWith(fetch(request).catch(() => caches.match("/index.html")));
  } else if (url.pathname === "/datos/precios.json") {
    evento.respondWith(redPrimero(request));
  } else if (url.pathname.startsWith("/galeria/")) {
    evento.respondWith(staleWhileRevalidate(evento, request));
  } else {
    evento.respondWith(cachePrimero(request));
  }
});

async function redPrimero(request) {
  const cache = await caches.open(DATOS);
  try {
    const respuesta = await fetch(request, { cache: "no-store" });
    if (respuesta.ok) await cache.put(request, respuesta.clone());   // cache.put()
    return marcar(respuesta, "red");
  } catch {
    const copia = await cache.match(request);                        // cache.match()
    return copia ? marcar(copia, "cache") : new Response(JSON.stringify({ error: "sin conexión" }), {
      status: 503, headers: { "Content-Type": "application/json" },
    });
  }
}

async function staleWhileRevalidate(evento, request) {
  const cache = await caches.open(GALERIA);
  const copia = await cache.match(request);
  const actualizar = fetch(request).then((respuesta) => {
    if (respuesta.ok) cache.put(request, respuesta.clone());
    return respuesta;
  }).catch(() => null);
  if (copia) {
    evento.waitUntil(actualizar);  // se actualiza en segundo plano
    return copia;
  }
  return (await actualizar) || Response.error();
}

async function cachePrimero(request) {
  const copia = await caches.match(request, { ignoreSearch: true });   // caches.match() busca en todas
  return copia || fetch(request);
}

async function marcar(respuesta, fuente) {
  const encabezados = new Headers(respuesta.headers);
  encabezados.set("X-Fuente", fuente);
  return new Response(await respuesta.blob(), { status: respuesta.status, headers: encabezados });
}
