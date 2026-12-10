// ------------------------------------------------------------------
// Subproducto 7 · Aportación Backend — Ale Rojas · Salón y Spa
// API REST de la lista de espera "Avísame si se libera un lugar"
// (la aportación del Subproducto 5) + la PWA que la usa.
//
//   GET    /api/salud                      estado del servicio
//   GET    /api/servicios                  catálogo
//   GET    /api/horarios?fecha&servicio    horarios del día
//   GET    /api/citas?fecha                agenda del día (panel)
//   POST   /api/citas                      agendar
//   DELETE /api/citas/:id                  cancelar → avisa a la lista de espera
//   GET    /api/lista-espera?telefono|fecha
//   POST   /api/lista-espera               anotarse
//   DELETE /api/lista-espera/:id?telefono  salir de la lista
//   GET    /api/push/clave                 llave pública VAPID
//   POST   /api/push/suscripciones         guardar suscripción push
//   DELETE /api/push/suscripciones         borrarla
// ------------------------------------------------------------------
import express from "express";
import webpush from "web-push";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { obtenerLlaves } from "./lib/vapid.js";
import { crearAlmacen } from "./lib/almacen.js";
import { encabezados, limitePeticiones, mismoOrigen } from "./lib/seguridad.js";
import {
  SERVICIOS, HORARIO, ErrorDeNegocio, ahora, horariosDelDia, crearCita, cancelarCita, anotarEnEspera,
  salirDeEspera, candidatosAviso, sembrarEjemplos, datosIniciales, servicioPorId, ocultarTelefono,
  fechaValida, MAX_AVISOS_POR_ENTRADA,
} from "./lib/agenda.js";

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const DATOS = process.env.DATA_DIR || path.join(RAIZ, "datos");
const PUERTO = Number(process.env.PORT) || 3007;
const INICIO = Date.now();

const llaves = obtenerLlaves(DATOS);
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || process.env.RENDER_EXTERNAL_URL || "mailto:salon@alerojas.mx",
  llaves.publicKey, llaves.privateKey,
);

const almacen = crearAlmacen(path.join(DATOS, "agenda.json"), datosIniciales);
const d = () => almacen.datos;
if (sembrarEjemplos(d())) almacen.guardar();

// ---------------- avisos push ----------------
async function enviarPush(telefono, mensaje) {
  const destinos = Object.entries(d().suscripciones).filter(([, s]) => s.telefono === telefono);
  let entregadas = 0;
  for (const [endpoint, registro] of destinos) {
    try {
      await webpush.sendNotification(registro.suscripcion, JSON.stringify(mensaje), { TTL: 60 * 60 * 6, urgency: "high" });
      entregadas++;
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) delete d().suscripciones[endpoint];
      else console.error("push:", error.statusCode, error.body || error.message);
    }
  }
  return entregadas;
}

/** Se liberó un horario en `fecha`: avisa a quien espera y le cabe su servicio. */
async function avisarLugarLibre(fecha) {
  const candidatos = candidatosAviso(d(), fecha);
  let avisadas = 0, sinSuscripcion = 0;
  for (const espera of candidatos) {
    const servicio = servicioPorId(espera.servicioId);
    const entregadas = await enviarPush(espera.telefono, {
      titulo: "¡Se liberó un lugar!",
      cuerpo: `${espera.nombre.split(" ")[0]}, ya hay horario para ${servicio.nombre} el ${fechaLarga(fecha)}. Apártalo antes que alguien más.`,
      url: `/?fecha=${fecha}&servicio=${servicio.id}#agendar`,
      etiqueta: `espera-${espera.id}`,
      acciones: [{ action: "agendar", title: "Ver horarios" }],
    });
    espera.avisos += 1;
    espera.ultimoAviso = new Date().toISOString();
    if (espera.avisos >= MAX_AVISOS_POR_ENTRADA) espera.estado = "AVISOS_AGOTADOS";
    entregadas ? avisadas++ : sinSuscripcion++;
  }
  almacen.guardar();
  return { candidatos: candidatos.length, avisadas, sinSuscripcion };
}

const fechaLarga = (fecha) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const conServicio = (x) => ({ ...x, servicio: servicioPorId(x.servicioId)?.nombre });
const publica = (x) => ({ ...conServicio(x), nombre: x.nombre.split(" ")[0], telefono: ocultarTelefono(x.telefono) });

// ---------------- servidor ----------------
const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(encabezados);
app.use("/api", limitePeticiones({ maximo: 90 }), mismoOrigen, express.json({ limit: "8kb" }));
app.use("/api", (req, res, next) => { if (sembrarEjemplos(d())) almacen.guardar(); next(); });
app.use("/api", (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

const ruta = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

app.get("/api", (req, res) => res.json({
  nombre: "API de la lista de espera · Ale Rojas · Salón y Spa",
  documentacion: "/api.html",
  rutas: [
    "GET /api/salud", "GET /api/servicios", "GET /api/horarios?fecha=AAAA-MM-DD&servicio=ID",
    "GET /api/citas?fecha=AAAA-MM-DD", "POST /api/citas", "DELETE /api/citas/:id",
    "GET /api/lista-espera?telefono=|fecha=", "POST /api/lista-espera", "DELETE /api/lista-espera/:id?telefono=",
    "GET /api/push/clave", "POST /api/push/suscripciones", "DELETE /api/push/suscripciones",
  ],
}));

app.get("/api/salud", (req, res) => res.json({
  ok: true, servicio: "lista-espera", hoy: ahora().fecha,
  citas: d().citas.length, esperasActivas: d().esperas.filter((e) => e.estado === "ACTIVA").length,
  suscripciones: Object.keys(d().suscripciones).length, segundosEncendido: Math.round((Date.now() - INICIO) / 1000),
}));

app.get("/api/servicios", (req, res) => res.json({ servicios: SERVICIOS, horario: HORARIO }));

app.get("/api/horarios", (req, res) => {
  const { fecha, servicio } = req.query;
  const horarios = horariosDelDia(d(), fecha, servicio);
  res.json({ fecha, servicio: Number(servicio), horarios, libres: horarios.filter((h) => h.disponible).length });
});

app.get("/api/citas", (req, res) => {
  const fecha = req.query.fecha || ahora().fecha;
  if (!fechaValida(fecha)) throw new ErrorDeNegocio(400, "Fecha inválida");
  const citas = d().citas.filter((c) => c.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora)).map(publica);
  const esperas = d().esperas.filter((e) => e.fecha === fecha).map(publica);
  res.json({ fecha, citas, esperas });
});

app.post("/api/citas", (req, res) => {
  const cita = crearCita(d(), req.body || {});
  almacen.guardar();
  res.status(201).json({ cita: conServicio(cita) });
});

app.delete("/api/citas/:id", ruta(async (req, res) => {
  const cita = cancelarCita(d(), req.params.id);
  almacen.guardar();
  const avisos = await avisarLugarLibre(cita.fecha);
  res.json({ cita: publica(cita), avisos });
}));

app.get("/api/lista-espera", (req, res) => {
  const telefono = String(req.query.telefono || "").replace(/\D/g, "");
  if (telefono.length === 10) {
    const mias = d().esperas.filter((e) => e.telefono === telefono && e.estado !== "CANCELADA" && e.fecha >= ahora().fecha);
    return res.json({ esperas: mias.map(conServicio) });
  }
  if (req.query.fecha) return res.json({ esperas: d().esperas.filter((e) => e.fecha === req.query.fecha).map(publica) });
  throw new ErrorDeNegocio(400, "Indica tu teléfono (10 dígitos) o una fecha");
});

app.post("/api/lista-espera", (req, res) => {
  const { entrada, nueva } = anotarEnEspera(d(), req.body || {});
  almacen.guardar();
  res.status(nueva ? 201 : 200).json({ espera: conServicio(entrada), nueva });
});

app.delete("/api/lista-espera/:id", (req, res) => {
  const espera = salirDeEspera(d(), req.params.id, req.query.telefono);
  almacen.guardar();
  res.json({ espera: conServicio(espera) });
});

app.get("/api/push/clave", (req, res) => res.json({ clave: llaves.publicKey }));

app.post("/api/push/suscripciones", (req, res) => {
  const { suscripcion, telefono } = req.body || {};
  const tel = String(telefono || "").replace(/\D/g, "");
  let valida = false;
  try { valida = new URL(suscripcion.endpoint).protocol === "https:" && suscripcion.keys?.p256dh && suscripcion.keys?.auth && suscripcion.endpoint.length < 1000; } catch { /* inválida */ }
  if (!valida) throw new ErrorDeNegocio(400, "Suscripción inválida");
  if (tel.length !== 10) throw new ErrorDeNegocio(400, "El teléfono debe tener 10 dígitos");
  d().suscripciones[suscripcion.endpoint] = {
    suscripcion: { endpoint: suscripcion.endpoint, keys: { p256dh: suscripcion.keys.p256dh, auth: suscripcion.keys.auth } },
    telefono: tel, actualizada: new Date().toISOString(),
  };
  almacen.guardar();
  res.status(201).json({ ok: true });
});

app.delete("/api/push/suscripciones", (req, res) => {
  const existia = Boolean(d().suscripciones[req.body?.endpoint]);
  delete d().suscripciones[req.body?.endpoint];
  almacen.guardar();
  res.json({ ok: true, borrada: existia });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

// errores: los de negocio con su estado; los demás, 500 sin detalles internos
app.use((error, req, res, next) => {
  if (error instanceof ErrorDeNegocio) return res.status(error.estado).json({ error: error.message, ...error.extra });
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "JSON mal formado" });
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Petición demasiado grande" });
  console.error(error);
  res.status(500).json({ error: "Error interno" });
});

app.use(express.static(path.join(RAIZ, "public"), {
  setHeaders(res, archivo) {
    if (archivo.endsWith("sw.js") || archivo.endsWith(".webmanifest")) res.set("Cache-Control", "no-cache");
    if (archivo.endsWith(".webmanifest")) res.type("application/manifest+json");
  },
}));

export { app, almacen };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PUERTO, () => console.log(`Lista de espera de Ale Rojas en http://localhost:${PUERTO}  (VAPID: ${llaves.origen})`));
}
