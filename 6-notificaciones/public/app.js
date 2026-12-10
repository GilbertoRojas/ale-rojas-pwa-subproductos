import { SERVICIOS, vigilarConexion, aviso, el, horaCorta } from "/salon.js";

const { Bitacora } = window;
const $ = (id) => document.getElementById(id);
let registro = null;
let suscripcion = null;
let claveServidor = null;

// ---------------- utilidades ----------------
function base64aBytes(texto) {
  const base64 = (texto + "=".repeat((4 - (texto.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
const bytesABase64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function estado(id, clase, texto) {
  $(id).replaceChildren(el("i", { class: `punto punto--${clase}` }), texto);
}

async function api(ruta, opciones = {}) {
  const respuesta = await fetch(ruta, {
    ...opciones,
    headers: { "Content-Type": "application/json", ...(opciones.headers || {}) },
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok && respuesta.status !== 202) throw new Error(datos.error || datos.motivo || `Error ${respuesta.status}`);
  return datos;
}

// ---------------- paso 1: compatibilidad ----------------
const SOPORTE = {
  "Contexto seguro (HTTPS)": window.isSecureContext,
  "Service worker": "serviceWorker" in navigator,
  "API Notification": "Notification" in window,
  "API Push (PushManager)": "PushManager" in window,
};
function pintarSoporte() {
  $("soporte").replaceChildren(...Object.entries(SOPORTE).map(([nombre, ok]) =>
    el("li", {}, el("i", { class: `punto punto--${ok ? "ok" : "mal"}` }), `${nombre}: ${ok ? "sí" : "no"}`)));
  const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (esIOS && !instalada) {
    $("notaIOS").textContent = "En iPhone (iOS 16.4 o más) primero agrega esta app a la pantalla de inicio: Compartir → Agregar a inicio, y ábrela desde el ícono.";
  }
}

// ---------------- paso 2: permiso ----------------
function pintarPermiso() {
  if (!("Notification" in window)) { estado("estPermiso", "mal", "No disponible"); $("botonPermiso").disabled = true; return; }
  const p = Notification.permission;
  const textos = { granted: ["ok", "Concedido"], denied: ["mal", "Bloqueado por ti"], default: ["aviso", "Sin decidir"] };
  estado("estPermiso", ...textos[p]);
  $("botonPermiso").disabled = p !== "default";
  $("botonPermiso").textContent = p === "granted" ? "Permiso concedido" : p === "denied" ? "Bloqueado" : "Permitir notificaciones";
}

$("botonPermiso").addEventListener("click", async () => {
  const resultado = await Notification.requestPermission();
  pintarPermiso();
  aviso(resultado === "granted" ? "¡Listo! Ya puedes recibir avisos" : "No se concedió el permiso");
});

// ---------------- paso 3: suscripción ----------------
function pintarSuscripcion() {
  const activa = Boolean(suscripcion);
  estado("estSuscripcion", activa ? "ok" : "aviso", activa ? "Suscrito en este navegador" : "Sin suscripción");
  $("botonSuscribir").classList.toggle("oculto", activa);
  $("botonCancelar").classList.toggle("oculto", !activa);
  document.querySelectorAll(".requiere-sus").forEach((b) => { b.disabled = !activa; });
  const caja = $("datosSuscripcion");
  caja.classList.toggle("oculto", !activa);
  if (activa) {
    const json = suscripcion.toJSON();
    caja.textContent = `servicio push: ${new URL(json.endpoint).host}\n` +
      `endpoint: …${json.endpoint.slice(-32)}\n` +
      `p256dh: ${json.keys.p256dh.length} caracteres · auth: ${json.keys.auth.length} caracteres`;
    caja.style.whiteSpace = "pre-wrap";
  }
}

async function suscribir() {
  if (Notification.permission !== "granted") {
    const resultado = await Notification.requestPermission();
    pintarPermiso();
    if (resultado !== "granted") throw new Error("Sin permiso no hay notificaciones");
  }
  suscripcion = await registro.pushManager.subscribe({
    userVisibleOnly: true,                              // cada push debe mostrar una notificación
    applicationServerKey: base64aBytes(claveServidor),  // llave pública VAPID del servidor
  });
  await api("/api/push/suscripciones", { method: "POST", body: { suscripcion } });
  await Bitacora.agregar({ tipo: "página", detalle: `pushManager.subscribe() → ${new URL(suscripcion.endpoint).host}; suscripción guardada en el servidor` });
}

$("botonSuscribir").addEventListener("click", async () => {
  try {
    await suscribir();
    aviso("Suscripción lista");
  } catch (e) {
    aviso(e.message);
  }
  pintarSuscripcion();
});

$("botonCancelar").addEventListener("click", async () => {
  const endpoint = suscripcion.endpoint;
  await suscripcion.unsubscribe();
  await api("/api/push/suscripciones", { method: "DELETE", body: { endpoint } }).catch(() => {});
  await Bitacora.agregar({ tipo: "página", detalle: "unsubscribe(): el servidor ya no puede mandar avisos a este navegador" });
  suscripcion = null;
  pintarSuscripcion();
  aviso("Suscripción cancelada");
});

/** Al abrir la app: si ya había suscripción, se confirma con el servidor.
 *  Si el servidor cambió de llaves, se rehace la suscripción. */
async function sincronizar() {
  suscripcion = await registro.pushManager.getSubscription();
  if (!suscripcion) return;
  const claveActual = suscripcion.options?.applicationServerKey;
  if (claveActual && bytesABase64(claveActual) !== claveServidor) {
    await suscripcion.unsubscribe();
    suscripcion = null;
    if (Notification.permission === "granted") await suscribir();
    return;
  }
  await api("/api/push/suscripciones", { method: "POST", body: { suscripcion } }).catch(() => {});
}

// ---------------- pruebas ----------------
function opcionesDeEjemplo() {
  return {
    body: "Tu cita de mañana sigue en pie. Te esperamos 10 minutos antes.",
    icon: "/iconos/icono-192.png",
    badge: "/iconos/insignia-96.png",
    tag: "local",
    vibrate: [120, 60, 120],
    data: { url: "/?desde=local" },
    actions: [{ action: "confirmar", title: "Confirmar" }],
  };
}

$("botonLocal").addEventListener("click", async () => {
  if (Notification.permission !== "granted") {
    await Notification.requestPermission();
    pintarPermiso();
    if (Notification.permission !== "granted") return aviso("Primero permite las notificaciones");
  }
  await registro.showNotification("Ale Rojas · Aviso local", opcionesDeEjemplo());
  await Bitacora.agregar({ tipo: "página", detalle: "registration.showNotification() sin pasar por el servidor" });
  $("resultado").textContent = "Notificación local mostrada.";
});

async function pedirPush(tipo, extra = {}) {
  try {
    const r = await api("/api/push/enviar", { method: "POST", body: { endpoint: suscripcion.endpoint, tipo, ...extra } });
    $("resultado").textContent = r.programada
      ? `El servidor mandará el recordatorio en ${r.segundos} s. Puedes cerrar la pestaña o minimizar el navegador.`
      : `El servicio push aceptó el mensaje (HTTP ${r.estado}). Debe aparecer en unos segundos.`;
  } catch (e) {
    $("resultado").textContent = `No se pudo: ${e.message}`;
    if (/suscr/i.test(e.message)) { suscripcion = null; pintarSuscripcion(); }
  }
}
$("botonPush").addEventListener("click", () => pedirPush("prueba"));
$("botonPromo").addEventListener("click", () => pedirPush("promocion"));
$("botonRecordatorio").addEventListener("click", () => {
  const servicio = SERVICIOS.find((s) => String(s.id) === $("servicio").value)?.nombre;
  pedirPush("recordatorio", { segundos: 10, servicio, hora: $("hora").value });
});

// ---------------- bitácora ----------------
async function pintarBitacora() {
  const eventos = await Bitacora.leer().catch(() => []);
  $("bitacora").replaceChildren(...(eventos.length
    ? eventos.map((e) => el("li", {}, el("time", {}, horaCorta(new Date(e.t))), el("b", {}, `[${e.tipo}]`), el("span", {}, e.detalle)))
    : [el("li", { class: "vacio" }, "Sin eventos todavía.")]));
}
Bitacora.canal?.addEventListener("message", pintarBitacora);
$("botonLimpiar").addEventListener("click", () => Bitacora.limpiar().then(pintarBitacora));
navigator.serviceWorker?.addEventListener("message", pintarBitacora);

// ---------------- llegada desde una notificación ----------------
function pintarAccion() {
  const p = new URLSearchParams(location.search);
  const textos = {
    confirmar: "Confirmaste tu cita desde el botón de la notificación. ¡Te esperamos!",
  };
  const desde = { push: "Abriste la app tocando la notificación push de prueba.", recordatorio: "Abriste la app desde el recordatorio de cita.", local: "Abriste la app desde la notificación local.", promocion: "Abriste la app desde la promoción." };
  const texto = textos[p.get("accion")] || desde[p.get("desde")];
  if (texto) { $("bandaAccion").textContent = texto; $("bandaAccion").classList.add("visible"); }
}

// ---------------- inicio ----------------
$("servicio").replaceChildren(...SERVICIOS.map((s) => el("option", { value: s.id }, s.nombre)));
$("servicio").value = "7";
$("opciones").textContent = "registration.showNotification(titulo, " + JSON.stringify(opcionesDeEjemplo(), null, 2) + ")\n\n" +
  "// En los push del servidor también se usan:\n// requireInteraction: true  → el recordatorio no se oculta solo\n// image: \"/iconos/promo-unas.png\" → imagen grande de la promoción\n// renotify: true → vuelve a sonar aunque se repita el tag";
pintarSoporte();
pintarPermiso();
pintarAccion();
vigilarConexion();
pintarBitacora();

if (SOPORTE["Service worker"]) {
  registro = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  registro = await navigator.serviceWorker.getRegistration();
  if (SOPORTE["API Push (PushManager)"]) {
    try {
      claveServidor = (await api("/api/push/clave")).clave;
      await sincronizar();
    } catch {
      $("resultado").textContent = "No se pudo contactar al servidor (¿sin conexión?).";
    }
  }
}
pintarSuscripcion();
if (!claveServidor) $("botonSuscribir").disabled = true;
