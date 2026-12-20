// =====================================================================
// Ale Rojas · Mi look — Subproducto 4 (Unidad I): aplicación móvil
// Pensada para el celular: pantalla vertical, dedo en vez de ratón y
// acceso al hardware del teléfono (cámara, GPS, vibración, acelerómetro,
// brújula, batería, llamada, WhatsApp y menú para compartir).
// =====================================================================
import { SALON, SERVICIOS, dinero, duracion, estadoDelSalon, aviso, el } from "./salon.js";

const $ = (s) => document.querySelector(s);
const ORDEN = ["inicio", "look", "llegar", "agita", "telefono"];
let actual = "inicio";

/** Vibración corta: confirma al dedo que la acción ocurrió (sólo en teléfonos con motor de vibración). */
const vibrar = (patron = 12) => { if ("vibrate" in navigator) navigator.vibrate(patron); };

// ---------------------------------------------------------------------
// Navegación: barra inferior y gestos de deslizar
// ---------------------------------------------------------------------
function ir(destino) {
  if (!ORDEN.includes(destino) || destino === actual) return;
  const antes = ORDEN.indexOf(actual);
  actual = destino;
  document.querySelectorAll(".pantalla").forEach((p) => {
    const activa = p.id === `p-${destino}`;
    p.classList.toggle("activa", activa);
    if (activa) {
      p.classList.remove("desde-izq", "desde-der");
      p.classList.add(ORDEN.indexOf(destino) > antes ? "desde-der" : "desde-izq");
      $("#titulo").textContent = p.dataset.titulo;
      p.scrollTop = 0;
    }
  });
  document.querySelectorAll(".barra-inf button").forEach((b) => b.classList.toggle("activo", b.dataset.ir === destino));
  history.replaceState(null, "", `#${destino}`);
  vibrar(8);
}
document.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => ir(b.dataset.ir)));

// Deslizar el dedo a la izquierda o derecha cambia de sección.
let toque = null;
$("#pantallas").addEventListener("touchstart", (e) => {
  if (e.target.closest(".carrusel, .camara, .galeria")) return; // esos elementos tienen su propio deslizamiento
  toque = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
}, { passive: true });
$("#pantallas").addEventListener("touchend", (e) => {
  if (!toque) return;
  const dx = e.changedTouches[0].clientX - toque.x;
  const dy = e.changedTouches[0].clientY - toque.y;
  const rapido = Date.now() - toque.t < 600;
  toque = null;
  if (!rapido || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
  const i = ORDEN.indexOf(actual) + (dx < 0 ? 1 : -1);
  if (i >= 0 && i < ORDEN.length) ir(ORDEN[i]);
}, { passive: true });

/** Mantener presionado (long press): una acción secundaria, como en las apps del teléfono. */
function alMantener(nodo, fn, ms = 550) {
  let t;
  const cancelar = () => clearTimeout(t);
  nodo.addEventListener("touchstart", () => { t = setTimeout(() => { vibrar(30); fn(); }, ms); }, { passive: true });
  nodo.addEventListener("touchend", cancelar);
  nodo.addEventListener("touchmove", cancelar, { passive: true });
  nodo.addEventListener("contextmenu", (e) => { e.preventDefault(); fn(); }); // clic derecho en computadora
}

// ---------------------------------------------------------------------
// Inicio: estado, accesos directos y carrusel de servicios
// ---------------------------------------------------------------------
const whatsapp = (texto) => `https://wa.me/52${SALON.telefono}?text=${encodeURIComponent(texto)}`;

function pintarInicio() {
  const e = estadoDelSalon();
  $("#estado").className = `estado ${e.abierto ? "abierto" : ""}`;
  $("#estado").textContent = e.texto;
  $("#btn-whatsapp").href = whatsapp("Hola, quiero información para agendar una cita.");
  $("#carrusel").replaceChildren(...SERVICIOS.map((s) => {
    const tarjeta = el("button", { class: `servicio cat-${s.categoria.toLowerCase().replace("ñ", "n")}`, onclick: () => abrirHoja(s) },
      el("span", { class: "categoria" }, s.categoria),
      el("strong", {}, s.nombre),
      el("span", {}, s.descripcion),
      el("span", { class: "precio" }, `${dinero(s.precio)} · ${duracion(s.minutos)}`));
    alMantener(tarjeta, () => compartirTexto(`${s.nombre} en ${SALON.nombre}: ${dinero(s.precio)}. ${location.origin}`));
    return tarjeta;
  }));
}

function abrirHoja(s) {
  $("#hoja-titulo").textContent = s.nombre;
  $("#hoja-texto").textContent = `${s.descripcion}. Dura ${duracion(s.minutos)} y cuesta ${dinero(s.precio)}.`;
  $("#hoja-whatsapp").href = whatsapp(`Hola, quiero agendar: ${s.nombre} (${dinero(s.precio)}).`);
  $("#hoja").hidden = false;
  requestAnimationFrame(() => $("#hoja").classList.add("abierta"));
  vibrar(10);
}
function cerrarHoja() {
  $("#hoja").classList.remove("abierta");
  setTimeout(() => { $("#hoja").hidden = true; }, 250);
}
document.querySelectorAll("[data-cerrar-hoja]").forEach((b) => b.addEventListener("click", cerrarHoja));

async function compartirTexto(texto) {
  if (navigator.share) {
    try { await navigator.share({ title: SALON.nombre, text: texto }); } catch { /* la usuaria cerró el menú */ }
  } else {
    await navigator.clipboard?.writeText(texto).catch(() => {});
    aviso("Copiado para compartir");
  }
}

// ---------------------------------------------------------------------
// Mi look: cámara + galería guardada en IndexedDB
// ---------------------------------------------------------------------
const BD = new Promise((resolve, reject) => {
  const pet = indexedDB.open("ar-mi-look", 1);
  pet.onupgradeneeded = () => pet.result.createObjectStore("fotos", { keyPath: "id" });
  pet.onsuccess = () => resolve(pet.result);
  pet.onerror = () => reject(pet.error);
});
async function almacen(modo) { return (await BD).transaction("fotos", modo).objectStore("fotos"); }
const comoPromesa = (pet) => new Promise((ok, mal) => { pet.onsuccess = () => ok(pet.result); pet.onerror = () => mal(pet.error); });
const guardarFoto = async (blob) => comoPromesa((await almacen("readwrite")).put({ id: Date.now(), blob, fecha: new Date().toISOString() }));
const borrarFoto = async (id) => comoPromesa((await almacen("readwrite")).delete(id));
const leerFotos = async () => (await comoPromesa((await almacen("readonly")).getAll())).sort((a, b) => b.id - a.id);

let flujo = null;
let frontal = false;

async function abrirCamara() {
  if (!navigator.mediaDevices?.getUserMedia) {
    $("#nota-camara").textContent = "Este navegador no permite usar la cámara en vivo; usa «Elegir de la galería».";
    return;
  }
  cerrarCamara();
  try {
    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: frontal ? "user" : "environment", width: { ideal: 1280 } }, audio: false });
    $("#video").srcObject = flujo;
    $("#video").classList.toggle("espejo", frontal);
    await $("#video").play();
    $("#camara").classList.remove("oculto");
    $("#nota-camara").textContent = frontal ? "Cámara frontal" : "Cámara trasera";
  } catch (e) {
    $("#nota-camara").textContent = e.name === "NotAllowedError"
      ? "No diste permiso para la cámara. Puedes activarlo en los ajustes del navegador."
      : "No se encontró una cámara disponible en este dispositivo.";
  }
}
function cerrarCamara() {
  flujo?.getTracks().forEach((t) => t.stop());
  flujo = null;
  $("#camara").classList.add("oculto");
}
async function tomarFoto() {
  const v = $("#video");
  const lienzo = document.createElement("canvas");
  lienzo.width = v.videoWidth;
  lienzo.height = v.videoHeight;
  const ctx = lienzo.getContext("2d");
  if (frontal) { ctx.translate(lienzo.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(v, 0, 0);
  const blob = await new Promise((r) => lienzo.toBlob(r, "image/jpeg", 0.85));
  await guardarFoto(blob);
  vibrar([15, 40, 15]);
  aviso("Foto guardada en Mis looks");
  pintarGaleria();
}

const urls = [];
async function pintarGaleria() {
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  const fotos = await leerFotos();
  $("#conteo-looks").textContent = fotos.length ? `(${fotos.length})` : "";
  if (!fotos.length) {
    $("#galeria").replaceChildren(el("p", { class: "vacio" }, "Todavía no guardas fotos."));
    return;
  }
  $("#galeria").replaceChildren(...fotos.map((f) => {
    const url = URL.createObjectURL(f.blob);
    urls.push(url);
    const boton = el("button", { class: "foto", "aria-label": "Compartir foto", onclick: () => compartirFoto(f) },
      el("img", { src: url, alt: "Look guardado" }));
    alMantener(boton, async () => {
      if (confirm("¿Borrar esta foto?")) { await borrarFoto(f.id); pintarGaleria(); }
    });
    return boton;
  }));
}

async function compartirFoto(f) {
  const archivo = new File([f.blob], `mi-look-${f.id}.jpg`, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: "Mi look", text: `Este es el look que quiero en ${SALON.nombre}` }); } catch { /* cancelado */ }
  } else {
    aviso("Este navegador no puede compartir fotos; mantenla presionada para borrarla.");
  }
}

$("#btn-camara").addEventListener("click", abrirCamara);
$("#btn-cerrar-camara").addEventListener("click", cerrarCamara);
$("#btn-disparar").addEventListener("click", tomarFoto);
$("#btn-girar").addEventListener("click", () => { frontal = !frontal; abrirCamara(); });
$("#archivo").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  await guardarFoto(f);
  e.target.value = "";
  aviso("Foto guardada en Mis looks");
  pintarGaleria();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) cerrarCamara(); });

// ---------------------------------------------------------------------
// Cómo llegar: GPS (geolocalización) y brújula (orientación)
// ---------------------------------------------------------------------
let vigilancia = null;
function usarGPS() {
  if (!("geolocation" in navigator)) {
    $("#nota-gps").textContent = "Este dispositivo no tiene GPS disponible.";
    return;
  }
  $("#nota-gps").textContent = "Buscando señal…";
  navigator.geolocation.clearWatch(vigilancia);
  vigilancia = navigator.geolocation.watchPosition((pos) => {
    const { latitude: lat, longitude: lng, accuracy, speed } = pos.coords;
    const valores = [lat.toFixed(5), lng.toFixed(5), `± ${Math.round(accuracy)} m`, speed ? `${(speed * 3.6).toFixed(1)} km/h` : "quieto"];
    $("#datos-gps").querySelectorAll("dd").forEach((dd, i) => { dd.textContent = valores[i]; });
    const ruta = $("#btn-ruta");
    ruta.href = `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${encodeURIComponent("Ale Rojas Salón y Spa")}&travelmode=driving`;
    ruta.classList.remove("deshabilitado");
    $("#nota-gps").textContent = `Actualizado a las ${new Date().toLocaleTimeString("es-MX")}. Tu ubicación no sale del teléfono hasta que abres la ruta.`;
  }, (err) => {
    $("#nota-gps").textContent = err.code === 1 ? "No diste permiso de ubicación." : "No se pudo obtener la ubicación. Sal a un lugar abierto e inténtalo otra vez.";
  }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 });
}
$("#btn-gps").addEventListener("click", usarGPS);
$("#btn-ruta").addEventListener("click", (e) => { if (e.currentTarget.classList.contains("deshabilitado")) e.preventDefault(); });

function alOrientar(e) {
  const rumbo = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null);
  if (rumbo == null) return;
  $("#aguja").style.transform = `rotate(${-rumbo}deg)`;
}

// ---------------------------------------------------------------------
// Sorpréndeme: acelerómetro (agitar el teléfono)
// ---------------------------------------------------------------------
let ultimaSacudida = 0;
function recomendar() {
  const s = SERVICIOS[Math.floor(Math.random() * SERVICIOS.length)];
  vibrar([40, 60, 40]);
  $("#agita").classList.remove("sacudir");
  void $("#agita").offsetWidth; // reinicia la animación
  $("#agita").classList.add("sacudir");
  const caja = $("#sugerencia");
  caja.classList.remove("oculto");
  caja.replaceChildren(
    el("span", { class: "categoria" }, "Hoy te recomendamos"),
    el("strong", {}, s.nombre),
    el("span", {}, `${s.descripcion} · ${dinero(s.precio)}`),
    el("a", { class: "boton primario", href: whatsapp(`Hola, la app me recomendó: ${s.nombre}. ¿Tienen lugar?`), target: "_blank", rel: "noopener" }, "💬 Lo quiero"));
}
function alMoverse(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  const fuerza = Math.hypot(a.x, a.y, a.z);
  if (fuerza > 24 && Date.now() - ultimaSacudida > 1500) {
    ultimaSacudida = Date.now();
    recomendar();
  }
}
async function activarSensores() {
  // iPhone pide permiso explícito para el acelerómetro y la brújula.
  try {
    if (typeof DeviceMotionEvent?.requestPermission === "function" && (await DeviceMotionEvent.requestPermission()) !== "granted") throw new Error();
    if (typeof DeviceOrientationEvent?.requestPermission === "function") await DeviceOrientationEvent.requestPermission();
  } catch {
    $("#nota-agita").textContent = "Sin permiso para el sensor de movimiento. Usa «Simular sacudida».";
    return;
  }
  addEventListener("devicemotion", alMoverse);
  addEventListener("deviceorientationabsolute", alOrientar);
  addEventListener("deviceorientation", alOrientar);
  $("#btn-sensores").classList.add("oculto");
  $("#nota-agita").textContent = "Sensor activo: agita el teléfono.";
}
$("#btn-sensores").addEventListener("click", activarSensores);
$("#btn-simular").addEventListener("click", recomendar);
if (typeof DeviceMotionEvent?.requestPermission !== "function" && "ondevicemotion" in window) {
  addEventListener("devicemotion", alMoverse); // en Android no hace falta pedir permiso
  addEventListener("deviceorientationabsolute", alOrientar);
}

// ---------------------------------------------------------------------
// Mi teléfono: qué puede usar la app de este dispositivo
// ---------------------------------------------------------------------
async function pintarTelefono() {
  const tactil = navigator.maxTouchPoints > 0;
  const capacidades = [
    ["Pantalla táctil", tactil, tactil ? `${navigator.maxTouchPoints} puntos de toque` : "se usa con ratón"],
    ["Cámara", !!navigator.mediaDevices?.getUserMedia, "para Mi look"],
    ["GPS / ubicación", "geolocation" in navigator, "para Cómo llegar"],
    ["Vibración", "vibrate" in navigator, "respuesta al tocar"],
    ["Acelerómetro", "ondevicemotion" in window, "para Sorpréndeme"],
    ["Brújula / orientación", "ondeviceorientation" in window, "aguja de Cómo llegar"],
    ["Compartir del sistema", !!navigator.share, "WhatsApp, Instagram…"],
    ["Llamadas (tel:)", tactil, "botón Llamar"],
    ["Almacenamiento local", "indexedDB" in window, "fotos guardadas"],
  ];
  $("#capacidades").replaceChildren(...capacidades.map(([n, ok, d]) =>
    el("li", { class: ok ? "si" : "no" }, el("span", {}, ok ? "✓" : "✕"), el("div", {}, el("strong", {}, n), el("small", {}, d)))));

  const datos = [
    ["Pantalla", `${screen.width} × ${screen.height} px · densidad ${devicePixelRatio}x`],
    ["Orientación", screen.orientation?.type?.startsWith("landscape") ? "horizontal" : "vertical"],
    ["Tema del sistema", matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro"],
    ["Abierta como", matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "app instalada" : "página del navegador"],
    ["Red", navigator.connection ? `${navigator.connection.effectiveType || "?"}${navigator.connection.saveData ? " · ahorro de datos" : ""}` : (navigator.onLine ? "en línea" : "sin conexión")],
  ];
  if (navigator.getBattery) {
    const b = await navigator.getBattery().catch(() => null);
    if (b) datos.push(["Batería", `${Math.round(b.level * 100)} %${b.charging ? " · cargando" : ""}`]);
  }
  if (navigator.deviceMemory) datos.push(["Memoria", `≈ ${navigator.deviceMemory} GB`]);
  $("#datos-equipo").replaceChildren(...datos.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
}
screen.orientation?.addEventListener("change", pintarTelefono);

let eventoInstalar = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  eventoInstalar = e;
  $("#btn-instalar").classList.remove("oculto");
});
$("#btn-instalar").addEventListener("click", async () => {
  if (!eventoInstalar) return;
  eventoInstalar.prompt();
  await eventoInstalar.userChoice;
  eventoInstalar = null;
  $("#btn-instalar").classList.add("oculto");
});

// ---------------------------------------------------------------------
// En computadora: código QR para abrir la app en el celular
// ---------------------------------------------------------------------
function pintarQR() {
  const url = location.origin;
  $("#url-app").textContent = url.replace(/^https?:\/\//, "");
  if (typeof qrcode !== "function") return;
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  $("#qr").innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); // SVG generado por la librería, sin datos del usuario
}

// ---------------------------------------------------------------------
pintarInicio();
pintarGaleria();
pintarTelefono();
pintarQR();
document.querySelector("#p-inicio").classList.add("activa");
const inicial = location.hash.slice(1);
if (ORDEN.includes(inicial)) ir(inicial);
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
