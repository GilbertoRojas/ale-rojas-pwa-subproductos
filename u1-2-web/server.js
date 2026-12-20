// =====================================================================
// Ale Rojas · Agenda web — Subproducto 2 (Unidad I): aplicación web
//
// Arquitectura cliente-servidor clásica:
//   · El NAVEGADOR (cliente) pide páginas por HTTP y envía formularios.
//   · El SERVIDOR (este archivo, Node.js + Express) aplica las reglas del
//     negocio, guarda los datos y responde con HTML ya armado (EJS).
// No hay que instalar nada: basta con abrir la dirección en cualquier navegador.
// =====================================================================
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const session = require("express-session");

const S = require("./lib/salon");
const A = require("./lib/agenda");
const { crearAlmacen } = require("./lib/almacen");
const { cabeceras, csrf, limiteIntentos, igualSeguro } = require("./lib/seguridad");

const PUERTO = Number(process.env.PORT) || 3002;
const PRODUCCION = process.env.NODE_ENV === "production" || process.env.RENDER === "true";
const USUARIO = process.env.PANEL_USUARIO || "encargada";
const CLAVE = process.env.PANEL_CLAVE || "ale2026";
const CLAVE_DEMO = !process.env.PANEL_CLAVE;

const almacen = crearAlmacen(path.join(__dirname, "datos", "agenda.json"), A.datosDeEjemplo);
const datos = () => almacen.datos;
const intentos = limiteIntentos();

const app = express();
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("trust proxy", 1); // Render pone un proxy HTTPS delante de la app
app.disable("x-powered-by");

app.use(cabeceras);
app.use(express.static(path.join(__dirname, "public"), { maxAge: "7d" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));
app.use(session({
  name: "ar.sid",
  secret: process.env.SESION_SECRETO || crypto.randomBytes(32).toString("hex"),
  resave: false,
  saveUninitialized: true,
  cookie: { httpOnly: true, sameSite: "lax", secure: PRODUCCION, maxAge: 8 * 60 * 60 * 1000 },
}));
// Variables disponibles en todas las vistas
app.use((req, res, next) => {
  Object.assign(res.locals, {
    S, salon: S.SALON, estado: S.estadoDelSalon(), ruta: req.path, admin: !!req.session.admin,
    aviso: req.session.aviso || null,
  });
  delete req.session.aviso;
  next();
});

app.use(csrf);


const avisar = (req, texto) => { req.session.aviso = texto; };
const conServicio = (c) => ({ ...c, servicio: S.servicio(c.servicioId), fin: S.aHora(S.aMin(c.hora) + S.servicio(c.servicioId).minutos) });

// ---------------------------------------------------------------------
// Páginas públicas
// ---------------------------------------------------------------------
app.get("/", (req, res) => {
  const hoy = S.ahoraEnSalon();
  res.render("inicio", { titulo: "Inicio", hoy, destacados: [7, 1, 2].map(S.servicio) });
});

app.get("/servicios", (req, res) => {
  const categoria = S.CATEGORIAS.includes(req.query.categoria) ? req.query.categoria : "";
  const q = String(req.query.q || "").trim().slice(0, 40);
  const lista = S.SERVICIOS.filter((s) =>
    (!categoria || s.categoria === categoria) &&
    (!q || `${s.nombre} ${s.descripcion}`.toLowerCase().includes(q.toLowerCase())));
  res.render("servicios", { titulo: "Servicios y precios", lista, categoria, q });
});

app.get("/reservar", (req, res) => {
  const hoy = S.ahoraEnSalon().fecha;
  const servicioId = S.servicio(req.query.servicio) ? Number(req.query.servicio) : 7;
  let fecha = A.fechaPermitida(req.query.fecha) ? req.query.fecha : hoy;
  // Si hoy ya no hay lugar, se propone el siguiente día que sí tenga.
  if (!req.query.fecha) {
    for (let i = 0; i <= A.DIAS_ADELANTE && !A.horasLibres(datos(), fecha, servicioId).length; i++) fecha = S.sumarDias(hoy, i + 1);
  }
  res.render("reservar", {
    titulo: "Reservar cita", servicioId, fecha, hoy, maximo: S.sumarDias(hoy, A.DIAS_ADELANTE),
    horas: A.horasLibres(datos(), fecha, servicioId), form: req.session.form || {}, error: req.session.error || null,
  });
  delete req.session.form;
  delete req.session.error;
});

app.post("/reservar", (req, res) => {
  try {
    const cita = A.crearCita(datos(), {
      servicioId: req.body.servicio, fecha: req.body.fecha, hora: req.body.hora,
      nombre: req.body.nombre, telefono: req.body.telefono, notas: req.body.notas,
    });
    almacen.guardar();
    req.session.misCitas = [...(req.session.misCitas || []), cita.folio];
    res.redirect(303, `/confirmacion/${cita.folio}`);
  } catch (e) {
    if (!(e instanceof A.ErrorDeNegocio)) throw e;
    req.session.error = e.message;
    req.session.form = { nombre: req.body.nombre, telefono: req.body.telefono, notas: req.body.notas };
    res.redirect(303, `/reservar?servicio=${encodeURIComponent(req.body.servicio || "")}&fecha=${encodeURIComponent(req.body.fecha || "")}`);
  }
});

app.get("/confirmacion/:folio", (req, res, next) => {
  // Sólo quien acaba de reservar (misma sesión) ve la confirmación con sus datos.
  if (!(req.session.misCitas || []).includes(req.params.folio)) return next();
  const cita = datos().citas.find((c) => c.folio === req.params.folio);
  if (!cita) return next();
  res.render("confirmacion", { titulo: "Cita confirmada", cita: conServicio(cita) });
});

app.get("/mi-cita", (req, res) => res.render("mi-cita", { titulo: "Consultar mi cita", cita: null, error: null, folio: "" }));

app.post("/mi-cita", (req, res) => {
  const cita = A.buscarCita(datos(), req.body.folio, req.body.telefono);
  res.status(cita ? 200 : 404).render("mi-cita", {
    titulo: "Consultar mi cita", cita: cita && conServicio(cita), folio: req.body.folio,
    error: cita ? null : "No encontramos una cita con ese folio y teléfono.", telefono: req.body.telefono,
  });
});

app.post("/mi-cita/cancelar", (req, res) => {
  const cita = A.buscarCita(datos(), req.body.folio, req.body.telefono);
  if (!cita || cita.estado !== "pendiente") {
    avisar(req, "No se pudo cancelar: revisa el folio y el teléfono.");
    return res.redirect(303, "/mi-cita");
  }
  A.cambiarEstado(datos(), cita.id, "cancelada");
  almacen.guardar();
  avisar(req, `Cancelaste tu cita ${cita.folio}. El horario quedó libre para otra clienta.`);
  res.redirect(303, "/mi-cita");
});

// ---------------------------------------------------------------------
// Panel de la encargada (requiere iniciar sesión)
// ---------------------------------------------------------------------
const soloAdmin = (req, res, next) => (req.session.admin ? next() : res.redirect(303, "/panel/entrar"));

app.get("/panel/entrar", (req, res) => res.render("entrar", { titulo: "Entrar al panel", error: null, CLAVE_DEMO, USUARIO }));

app.post("/panel/entrar", (req, res) => {
  const ip = req.ip;
  if (intentos.bloqueado(ip)) {
    return res.status(429).render("entrar", { titulo: "Entrar al panel", error: "Demasiados intentos. Espera 10 minutos.", CLAVE_DEMO, USUARIO });
  }
  if (igualSeguro(req.body.usuario, USUARIO) && igualSeguro(req.body.clave, CLAVE)) {
    intentos.limpiar(ip);
    return req.session.regenerate(() => { // sesión nueva al entrar: evita robo de sesión
      req.session.admin = true;
      res.redirect(303, "/panel");
    });
  }
  intentos.fallo(ip);
  res.status(401).render("entrar", { titulo: "Entrar al panel", error: "Usuario o contraseña incorrectos.", CLAVE_DEMO, USUARIO });
});

app.post("/panel/salir", (req, res) => req.session.destroy(() => res.redirect(303, "/")));

app.get("/panel", soloAdmin, (req, res) => {
  const hoy = S.ahoraEnSalon().fecha;
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha || "") ? req.query.fecha : hoy;
  const r = A.resumen(datos(), fecha);
  res.render("panel", {
    titulo: "Panel de la encargada", fecha, hoy, r,
    citas: r.delDia.map(conServicio), anterior: S.sumarDias(fecha, -1), siguiente: S.sumarDias(fecha, 1),
  });
});

app.post("/panel/citas/:id/estado", soloAdmin, (req, res) => {
  const cita = A.cambiarEstado(datos(), req.params.id, req.body.estado);
  almacen.guardar();
  avisar(req, `${cita.nombre}: cita marcada como «${req.body.estado}».`);
  res.redirect(303, `/panel?fecha=${cita.fecha}`);
});

// Estado del servidor en JSON (lo usa Render para saber si la app está viva)
app.get("/salud", (req, res) => res.json({ ok: true, app: "ale-rojas-web", citas: datos().citas.length, hora: new Date().toISOString() }));

// ---------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------
app.use((req, res) => res.status(404).render("error", { titulo: "Página no encontrada", mensaje: "La dirección que buscas no existe." }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const estado = err instanceof A.ErrorDeNegocio ? err.estado : 500;
  if (estado === 500) console.error(err);
  res.status(estado).render("error", { titulo: "Algo salió mal", mensaje: estado === 500 ? "Error interno del servidor." : err.message });
});

if (require.main === module) {
  app.listen(PUERTO, () => console.log(`Agenda web lista en http://localhost:${PUERTO}`));
}

module.exports = { app, almacen };
