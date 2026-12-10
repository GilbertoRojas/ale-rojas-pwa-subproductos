import { dinero, duracion, vigilarConexion, aviso, el, ahoraEnSalon } from "/salon.js";

const { Cola } = window;
const $ = (id) => document.getElementById(id);
const CLAVE_CLIENTE = "ar-espera-cliente";

let servicios = [];
let servicioSel = 7;
let fechaSel = null;
let registro = null;
let cliente = (() => { try { return JSON.parse(localStorage.getItem(CLAVE_CLIENTE)) || {}; } catch { return {}; } })();

// ---------------- utilidades ----------------
async function api(ruta, { metodo = "GET", cuerpo } = {}) {
  const r = await fetch(ruta, {
    method: metodo,
    headers: cuerpo ? { "Content-Type": "application/json" } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    const error = new Error(datos.error || `Error ${r.status}`);
    error.estado = r.status;
    throw error;
  }
  return { datos, fuente: r.headers.get("X-Fuente"), guardado: r.headers.get("X-Guardado") };
}
const sinRed = (e) => e instanceof TypeError || e.estado === 503;
const sumarDias = (fecha, n) => { const d = new Date(`${fecha}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fechaBonita = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const servicioNombre = (id) => servicios.find((s) => s.id === Number(id))?.nombre || "servicio";
function base64aBytes(t) {
  const b = (t + "=".repeat((4 - (t.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}
const bytesABase64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function guardarCliente(datos) {
  cliente = { ...cliente, ...datos };
  localStorage.setItem(CLAVE_CLIENTE, JSON.stringify(cliente));
  $("miTelefono").value = cliente.telefono || "";
}

/** Pide nombre y teléfono en un cuadro de diálogo. */
function pedirDatos(titulo, texto) {
  const dialogo = $("dialogo");
  $("dialogoTitulo").textContent = titulo;
  $("dialogoTexto").textContent = texto;
  $("dNombre").value = cliente.nombre || "";
  $("dTelefono").value = cliente.telefono || "";
  $("dialogoError").textContent = "";
  dialogo.showModal();
  return new Promise((resolver) => {
    dialogo.addEventListener("close", () => {
      if (dialogo.returnValue !== "ok") return resolver(null);
      const datos = { nombre: $("dNombre").value.trim(), telefono: $("dTelefono").value.replace(/\D/g, "") };
      guardarCliente(datos);
      resolver(datos);
    }, { once: true });
  });
}

// ---------------- pestañas ----------------
const VISTAS = ["agendar", "mis-avisos", "panel", "api"];
function mostrarVista() {
  const vista = VISTAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "agendar";
  VISTAS.forEach((v) => $(`vista-${v}`).classList.toggle("activa", v === vista));
  document.querySelectorAll(".pestanas a").forEach((a) => {
    if (a.getAttribute("href") === `#${vista}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (vista === "mis-avisos") { pintarMias(); pintarPendientes(); pintarPush(); }
  if (vista === "panel") pintarPanel();
  if (vista === "api") pintarSalud();
}
addEventListener("hashchange", mostrarVista);

// ---------------- agendar ----------------
function pintarDias() {
  const hoy = ahoraEnSalon().fecha;
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, i));
  $("dias").replaceChildren(...dias.map((f, i) => {
    const fecha = new Date(`${f}T12:00:00Z`);
    const etiqueta = i === 0 ? "hoy" : i === 1 ? "mañana" : fecha.toLocaleDateString("es-MX", { weekday: "short", timeZone: "UTC" });
    return el("button", {
      class: "dia", type: "button", "aria-pressed": String(f === fechaSel),
      onclick: () => { fechaSel = f; $("fechaOtra").value = f; pintarDias(); cargarHoras(); },
    }, el("small", {}, etiqueta), el("strong", {}, fecha.getUTCDate()));
  }));
  $("fechaOtra").min = hoy;
  $("fechaOtra").max = sumarDias(hoy, 30);
}

async function cargarHoras() {
  $("tituloHoras").textContent = `${servicioNombre(servicioSel)} · ${fechaBonita(fechaSel)}`;
  $("horas").replaceChildren(el("p", { class: "muted" }, "Cargando horarios…"));
  $("cajaLleno").classList.add("oculto");
  try {
    const { datos, fuente, guardado } = await api(`/api/horarios?fecha=${fechaSel}&servicio=${servicioSel}`);
    $("fuenteHoras").textContent = fuente === "cache" ? `Guardados ${guardado || ""} (sin red)` : `${datos.libres} ${datos.libres === 1 ? "libre" : "libres"}`;
    $("fuenteHoras").className = "chip " + (fuente === "cache" ? "chip--dorado" : datos.libres ? "chip--ok" : "chip--mal");
    if (!datos.horarios.length) {
      $("horas").replaceChildren(el("p", { class: "muted" }, "No hay horario para ese día."));
      return;
    }
    $("horas").replaceChildren(...datos.horarios.map((h) => el("button", {
      class: "hora", type: "button", disabled: !h.disponible || undefined,
      title: h.disponible ? "Disponible" : h.motivo === "pasado" ? "Ya pasó" : "Ocupado",
      onclick: () => agendar(h.hora),
    }, h.hora)));
    if (datos.libres === 0) {
      $("servicioLleno").textContent = servicioNombre(servicioSel).toLowerCase();
      $("cajaLleno").classList.remove("oculto");
    }
  } catch (e) {
    $("fuenteHoras").textContent = sinRed(e) ? "Sin conexión" : "Error";
    $("fuenteHoras").className = "chip chip--mal";
    $("horas").replaceChildren(el("p", { class: "muted" }, sinRed(e) ? "Sin conexión y sin horarios guardados de este día." : e.message));
  }
}

async function agendar(hora) {
  const datos = await pedirDatos("Confirmar cita", `${servicioNombre(servicioSel)} · ${fechaBonita(fechaSel)} a las ${hora}`);
  if (!datos) return;
  try {
    await api("/api/citas", { metodo: "POST", cuerpo: { servicioId: servicioSel, fecha: fechaSel, hora, ...datos } });
    aviso(`¡Listo! Cita agendada a las ${hora}`);
  } catch (e) {
    aviso(sinRed(e) ? "Sin conexión: para agendar necesitas red" : e.message);
  }
  cargarHoras();
}

$("botonAvisame").addEventListener("click", async () => {
  const datos = await pedirDatos("Avísame si se libera", `${servicioNombre(servicioSel)} · ${fechaBonita(fechaSel)}`);
  if (!datos) return;
  const cuerpo = { servicioId: servicioSel, fecha: fechaSel, ...datos };
  try {
    const { datos: r } = await api("/api/lista-espera", { metodo: "POST", cuerpo });
    aviso(r.nueva ? "Te anotamos en la lista de espera" : "Ya estabas en la lista de ese día");
  } catch (e) {
    if (!sinRed(e)) return aviso(e.message);
    await Cola.agregar({ url: "/api/lista-espera", metodo: "POST", cuerpo, descripcion: `Lista de espera · ${servicioNombre(servicioSel)} · ${fechaSel}` });
    await programarEnvio();
    aviso("Sin conexión: te anotamos en cuanto vuelva la red");
  }
  if ("Notification" in window && Notification.permission !== "denied") activarPush(datos.telefono).catch(() => {});
});

$("servicio").addEventListener("change", () => { servicioSel = Number($("servicio").value); cargarHoras(); });
$("fechaOtra").addEventListener("change", () => { if ($("fechaOtra").value) { fechaSel = $("fechaOtra").value; pintarDias(); cargarHoras(); } });

// ---------------- cola sin conexión ----------------
async function programarEnvio() {
  if (registro && "sync" in registro) {
    try { await registro.sync.register("enviar-esperas"); return; } catch { /* sin permiso de sync */ }
  }
  // respaldo para navegadores sin Background Sync (Firefox, Safari)
  if (navigator.onLine) enviarPendientes();
}
async function enviarPendientes() {
  const resultados = await Cola.enviarTodo();
  if (resultados.length) aviso(`Se enviaron ${resultados.length} pendientes`);
  pintarPendientes();
  pintarMias();
}
addEventListener("online", enviarPendientes);

async function pintarPendientes() {
  const lista = await Cola.leer().catch(() => []);
  $("pendientes").replaceChildren(...(lista.length
    ? [...lista.map((op) => el("p", { class: "pequeno" }, `⏳ ${op.descripcion || op.url}`)),
      el("button", { class: "boton boton--borde boton--chico", type: "button", onclick: enviarPendientes }, "Enviar ahora")]
    : [el("p", { class: "muted pequeno" }, "Nada pendiente.")]));
}

// ---------------- mis avisos ----------------
const ESTADOS = { ACTIVA: ["chip--ok", "Esperando"], AGENDADA: ["chip--borde", "Ya agendaste"], AVISOS_AGOTADOS: ["chip--dorado", "Ya te avisamos 3 veces"] };
async function pintarMias() {
  const telefono = ($("miTelefono").value || cliente.telefono || "").replace(/\D/g, "");
  if (telefono.length !== 10) return;
  try {
    const { datos } = await api(`/api/lista-espera?telefono=${telefono}`);
    $("misEsperas").replaceChildren(...(datos.esperas.length ? datos.esperas.map((e) => el("div", { class: "fila-cita", style: "grid-template-columns:1fr auto auto" },
      el("div", {}, el("strong", {}, e.servicio), el("div", { class: "muted pequeno" }, `${fechaBonita(e.fecha)} · avisos enviados: ${e.avisos}`)),
      el("span", { class: `chip ${ESTADOS[e.estado]?.[0] || ""}` }, ESTADOS[e.estado]?.[1] || e.estado),
      e.estado === "ACTIVA" ? el("button", {
        class: "boton boton--peligro boton--chico", type: "button",
        onclick: async () => { await api(`/api/lista-espera/${e.id}?telefono=${telefono}`, { metodo: "DELETE" }); aviso("Saliste de la lista"); pintarMias(); },
      }, "Salir") : el("span"),
    )) : [el("p", { class: "muted pequeno" }, "No estás esperando ningún lugar.")]));
  } catch (e) {
    $("misEsperas").replaceChildren(el("p", { class: "muted pequeno" }, sinRed(e) ? "Sin conexión." : e.message));
  }
}
$("botonBuscarMias").addEventListener("click", () => { guardarCliente({ telefono: $("miTelefono").value.replace(/\D/g, "") }); pintarMias(); });

// ---------------- notificaciones push ----------------
async function activarPush(telefono) {
  if (!registro || !("PushManager" in window)) throw new Error("Este navegador no recibe notificaciones push");
  if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") throw new Error("Sin permiso de notificaciones");
  const { datos } = await api("/api/push/clave");
  let sus = await registro.pushManager.getSubscription();
  if (sus && sus.options?.applicationServerKey && bytesABase64(sus.options.applicationServerKey) !== datos.clave) {
    await sus.unsubscribe();
    sus = null;
  }
  sus ||= await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64aBytes(datos.clave) });
  await api("/api/push/suscripciones", { metodo: "POST", cuerpo: { suscripcion: sus, telefono } });
  pintarPush();
  return sus;
}

async function pintarPush() {
  const caja = $("estPush");
  const sus = registro && "PushManager" in window ? await registro.pushManager.getSubscription() : null;
  const permiso = "Notification" in window ? Notification.permission : "no disponible";
  const [clase, texto] = sus ? ["ok", `Activados (${new URL(sus.endpoint).host})`]
    : permiso === "denied" ? ["mal", "Bloqueados en el navegador"] : ["aviso", "Sin activar"];
  caja.replaceChildren(el("i", { class: `punto punto--${clase}` }), texto);
  $("botonActivarPush").textContent = sus ? "Volver a ligar a mi teléfono" : "Activar avisos";
}
$("botonActivarPush").addEventListener("click", async () => {
  let telefono = ($("miTelefono").value || cliente.telefono || "").replace(/\D/g, "");
  if (telefono.length !== 10) {
    const datos = await pedirDatos("¿A qué teléfono ligamos los avisos?", "Con él sabemos a qué equipo avisarte.");
    if (!datos) return;
    telefono = datos.telefono;
  }
  try { await activarPush(telefono); aviso("Avisos activados en este equipo"); } catch (e) { aviso(e.message); }
});

// ---------------- panel del salón ----------------
async function pintarPanel() {
  const fecha = $("fechaPanel").value;
  try {
    const { datos } = await api(`/api/citas?fecha=${fecha}`);
    const activas = datos.citas.filter((c) => c.estado !== "CANCELADA");
    const esperando = datos.esperas.filter((e) => e.estado === "ACTIVA").length;
    $("resumenPanel").textContent = `${activas.length} ${activas.length === 1 ? "cita activa" : "citas activas"} · ${esperando} ${esperando === 1 ? "persona esperando" : "personas esperando"}`;
    $("listaCitas").replaceChildren(...(datos.citas.length ? datos.citas.map((c) => el("div", { class: "fila-cita" + (c.estado === "CANCELADA" ? " cancelada" : "") },
      el("strong", {}, c.hora),
      el("div", {}, el("div", {}, c.servicio), el("div", { class: "muted pequeno" }, `${c.nombre} · ${c.telefono}${c.estado === "CANCELADA" ? " · cancelada" : ""}`)),
      c.estado === "CANCELADA" ? el("span") : el("button", {
        class: "boton boton--peligro boton--chico", type: "button",
        onclick: async (ev) => {
          ev.target.disabled = true;
          try {
            const { datos: r } = await api(`/api/citas/${c.id}`, { metodo: "DELETE" });
            $("resultadoPanel").textContent = `Cita de las ${c.hora} cancelada. Personas a las que ahora les cabe su servicio: ${r.avisos.candidatos} · avisadas por push: ${r.avisos.avisadas} · sin avisos activados: ${r.avisos.sinSuscripcion}.`;
          } catch (e) { $("resultadoPanel").textContent = e.message; }
          pintarPanel();
        },
      }, "Cancelar"))) : [el("p", { class: "muted pequeno" }, "Sin citas ese día.")]));
    $("listaEsperas").replaceChildren(...(datos.esperas.length ? datos.esperas.map((e) => el("div", { class: "fila-cita", style: "grid-template-columns:1fr auto" },
      el("div", {}, el("div", {}, `${e.nombre} · ${e.servicio}`), el("div", { class: "muted pequeno" }, `${e.telefono} · avisos: ${e.avisos}`)),
      el("span", { class: `chip ${ESTADOS[e.estado]?.[0] || "chip--borde"}` }, ESTADOS[e.estado]?.[1] || e.estado))) : [el("p", { class: "muted pequeno" }, "Nadie espera lugar este día.")]));
  } catch (e) {
    $("listaCitas").replaceChildren(el("p", { class: "muted pequeno" }, sinRed(e) ? "Sin conexión." : e.message));
  }
}
$("fechaPanel").addEventListener("change", pintarPanel);

// ---------------- API ----------------
async function pintarSalud() {
  try {
    const { datos } = await api("/api/salud");
    $("salud").textContent = JSON.stringify(datos, null, 2);
    $("chipServidor").textContent = "API en línea";
    $("chipServidor").className = "chip chip--ok";
  } catch {
    $("salud").textContent = "Sin respuesta del servidor";
    $("chipServidor").textContent = "API sin conexión";
    $("chipServidor").className = "chip chip--mal";
  }
}
$("botonSalud").addEventListener("click", pintarSalud);
$("botonProbar").addEventListener("click", async () => {
  const ruta = $("rutaPrueba").value.trim();
  if (!ruta.startsWith("/api")) { $("respuestaPrueba").textContent = "La ruta debe empezar con /api"; return; }
  const r = await fetch(ruta).catch(() => null);
  $("respuestaPrueba").textContent = r ? `HTTP ${r.status}\n\n${JSON.stringify(await r.json().catch(() => ({})), null, 2)}` : "Sin conexión";
});

// ---------------- inicio ----------------
async function iniciar() {
  vigilarConexion();
  const p = new URLSearchParams(location.search);
  const hoy = ahoraEnSalon().fecha;
  fechaSel = /^\d{4}-\d{2}-\d{2}$/.test(p.get("fecha") || "") && p.get("fecha") >= hoy ? p.get("fecha") : sumarDias(hoy, 1);
  if (p.get("servicio")) servicioSel = Number(p.get("servicio")) || servicioSel;
  if (p.get("fecha") && p.get("servicio")) {
    $("bandaInfo").textContent = "Se liberó un lugar: elige tu horario antes de que lo tome alguien más.";
    $("bandaInfo").classList.add("visible");
  }
  $("fechaPanel").value = sumarDias(hoy, 1);
  $("fechaOtra").value = fechaSel;
  $("miTelefono").value = cliente.telefono || "";

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js");
    registro = await navigator.serviceWorker.ready;
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.tipo === "cola-enviada") { aviso(`Se enviaron ${e.data.total} pendientes (Background Sync)`); pintarPendientes(); pintarMias(); }
    });
  }

  try {
    const { datos } = await api("/api/servicios");
    servicios = datos.servicios;
  } catch {
    servicios = [];
  }
  $("servicio").replaceChildren(...servicios.map((s) => el("option", { value: s.id }, `${s.nombre} · ${dinero(s.precio)} · ${duracion(s.minutos)}`)));
  $("servicio").value = String(servicioSel);
  pintarDias();
  mostrarVista();
  cargarHoras();
  pintarSalud();
  pintarPendientes();

  // si ya había avisos activados, se vuelven a mandar al servidor
  // (el plan gratuito reinicia los datos cuando el servicio se duerme)
  if (registro && "PushManager" in window && cliente.telefono && Notification.permission === "granted") {
    const sus = await registro.pushManager.getSubscription();
    if (sus) activarPush(cliente.telefono).catch(() => {});
  }
  if (navigator.onLine) Cola.leer().then((l) => l.length && enviarPendientes()).catch(() => {});
}
iniciar();
