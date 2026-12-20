// =====================================================================
// Plantilla común de un servicio. Cada servicio es un programa aparte
// (su propio proceso, su propio puerto y sus propios datos) y sólo se
// comunica con los demás por HTTP y JSON, a través de contratos públicos.
// =====================================================================
const crypto = require("node:crypto");
const express = require("express");

const REGISTRO = JSON.parse(process.env.REGISTRO || "{}"); // nombre del servicio → puerto
const PUERTO_GATEWAY = Number(process.env.PUERTO_GATEWAY || 0);

class ErrorDeServicio extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.estado = estado;
  }
}

/** Express 4 no atrapa errores de funciones async: este envoltorio los pasa a next(). */
const asincrono = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function crearServicio(nombre, { descripcion = "" } = {}) {
  const app = express();
  const inicio = Date.now();
  let peticiones = 0;
  let extraSalud = () => ({});

  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));
  app.use((req, res, next) => {
    peticiones += 1;
    // El identificador de traza viaja en cada llamada para seguir una operación de punta a punta.
    req.traza = req.get("x-traza") || crypto.randomUUID().slice(0, 8);
    res.set("x-servicio", nombre);
    next();
  });

  // Todo servicio expone su estado de salud: el gateway lo consulta cada pocos segundos.
  app.get("/salud", (req, res) => res.json({
    servicio: nombre,
    descripcion,
    ok: true,
    pid: process.pid,
    activoDesde: new Date(inicio).toISOString(),
    peticiones,
    memoriaMB: Math.round(process.memoryUsage().rss / 1048576),
    ...extraSalud(),
  }));

  /** Reporta al gateway el tramo de una llamada entre servicios (para la traza). */
  function reportarTramo(tramo) {
    if (!PUERTO_GATEWAY) return;
    fetch(`http://127.0.0.1:${PUERTO_GATEWAY}/interno/tramos`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(tramo),
    }).catch(() => {});
  }

  /** Llama a otro servicio por su nombre (descubrimiento por registro), con tiempo límite. */
  async function llamar(req, destino, ruta, { metodo = "GET", cuerpo, tiempoMs = 1500 } = {}) {
    const puerto = REGISTRO[destino];
    const t0 = performance.now();
    let estado = "sin respuesta";
    try {
      if (!puerto) throw new ErrorDeServicio(`Servicio desconocido: ${destino}`, 500);
      const r = await fetch(`http://127.0.0.1:${puerto}${ruta}`, {
        method: metodo,
        headers: { "content-type": "application/json", "x-traza": req?.traza || "", "x-origen": nombre },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(tiempoMs),
      });
      estado = r.status;
      const json = await r.json().catch(() => null);
      if (!r.ok) throw new ErrorDeServicio(json?.error || `HTTP ${r.status}`, r.status);
      return json;
    } finally {
      reportarTramo({
        traza: req?.traza, origen: nombre, destino, metodo, ruta: ruta.split("?")[0],
        estado, ms: Math.round(performance.now() - t0), hora: new Date().toISOString(),
      });
    }
  }

  function escuchar(puerto = Number(process.env.PUERTO)) {
    // Manejo de errores al final de todas las rutas
    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
      const estado = err.estado || (err.type === "entity.parse.failed" ? 400 : 500);
      if (estado === 500) console.error(`[${nombre}]`, err);
      res.status(estado).json({ error: estado === 500 ? "Error interno" : err.message, servicio: nombre });
    });
    app.use((req, res) => res.status(404).json({ error: "Ruta no encontrada", servicio: nombre }));
    // 127.0.0.1: el servicio NO es accesible desde internet, sólo a través del gateway.
    return app.listen(puerto, "127.0.0.1", () => console.log(`[${nombre}] escuchando en 127.0.0.1:${puerto}`));
  }

  return {
    app, llamar, escuchar, ErrorDeServicio,
    alSalud: (fn) => { extraSalud = fn; },
  };
}

module.exports = { crearServicio, ErrorDeServicio, asincrono, REGISTRO };
