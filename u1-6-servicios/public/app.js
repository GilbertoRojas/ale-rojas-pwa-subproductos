// Tablero de la aplicación orientada a servicios.
// Todo lo pide al API Gateway (/api/...), nunca directamente a un servicio.
"use strict";

const $ = (s) => document.querySelector(s);
const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const NOMBRES = { catalogo: "Catálogo", agenda: "Agenda", lealtad: "Lealtad", notificaciones: "Notificaciones" };
const DESCRIPCION = {
  catalogo: "Servicios, precios y horario",
  agenda: "Citas y horas libres",
  lealtad: "Tarjetas de sellos",
  notificaciones: "Mensajes a clientas",
};
let servicios = [];

function el(etiqueta, props = {}, ...hijos) {
  const n = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "style") n.style.cssText = v; // por CSSOM: lo permite la política de seguridad (CSP)
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v);
  }
  for (const h of hijos.flat()) if (h !== null && h !== undefined && h !== false) n.append(h instanceof Node ? h : document.createTextNode(String(h)));
  return n;
}

let tToast;
function toast(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visible");
  clearTimeout(tToast);
  tToast = setTimeout(() => t.classList.remove("visible"), 3500);
}

/** Petición al gateway. Devuelve { ok, estado, datos, traza }. */
async function api(ruta, opciones = {}) {
  try {
    const r = await fetch(ruta, {
      ...opciones,
      headers: { "content-type": "application/json" },
      body: opciones.body ? JSON.stringify(opciones.body) : undefined,
    });
    return { ok: r.ok, estado: r.status, datos: await r.json().catch(() => ({})), traza: r.headers.get("x-traza") };
  } catch {
    return { ok: false, estado: 0, datos: { error: "No hay conexión con el gateway." } };
  }
}

// ---------------------------------------------------------------------
// 1. Mapa de servicios
// ---------------------------------------------------------------------
async function pintarEstado() {
  const { ok, datos } = await api("/api/sistema/estado");
  if (!ok) return;
  $("#gw-info").textContent = `PID ${datos.gateway.pid} · ${datos.gateway.memoriaMB} MB`;
  $("#servicios").replaceChildren(...datos.servicios.map((s) => {
    const vivo = s.salud?.ok;
    const estadoTexto = vivo ? `En línea · ${s.salud.ms} ms` : s.detenidoDesde ? `Detenido · vuelve en ${s.vuelveEn} s` : "Sin respuesta";
    const d = s.salud?.datos || {};
    return el("div", { class: `nodo servicio ${vivo ? "vivo" : "caido"}` },
      el("div", { class: "fila" }, el("span", { class: "luz" }), el("strong", {}, NOMBRES[s.nombre])),
      el("span", {}, DESCRIPCION[s.nombre]),
      el("small", {}, `127.0.0.1:${s.puerto}${s.pid ? ` · PID ${s.pid}` : ""}`),
      el("small", { class: "estado" }, estadoTexto),
      vivo ? el("small", {}, `${d.peticiones} peticiones${d.enCola ? ` · ${d.enCola} en cola` : ""}`) : null,
      el("button", {
        class: "boton chico",
        onclick: async () => {
          const accion = s.corriendo ? "detener" : "iniciar";
          const r = await api(`/api/sistema/${s.nombre}/${accion}`, { method: "POST" });
          toast(r.ok ? `${NOMBRES[s.nombre]}: ${accion === "detener" ? "detenido" : "iniciado"}` : r.datos.error);
          setTimeout(pintarEstado, 700);
        },
      }, s.corriendo ? "Detener" : "Iniciar"));
  }));
}

// ---------------------------------------------------------------------
// 2. Formulario de reserva
// ---------------------------------------------------------------------
function hoyEnSalon(desfase = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(Date.now() + desfase * 864e5)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const fechaCorta = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

async function cargarCatalogo() {
  const r = await api("/api/catalogo/servicios");
  if (!r.ok) {
    $("[name=servicioId]").replaceChildren(el("option", { value: "7" }, "Corte y peinado (catálogo no disponible)"));
    return;
  }
  servicios = r.datos.servicios;
  $("[name=servicioId]").replaceChildren(...servicios.map((s) => el("option", { value: s.id, selected: s.id === 7 ? "selected" : null }, `${s.nombre} · ${pesos.format(s.precio)} · ${s.minutos} min`)));
}

async function cargarHoras() {
  const form = $("#form-reserva");
  const r = await api(`/api/agenda/horarios?fecha=${form.fecha.value}&servicio=${form.servicioId.value}`);
  const horas = r.ok ? r.datos.horas : [];
  form.hora.replaceChildren(...(horas.length ? horas.map((h) => el("option", { value: h }, h))
    : [el("option", { value: "" }, r.ok ? "Sin lugares ese día" : "Agenda no disponible")]));
}

$("#form-reserva").addEventListener("change", (e) => { if (e.target.name !== "hora") cargarHoras(); });
$("#form-reserva").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.currentTarget));
  const r = await api("/api/agenda/citas", { method: "POST", body: { ...f, servicioId: Number(f.servicioId) } });
  const caja = $("#resultado");
  caja.classList.remove("oculto", "bien", "mal");
  caja.classList.add(r.ok ? "bien" : "mal");
  if (r.ok) {
    const c = r.datos.cita;
    caja.replaceChildren(
      el("strong", {}, `Cita creada: ${c.servicio}, ${fechaCorta(c.fecha)} a las ${c.hora}`),
      el("ul", {},
        el("li", {}, `Catálogo: ${r.datos.catalogo}`),
        el("li", {}, `Mensaje de confirmación: ${r.datos.notificacion}`)));
  } else {
    caja.replaceChildren(el("strong", {}, `Error ${r.estado}: ${r.datos.error}`));
  }
  if (r.traza) setTimeout(() => pintarTraza(r.traza), 400);
  cargarHoras();
  pintarDatos();
});

// ---------------------------------------------------------------------
// 3. Traza
// ---------------------------------------------------------------------
async function pintarTraza(id) {
  const r = await api(`/api/sistema/trazas/${id}`);
  if (!r.ok) return;
  const t = r.datos.traza;
  const max = Math.max(...t.tramos.map((x) => x.ms), 1);
  const ordenados = [...t.tramos].sort((a, b) => (a.origen === "gateway" ? -1 : 0) - (b.origen === "gateway" ? -1 : 0));
  $("#traza").replaceChildren(
    el("p", { class: "cab-traza" }, el("code", {}, `x-traza: ${t.id}`), ` · ${t.peticion}`),
    ...ordenados.map((x) => {
      const ok = typeof x.estado === "number" && x.estado < 400;
      return el("div", { class: `tramo ${ok ? "" : "fallo"}` },
        el("span", { class: "quien" }, `${x.origen === "gateway" ? "Gateway" : NOMBRES[x.origen]} → ${NOMBRES[x.destino] || x.destino}`),
        el("span", { class: "ruta" }, `${x.metodo} ${x.ruta}`),
        el("span", { class: "barra" }, el("i", { style: `width:${Math.max(4, (x.ms / max) * 100)}%` })),
        el("span", { class: "ms" }, `${x.ms} ms · ${x.estado}`));
    }),
  );
}

// ---------------------------------------------------------------------
// 4. Datos de cada servicio
// ---------------------------------------------------------------------
const noDisponible = (nombre, r) => el("p", { class: "vacio caido" }, `${NOMBRES[nombre]} no responde (${r.estado || "sin conexión"}). Los demás servicios siguen funcionando.`);

async function pintarDatos() {
  const [citas, tarjetas, mensajes] = await Promise.all([
    api("/api/agenda/citas"), api("/api/lealtad/tarjetas"), api("/api/notificaciones/mensajes?limite=8"),
  ]);
  $("#citas").replaceChildren(...(!citas.ok ? [noDisponible("agenda", citas)] : citas.datos.citas.length
    ? [...citas.datos.citas].reverse().slice(0, 8).map((c) => el("div", { class: `item ${c.estado}` },
      el("div", {}, el("strong", {}, `${c.nombre}`), el("span", {}, `${c.servicio} · ${fechaCorta(c.fecha)} ${c.hora}`)),
      c.estado === "pendiente"
        ? el("button", {
          class: "boton chico",
          onclick: async () => {
            const r = await api(`/api/agenda/citas/${c.id}`, { method: "PATCH", body: { estado: "atendida" } });
            toast(r.ok ? `Atendida. Sello de lealtad: ${r.datos.lealtad}` : r.datos.error);
            if (r.traza) setTimeout(() => pintarTraza(r.traza), 400);
            setTimeout(pintarDatos, 300);
          },
        }, "Atendida")
        : el("span", { class: "chip" }, c.estado)))
    : [el("p", { class: "vacio" }, "Sin citas")]));

  $("#tarjetas").replaceChildren(...(!tarjetas.ok ? [noDisponible("lealtad", tarjetas)] : tarjetas.datos.tarjetas.map((t) =>
    el("div", { class: "item" },
      el("div", {}, el("strong", {}, t.nombre), el("span", {}, `${t.visitas} visitas${t.premios ? ` · ${t.premios} premio(s)` : ""}`)),
      el("span", { class: "sellos", title: `${t.sellos} de 5` }, "●".repeat(t.sellos) + "○".repeat(5 - t.sellos))))));

  $("#mensajes").replaceChildren(...(!mensajes.ok ? [noDisponible("notificaciones", mensajes)] : mensajes.datos.mensajes.length
    ? mensajes.datos.mensajes.map((m) => el("div", { class: "item mensaje" },
      el("div", {}, el("strong", {}, `${m.tipo} → ${m.telefono}`), el("span", {}, m.texto))))
    : [el("p", { class: "vacio" }, "Todavía no se ha enviado ningún mensaje.")]));
}

// ---------------------------------------------------------------------
// 5. Contratos
// ---------------------------------------------------------------------
async function pintarContratos() {
  const r = await api("/api/contratos");
  if (!r.ok) return;
  $("#contratos").replaceChildren(...r.datos.contratos.map((c) => el("tr", {},
    el("td", {}, NOMBRES[c.servicio]), el("td", {}, el("span", { class: `metodo ${c.metodo}` }, c.metodo)),
    el("td", {}, c.metodo === "GET" && !c.ruta.includes(":") ? el("a", { href: c.ruta.replace(/\?.*$/, ""), target: "_blank", rel: "noopener" }, el("code", {}, c.ruta)) : el("code", {}, c.ruta)),
    el("td", {}, c.descripcion))));
}

// ---------------------------------------------------------------------
async function iniciar() {
  const form = $("#form-reserva");
  form.fecha.replaceChildren(...[1, 2, 3, 4, 5, 6, 7].map((d) => { const f = hoyEnSalon(d); return el("option", { value: f }, fechaCorta(f)); }));
  await cargarCatalogo();
  await cargarHoras();
  pintarEstado();
  pintarDatos();
  pintarContratos();
  setInterval(pintarEstado, 3000);
  setInterval(pintarDatos, 6000);
}
iniciar();
