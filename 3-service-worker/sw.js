// ------------------------------------------------------------------
// Service worker del Subproducto 3 · Ale Rojas · Horarios del salón
//
// Ciclo de vida que se puede ver en la página:
//   register → install → (waiting) → activate → controla la página
//   y después atiende los eventos fetch y message.
//
// La versión llega en la URL del script (/sw.js?v=2). Cambiar esa URL
// hace que el navegador instale un service worker nuevo, igual que si
// se publicara un archivo distinto en el servidor.
// ------------------------------------------------------------------
importScripts("/bitacora.js");

const VERSION = new URL(self.location.href).searchParams.get("v") || "1";
const CACHE = `agenda-v${VERSION}`;
const PRECARGA = [
  "/", "/index.html", "/offline.html", "/app.js", "/salon.js", "/bitacora.js",
  "/estilo.css", "/manifest.webmanifest", "/datos/avisos.json",
  "/iconos/logo-160.png", "/iconos/icono-192.png", "/iconos/favicon-48.png",
];

const anotar = (tipo, detalle) => Bitacora.agregar({ tipo, detalle, version: VERSION }).catch(() => {});

// 1) INSTALL: se guarda el "app shell". No se llama a skipWaiting():
//    si ya hay una versión activa, la nueva se queda EN ESPERA hasta
//    que el usuario decida actualizar.
self.addEventListener("install", (evento) => {
  evento.waitUntil((async () => {
    await anotar("install", `Instalando la versión ${VERSION}: guardo ${PRECARGA.length} archivos en la caché "${CACHE}"`);
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECARGA);
    await anotar("install", `Versión ${VERSION} instalada. Si hay otra versión activa, ésta queda en espera (waiting).`);
  })());
});

// 2) ACTIVATE: limpia las cachés de versiones anteriores y toma el
//    control de las pestañas abiertas sin esperar a recargarlas.
self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    const viejas = (await caches.keys()).filter((n) => n.startsWith("agenda-v") && n !== CACHE);
    await Promise.all(viejas.map((n) => caches.delete(n)));
    await self.clients.claim();
    await anotar("activate", `Versión ${VERSION} activa. ` +
      (viejas.length ? `Borré cachés viejas: ${viejas.join(", ")}.` : "No había cachés viejas.") +
      " Con clients.claim() ya controlo las pestañas abiertas.");
  })());
});

// 3) FETCH: cada petición de la página pasa por aquí.
self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  // a) Navegación: red primero; sin conexión, la copia o la página offline.
  if (request.mode === "navigate") {
    evento.respondWith((async () => {
      try {
        const respuesta = await fetch(request);
        anotar("fetch", `${url.pathname} → red (página)`);
        return respuesta;
      } catch {
        const copia = url.pathname === "/" || url.pathname === "/index.html"
          ? await caches.match("/index.html") : null;
        anotar("fetch", `${url.pathname} → sin red: ${copia ? "página guardada" : "offline.html"}`);
        return copia || caches.match("/offline.html");
      }
    })());
    return;
  }

  // b) Avisos del salón: red primero para tener lo más nuevo, caché si falla.
  if (url.pathname === "/datos/avisos.json") {
    evento.respondWith((async () => {
      try {
        const respuesta = await fetch(request, { cache: "no-store" });
        (await caches.open(CACHE)).put("/datos/avisos.json", respuesta.clone());
        anotar("fetch", `${url.pathname} → red (y actualizo la copia)`);
        return conEncabezado(respuesta, "red");
      } catch {
        const copia = await caches.match("/datos/avisos.json");
        anotar("fetch", `${url.pathname} → caché (sin red)`);
        return copia ? conEncabezado(copia, "cache") : Response.error();
      }
    })());
    return;
  }

  // c) Archivos estáticos: caché primero; si no está, red.
  evento.respondWith((async () => {
    const copia = await caches.match(request, { ignoreSearch: true });
    if (copia) { anotar("fetch", `${url.pathname} → caché`); return copia; }
    const respuesta = await fetch(request);
    anotar("fetch", `${url.pathname} → red (no estaba guardado)`);
    return respuesta;
  })());
});

async function conEncabezado(respuesta, fuente) {
  const encabezados = new Headers(respuesta.headers);
  encabezados.set("X-Servido-Por", fuente);
  return new Response(await respuesta.blob(), { status: respuesta.status, headers: encabezados });
}

// 4) MESSAGE: la página puede hablar con el service worker.
self.addEventListener("message", (evento) => {
  const datos = evento.data || {};
  if (datos.tipo === "SKIP_WAITING") {
    anotar("message", `La página pidió activar ya la versión ${VERSION} (skipWaiting).`);
    self.skipWaiting();
  } else if (datos.tipo === "VERSION") {
    anotar("message", "La página preguntó la versión; respondo por el MessageChannel.");
    evento.ports[0]?.postMessage({ version: VERSION, cache: CACHE, alcance: self.registration.scope });
  }
});
