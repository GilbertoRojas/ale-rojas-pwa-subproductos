// =====================================================================
// AR Caja y Agenda — interfaz (proceso de renderizado)
// Todo lo que toca el disco o el sistema se pide a window.escritorio,
// la API que publica preload.js. Si la página se abre en un navegador
// normal (vista previa), se usa una versión limitada con localStorage.
// =====================================================================
"use strict";

const ES_ESCRITORIO = typeof window.escritorio === "object";
const api = ES_ESCRITORIO ? window.escritorio : apiNavegador();

const estado = {
  datos: null,
  vista: "agenda",
  semana: lunesDe(new Date()),
  fechaCaja: iso(new Date()),
  busqueda: "",
  citaAbierta: null,
  editando: null,
  avisadas: new Set(),
};

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const dinero = (n) => pesos.format(n || 0);
const aMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const servicio = (id) => SERVICIOS.find((s) => s.id === Number(id));
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fechaDe(isoTexto) {
  const [a, m, d] = isoTexto.split("-").map(Number);
  return new Date(a, m - 1, d, 12);
}
function sumarDias(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function lunesDe(d) {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const dia = r.getDay();
  return sumarDias(r, dia === 0 ? -6 : 1 - dia);
}
const fechaCorta = (isoTexto) =>
  fechaDe(isoTexto).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" });
const fechaLarga = (isoTexto) =>
  fechaDe(isoTexto).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Crea un elemento con texto seguro (nunca innerHTML con datos de usuario). */
function el(etiqueta, props = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") nodo.className = v;
    else if (k === "style") nodo.style.cssText = v;
    else if (k.startsWith("on")) nodo.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) nodo.setAttribute(k, v);
  }
  for (const h of hijos.flat()) {
    if (h === null || h === undefined || h === false) continue;
    nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return nodo;
}

let temporizadorToast;
function toast(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visible");
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => t.classList.remove("visible"), 3000);
}

// ---------------------------------------------------------------------
// Datos: lectura, guardado y datos de ejemplo
// ---------------------------------------------------------------------
async function guardar() {
  const ruta = await api.guardar(estado.datos);
  $("#estado-guardado").textContent = `Guardado ✓ ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`;
  return ruta;
}

function datosDeEjemplo() {
  const hoy = new Date();
  const clientas = [
    ["Ana López", "2221234567"], ["María Pérez", "2229876543"], ["Lucía Hernández", "2225550101"],
    ["Sofía Ramírez", "2224448899"], ["Carlos Méndez", "2223332211"], ["Fernanda Ruiz", "2226667788"],
  ];
  // [días a partir de hoy, hora, servicio, clienta]. Las horas se ajustan al horario de ese día.
  const plan = [
    [-3, 0, 7, 0], [-3, 2, 1, 1], [-2, 1, 8, 3], [-2, 5, 4, 4], [-1, 0, 5, 5], [-1, 3, 7, 0],
    [0, 0, 1, 0], [0, 2, 3, 2], [0, 4, 7, 1],
    [1, 0, 2, 5], [1, 2, 7, 0], [1, 6, 6, 1], [2, 1, 3, 2], [2, 4, 1, 3],
    [3, 0, 2, 5], [3, 3, 9, 4], [4, 0, 7, 1], [4, 2, 8, 2],
  ];
  const ahora = new Date();
  const citas = [];
  const cobros = [];
  for (const [d, horas, sid, ci] of plan) {
    const fecha = iso(sumarDias(hoy, d));
    const [abre, cierra] = HORARIO[fechaDe(fecha).getDay()].map(aMin);
    const inicioMin = abre + horas * 60;
    if (inicioMin + servicio(sid).minutos > cierra) continue; // no cabe ese día (sábado o domingo)
    const hora = aHora(inicioMin);
    const inicio = fechaDe(fecha);
    inicio.setHours(...hora.split(":").map(Number), 0, 0);
    const pasada = inicio < ahora;
    const cita = {
      id: nuevoId(), fecha, hora, servicioId: sid, clienta: clientas[ci][0], telefono: clientas[ci][1],
      notas: "", estado: pasada ? "atendida" : "pendiente", cobroId: null,
    };
    if (pasada) {
      const cobro = {
        id: nuevoId(), fecha, hora: aHora(aMin(hora) + servicio(sid).minutos), citaId: cita.id,
        clienta: cita.clienta, concepto: servicio(sid).nombre, metodo: METODOS[citas.length % 3],
        monto: servicio(sid).precio, propina: citas.length % 4 === 0 ? 50 : 0,
      };
      cita.cobroId = cobro.id;
      cobros.push(cobro);
    }
    citas.push(cita);
  }
  // Una cita cancelada y algunas visitas de la semana pasada (para los sellos)
  const porCancelar = citas.find((c) => c.estado === "pendiente" && c.fecha > iso(hoy));
  if (porCancelar) porCancelar.estado = "cancelada";
  const historial = [[0, 7], [0, 1], [1, 2], [0, 6]]; // [clienta, servicio] de la semana pasada
  historial.forEach(([ci, sid], i) => {
    const fecha = iso(sumarDias(hoy, -10 + i * 2));
    const s = servicio(sid);
    const c = { id: nuevoId(), fecha, hora: "12:00", servicioId: s.id, clienta: clientas[ci][0], telefono: clientas[ci][1], notas: "", estado: "atendida", cobroId: null };
    const cobro = { id: nuevoId(), fecha, hora: "13:00", citaId: c.id, clienta: c.clienta, concepto: s.nombre, metodo: "Efectivo", monto: s.precio, propina: 0 };
    c.cobroId = cobro.id;
    citas.push(c);
    cobros.push(cobro);
  });
  return { version: 1, ejemplo: true, creado: new Date().toISOString(), citas, cobros };
}

// ---------------------------------------------------------------------
// Reglas de la agenda
// ---------------------------------------------------------------------
function horasLibres(fecha, servicioId, ignorarId = null) {
  const s = servicio(servicioId);
  if (!s || !fecha) return [];
  const [abre, cierra] = HORARIO[fechaDe(fecha).getDay()].map(aMin);
  const ocupadas = estado.datos.citas
    .filter((c) => c.fecha === fecha && c.estado !== "cancelada" && c.id !== ignorarId)
    .map((c) => [aMin(c.hora), aMin(c.hora) + servicio(c.servicioId).minutos]);
  const libres = [];
  for (let ini = abre; ini + s.minutos <= cierra; ini += 30) {
    const fin = ini + s.minutos;
    if (!ocupadas.some(([a, b]) => ini < b && fin > a)) libres.push(aHora(ini));
  }
  return libres;
}

function clientas() {
  const mapa = new Map();
  for (const c of estado.datos.citas) {
    const clave = c.telefono || c.clienta;
    if (!mapa.has(clave)) mapa.set(clave, { nombre: c.clienta, telefono: c.telefono, visitas: 0, ultima: null, total: 0 });
    const r = mapa.get(clave);
    if (c.estado === "atendida") {
      r.visitas += 1;
      if (!r.ultima || c.fecha > r.ultima) r.ultima = c.fecha;
    }
  }
  for (const cobro of estado.datos.cobros) {
    const cita = estado.datos.citas.find((c) => c.id === cobro.citaId);
    const clave = cita ? cita.telefono || cita.clienta : null;
    if (clave && mapa.has(clave)) mapa.get(clave).total += cobro.monto + (cobro.propina || 0);
  }
  return [...mapa.values()].sort((a, b) => b.visitas - a.visitas || a.nombre.localeCompare(b.nombre));
}

// ---------------------------------------------------------------------
// Vistas
// ---------------------------------------------------------------------
function cambiarVista(vista) {
  estado.vista = vista;
  document.querySelectorAll(".vista").forEach((v) => v.classList.toggle("oculto", v.id !== `vista-${vista}`));
  document.querySelectorAll(".menu button").forEach((b) => b.classList.toggle("activo", b.dataset.vista === vista));
  pintar();
}

function pintar() {
  if (estado.vista === "agenda") pintarAgenda();
  if (estado.vista === "caja") pintarCaja();
  if (estado.vista === "clientas") pintarClientas();
  if (estado.vista === "ajustes") pintarAjustes();
  $("#lista-clientas").replaceChildren(...clientas().map((c) => el("option", { value: c.nombre })));
}

const ALTO_MEDIA_HORA = 30; // píxeles por cada media hora
const INICIO_DIA = 8 * 60;
const FIN_DIA = 20 * 60;

function pintarAgenda() {
  const lunes = estado.semana;
  const dias = [...Array(7)].map((_, i) => iso(sumarDias(lunes, i)));
  const hoy = iso(new Date());
  $("#rango-semana").textContent = `${fechaLarga(dias[0])} al ${fechaLarga(dias[6])}`;

  const delaSemana = estado.datos.citas.filter((c) => dias.includes(c.fecha));
  const activas = delaSemana.filter((c) => c.estado !== "cancelada");
  const ingresos = estado.datos.cobros.filter((c) => dias.includes(c.fecha)).reduce((t, c) => t + c.monto, 0);
  $("#resumen-semana").replaceChildren(
    el("div", { class: "dato" }, el("strong", {}, activas.length), " citas"),
    el("div", { class: "dato" }, el("strong", {}, activas.filter((c) => c.estado === "pendiente").length), " pendientes"),
    el("div", { class: "dato" }, el("strong", {}, activas.filter((c) => c.estado === "atendida").length), " atendidas"),
    el("div", { class: "dato" }, el("strong", {}, dinero(ingresos)), " cobrado"),
  );

  const filas = (FIN_DIA - INICIO_DIA) / 30;
  const alto = filas * ALTO_MEDIA_HORA;
  const contenedor = $("#semana");
  const columnaHoras = el("div", { class: "horas", style: `height:${alto}px` },
    [...Array(filas / 2)].map((_, i) => el("div", { class: "hora", style: `top:${i * 2 * ALTO_MEDIA_HORA}px` }, aHora(INICIO_DIA + i * 60))));

  const columnas = dias.map((fecha) => {
    const d = fechaDe(fecha);
    const [abre, cierra] = HORARIO[d.getDay()].map(aMin);
    const cerradoAntes = (abre - INICIO_DIA) / 30 * ALTO_MEDIA_HORA;
    const cerradoDespues = (FIN_DIA - cierra) / 30 * ALTO_MEDIA_HORA;
    const col = el("div", {
      class: "dia" + (fecha === hoy ? " hoy" : ""), style: `height:${alto}px`,
      ondblclick: (e) => {
        if (e.target !== col) return;
        const min = INICIO_DIA + Math.floor(e.offsetY / ALTO_MEDIA_HORA) * 30;
        abrirNuevaCita({ fecha, hora: aHora(min) });
      },
    },
    cerradoAntes > 0 ? el("div", { class: "zona-cerrada", style: `top:0;height:${cerradoAntes}px` }) : null,
    cerradoDespues > 0 ? el("div", { class: "zona-cerrada", style: `bottom:0;height:${cerradoDespues}px` }) : null);

    for (const c of delaSemana.filter((x) => x.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora))) {
      const s = servicio(c.servicioId);
      const top = (aMin(c.hora) - INICIO_DIA) / 30 * ALTO_MEDIA_HORA;
      const h = s.minutos / 30 * ALTO_MEDIA_HORA - 3;
      col.append(el("button", {
        class: `cita ${c.estado}`, style: `top:${top}px;height:${h}px`,
        title: `${c.hora} · ${c.clienta} · ${s.nombre}`,
        onclick: () => abrirDetalle(c.id),
      }, el("strong", {}, `${c.hora} ${c.clienta}`), el("span", {}, s.nombre)));
    }
    return col;
  });

  const cabeceras = dias.map((fecha) =>
    el("div", { class: "cab" + (fecha === hoy ? " hoy" : "") },
      el("span", {}, DIAS[fechaDe(fecha).getDay()]), el("strong", {}, fechaDe(fecha).getDate())));

  contenedor.replaceChildren(el("div", { class: "cab esquina" }), ...cabeceras, columnaHoras, ...columnas);
}

function pintarCaja() {
  const fecha = estado.fechaCaja;
  $("#fecha-caja").value = fecha;
  const cobros = estado.datos.cobros.filter((c) => c.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora));
  const total = cobros.reduce((t, c) => t + c.monto, 0);
  const propinas = cobros.reduce((t, c) => t + (c.propina || 0), 0);
  const porMetodo = METODOS.map((m) => [m, cobros.filter((c) => c.metodo === m).reduce((t, c) => t + c.monto + (c.propina || 0), 0)]);
  $("#totales-caja").replaceChildren(
    el("div", { class: "tarjeta destacada" }, el("span", {}, "Total del día"), el("strong", {}, dinero(total + propinas)), el("small", {}, `${cobros.length} cobros · ${dinero(propinas)} de propinas`)),
    ...porMetodo.map(([m, t]) => el("div", { class: "tarjeta" }, el("span", {}, m), el("strong", {}, dinero(t)))),
  );
  $("#tabla-caja").replaceChildren(...(cobros.length
    ? cobros.map((c) => el("tr", {},
        el("td", {}, c.hora), el("td", {}, c.clienta || "—"), el("td", {}, c.concepto), el("td", {}, c.metodo),
        el("td", { class: "num" }, dinero(c.propina)), el("td", { class: "num" }, dinero(c.monto))))
    : [el("tr", {}, el("td", { colspan: 6, class: "vacio" }, `No hay cobros el ${fechaLarga(fecha)}.`))]));
}

function pintarClientas() {
  const texto = estado.busqueda.trim().toLowerCase();
  const lista = clientas().filter((c) => !texto || `${c.nombre} ${c.telefono}`.toLowerCase().includes(texto));
  $("#tabla-clientas").replaceChildren(...(lista.length
    ? lista.map((c) => {
        const sellos = c.visitas % 5;
        const premio = c.visitas > 0 && sellos === 0;
        return el("tr", {},
          el("td", {}, el("strong", {}, c.nombre)), el("td", {}, c.telefono),
          el("td", { class: "num" }, c.visitas),
          el("td", {}, premio ? el("span", { class: "premio" }, "¡Servicio gratis!") :
            el("span", { class: "sellos", title: `${sellos} de 5` }, "●".repeat(sellos) + "○".repeat(5 - sellos))),
          el("td", {}, c.ultima ? fechaCorta(c.ultima) : "—"), el("td", { class: "num" }, dinero(c.total)));
      })
    : [el("tr", {}, el("td", { colspan: 6, class: "vacio" }, "No hay clientas con ese nombre."))]));
}

async function pintarAjustes() {
  const info = await api.info();
  $("#ruta-datos").textContent = `Archivo de datos: ${info.rutaDatos}`;
  const filas = [
    ["Versión de la app", info.version], ["Sistema operativo", info.sistema], ["Equipo", info.equipo],
    ["Electron", info.electron], ["Chromium", info.chrome], ["Node.js", info.node],
    ["Citas guardadas", estado.datos.citas.length], ["Cobros guardados", estado.datos.cobros.length],
  ];
  $("#info-sistema").replaceChildren(...filas.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
}

// ---------------------------------------------------------------------
// Citas: nueva, detalle, cancelar
// ---------------------------------------------------------------------
function llenarHoras(form, horaPreferida) {
  const libres = horasLibres(form.fecha.value, form.servicioId.value, estado.editando);
  form.hora.replaceChildren(...(libres.length
    ? libres.map((h) => el("option", { value: h, selected: h === horaPreferida ? "selected" : null }, h))
    : [el("option", { value: "" }, "Sin lugares ese día")]));
}

function abrirNuevaCita({ fecha, hora } = {}) {
  const form = $("#form-cita");
  form.reset();
  estado.editando = null;
  $("#titulo-cita").textContent = "Nueva cita";
  $("#error-cita").textContent = "";
  form.servicioId.replaceChildren(...SERVICIOS.map((s) => el("option", { value: s.id }, `${s.nombre} · ${dinero(s.precio)} · ${s.minutos} min`)));
  form.fecha.value = fecha || iso(new Date());
  llenarHoras(form, hora);
  $("#dlg-cita").showModal();
  form.clienta.focus();
}

$("#form-cita").addEventListener("change", (e) => {
  const form = e.currentTarget;
  if (e.target.name === "fecha" || e.target.name === "servicioId") llenarHoras(form, form.hora.value);
  if (e.target.name === "clienta") {
    const conocida = clientas().find((c) => c.nombre === form.clienta.value);
    if (conocida && !form.telefono.value) form.telefono.value = conocida.telefono;
  }
});

$("#form-cita").addEventListener("submit", async (e) => {
  const form = e.currentTarget;
  const datos = Object.fromEntries(new FormData(form));
  if (!datos.hora) {
    e.preventDefault();
    $("#error-cita").textContent = "Ese día ya no tiene lugar para este servicio.";
    return;
  }
  estado.datos.citas.push({
    id: nuevoId(), fecha: datos.fecha, hora: datos.hora, servicioId: Number(datos.servicioId),
    clienta: datos.clienta.trim(), telefono: datos.telefono, notas: datos.notas.trim(), estado: "pendiente", cobroId: null,
  });
  await guardar();
  estado.semana = lunesDe(fechaDe(datos.fecha));
  cambiarVista("agenda");
  toast(`Cita guardada: ${datos.clienta} el ${fechaCorta(datos.fecha)} a las ${datos.hora}`);
});

function abrirDetalle(id) {
  const c = estado.datos.citas.find((x) => x.id === id);
  if (!c) return;
  estado.citaAbierta = c;
  const s = servicio(c.servicioId);
  $("#det-titulo").textContent = `${c.clienta} · ${s.nombre}`;
  const cobro = estado.datos.cobros.find((x) => x.id === c.cobroId);
  $("#det-info").replaceChildren(...[
    ["Día", fechaLarga(c.fecha)], ["Hora", `${c.hora} a ${aHora(aMin(c.hora) + s.minutos)}`],
    ["Teléfono", c.telefono], ["Precio", dinero(s.precio)], ["Estado", c.estado],
    ["Cobro", cobro ? `${dinero(cobro.monto)} en ${cobro.metodo.toLowerCase()}` : "—"], ["Notas", c.notas || "—"],
  ].flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
  $("#det-cobrar").disabled = c.estado !== "pendiente";
  $("#det-cancelar").disabled = c.estado !== "pendiente";
  $("#dlg-detalle").showModal();
}

$("#det-cancelar").addEventListener("click", async () => {
  const c = estado.citaAbierta;
  if (!c || !confirm(`¿Cancelar la cita de ${c.clienta}?`)) return;
  c.estado = "cancelada";
  await guardar();
  $("#dlg-detalle").close();
  pintar();
  toast("Cita cancelada. El horario quedó libre.");
});

$("#det-cobrar").addEventListener("click", () => {
  const c = estado.citaAbierta;
  $("#dlg-detalle").close();
  abrirCobro(c);
});

// ---------------------------------------------------------------------
// Cobros
// ---------------------------------------------------------------------
function abrirCobro(cita = null) {
  const form = $("#form-cobro");
  form.reset();
  estado.citaAbierta = cita;
  $("#error-cobro").textContent = "";
  const s = cita ? servicio(cita.servicioId) : null;
  $("#titulo-cobro").textContent = cita ? "Cobrar cita atendida" : "Cobro sin cita";
  $("#cobro-desc").textContent = cita ? `${cita.clienta} · ${s.nombre} · ${fechaCorta(cita.fecha)} ${cita.hora}` : "Venta de producto o servicio sin cita previa.";
  $("#lbl-concepto").classList.toggle("oculto", !!cita);
  $("#lbl-clienta-cobro").classList.toggle("oculto", !!cita);
  form.concepto.required = !cita;
  form.monto.value = s ? s.precio : "";
  $("#dlg-cobro").showModal();
  (cita ? form.monto : form.concepto).focus();
}

$("#form-cobro").addEventListener("submit", async (e) => {
  const datos = Object.fromEntries(new FormData(e.currentTarget));
  const cita = estado.citaAbierta;
  const monto = Number(datos.monto);
  if (!(monto >= 0)) {
    e.preventDefault();
    $("#error-cobro").textContent = "Escribe un monto válido.";
    return;
  }
  const ahora = new Date();
  const cobro = {
    id: nuevoId(), fecha: iso(ahora), hora: aHora(ahora.getHours() * 60 + ahora.getMinutes()),
    citaId: cita ? cita.id : null, clienta: cita ? cita.clienta : (datos.clienta || "").trim(),
    concepto: cita ? servicio(cita.servicioId).nombre : datos.concepto.trim(),
    metodo: datos.metodo, monto, propina: Number(datos.propina) || 0,
  };
  estado.datos.cobros.push(cobro);
  if (cita) {
    cita.estado = "atendida";
    cita.cobroId = cobro.id;
  }
  await guardar();
  estado.fechaCaja = cobro.fecha;
  pintar();
  toast(`Cobro registrado: ${dinero(monto)} en ${datos.metodo.toLowerCase()}`);
  if (cita) {
    const visitas = clientas().find((c) => c.telefono === cita.telefono)?.visitas || 0;
    if (visitas > 0 && visitas % 5 === 0) api.notificar("¡Tarjeta completa!", `${cita.clienta} juntó 5 sellos: su próximo servicio es gratis.`);
  }
});

// ---------------------------------------------------------------------
// Archivos: respaldo, CSV y corte en PDF
// ---------------------------------------------------------------------
const celdaCSV = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function exportarCSV(soloCaja = false) {
  let filas;
  let nombre;
  if (soloCaja) {
    filas = [["Fecha", "Hora", "Clienta", "Concepto", "Método", "Monto", "Propina"],
      ...estado.datos.cobros.filter((c) => c.fecha === estado.fechaCaja).map((c) => [c.fecha, c.hora, c.clienta, c.concepto, c.metodo, c.monto, c.propina])];
    nombre = `caja-${estado.fechaCaja}.csv`;
  } else {
    filas = [["Fecha", "Hora", "Clienta", "Teléfono", "Servicio", "Minutos", "Precio", "Estado", "Notas"],
      ...[...estado.datos.citas].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
        .map((c) => { const s = servicio(c.servicioId); return [c.fecha, c.hora, c.clienta, c.telefono, s.nombre, s.minutos, s.precio, c.estado, c.notas]; })];
    nombre = `citas-ale-rojas-${iso(new Date())}.csv`;
  }
  const ruta = await api.exportarCSV(filas.map((f) => f.map(celdaCSV).join(",")).join("\r\n"), nombre);
  if (ruta) toast(`CSV guardado en ${ruta}`);
}

async function guardarRespaldo() {
  const ruta = await api.guardarRespaldo(estado.datos);
  if (ruta) toast(`Respaldo guardado en ${ruta}`);
}

async function abrirRespaldo() {
  try {
    const datos = await api.abrirRespaldo();
    if (!datos) return;
    if (!confirm(`El respaldo tiene ${datos.citas.length} citas y ${datos.cobros.length} cobros. ¿Reemplazar los datos actuales?`)) return;
    estado.datos = datos;
    await guardar();
    pintar();
    toast("Respaldo cargado.");
  } catch (err) {
    alert(`No se pudo abrir el respaldo: ${err.message}`);
  }
}

function prepararImpresion() {
  const fecha = estado.fechaCaja;
  const cobros = estado.datos.cobros.filter((c) => c.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora));
  const total = cobros.reduce((t, c) => t + c.monto + (c.propina || 0), 0);
  $("#impresion").replaceChildren(
    el("h1", {}, SALON.nombre),
    el("h2", {}, `Corte de caja · ${fechaLarga(fecha)}`),
    el("table", {},
      el("thead", {}, el("tr", {}, ["Hora", "Clienta", "Concepto", "Método", "Propina", "Monto"].map((t) => el("th", {}, t)))),
      el("tbody", {}, cobros.map((c) => el("tr", {}, el("td", {}, c.hora), el("td", {}, c.clienta || "—"), el("td", {}, c.concepto),
        el("td", {}, c.metodo), el("td", {}, dinero(c.propina)), el("td", {}, dinero(c.monto)))))),
    el("p", {}, ...METODOS.map((m) => `${m}: ${dinero(cobros.filter((c) => c.metodo === m).reduce((t, c) => t + c.monto + (c.propina || 0), 0))}   `)),
    el("p", { class: "total" }, `Total del día: ${dinero(total)} (${cobros.length} cobros)`),
    el("p", {}, `Generado el ${new Date().toLocaleString("es-MX")} con AR Caja y Agenda.`),
  );
}

async function cortePDF() {
  prepararImpresion();
  const ruta = await api.corteEnPDF(`corte-de-caja-${estado.fechaCaja}.pdf`);
  if (ruta) toast(`Corte guardado en ${ruta}`);
}

// ---------------------------------------------------------------------
// Recordatorios: notificación del sistema 15 minutos antes de cada cita
// ---------------------------------------------------------------------
function revisarRecordatorios() {
  const ahora = new Date();
  const hoy = iso(ahora);
  const minutos = ahora.getHours() * 60 + ahora.getMinutes();
  for (const c of estado.datos.citas) {
    if (c.fecha !== hoy || c.estado !== "pendiente" || estado.avisadas.has(c.id)) continue;
    const faltan = aMin(c.hora) - minutos;
    if (faltan >= 0 && faltan <= 15) {
      estado.avisadas.add(c.id);
      api.notificar(`Cita en ${faltan} minutos`, `${c.clienta} · ${servicio(c.servicioId).nombre} a las ${c.hora}`);
    }
  }
}

// ---------------------------------------------------------------------
// Menú, atajos y eventos
// ---------------------------------------------------------------------
async function accion(nombre) {
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  switch (nombre) {
    case "nueva-cita": return abrirNuevaCita();
    case "nuevo-cobro": return abrirCobro(null);
    case "guardar-respaldo": return guardarRespaldo();
    case "abrir-respaldo": return abrirRespaldo();
    case "exportar-csv": return exportarCSV(false);
    case "corte-pdf": cambiarVista("caja"); return cortePDF();
    case "ver-agenda": return cambiarVista("agenda");
    case "ver-caja": return cambiarVista("caja");
    case "ver-clientas": return cambiarVista("clientas");
    case "ver-ajustes": return cambiarVista("ajustes");
    case "buscar": cambiarVista("clientas"); return $("#buscar").focus();
    case "hoy": estado.semana = lunesDe(new Date()); estado.fechaCaja = iso(new Date()); return pintar();
    default: return undefined;
  }
}

document.querySelectorAll(".menu button").forEach((b) => b.addEventListener("click", () => cambiarVista(b.dataset.vista)));
document.querySelectorAll("[data-cerrar]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));
$("#sem-anterior").addEventListener("click", () => { estado.semana = sumarDias(estado.semana, -7); pintar(); });
$("#sem-siguiente").addEventListener("click", () => { estado.semana = sumarDias(estado.semana, 7); pintar(); });
$("#sem-hoy").addEventListener("click", () => accion("hoy"));
$("#btn-nueva").addEventListener("click", () => abrirNuevaCita());
$("#btn-cobro").addEventListener("click", () => abrirCobro(null));
$("#btn-corte").addEventListener("click", cortePDF);
$("#btn-csv-caja").addEventListener("click", () => exportarCSV(true));
$("#btn-csv").addEventListener("click", () => exportarCSV(false));
$("#btn-respaldo").addEventListener("click", guardarRespaldo);
$("#btn-abrir").addEventListener("click", abrirRespaldo);
$("#btn-carpeta").addEventListener("click", () => api.abrirCarpeta());
$("#btn-probar-aviso").addEventListener("click", async () => {
  const ok = await api.notificar("Así se ven los avisos", "Ana López · Corte y peinado a las 12:00");
  if (!ok) toast("Este equipo no permite notificaciones.");
});
$("#btn-reiniciar").addEventListener("click", async () => {
  if (!confirm("Se borrarán todas las citas y cobros de este equipo. ¿Continuar?")) return;
  estado.datos = { version: 1, ejemplo: false, creado: new Date().toISOString(), citas: [], cobros: [] };
  await guardar();
  pintar();
  toast("Datos borrados.");
});
$("#fecha-caja").addEventListener("change", (e) => { estado.fechaCaja = e.target.value || iso(new Date()); pintar(); });
$("#buscar").addEventListener("input", (e) => { estado.busqueda = e.target.value; pintarClientas(); });

function pintarRed() {
  const red = $("#estado-red");
  red.textContent = navigator.onLine ? "En línea" : "Sin internet · todo sigue funcionando";
  red.classList.toggle("sin-red", !navigator.onLine);
}
addEventListener("online", pintarRed);
addEventListener("offline", pintarRed);

// En la vista previa web no hay menú nativo: los atajos se escuchan aquí.
if (!ES_ESCRITORIO) {
  const mapa = { n: "nueva-cita", s: "guardar-respaldo", o: "abrir-respaldo", e: "exportar-csv", p: "corte-pdf",
    1: "ver-agenda", 2: "ver-caja", 3: "ver-clientas", 4: "ver-ajustes", f: "buscar", h: "hoy" };
  addEventListener("keydown", (e) => {
    const a = (e.ctrlKey || e.metaKey) && mapa[e.key.toLowerCase()];
    if (a) { e.preventDefault(); accion(e.shiftKey && a === "nueva-cita" ? "nuevo-cobro" : a); }
  });
}

// Para las capturas automáticas de la documentación (main.js --capturas)
window.mostrarParaCaptura = (p) => {
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  if (p === "agenda") { estado.semana = lunesDe(sumarDias(new Date(), 2)); return cambiarVista("agenda"); }
  if (p === "nueva-cita") { cambiarVista("agenda"); const m = sumarDias(new Date(), 1); return abrirNuevaCita({ fecha: iso(m) }); }
  if (p === "cobro") {
    cambiarVista("agenda");
    const c = estado.datos.citas.find((x) => x.estado === "pendiente");
    if (c) abrirCobro(c); else abrirCobro(null);
    return undefined;
  }
  return cambiarVista(p);
};

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
async function iniciar() {
  estado.datos = await api.leer();
  if (!estado.datos) {
    estado.datos = datosDeEjemplo();
    await guardar();
  }
  if (!ES_ESCRITORIO) {
    const aviso = $("#aviso-modo");
    aviso.textContent = "Vista previa en el navegador. El menú nativo, la bandeja del sistema, los diálogos de Abrir/Guardar " +
      "y el archivo de datos sólo existen en la app instalada de Windows.";
    aviso.classList.remove("oculto");
  } else if (estado.datos.ejemplo) {
    const aviso = $("#aviso-modo");
    aviso.textContent = "Estás viendo datos de ejemplo. Puedes borrarlos en Ajustes → «Borrar todo y empezar de cero».";
    aviso.classList.remove("oculto");
  }
  api.alMenu(accion);
  pintarRed();
  cambiarVista("agenda");
  revisarRecordatorios();
  setInterval(revisarRecordatorios, 30_000);
}

// ---------------------------------------------------------------------
// API de respaldo para la vista previa en un navegador normal
// ---------------------------------------------------------------------
function apiNavegador() {
  const CLAVE = "ar-caja-datos";
  const descargar = (texto, nombre, tipo) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return nombre;
  };
  return {
    leer: async () => { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } },
    guardar: async (d) => { try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch { /* sin espacio */ } return "localStorage del navegador"; },
    guardarRespaldo: async (d) => descargar(JSON.stringify(d, null, 2), `respaldo-ale-rojas-${iso(new Date())}.json`, "application/json"),
    abrirRespaldo: () => new Promise((resolve, reject) => {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json" });
      input.onchange = async () => {
        try { resolve(input.files[0] ? JSON.parse(await input.files[0].text()) : null); } catch (e) { reject(e); }
      };
      input.click();
    }),
    exportarCSV: async (texto, nombre) => descargar("\uFEFF" + texto, nombre, "text/csv"),
    corteEnPDF: async () => { window.print(); return null; },
    notificar: async (titulo, cuerpo) => {
      if (!("Notification" in window)) return false;
      if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") return false;
      new Notification(titulo, { body: cuerpo, icon: "icono.png" });
      return true;
    },
    info: async () => ({
      version: "1.0.0 (vista previa web)", sistema: navigator.userAgent.match(/\(([^)]+)\)/)?.[1] || navigator.platform,
      equipo: "—", electron: "no aplica", chrome: navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] || "—", node: "no aplica",
      rutaDatos: "localStorage del navegador",
    }),
    abrirCarpeta: async () => toast("En la vista previa web no hay carpeta de datos."),
    alMenu: () => {},
  };
}

iniciar();
