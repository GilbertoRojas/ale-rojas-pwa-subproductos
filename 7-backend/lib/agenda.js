// ------------------------------------------------------------------
// Reglas de negocio de la agenda y la lista de espera.
// Funciones puras sobre el objeto `datos` del almacén, para poder
// probarlas sin levantar el servidor.
// ------------------------------------------------------------------

export const ZONA = "America/Mexico_City";
export const CAPACIDAD = 1;               // personas atendidas al mismo tiempo
export const PASO_MIN = 30;               // los horarios se ofrecen cada 30 min
export const ANTICIPACION_MIN = 30;       // no se agenda con menos de 30 min
export const DIAS_ADELANTE = 30;          // se puede agendar hasta 30 días después
export const MAX_ESPERAS_ACTIVAS = 3;     // una clienta no acapara la lista
export const MAX_AVISOS_POR_ENTRADA = 3;  // no se le insiste más de 3 veces

export const SERVICIOS = [
  ["Manicura y pedicura", "Uñas", 90, 350],
  ["Limpieza facial", "Facial", 60, 450],
  ["Maquillaje", "Facial", 60, 450],
  ["Depilación con cera", "Facial", 30, 150],
  ["Laminado de cejas", "Facial", 60, 400],
  ["Tratamiento capilar", "Cabello", 60, 350],
  ["Corte y peinado", "Cabello", 60, 250],
  ["Aplicación de tinte", "Cabello", 120, 600],
  ["Body y face painting", "Arte", 60, 300],
].map(([nombre, categoria, minutos, precio], i) => ({ id: i + 1, nombre, categoria, minutos, precio }));

// 0 = domingo … 6 = sábado
export const HORARIO = {
  0: ["08:00", "14:00"], 1: ["11:00", "20:00"], 2: ["11:00", "20:00"], 3: ["11:00", "20:00"],
  4: ["11:00", "20:00"], 5: ["11:00", "20:00"], 6: ["08:00", "14:00"],
};

export class ErrorDeNegocio extends Error {
  constructor(estado, mensaje, extra = {}) {
    super(mensaje);
    this.estado = estado;
    this.extra = extra;
  }
}

// ---------------- fechas en la Ciudad de México ----------------
export function ahora(fechaReal = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(fechaReal).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, minutos: Number(p.hour) * 60 + Number(p.minute) };
}
export const aMinutos = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const diaSemana = (fecha) => new Date(`${fecha}T12:00:00Z`).getUTCDay();
export function sumarDias(fecha, n) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const fechaValida = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(`${f}T12:00:00Z`));

export const servicioPorId = (id) => SERVICIOS.find((s) => s.id === Number(id));
const citasActivas = (datos, fecha) => datos.citas.filter((c) => c.fecha === fecha && c.estado !== "CANCELADA");

// ---------------- horarios disponibles ----------------
export function horariosDelDia(datos, fecha, servicioId, momento = ahora()) {
  const servicio = servicioPorId(servicioId);
  if (!servicio) throw new ErrorDeNegocio(404, "Ese servicio no existe");
  if (!fechaValida(fecha)) throw new ErrorDeNegocio(400, "Fecha inválida (usa AAAA-MM-DD)");
  if (fecha < momento.fecha || fecha > sumarDias(momento.fecha, DIAS_ADELANTE)) return [];

  const [abre, cierra] = HORARIO[diaSemana(fecha)].map(aMinutos);
  const ocupadas = citasActivas(datos, fecha).map((c) => ({
    inicio: aMinutos(c.hora), fin: aMinutos(c.hora) + servicioPorId(c.servicioId).minutos,
  }));
  const lista = [];
  for (let inicio = abre; inicio + servicio.minutos <= cierra; inicio += PASO_MIN) {
    const fin = inicio + servicio.minutos;
    const encimadas = ocupadas.filter((o) => inicio < o.fin && o.inicio < fin).length;
    let motivo = null;
    if (fecha === momento.fecha && inicio < momento.minutos + ANTICIPACION_MIN) motivo = "pasado";
    else if (encimadas >= CAPACIDAD) motivo = "ocupado";
    lista.push({ hora: aHora(inicio), disponible: !motivo, motivo });
  }
  return lista;
}

export const hayLugar = (datos, fecha, servicioId, momento) =>
  horariosDelDia(datos, fecha, servicioId, momento).some((h) => h.disponible);

// ---------------- validaciones de datos personales ----------------
export function cliente({ nombre, telefono }) {
  const n = String(nombre || "").trim().replace(/\s+/g, " ");
  const t = String(telefono || "").replace(/\D/g, "");
  if (n.length < 2 || n.length > 60) throw new ErrorDeNegocio(400, "Escribe tu nombre (2 a 60 letras)");
  if (t.length !== 10) throw new ErrorDeNegocio(400, "El teléfono debe tener 10 dígitos");
  return { nombre: n, telefono: t };
}
export const ocultarTelefono = (t) => `${t.slice(0, 3)} ••• ${t.slice(-2)}`;
const siguienteId = (lista) => lista.reduce((m, x) => Math.max(m, x.id), 0) + 1;

// ---------------- citas ----------------
export function crearCita(datos, entrada, momento = ahora()) {
  const servicio = servicioPorId(entrada.servicioId);
  if (!servicio) throw new ErrorDeNegocio(404, "Ese servicio no existe");
  const persona = cliente(entrada);
  const hora = horariosDelDia(datos, entrada.fecha, servicio.id, momento).find((h) => h.hora === entrada.hora);
  if (!hora) throw new ErrorDeNegocio(400, "Ese horario no existe para ese día");
  if (!hora.disponible) throw new ErrorDeNegocio(409, "Ese horario ya no está disponible", { motivo: hora.motivo });

  const cita = {
    id: siguienteId(datos.citas), servicioId: servicio.id, fecha: entrada.fecha, hora: entrada.hora,
    ...persona, estado: "CONFIRMADA", origen: "cliente", creada: new Date().toISOString(),
  };
  datos.citas.push(cita);
  // si estaba en la lista de espera de ese día, ya no hace falta avisarle
  for (const e of datos.esperas) {
    if (e.telefono === persona.telefono && e.fecha === cita.fecha && e.estado === "ACTIVA") e.estado = "AGENDADA";
  }
  return cita;
}

export function cancelarCita(datos, id) {
  const cita = datos.citas.find((c) => c.id === Number(id));
  if (!cita) throw new ErrorDeNegocio(404, "No existe esa cita");
  if (cita.estado === "CANCELADA") throw new ErrorDeNegocio(409, "La cita ya estaba cancelada");
  cita.estado = "CANCELADA";
  cita.cancelada = new Date().toISOString();
  return cita;
}

// ---------------- lista de espera ----------------
export function anotarEnEspera(datos, entrada, momento = ahora()) {
  const servicio = servicioPorId(entrada.servicioId);
  if (!servicio) throw new ErrorDeNegocio(404, "Ese servicio no existe");
  const persona = cliente(entrada);
  if (!fechaValida(entrada.fecha) || entrada.fecha < momento.fecha || entrada.fecha > sumarDias(momento.fecha, DIAS_ADELANTE)) {
    throw new ErrorDeNegocio(400, `Elige un día de hoy a ${DIAS_ADELANTE} días`);
  }
  if (hayLugar(datos, entrada.fecha, servicio.id, momento)) {
    throw new ErrorDeNegocio(409, "Ese día todavía hay horarios libres: agenda directamente", { hayLugar: true });
  }
  const activas = datos.esperas.filter((e) => e.telefono === persona.telefono && e.estado === "ACTIVA" && e.fecha >= momento.fecha);
  const repetida = activas.find((e) => e.fecha === entrada.fecha && e.servicioId === servicio.id);
  if (repetida) return { entrada: repetida, nueva: false };
  if (activas.length >= MAX_ESPERAS_ACTIVAS) {
    throw new ErrorDeNegocio(429, `Ya estás esperando ${MAX_ESPERAS_ACTIVAS} lugares; sal de alguno para anotarte en otro`);
  }
  const nueva = {
    id: siguienteId(datos.esperas), servicioId: servicio.id, fecha: entrada.fecha, ...persona,
    estado: "ACTIVA", avisos: 0, creada: new Date().toISOString(),
  };
  datos.esperas.push(nueva);
  return { entrada: nueva, nueva: true };
}

export function salirDeEspera(datos, id, telefono) {
  const e = datos.esperas.find((x) => x.id === Number(id));
  if (!e || e.telefono !== String(telefono || "").replace(/\D/g, "")) throw new ErrorDeNegocio(404, "No encontramos esa espera con tu teléfono");
  e.estado = "CANCELADA";
  return e;
}

/** Al liberarse un horario: ¿a quién hay que avisar? */
export function candidatosAviso(datos, fecha, momento = ahora()) {
  return datos.esperas.filter((e) =>
    e.estado === "ACTIVA" && e.fecha === fecha && e.avisos < MAX_AVISOS_POR_ENTRADA && hayLugar(datos, fecha, e.servicioId, momento));
}

// ---------------- datos de demostración ----------------
const NOMBRES = ["Mariana", "Lupita", "Fernanda", "Rosa", "Daniela", "Karla", "Sofía", "Andrea", "Paola", "Ximena", "Valeria", "Carmen"];

/** Llena de citas de ejemplo los próximos 7 días (casi toda la agenda),
 *  para que se pueda ver la lista de espera funcionando. Se rehace cada día. */
export function sembrarEjemplos(datos, momento = ahora()) {
  if (datos.sembradoEl === momento.fecha) return false;
  datos.citas = datos.citas.filter((c) => c.origen !== "ejemplo");   // se rehacen desde cero
  let semilla = Number(momento.fecha.replace(/-/g, "")) % 9973;
  const azar = () => { semilla = (semilla * 7919 + 17) % 9973; return semilla / 9973; };
  for (let d = 0; d < 7; d++) {
    const fecha = sumarDias(momento.fecha, d);
    const [abre, cierra] = HORARIO[diaSemana(fecha)].map(aMinutos);
    let minuto = abre;
    // los días 2 y 4 se dejan con algunos huecos; los demás, llenos
    const hueco = d === 2 || d === 4 ? 0.35 : 0;
    while (minuto < cierra) {
      const caben = SERVICIOS.filter((s) => minuto + s.minutos <= cierra);
      if (!caben.length) break;
      const servicio = caben[Math.floor(azar() * caben.length)];
      if (azar() < hueco) { minuto += 60; continue; }
      const ocupado = datos.citas.some((c) => c.fecha === fecha && c.estado !== "CANCELADA" &&
        aMinutos(c.hora) < minuto + servicio.minutos && minuto < aMinutos(c.hora) + servicioPorId(c.servicioId).minutos);
      if (!ocupado) {
        datos.citas.push({
          id: siguienteId(datos.citas), servicioId: servicio.id, fecha, hora: aHora(minuto),
          nombre: `${NOMBRES[Math.floor(azar() * NOMBRES.length)]} (ejemplo)`, telefono: "2220000000",
          estado: "CONFIRMADA", origen: "ejemplo", creada: new Date().toISOString(),
        });
      }
      minuto += servicio.minutos;
    }
  }
  datos.sembradoEl = momento.fecha;
  return true;
}

export const datosIniciales = () => ({ citas: [], esperas: [], suscripciones: {}, sembradoEl: null });
