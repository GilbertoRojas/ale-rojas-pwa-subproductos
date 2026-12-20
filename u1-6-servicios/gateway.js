// =====================================================================
// API GATEWAY — la única puerta de entrada desde internet.
//   · Enruta /api/<servicio>/... al servicio que corresponde.
//   · Le pone a cada petición un identificador de traza (x-traza).
//   · Revisa la salud de cada servicio cada 4 segundos.
//   · Si un servicio no responde, contesta 503 sin tumbar a los demás.
//   · Publica el contrato de la API (qué rutas existen y qué hacen).
// =====================================================================
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");

const CONTRATOS = [
  ["catalogo", "GET", "/servicios", "Lista de servicios con duración y precio (filtro opcional ?categoria=)"],
  ["catalogo", "GET", "/servicios/:id", "Un servicio"],
  ["catalogo", "GET", "/horario", "Horario de apertura por día"],
  ["agenda", "GET", "/horarios?fecha=&servicio=", "Horas libres de un día para un servicio (consulta al catálogo)"],
  ["agenda", "GET", "/citas?fecha=", "Citas registradas"],
  ["agenda", "POST", "/citas", "Crea una cita {servicioId, fecha, hora, nombre, telefono} y pide la confirmación a notificaciones"],
  ["agenda", "PATCH", "/citas/:id", "Cambia el estado {estado: atendida|cancelada}; al atender, avisa a lealtad"],
  ["lealtad", "GET", "/tarjetas", "Tarjetas de sellos de las clientas"],
  ["lealtad", "GET", "/tarjetas/:telefono", "Tarjeta de una clienta"],
  ["lealtad", "POST", "/sellos", "Agrega un sello {telefono, nombre, citaId}; con 5 sellos pide avisar del premio"],
  ["notificaciones", "GET", "/mensajes", "Bandeja de mensajes enviados (simulados)"],
  ["notificaciones", "POST", "/mensajes", "Envía un mensaje {telefono, texto, tipo}"],
].map(([servicio, metodo, ruta, descripcion]) => ({ servicio, metodo, ruta: `/api/${servicio}${ruta}`, descripcion }));

function crearGateway({ registro, supervisor }) {
  const app = express();
  const salud = {}; // nombre → último resultado de /salud
  const trazas = new Map(); // id de traza → { id, inicio, peticion, tramos[] }

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    });
    next();
  });
  app.use(express.static(path.join(__dirname, "public")));

  // ---------- Trazas: el recorrido de una operación por varios servicios ----------
  function registrarTramo(tramo) {
    if (!tramo.traza) return;
    const t = trazas.get(tramo.traza);
    if (t) t.tramos.push(tramo);
  }
  function nuevaTraza(id, peticion) {
    trazas.set(id, { id, inicio: new Date().toISOString(), peticion, tramos: [] });
    while (trazas.size > 30) trazas.delete(trazas.keys().next().value);
  }

  // Los servicios reportan aquí sus llamadas a otros servicios (sólo desde el mismo equipo).
  app.post("/interno/tramos", express.json({ limit: "4kb" }), (req, res) => {
    const ip = req.socket.remoteAddress || "";
    if (!/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(ip)) return res.status(403).end();
    registrarTramo(req.body);
    res.status(204).end();
  });

  // ---------- Vigilancia de salud ----------
  async function revisarSalud() {
    await Promise.all(Object.entries(registro).map(async ([nombre, puerto]) => {
      const t0 = performance.now();
      try {
        const r = await fetch(`http://127.0.0.1:${puerto}/salud`, { signal: AbortSignal.timeout(1000) });
        salud[nombre] = { ok: r.ok, ms: Math.round(performance.now() - t0), datos: await r.json(), revisado: new Date().toISOString() };
      } catch (e) {
        salud[nombre] = { ok: false, ms: null, error: e.cause?.code || e.name, revisado: new Date().toISOString() };
      }
    }));
  }
  setInterval(revisarSalud, 4000).unref();
  setTimeout(revisarSalud, 800);

  // ---------- Rutas del sistema (para el tablero) ----------
  app.get("/api/sistema/estado", (req, res) => res.json({
    gateway: { ok: true, pid: process.pid, memoriaMB: Math.round(process.memoryUsage().rss / 1048576) },
    servicios: Object.entries(registro).map(([nombre, puerto]) => ({ nombre, puerto, ...supervisor.estado(nombre), salud: salud[nombre] || null })),
  }));
  app.get("/api/sistema/trazas", (req, res) => res.json({ trazas: [...trazas.values()].reverse().slice(0, 15) }));
  app.get("/api/sistema/trazas/:id", (req, res) => {
    const t = trazas.get(req.params.id);
    return t ? res.json({ traza: t }) : res.status(404).json({ error: "Traza no encontrada" });
  });
  app.get("/api/contratos", (req, res) => res.json({ contratos: CONTRATOS }));

  const limite = new Map(); // límite sencillo: 20 acciones por minuto por IP
  function permitido(ip) {
    const ahora = Date.now();
    const r = limite.get(ip) || { n: 0, desde: ahora };
    if (ahora - r.desde > 60_000) Object.assign(r, { n: 0, desde: ahora });
    r.n += 1;
    limite.set(ip, r);
    return r.n <= 20;
  }

  app.post("/api/sistema/:servicio/:accion", (req, res) => {
    const { servicio, accion } = req.params;
    if (!registro[servicio] || !["detener", "iniciar"].includes(accion)) return res.status(404).json({ error: "No existe" });
    if (!permitido(req.ip)) return res.status(429).json({ error: "Demasiadas acciones, espera un minuto." });
    const hecho = accion === "detener" ? supervisor.detener(servicio) : supervisor.iniciar(servicio);
    setTimeout(revisarSalud, 600);
    res.json({ servicio, accion, hecho, estado: supervisor.estado(servicio) });
  });

  // ---------- Enrutamiento hacia los servicios ----------
  app.all("/api/:servicio/*", express.json({ limit: "10kb" }), async (req, res) => {
    const { servicio } = req.params;
    const puerto = registro[servicio];
    if (!puerto) return res.status(404).json({ error: `No existe el servicio «${servicio}»` });
    if (req.method !== "GET" && !permitido(req.ip)) return res.status(429).json({ error: "Demasiadas peticiones, espera un minuto." });

    const traza = crypto.randomUUID().slice(0, 8);
    const ruta = req.originalUrl.replace(`/api/${servicio}`, "") || "/";
    nuevaTraza(traza, `${req.method} ${req.originalUrl.split("?")[0]}`);
    res.set("x-traza", traza);
    const t0 = performance.now();
    let estado = "sin respuesta";
    try {
      const r = await fetch(`http://127.0.0.1:${puerto}${ruta}`, {
        method: req.method,
        headers: { "content-type": "application/json", "x-traza": traza, "x-origen": "gateway" },
        body: ["GET", "HEAD"].includes(req.method) ? undefined : JSON.stringify(req.body || {}),
        signal: AbortSignal.timeout(4000),
      });
      estado = r.status;
      const cuerpo = await r.text();
      res.status(r.status).type(r.headers.get("content-type") || "application/json").send(cuerpo);
    } catch (e) {
      res.status(503).json({
        error: `El servicio de ${servicio} no está disponible en este momento. El resto de la app sigue funcionando.`,
        servicio, detalle: e.cause?.code || e.name, traza,
      });
    } finally {
      registrarTramo({ traza, origen: "gateway", destino: servicio, metodo: req.method, ruta: ruta.split("?")[0], estado, ms: Math.round(performance.now() - t0), hora: new Date().toISOString() });
    }
  });

  app.use((req, res) => res.status(404).json({ error: "Ruta no encontrada" }));
  return app;
}

module.exports = { crearGateway, CONTRATOS };
