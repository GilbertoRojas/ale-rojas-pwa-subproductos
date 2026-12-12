// =====================================================================
// Ale Rojas · Mi cita — Subproducto 5 (Unidad I): aplicación multiplataforma
//
// Un solo código base (HTML, CSS y JavaScript) que se ejecuta en:
//   · la web (cualquier navegador, publicada en Render),
//   · Android (APK que genera Capacitor),
//   · iPhone y iPad (proyecto de Xcode que genera Capacitor),
//   · Windows, macOS y Linux (instalada como PWA desde Chrome o Edge).
//
// Ionic aporta los componentes visuales y adapta su estilo a cada sistema
// (Material Design en Android, Cupertino en iOS). Capacitor da una sola API
// para las funciones del dispositivo (almacenamiento, compartir, vibración,
// información del equipo) y la traduce a la API nativa de cada plataforma.
// =====================================================================
import "@ionic/core/css/ionic.bundle.css";
import "./estilos.css";

import { initialize, getPlatforms, isPlatform, alertController, toastController } from "@ionic/core/components";
import { Capacitor } from "@capacitor/core";
import { Device } from "@capacitor/device";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { addIcons } from "ionicons";
import { defineCustomElement as defineIonIcon } from "ionicons/components/ion-icon.js";
import {
  sparklesOutline, calendarOutline, listOutline, phonePortraitOutline, checkmarkCircleOutline,
  shareSocialOutline, pulseOutline, batteryHalfOutline, downloadOutline, trashOutline,
  globeOutline, logoAndroid, logoApple, desktopOutline, timeOutline, cashOutline, closeCircleOutline,
} from "ionicons/icons";

import { SERVICIOS, HORARIO, DIAS, dinero, duracion, ahoraEnSalon, estadoDelSalon, el } from "./salon.js";

// ---------- 1. Estilo de interfaz: automático o forzado ----------
const MODOS = ["md", "ios"];
const modoGuardado = (() => {
  const url = new URLSearchParams(location.search).get("modo");
  if (MODOS.includes(url)) return url;
  try { return localStorage.getItem("ar-modo"); } catch { return null; }
})();
initialize(MODOS.includes(modoGuardado) ? { mode: modoGuardado } : {});

// Componentes de Ionic que usa la app (se cargan sólo los necesarios).
const componentes = import.meta.glob(
  "/node_modules/@ionic/core/components/ion-{app,split-pane,menu,header,toolbar,title,content,list,list-header,item,label,note,tabs,tab,tab-bar,tab-button,chip,searchbar,segment,segment-button,segment-view,card,card-content,card-header,card-title,card-subtitle,select,select-option,select-popover,action-sheet,input,datetime,button,badge,item-sliding,item-options,item-option,alert,toast,buttons,picker,picker-column,picker-column-option,popover,backdrop,ripple-effect,spinner,text}.js",
  { eager: true },
);
for (const m of Object.values(componentes)) m.defineCustomElement?.();
defineIonIcon();
addIcons({
  "sparkles-outline": sparklesOutline, "calendar-outline": calendarOutline, "list-outline": listOutline,
  "phone-portrait-outline": phonePortraitOutline, "checkmark-circle-outline": checkmarkCircleOutline,
  "share-social-outline": shareSocialOutline, "pulse-outline": pulseOutline,
  "battery-half-outline": batteryHalfOutline, "download-outline": downloadOutline,
  "trash-outline": trashOutline, "globe-outline": globeOutline, "logo-android": logoAndroid,
  "logo-apple": logoApple, "desktop-outline": desktopOutline, "time-outline": timeOutline,
  "cash-outline": cashOutline, "close-circle-outline": closeCircleOutline,
});

const $ = (sel) => document.querySelector(sel);
const URL_WEB = "https://ale-rojas-multiplataforma.onrender.com";
const URL_APK = "https://github.com/GilbertoRojas/ale-rojas-pwa-subproductos/releases/download/apk-multiplataforma/ale-rojas-mi-cita.apk";

async function avisar(texto, color = "dark") {
  const t = await toastController.create({ message: texto, duration: 2600, color, position: "bottom" });
  await t.present();
}

// ---------- 2. Detectar la plataforma ----------
const NOMBRE_SO = { android: "Android", ios: "iOS", windows: "Windows", mac: "macOS", unknown: "Otro" };

async function detectarPlataforma() {
  const info = await Device.getInfo().catch(() => ({}));
  const nativa = Capacitor.isNativePlatform();
  let so = NOMBRE_SO[info.operatingSystem] || "Otro";
  if (so === "Otro" && /CrOS/.test(navigator.userAgent)) so = "ChromeOS";
  else if (so === "Otro" && /Linux/.test(navigator.userAgent)) so = "Linux";
  if (so === "iOS" && /iPad/.test(navigator.userAgent + (info.model || ""))) so = "iPadOS";
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const modo = document.documentElement.getAttribute("mode") || "md";
  const pc = ["Windows", "macOS", "Linux", "ChromeOS"].includes(so) && !isPlatform("ipad");
  const tipo = pc ? "Computadora" : isPlatform("tablet") || so === "iPadOS" ? "Tableta" : "Celular";
  // En la web el navegador sólo da pistas; en Android/iOS Capacitor lee los datos reales del equipo.
  let version = String(info.osVersion || "").match(/\d+(?:[._]\d+)*/)?.[0]?.replace(/_/g, ".") || "";
  if (so === "Windows" && !nativa) version = ""; // Windows 11 también se reporta como 10.0
  return {
    capacitor: Capacitor.getPlatform(), // "web" | "android" | "ios"
    nativa, so, version, modelo: nativa ? info.model || "" : "",
    fabricante: nativa ? info.manufacturer || "" : "", webview: info.webViewVersion || "",
    instalada, modo, tipo, plataformasIonic: getPlatforms(window),
  };
}

function textoDestino(p) {
  if (p.nativa) return `App nativa de ${p.so}`;
  if (p.instalada) return `App instalada en ${p.so}`;
  return `Navegador en ${p.so}`;
}

function pintarPlataforma(p) {
  const estilo = p.modo === "ios" ? "Cupertino" : "Material";
  document.querySelectorAll(".chip-plataforma").forEach((c) => { c.textContent = `${p.so} · ${estilo}`; });
  $("#plataforma-titulo").textContent = textoDestino(p);

  const filas = [
    ["Capacitor.getPlatform()", p.capacitor],
    ["Sistema operativo", [p.so, p.version].filter(Boolean).join(" ")],
    ["Tipo de equipo", p.tipo],
    ["Modelo", [p.fabricante, p.modelo].filter(Boolean).join(" ") || "Sólo disponible en la app instalada (Android o iOS)"],
    ["Motor web", p.webview ? `Versión ${p.webview}` : "—"],
    ["¿Instalada?", p.nativa ? "Sí, como app nativa" : p.instalada ? "Sí, como PWA" : "No, en el navegador"],
    ["Estilo de Ionic", p.modo === "ios" ? "ios (Cupertino, estilo iPhone)" : "md (Material Design, estilo Android)"],
    ["Plataformas que detecta Ionic", p.plataformasIonic.join(", ")],
  ];
  const lista = $("#datos-plataforma");
  lista.replaceChildren(...filas.map(([k, v]) =>
    el("ion-item", {}, el("ion-label", {}, el("p", {}, k), el("h3", {}, v)))));

  const actual = p.nativa ? p.capacitor : p.instalada && !["Android", "iOS", "iPadOS"].includes(p.so) ? "escritorio" : "web";
  const destinos = [
    ["web", "globe-outline", "Web", "Cualquier navegador, sin instalar nada.", URL_WEB],
    ["android", "logo-android", "Android", "APK generado por Capacitor con el mismo código.", URL_APK],
    ["ios", "logo-apple", "iPhone y iPad", "Proyecto de Xcode generado por Capacitor (se compila en una Mac). También se agrega a la pantalla de inicio desde Safari.", null],
    ["escritorio", "desktop-outline", "Windows, macOS y Linux", "Se instala como aplicación desde Chrome o Edge (PWA).", null],
  ];
  $("#destinos").replaceChildren(...destinos.map(([id, icono, titulo, texto, enlace]) => {
    const item = el("ion-item", enlace ? { href: enlace, target: "_blank", rel: "noopener", detail: "true" } : {},
      el("ion-icon", { slot: "start", name: icono }),
      el("ion-label", { class: "ion-text-wrap" }, el("h3", {}, titulo), el("p", {}, texto)),
      id === actual ? el("ion-badge", { slot: "end", color: "success" }, "Estás aquí") : null);
    return item;
  }));

  $("#modo").value = MODOS.includes(modoGuardado) ? modoGuardado : "auto";
}

// ---------- 3. Servicios ----------
let categoria = "Todas", busqueda = "";

function pintarServicios() {
  const texto = busqueda.trim().toLowerCase();
  const visibles = SERVICIOS.filter((s) =>
    (categoria === "Todas" || s.categoria === categoria) &&
    (!texto || `${s.nombre} ${s.descripcion}`.toLowerCase().includes(texto)));
  const lista = $("#lista-servicios");
  if (!visibles.length) {
    lista.replaceChildren(el("ion-item", {}, el("ion-label", {}, "No hay servicios con ese nombre.")));
    return;
  }
  lista.replaceChildren(...visibles.map((s) =>
    el("ion-item", { button: "true", detail: "true", onclick: () => reservarServicio(s.id) },
      el("ion-label", { class: "ion-text-wrap" },
        el("h2", {}, s.nombre),
        el("p", {}, s.descripcion),
        el("p", { class: "detalle" }, `${s.categoria} · ${duracion(s.minutos)}`)),
      el("ion-note", { slot: "end", class: "precio" }, dinero(s.precio)))));
}

function reservarServicio(id) {
  $("#servicio").value = String(id);
  $("#pestanas").select("reservar");
  pintarHoras();
}

// ---------- 4. Reservar ----------
const aMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
let horaElegida = null;
let citas = [];

function sumarDias(fechaISO, dias) {
  const d = new Date(`${fechaISO}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

function fechaElegida() {
  const v = $("#fecha").value;
  return (Array.isArray(v) ? v[0] : v || ahoraEnSalon().fecha).slice(0, 10);
}

function horariosLibres(fecha, servicio) {
  const dia = new Date(`${fecha}T12:00:00`).getDay();
  const [abre, cierra] = HORARIO[dia].map(aMin);
  const hoy = ahoraEnSalon();
  const ocupadas = citas.filter((c) => c.fecha === fecha)
    .map((c) => [aMin(c.hora), aMin(c.hora) + c.minutos]);
  const libres = [];
  for (let ini = abre; ini + servicio.minutos <= cierra; ini += 30) {
    const fin = ini + servicio.minutos;
    if (fecha === hoy.fecha && ini < hoy.minutos + 30) continue;
    if (ocupadas.some(([a, b]) => ini < b && fin > a)) continue;
    libres.push(aHora(ini));
  }
  return libres;
}

function pintarHoras() {
  const servicio = SERVICIOS.find((s) => s.id === Number($("#servicio").value));
  const contenedor = $("#horas");
  horaElegida = null;
  actualizarBoton();
  if (!servicio) {
    contenedor.replaceChildren();
    $("#nota-horas").textContent = "Elige un servicio para ver las horas disponibles.";
    return;
  }
  const fecha = fechaElegida();
  const libres = horariosLibres(fecha, servicio);
  const dia = new Date(`${fecha}T12:00:00`).getDay();
  $("#nota-horas").textContent = libres.length
    ? `${DIAS[dia]}: el salón abre de ${HORARIO[dia][0]} a ${HORARIO[dia][1]}. ${servicio.nombre} dura ${duracion(servicio.minutos)}.`
    : "Ya no quedan horas libres ese día. Prueba con otro.";
  contenedor.replaceChildren(...libres.map((h) =>
    el("ion-chip", { outline: "true", onclick: (e) => elegirHora(h, e.currentTarget) },
      el("ion-icon", { name: "time-outline" }), el("ion-label", {}, h))));
}

function elegirHora(hora, chip) {
  horaElegida = hora;
  document.querySelectorAll("#horas ion-chip").forEach((c) => {
    const elegido = c === chip;
    c.outline = !elegido;
    c.color = elegido ? "primary" : undefined;
  });
  actualizarBoton();
}

function actualizarBoton() {
  $("#confirmar").disabled = !($("#servicio").value && horaElegida);
}

async function confirmar() {
  const servicio = SERVICIOS.find((s) => s.id === Number($("#servicio").value));
  const nombre = String($("#nombre").value || "").trim();
  const telefono = String($("#telefono").value || "").replace(/\D/g, "");
  if (nombre.length < 2) return avisar("Escribe tu nombre.", "warning");
  if (telefono.length !== 10) return avisar("El teléfono debe tener 10 dígitos.", "warning");
  const fecha = fechaElegida();
  const alerta = await alertController.create({
    header: "¿Confirmar cita?",
    message: `${servicio.nombre} · ${fecha} a las ${horaElegida} · ${dinero(servicio.precio)}`,
    buttons: [
      { text: "Cancelar", role: "cancel" },
      { text: "Confirmar", role: "confirm" },
    ],
  });
  await alerta.present();
  const { role } = await alerta.onDidDismiss();
  if (role !== "confirm") return;
  citas.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    servicioId: servicio.id, servicio: servicio.nombre, minutos: servicio.minutos, precio: servicio.precio,
    fecha, hora: horaElegida, nombre, telefono, creada: new Date().toISOString(),
  });
  await guardarCitas();
  Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
  await avisar("Cita guardada en este dispositivo.", "success");
  pintarHoras();
  $("#pestanas").select("citas");
}

// ---------- 5. Mis citas (Capacitor Preferences) ----------
async function cargarCitas() {
  const { value } = await Preferences.get({ key: "citas" });
  try { citas = JSON.parse(value || "[]"); } catch { citas = []; }
}
async function guardarCitas() {
  citas.sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
  await Preferences.set({ key: "citas", value: JSON.stringify(citas) });
  pintarCitas();
}

function pintarCitas() {
  const lista = $("#lista-citas");
  const badge = $("#badge-citas");
  badge.textContent = String(citas.length);
  badge.classList.toggle("oculto", citas.length === 0);
  $("#ayuda-citas").classList.toggle("oculto", citas.length === 0);
  if (!citas.length) {
    lista.replaceChildren(el("ion-item", {}, el("ion-label", { class: "ion-text-wrap" },
      el("h3", {}, "Todavía no tienes citas"),
      el("p", {}, "Ve a Servicios o Reservar para apartar una."))));
    return;
  }
  lista.replaceChildren(...citas.map((c) => {
    const dia = DIAS[new Date(`${c.fecha}T12:00:00`).getDay()];
    return el("ion-item-sliding", {},
      el("ion-item", {},
        el("ion-label", { class: "ion-text-wrap" },
          el("h2", {}, c.servicio),
          el("p", {}, `${dia} ${c.fecha} · ${c.hora} · ${duracion(c.minutos)}`),
          el("p", {}, `${c.nombre} · ${dinero(c.precio)}`)),
        el("ion-button", { slot: "end", fill: "clear", color: "danger", "aria-label": "Cancelar cita", onclick: () => cancelar(c.id) },
          el("ion-icon", { slot: "icon-only", name: "trash-outline" }))),
      el("ion-item-options", { side: "end" },
        el("ion-item-option", { color: "danger", onclick: () => cancelar(c.id) }, "Cancelar")));
  }));
}

async function cancelar(id) {
  citas = citas.filter((c) => c.id !== id);
  await guardarCitas();
  pintarHoras();
  avisar("Cita cancelada.");
}

// ---------- 6. Funciones del dispositivo (una API, varias plataformas) ----------
function resultado(texto) { $("#resultado-funcion").textContent = texto; }

async function compartir() {
  const datos = { title: "Ale Rojas · Mi cita", text: "Agenda en Ale Rojas · Salón y Spa desde cualquier dispositivo.", url: URL_WEB };
  const { value: puede } = await Share.canShare().catch(() => ({ value: false }));
  if (puede) {
    try { await Share.share(datos); resultado("Share.share() abrió el menú para compartir del sistema."); }
    catch { resultado("Se cerró el menú para compartir."); }
    return;
  }
  await navigator.clipboard?.writeText(URL_WEB).catch(() => {});
  resultado("Este navegador no tiene menú para compartir; el enlace se copió al portapapeles.");
}

async function vibrar() {
  if (!Capacitor.isNativePlatform() && !("vibrate" in navigator)) {
    resultado("Haptics.vibrate(): este equipo no tiene motor de vibración (por ejemplo, una computadora).");
    return;
  }
  await Haptics.vibrate({ duration: 300 }).catch(() => {});
  resultado("Haptics.vibrate(): el dispositivo vibró 300 ms.");
}

async function bateria() {
  try {
    const b = await Device.getBatteryInfo();
    if (b.batteryLevel === undefined || b.batteryLevel === null) throw new Error();
    resultado(`Device.getBatteryInfo(): ${Math.round(b.batteryLevel * 100)} %${b.isCharging ? ", cargando" : ""}.`);
  } catch {
    resultado("Device.getBatteryInfo(): este navegador no da el nivel de batería.");
  }
}

let eventoInstalar = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  eventoInstalar = e;
  $("#btn-instalar").classList.remove("oculto");
});
async function instalar() {
  if (!eventoInstalar) return;
  eventoInstalar.prompt();
  const { outcome } = await eventoInstalar.userChoice;
  resultado(outcome === "accepted" ? "La app se instaló en este equipo." : "Se canceló la instalación.");
  eventoInstalar = null;
  $("#btn-instalar").classList.add("oculto");
}

// ---------- 7. Arranque ----------
async function iniciar() {
  const estado = estadoDelSalon();
  $("#estado-salon").textContent = estado.texto;

  // Servicios
  $("#categorias").addEventListener("ionChange", (e) => { categoria = e.detail.value; pintarServicios(); });
  $("#buscar").addEventListener("ionInput", (e) => { busqueda = e.detail.value || ""; pintarServicios(); });
  pintarServicios();

  // Reservar
  const select = $("#servicio");
  select.replaceChildren(...SERVICIOS.map((s) =>
    el("ion-select-option", { value: String(s.id) }, `${s.nombre} · ${dinero(s.precio)}`)));
  select.addEventListener("ionChange", pintarHoras);
  const hoy = ahoraEnSalon().fecha;
  const fecha = $("#fecha");
  fecha.min = hoy;
  fecha.max = sumarDias(hoy, 30);
  fecha.value = hoy;
  fecha.addEventListener("ionChange", pintarHoras);
  $("#confirmar").addEventListener("click", confirmar);

  // Citas guardadas
  await cargarCitas();
  pintarCitas();
  pintarHoras();

  // Plataforma
  pintarPlataforma(await detectarPlataforma());
  $("#modo").addEventListener("ionChange", (e) => {
    const v = e.detail.value;
    try { v === "auto" ? localStorage.removeItem("ar-modo") : localStorage.setItem("ar-modo", v); } catch {}
    const url = new URL(location.href);
    url.searchParams.delete("modo");
    url.hash = "plataforma";
    location.replace(url);
  });
  $("#btn-compartir").addEventListener("click", compartir);
  $("#btn-vibrar").addEventListener("click", vibrar);
  $("#btn-bateria").addEventListener("click", bateria);
  $("#btn-instalar").addEventListener("click", instalar);

  // Menú lateral (pantallas anchas) y pestañas
  const tabs = $("#pestanas");
  document.querySelectorAll("#menu-lista ion-item").forEach((item) =>
    item.addEventListener("click", () => tabs.select(item.dataset.tab)));
  tabs.addEventListener("ionTabsDidChange", (e) => {
    document.querySelectorAll("#menu-lista ion-item").forEach((item) =>
      item.classList.toggle("activo", item.dataset.tab === e.detail.tab));
  });
  const inicial = location.hash.slice(1);
  await customElements.whenDefined("ion-tabs");
  const primera = ["servicios", "reservar", "citas", "plataforma"].includes(inicial) ? inicial : "servicios";
  await tabs.select(primera);
  document.querySelectorAll("#menu-lista ion-item").forEach((item) =>
    item.classList.toggle("activo", item.dataset.tab === primera));

  // Sin conexión: service worker sólo en la web (en Android/iOS los archivos ya vienen dentro de la app)
  if (!Capacitor.isNativePlatform() && "serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  addEventListener("offline", () => avisar("Sin conexión: la app sigue funcionando.", "medium"));
  addEventListener("online", () => avisar("Conexión recuperada.", "success"));
}

iniciar();
