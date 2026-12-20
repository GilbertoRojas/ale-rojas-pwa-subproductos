// =====================================================================
// SERVICIO DE AGENDA — dueño de las citas.
// Para trabajar colabora con otros servicios:
//   · le pide al CATÁLOGO la duración del servicio y el horario,
//   · le pide a NOTIFICACIONES que confirme la cita a la clienta,
//   · le avisa a LEALTAD cuando una cita se atiende (un sello más).
// Si alguno no responde, la agenda sigue funcionando: usa la última copia
// del catálogo y deja los avisos en una cola que reintenta sola.
// =====================================================================
const crypto = require("node:crypto");
const { crearServicio, ErrorDeServicio, asincrono } = require("../comun/servicio");
const { aMin, aHora, diaSemana, sumarDias, ahoraEnSalon } = require("../comun/salon");

const s = crearServicio("agenda", { descripcion: "Citas y horarios disponibles" });
const citas = [];
const cola = []; // tareas pendientes para otros servicios: { destino, ruta, cuerpo, intentos }
let copiaCatalogo = null; // última respuesta buena del catálogo

/** Obtiene servicios y horario del catálogo; si no responde, usa la copia guardada. */
async function catalogo(req) {
  try {
    const [{ servicios }, { horario }] = await Promise.all([
      s.llamar(req, "catalogo", "/servicios"),
      s.llamar(req, "catalogo", "/horario"),
    ]);
    copiaCatalogo = { servicios, horario, hora: new Date().toISOString() };
    return { ...copiaCatalogo, origen: "en vivo" };
  } catch {
    if (!copiaCatalogo) throw new ErrorDeServicio("El catálogo no responde y todavía no hay copia guardada.", 503);
    return { ...copiaCatalogo, origen: "copia guardada" };
  }
}

function horasLibres({ servicios, horario }, fecha, servicioId) {
  const servicio = servicios.find((x) => x.id === Number(servicioId));
  if (!servicio || !/^\d{4}-\d{2}-\d{2}$/.test(fecha || "")) return [];
  const ahora = ahoraEnSalon();
  if (fecha < ahora.fecha || fecha > sumarDias(ahora.fecha, 30)) return [];
  const [abre, cierra] = horario[diaSemana(fecha)].map(aMin);
  const ocupadas = citas.filter((c) => c.fecha === fecha && c.estado !== "cancelada").map((c) => [aMin(c.hora), aMin(c.hora) + c.minutos]);
  const libres = [];
  for (let ini = abre; ini + servicio.minutos <= cierra; ini += 30) {
    if (fecha === ahora.fecha && ini < ahora.minutos + 30) continue;
    if (ocupadas.some(([a, b]) => ini < b && ini + servicio.minutos > a)) continue;
    libres.push(aHora(ini));
  }
  return libres;
}

/** Intenta una llamada; si el otro servicio está caído, la deja en cola. */
async function enviarOEncolar(req, destino, ruta, cuerpo) {
  try {
    await s.llamar(req, destino, ruta, { metodo: "POST", cuerpo });
    return "enviado";
  } catch {
    cola.push({ destino, ruta, cuerpo, intentos: 1, traza: req.traza });
    return "en cola (se reintentará)";
  }
}

// La cola se reintenta cada 8 segundos: consistencia eventual.
setInterval(async () => {
  for (const tarea of [...cola]) {
    try {
      await s.llamar({ traza: tarea.traza }, tarea.destino, tarea.ruta, { metodo: "POST", cuerpo: tarea.cuerpo });
      cola.splice(cola.indexOf(tarea), 1);
    } catch {
      tarea.intentos += 1;
    }
  }
}, 8000).unref();

// ---------------- Contrato público del servicio ----------------
s.app.get("/horarios", asincrono(async (req, res) => {
  const cat = await catalogo(req);
  res.json({ fecha: req.query.fecha, servicio: Number(req.query.servicio), horas: horasLibres(cat, req.query.fecha, req.query.servicio), catalogo: cat.origen });
}));

s.app.get("/citas", (req, res) => {
  const lista = req.query.fecha ? citas.filter((c) => c.fecha === req.query.fecha) : citas;
  res.json({ citas: [...lista].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(-40) });
});

s.app.post("/citas", asincrono(async (req, res) => {
  const { servicioId, fecha, hora, nombre, telefono } = req.body || {};
  const n = String(nombre || "").trim();
  const t = String(telefono || "").replace(/\D/g, "");
  if (n.length < 2 || n.length > 60) throw new ErrorDeServicio("Escribe el nombre de la clienta.");
  if (t.length !== 10) throw new ErrorDeServicio("El teléfono debe tener 10 dígitos.");
  const cat = await catalogo(req);
  const servicio = cat.servicios.find((x) => x.id === Number(servicioId));
  if (!servicio) throw new ErrorDeServicio("Ese servicio no existe.");
  if (!horasLibres(cat, fecha, servicio.id).includes(hora)) throw new ErrorDeServicio("Esa hora ya no está disponible.", 409);

  const cita = {
    id: crypto.randomUUID().slice(0, 8), servicioId: servicio.id, servicio: servicio.nombre, minutos: servicio.minutos,
    precio: servicio.precio, fecha, hora, nombre: n, telefono: t, estado: "pendiente", creada: new Date().toISOString(),
  };
  citas.push(cita);
  const notificacion = await enviarOEncolar(req, "notificaciones", "/mensajes", {
    telefono: t, tipo: "confirmacion",
    texto: `Hola ${n}, tu cita de ${servicio.nombre} quedó para el ${fecha} a las ${hora}. Ale Rojas · Salón y Spa.`,
  });
  res.status(201).json({ cita, catalogo: cat.origen, notificacion });
}));

s.app.patch("/citas/:id", asincrono(async (req, res) => {
  const cita = citas.find((c) => c.id === req.params.id);
  if (!cita) throw new ErrorDeServicio("La cita no existe.", 404);
  const { estado } = req.body || {};
  if (!["atendida", "cancelada"].includes(estado)) throw new ErrorDeServicio("Estado no válido.");
  if (cita.estado !== "pendiente") throw new ErrorDeServicio(`La cita ya está ${cita.estado}.`, 409);
  cita.estado = estado;
  let lealtad = "no aplica";
  if (estado === "atendida") {
    lealtad = await enviarOEncolar(req, "lealtad", "/sellos", { telefono: cita.telefono, nombre: cita.nombre, citaId: cita.id });
  }
  res.json({ cita, lealtad });
}));

s.alSalud(() => ({ citas: citas.length, enCola: cola.length }));

// Citas de ejemplo (mañana) para que el tablero no empiece vacío
const manana = sumarDias(ahoraEnSalon().fecha, 1);
const abre = aMin(diaSemana(manana) % 6 === 0 ? "08:00" : "11:00");
[["Ana López", "2221234567", 7, "Corte y peinado", 60, 250, 0], ["María Pérez", "2229876543", 2, "Limpieza facial", 60, 450, 120]]
  .forEach(([nombre, telefono, servicioId, servicio, minutos, precio, desfase]) => citas.push({
    id: crypto.randomUUID().slice(0, 8), servicioId, servicio, minutos, precio, fecha: manana, hora: aHora(abre + desfase),
    nombre, telefono, estado: "pendiente", creada: new Date().toISOString(), ejemplo: true,
  }));

s.escuchar();
