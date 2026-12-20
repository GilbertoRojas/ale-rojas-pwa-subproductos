// Reglas de negocio de la agenda: horarios libres, crear, buscar y cancelar citas.
const crypto = require("node:crypto");
const { HORARIO, SERVICIOS, aMin, aHora, servicio, ahoraEnSalon, diaSemana, sumarDias } = require("./salon");

const PASO_MIN = 30;          // las citas empiezan cada 30 minutos
const ANTICIPACION_MIN = 30;  // no se reserva con menos de 30 minutos
const DIAS_ADELANTE = 30;     // se puede reservar hasta 30 días adelante

class ErrorDeNegocio extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.estado = estado;
  }
}

const activas = (datos, fecha) => datos.citas.filter((c) => c.fecha === fecha && c.estado !== "cancelada");

/** Horas en las que cabe el servicio completo sin chocar con otra cita. */
function horasLibres(datos, fecha, servicioId, ahora = ahoraEnSalon()) {
  const s = servicio(servicioId);
  if (!s || !fechaPermitida(fecha, ahora)) return [];
  const [abre, cierra] = HORARIO[diaSemana(fecha)].map(aMin);
  const ocupadas = activas(datos, fecha).map((c) => [aMin(c.hora), aMin(c.hora) + servicio(c.servicioId).minutos]);
  const libres = [];
  for (let ini = abre; ini + s.minutos <= cierra; ini += PASO_MIN) {
    if (fecha === ahora.fecha && ini < ahora.minutos + ANTICIPACION_MIN) continue;
    if (ocupadas.some(([a, b]) => ini < b && ini + s.minutos > a)) continue;
    libres.push(aHora(ini));
  }
  return libres;
}

function fechaPermitida(fecha, ahora = ahoraEnSalon()) {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= ahora.fecha && fecha <= sumarDias(ahora.fecha, DIAS_ADELANTE);
}

/** Folio corto y fácil de dictar por teléfono, por ejemplo AR-7KQ2. */
function nuevoFolio(datos) {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let folio;
  do {
    folio = "AR-" + Array.from(crypto.randomBytes(4), (b) => letras[b % letras.length]).join("");
  } while (datos.citas.some((c) => c.folio === folio));
  return folio;
}

function validarCliente({ nombre, telefono }) {
  const n = String(nombre || "").trim();
  const t = String(telefono || "").replace(/\D/g, "");
  if (n.length < 2 || n.length > 60) throw new ErrorDeNegocio("Escribe tu nombre (de 2 a 60 letras).");
  if (t.length !== 10) throw new ErrorDeNegocio("El teléfono debe tener 10 dígitos.");
  return { nombre: n, telefono: t };
}

function crearCita(datos, { servicioId, fecha, hora, nombre, telefono, notas }) {
  const s = servicio(servicioId);
  if (!s) throw new ErrorDeNegocio("Elige un servicio.");
  if (!fechaPermitida(fecha)) throw new ErrorDeNegocio(`Elige un día entre hoy y los próximos ${DIAS_ADELANTE} días.`);
  const cliente = validarCliente({ nombre, telefono });
  if (!horasLibres(datos, fecha, s.id).includes(hora)) {
    throw new ErrorDeNegocio("Esa hora ya no está disponible. Elige otra.", 409);
  }
  const cita = {
    id: crypto.randomUUID(),
    folio: nuevoFolio(datos),
    servicioId: s.id,
    fecha,
    hora,
    ...cliente,
    notas: String(notas || "").trim().slice(0, 200),
    estado: "pendiente",
    creada: new Date().toISOString(),
  };
  datos.citas.push(cita);
  return cita;
}

/** La clienta sólo ve su cita si da el folio y el teléfono con que la agendó. */
function buscarCita(datos, folio, telefono) {
  const f = String(folio || "").trim().toUpperCase();
  const t = String(telefono || "").replace(/\D/g, "");
  return datos.citas.find((c) => c.folio === f && c.telefono === t) || null;
}

function cambiarEstado(datos, id, estado) {
  if (!["pendiente", "atendida", "cancelada", "no-asistio"].includes(estado)) throw new ErrorDeNegocio("Estado no válido.");
  const cita = datos.citas.find((c) => c.id === id);
  if (!cita) throw new ErrorDeNegocio("La cita no existe.", 404);
  cita.estado = estado;
  cita.actualizada = new Date().toISOString();
  return cita;
}

/** Resumen para el panel: citas del día, ingresos y servicios más pedidos de la semana. */
function resumen(datos, fecha) {
  const delDia = datos.citas.filter((c) => c.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora));
  const semana = [...Array(7)].map((_, i) => sumarDias(fecha, i - 3));
  const deLaSemana = datos.citas.filter((c) => semana.includes(c.fecha) && c.estado !== "cancelada");
  const conteo = new Map();
  for (const c of deLaSemana) conteo.set(c.servicioId, (conteo.get(c.servicioId) || 0) + 1);
  const masPedidos = [...conteo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([id, n]) => ({ servicio: servicio(id), veces: n }));
  const precio = (c) => servicio(c.servicioId).precio;
  return {
    delDia,
    total: delDia.filter((c) => c.estado !== "cancelada").length,
    pendientes: delDia.filter((c) => c.estado === "pendiente").length,
    atendidas: delDia.filter((c) => c.estado === "atendida").length,
    ingresoAtendidas: delDia.filter((c) => c.estado === "atendida").reduce((t, c) => t + precio(c), 0),
    ingresoEsperado: delDia.filter((c) => ["pendiente", "atendida"].includes(c.estado)).reduce((t, c) => t + precio(c), 0),
    masPedidos,
  };
}

/** Citas de ejemplo de hoy y los próximos días, para que la demostración no se vea vacía. */
function datosDeEjemplo() {
  const datos = { citas: [] };
  const hoy = ahoraEnSalon().fecha;
  const nombres = [["Ana López", "2221234567"], ["María Pérez", "2229876543"], ["Lucía Hernández", "2225550101"],
    ["Sofía Ramírez", "2224448899"], ["Carlos Méndez", "2223332211"], ["Fernanda Ruiz", "2226667788"]];
  const plan = [[-1, 0, 7], [-1, 2, 2], [0, 0, 1], [0, 2, 7], [0, 4, 4], [1, 1, 8], [1, 4, 2], [2, 0, 5], [2, 3, 6], [3, 1, 3]];
  plan.forEach(([d, h, sid], i) => {
    const fecha = sumarDias(hoy, d);
    const hora = aHora(aMin(HORARIO[diaSemana(fecha)][0]) + h * 60);
    const [nombre, telefono] = nombres[i % nombres.length];
    if (aMin(hora) + servicio(sid).minutos > aMin(HORARIO[diaSemana(fecha)][1])) return;
    datos.citas.push({
      id: crypto.randomUUID(), folio: nuevoFolio(datos), servicioId: sid, fecha, hora, nombre, telefono,
      notas: "", estado: d < 0 ? "atendida" : "pendiente", creada: new Date().toISOString(), ejemplo: true,
    });
  });
  return datos;
}

module.exports = {
  PASO_MIN, ANTICIPACION_MIN, DIAS_ADELANTE, ErrorDeNegocio, SERVICIOS,
  horasLibres, fechaPermitida, crearCita, buscarCita, cambiarEstado, resumen, datosDeEjemplo,
};
