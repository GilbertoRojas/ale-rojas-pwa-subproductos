// ------------------------------------------------------------------
// Service worker del Subproducto 6 · Notificaciones push
// Recibe los mensajes push (aunque la app esté cerrada), muestra la
// notificación y decide qué hacer cuando la tocan.
// ------------------------------------------------------------------
importScripts("/bitacora.js");

const VERSION = "avisos-v1";
const PRECARGA = [
  "/", "/index.html", "/app.js", "/salon.js", "/bitacora.js", "/estilo.css", "/manifest.webmanifest",
  "/iconos/logo-160.png", "/iconos/icono-192.png", "/iconos/insignia-96.png", "/iconos/favicon-48.png",
  "/iconos/promo-unas.png",
];
const APP_PRINCIPAL = "https://estetica-qogl.onrender.com/reservar";
const anotar = (tipo, detalle) => Bitacora.agregar({ tipo, detalle }).catch(() => {});

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECARGA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const n of await caches.keys()) if (n !== VERSION) await caches.delete(n);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/index.html")));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});

// Convierte el mensaje del servidor en las opciones de la notificación.
function opciones(d) {
  const o = {
    body: d.cuerpo,
    icon: "/iconos/icono-192.png",       // ícono a color
    badge: "/iconos/insignia-96.png",    // silueta para la barra de Android
    tag: d.etiqueta || "ale-rojas",      // misma etiqueta = reemplaza a la anterior
    renotify: true,                      // vuelve a sonar aunque la etiqueta se repita
    vibrate: [120, 60, 120],
    timestamp: d.enviado || Date.now(),
    lang: "es-MX",
    data: { url: d.url || "/", etiqueta: d.etiqueta },
  };
  if (d.acciones) o.actions = d.acciones;
  if (d.imagen) o.image = d.imagen;
  if (d.requiereInteraccion) o.requireInteraction = true;
  return o;
}

// 1) PUSH: llega el mensaje cifrado del servicio push.
self.addEventListener("push", (e) => {
  let datos;
  try {
    datos = e.data.json();
  } catch {
    datos = { titulo: "Ale Rojas · Salón y Spa", cuerpo: e.data ? e.data.text() : "Tienes un aviso nuevo." };
  }
  e.waitUntil(Promise.all([
    self.registration.showNotification(datos.titulo, opciones(datos)),
    anotar("push", `Llegó “${datos.titulo}” y se mostró (tag: ${datos.etiqueta || "ale-rojas"})`),
  ]));
});

// 2) CLIC: en la notificación o en uno de sus botones.
self.addEventListener("notificationclick", (e) => {
  const { action } = e;
  const datos = e.notification.data || {};
  e.notification.close();

  let destino = datos.url || "/";
  if (action === "confirmar") destino = "/?accion=confirmar";
  if (action === "reprogramar" || action === "agendar") destino = APP_PRINCIPAL;

  e.waitUntil((async () => {
    await anotar("notificationclick", action ? `Botón “${action}” → ${destino}` : `Clic en la notificación → ${destino}`);
    const url = new URL(destino, self.location.origin);
    if (url.origin === self.location.origin) {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const propia = ventanas.find((v) => new URL(v.url).origin === self.location.origin);
      if (propia) {
        await propia.focus();
        try { await propia.navigate(url.href); } catch { /* la ventana no la controla este SW */ }
        return;
      }
    }
    await self.clients.openWindow(url.href);
  })());
});

// 3) CERRADA sin tocarla.
self.addEventListener("notificationclose", (e) => {
  e.waitUntil(anotar("notificationclose", `Se descartó “${e.notification.title}”`));
});

// 4) La suscripción cambió (caducó o el navegador la renovó): se vuelve a registrar.
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil((async () => {
    const { clave } = await (await fetch("/api/push/clave")).json();
    const nueva = await self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64aBytes(clave),
    });
    await fetch("/api/push/suscripciones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suscripcion: nueva }),
    });
    await anotar("pushsubscriptionchange", "Suscripción renovada y enviada al servidor");
  })());
});

function base64aBytes(texto) {
  const base64 = (texto + "=".repeat((4 - (texto.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
