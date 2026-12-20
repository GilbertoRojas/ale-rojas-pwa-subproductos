// =====================================================================
// SERVICIO DE LEALTAD — tarjetas de sellos: 5 visitas = 1 servicio gratis.
// Recibe un sello cada vez que la agenda marca una cita como atendida y,
// al completar la tarjeta, le pide al servicio de notificaciones avisar.
// =====================================================================
const { crearServicio, ErrorDeServicio, asincrono } = require("../comun/servicio");

const s = crearServicio("lealtad", { descripcion: "Tarjetas de sellos (5 visitas = 1 gratis)" });
const SELLOS_PREMIO = 5;
const tarjetas = new Map(); // teléfono → tarjeta
const citasConSello = new Set(); // evita sellar dos veces la misma cita (idempotencia)

function tarjeta(telefono, nombre) {
  if (!tarjetas.has(telefono)) tarjetas.set(telefono, { telefono, nombre, sellos: 0, premios: 0, visitas: 0 });
  return tarjetas.get(telefono);
}

// Datos de ejemplo
[["2221234567", "Ana López", 4], ["2229876543", "María Pérez", 2], ["2225550101", "Lucía Hernández", 3]]
  .forEach(([t, n, v]) => Object.assign(tarjeta(t, n), { sellos: v, visitas: v }));

s.app.get("/tarjetas", (req, res) => res.json({ tarjetas: [...tarjetas.values()].sort((a, b) => b.visitas - a.visitas) }));

s.app.get("/tarjetas/:telefono", (req, res) => {
  const t = tarjetas.get(req.params.telefono);
  if (!t) throw new ErrorDeServicio("Esa clienta no tiene tarjeta todavía", 404);
  res.json({ tarjeta: t, faltan: SELLOS_PREMIO - t.sellos });
});

s.app.post("/sellos", asincrono(async (req, res) => {
  const { telefono, nombre, citaId } = req.body || {};
  if (!/^\d{10}$/.test(String(telefono || "")) || !citaId) throw new ErrorDeServicio("Faltan teléfono o cita");
  const t = tarjeta(String(telefono), nombre || "Clienta");
  if (citasConSello.has(citaId)) return res.json({ tarjeta: t, repetido: true });
  citasConSello.add(citaId);
  t.visitas += 1;
  t.sellos += 1;
  let premio = false;
  if (t.sellos >= SELLOS_PREMIO) {
    t.sellos = 0;
    t.premios += 1;
    premio = true;
    // Comunicación entre servicios: lealtad le pide a notificaciones que avise.
    try {
      await s.llamar(req, "notificaciones", "/mensajes", {
        metodo: "POST",
        cuerpo: { telefono: t.telefono, tipo: "premio", texto: `¡Felicidades ${t.nombre}! Completaste tu tarjeta: tu próximo servicio es gratis.` },
      });
    } catch {
      /* si notificaciones no está, el premio igual queda guardado */
    }
  }
  res.status(201).json({ tarjeta: t, premio });
}));

s.alSalud(() => ({ tarjetas: tarjetas.size }));
s.escuchar();
