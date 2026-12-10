// ------------------------------------------------------------------
// Service worker del Subproducto 7 · Lista de espera
//   · app shell precargado (abre sin conexión)
//   · GET de la API: red primero, copia guardada si no hay red
//   · Background Sync: envía lo que se hizo sin conexión
//   · Push: "¡Se liberó un lugar!"
// ------------------------------------------------------------------
importScripts("/cola.js");

const VERSION = "espera-v1";
const API_CACHE = "espera-api";
const PRECARGA = [
  "/", "/index.html", "/app.js", "/salon.js", "/cola.js", "/estilo.css", "/manifest.webmanifest", "/api.html",
  "/iconos/logo-160.png", "/iconos/icono-192.png", "/iconos/insignia-96.png", "/iconos/favicon-48.png",
];
const API_GUARDABLE = ["/api/servicios", "/api/horarios", "/api/lista-espera", "/api/citas", "/api/salud"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECARGA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const n of await caches.keys()) if (n !== VERSION && n !== API_CACHE) await caches.delete(n);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;  // POST/DELETE van directo

  if (url.pathname.startsWith("/api/")) {
    if (API_GUARDABLE.includes(url.pathname)) e.respondWith(apiRedPrimero(request));
    return;
  }
  if (request.mode === "navigate") {
    e.respondWith(fetch(request).catch(() => caches.match("/index.html")));
    return;
  }
  e.respondWith(caches.match(request, { ignoreSearch: true }).then((r) => r || fetch(request)));
});

async function apiRedPrimero(request) {
  const cache = await caches.open(API_CACHE);
  try {
    const respuesta = await fetch(request);
    if (respuesta.ok) {
      const copia = new Headers(respuesta.headers);
      copia.set("X-Guardado", new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }));
      await cache.put(request, new Response(await respuesta.clone().blob(), { status: 200, headers: copia }));
    }
    return respuesta;
  } catch {
    const guardada = await cache.match(request);
    if (!guardada) {
      return new Response(JSON.stringify({ error: "Sin conexión y sin copia guardada" }), {
        status: 503, headers: { "Content-Type": "application/json" },
      });
    }
    const h = new Headers(guardada.headers);
    h.set("X-Fuente", "cache");
    return new Response(await guardada.blob(), { status: 200, headers: h });
  }
}

// ---------------- Background Sync ----------------
self.addEventListener("sync", (e) => {
  if (e.tag !== "enviar-esperas") return;
  e.waitUntil((async () => {
    const resultados = await Cola.enviarTodo();
    if (!resultados.length) return;
    const ventanas = await self.clients.matchAll({ type: "window" });
    ventanas.forEach((v) => v.postMessage({ tipo: "cola-enviada", total: resultados.length }));
    const anotadas = resultados.filter((r) => r.ok);
    if (anotadas.length && Notification.permission === "granted") {
      await self.registration.showNotification("Ya estás en la lista de espera", {
        body: "Volvió la conexión y enviamos tu solicitud. Te avisamos si se libera un lugar.",
        icon: "/iconos/icono-192.png", badge: "/iconos/insignia-96.png", tag: "cola-enviada",
      });
    }
  })());
});

// ---------------- Push ----------------
self.addEventListener("push", (e) => {
  let d;
  try { d = e.data.json(); } catch { d = { titulo: "Ale Rojas", cuerpo: e.data ? e.data.text() : "Tienes un aviso." }; }
  e.waitUntil(self.registration.showNotification(d.titulo, {
    body: d.cuerpo,
    icon: "/iconos/icono-192.png",
    badge: "/iconos/insignia-96.png",
    tag: d.etiqueta || "espera",
    renotify: true,
    requireInteraction: true,
    vibrate: [150, 80, 150],
    data: { url: d.url || "/#agendar" },
    actions: d.acciones || [],
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || "/#agendar", self.location.origin).href;
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const propia = ventanas.find((v) => new URL(v.url).origin === self.location.origin);
    if (propia) {
      await propia.focus();
      try { await propia.navigate(destino); return; } catch { /* sigue */ }
    }
    await self.clients.openWindow(destino);
  })());
});
