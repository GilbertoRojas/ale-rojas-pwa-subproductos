import { SERVICIOS, HORARIO, DIAS, duracion, estadoDelSalon, ahoraEnSalon,
  vigilarConexion, aviso, el, horaCorta } from "/salon.js";

const { Bitacora } = window;
const CLAVE_VERSION = "ar-horarios-version-sw";
let version = Number(localStorage.getItem(CLAVE_VERSION) || 1);
let registro = null;
let pediActivar = false;
let recargando = false;

const $ = (id) => document.getElementById(id);
const versionDe = (w) => (w ? new URL(w.scriptURL).searchParams.get("v") || "1" : null);

// ---------------- contenido del salón ----------------
function pintarSalon() {
  const hoy = ahoraEnSalon().dia;
  $("tablaHorario").replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map((d) =>
    el("tr", {}, el("td", { class: d === hoy ? "hoy" : "" }, DIAS[d]),
      el("td", { class: d === hoy ? "hoy" : "" }, `${HORARIO[d][0]} – ${HORARIO[d][1]}`))));
  const estado = estadoDelSalon();
  $("estadoSalon").textContent = estado.texto;
  $("estadoSalon").className = "chip " + (estado.abierto ? "chip--ok" : "chip--dorado");
  $("tablaServicios").replaceChildren(...SERVICIOS.map((s) =>
    el("tr", {}, el("td", {}, s.nombre), el("td", {}, s.categoria), el("td", {}, duracion(s.minutos)))));
}

async function pintarAvisos() {
  try {
    const respuesta = await fetch("/datos/avisos.json");
    const datos = await respuesta.json();
    const fuente = respuesta.headers.get("X-Servido-Por");
    $("fuenteAvisos").textContent = fuente === "cache"
      ? "Mostrando la copia guardada por el service worker (no hay conexión)."
      : fuente === "red" ? "Traídos de la red por el service worker (estrategia: red primero)."
        : "Traídos de la red (el service worker todavía no controla esta pestaña).";
    $("avisos").replaceChildren(...datos.avisos.map((a) =>
      el("article", { class: "tarjeta aviso-salon" }, el("h3", {}, a.titulo), el("p", { class: "pequeno", style: "margin:0" }, a.texto))));
  } catch {
    $("fuenteAvisos").textContent = "No se pudieron cargar los avisos.";
  }
}

// ---------------- estado del service worker ----------------
const PASOS = ["registro", "install", "waiting", "activate", "control"];

function pasoActual() {
  if (!registro) return null;
  if (registro.installing) return "install";
  if (registro.waiting) return "waiting";
  if (registro.active && navigator.serviceWorker.controller) return "control";
  if (registro.active) return "activate";
  return "registro";
}

function pintarTrabajador(id, w) {
  const caja = $(id);
  caja.classList.toggle("tiene", Boolean(w));
  caja.querySelector("span").textContent = w ? `versión ${versionDe(w)} · ${w.state}` : "—";
}

function pintarEstado() {
  const actual = pasoActual();
  const indice = PASOS.indexOf(actual);
  document.querySelectorAll("#ciclo li").forEach((li) => {
    const i = PASOS.indexOf(li.dataset.paso);
    const saltado = li.dataset.paso === "waiting" && actual === "control";
    li.classList.toggle("actual", i === indice);
    li.classList.toggle("hecho", i < indice && !saltado);
  });
  pintarTrabajador("wInstalando", registro?.installing);
  pintarTrabajador("wEspera", registro?.waiting);
  pintarTrabajador("wActivo", registro?.active);

  const controlador = navigator.serviceWorker.controller;
  $("chipControl").textContent = controlador ? `SW v${versionDe(controlador)} controla esta pestaña` : "Sin SW controlando";
  $("chipControl").className = "chip " + (controlador ? "chip--ok" : "chip--dorado");

  const hayEspera = Boolean(registro?.waiting);
  $("bandaActualizar").classList.toggle("visible", hayEspera);
  $("botonActualizar").disabled = !hayEspera;
}

function vigilar(reg) {
  const seguir = (w) => w && w.addEventListener("statechange", () => { pintarEstado(); pintarBitacora(); });
  [reg.installing, reg.waiting, reg.active].forEach(seguir);
  reg.addEventListener("updatefound", () => { seguir(reg.installing); pintarEstado(); });
}

async function registrar() {
  if (!("serviceWorker" in navigator)) {
    $("resultado").textContent = "Este navegador no soporta service workers.";
    return;
  }
  registro = await navigator.serviceWorker.register(`/sw.js?v=${version}`, { scope: "/" });
  vigilar(registro);
  pintarEstado();
}

navigator.serviceWorker?.addEventListener("controllerchange", () => {
  pintarEstado();
  pintarAvisos();
  if (pediActivar && !recargando) {
    recargando = true;
    aviso("Versión nueva activa: recargando…");
    setTimeout(() => location.reload(), 700);
  }
});

// ---------------- botones ----------------
$("botonNuevaVersion").addEventListener("click", async () => {
  version += 1;
  localStorage.setItem(CLAVE_VERSION, String(version));
  await Bitacora.agregar({ tipo: "página", detalle: `Registro /sw.js?v=${version} (versión nueva del script)`, version: String(version) });
  registro = await navigator.serviceWorker.register(`/sw.js?v=${version}`, { scope: "/" });
  vigilar(registro);
  pintarEstado();
  $("resultado").textContent = `Se registró la versión ${version}. Mira la bitácora: se instala y queda en espera mientras la versión ${versionDe(registro.active)} siga activa.`;
});

async function activarEspera() {
  if (!registro?.waiting) return;
  pediActivar = true;
  registro.waiting.postMessage({ tipo: "SKIP_WAITING" });
}
$("botonActualizar").addEventListener("click", activarEspera);
$("botonActualizarBanda").addEventListener("click", activarEspera);

$("botonBuscar").addEventListener("click", async () => {
  if (!registro) return;
  try {
    await registro.update();
    $("resultado").textContent = registro.installing
      ? "El servidor tiene un sw.js distinto: se está instalando la versión nueva."
      : "registration.update() descargó sw.js y es idéntico byte por byte al activo: no hay nada que actualizar.";
  } catch (e) {
    $("resultado").textContent = "No se pudo buscar la actualización (¿sin conexión?).";
  }
  pintarEstado();
});

$("botonVersion").addEventListener("click", () => {
  const controlador = navigator.serviceWorker.controller;
  if (!controlador) { $("resultado").textContent = "Todavía no hay un service worker controlando esta pestaña."; return; }
  const canal = new MessageChannel();
  canal.port1.onmessage = (e) => {
    $("resultado").textContent = `Respuesta del SW → versión ${e.data.version}, caché “${e.data.cache}”, alcance ${e.data.alcance}`;
  };
  controlador.postMessage({ tipo: "VERSION" }, [canal.port2]);
});

$("botonQuitar").addEventListener("click", async () => {
  if (registro) {
    await registro.unregister();
    await Bitacora.agregar({ tipo: "página", detalle: "registration.unregister(): el SW dejará de controlar al recargar", version: "-" });
    registro = null;
    pintarEstado();
    $("botonQuitar").textContent = "Registrar de nuevo";
    $("resultado").textContent = "Desregistrado. Esta pestaña lo conserva hasta recargar; las cachés siguen hasta que otra versión las borre.";
  } else {
    await registrar();
    $("botonQuitar").textContent = "Desregistrar";
    $("resultado").textContent = "Registrado otra vez.";
  }
});

$("verFetch").addEventListener("change", pintarBitacora);
$("botonLimpiar").addEventListener("click", () => Bitacora.limpiar().then(pintarBitacora));

// ---------------- bitácora ----------------
let pendiente;
async function pintarBitacora() {
  const todos = await Bitacora.leer().catch(() => []);
  const eventos = $("verFetch").checked ? todos : todos.filter((e) => e.tipo !== "fetch");
  const lista = $("bitacora");
  if (!eventos.length) { lista.replaceChildren(el("li", { class: "vacio" }, "Sin eventos todavía.")); return; }
  lista.replaceChildren(...eventos.map((e) =>
    el("li", {}, el("time", {}, horaCorta(new Date(e.t))), el("b", {}, `[${e.tipo}${e.version && e.version !== "-" ? " v" + e.version : ""}]`), el("span", {}, e.detalle))));
}
Bitacora.canal?.addEventListener("message", () => {
  clearTimeout(pendiente);
  pendiente = setTimeout(pintarBitacora, 120);
});

// ---------------- inicio ----------------
pintarSalon();
vigilarConexion();
await registrar();
pintarAvisos();
pintarBitacora();
setInterval(pintarSalon, 60_000);
