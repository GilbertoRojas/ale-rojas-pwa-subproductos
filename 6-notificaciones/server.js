// ------------------------------------------------------------------
// Subproducto 6 · Notificaciones push — Ale Rojas · Salón y Spa
//
// Servidor de aplicación (Express) que:
//   · entrega la PWA (carpeta public/),
//   · guarda las suscripciones push de cada navegador,
//   · y manda los mensajes al servicio push (FCM, Mozilla, Apple…)
//     firmados con llaves VAPID mediante la librería web-push.
// ------------------------------------------------------------------
import express from "express";
import webpush from "web-push";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { obtenerLlaves } from "./lib/vapid.js";
import { crearAlmacen } from "./lib/almacen.js";
import { encabezados, limitePeticiones, mismoOrigen } from "./lib/seguridad.js";

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const DATOS = process.env.DATA_DIR || path.join(RAIZ, "datos");
const PUERTO = Number(process.env.PORT) || 3006;

const llaves = obtenerLlaves(DATOS);
const contacto = process.env.VAPID_SUBJECT || process.env.RENDER_EXTERNAL_URL || "mailto:salon@alerojas.mx";
webpush.setVapidDetails(contacto, llaves.publicKey, llaves.privateKey);

// endpoint → { suscripcion, creada }
const almacen = crearAlmacen(path.join(DATOS, "suscripciones.json"), { suscripciones: {} });
const suscripciones = () => almacen.datos.suscripciones;

// ---------------- mensajes que sabe mandar el salón ----------------
const MENSAJES = {
  prueba: () => ({
    titulo: "Ale Rojas · Prueba de push",
    cuerpo: "Este aviso salió del servidor, pasó por el servicio push de tu navegador y lo mostró el service worker.",
    url: "/?desde=push",
    etiqueta: "prueba",
  }),
  recordatorio: ({ servicio = "Corte y peinado", hora = "17:00" } = {}) => ({
    titulo: "Recordatorio de tu cita",
    cuerpo: `Mañana a las ${hora} tienes ${servicio} en Ale Rojas. ¿Confirmas tu asistencia?`,
    url: "/?desde=recordatorio",
    etiqueta: "recordatorio-cita",
    requiereInteraccion: true,
    acciones: [
      { action: "confirmar", title: "Confirmar" },
      { action: "reprogramar", title: "Reprogramar" },
    ],
  }),
  promocion: () => ({
    titulo: "Martes de uñas 💅",
    cuerpo: "Hoy manicura y pedicura con 15 % de descuento. Agenda tu lugar.",
    url: "/?desde=promocion",
    etiqueta: "promocion",
    imagen: "/iconos/promo-unas.png",
    acciones: [{ action: "agendar", title: "Agendar" }],
  }),
};

async function enviar(endpoint, mensaje) {
  const registro = suscripciones()[endpoint];
  if (!registro) return { ok: false, motivo: "suscripción no registrada" };
  try {
    const resultado = await webpush.sendNotification(registro.suscripcion, JSON.stringify({ ...mensaje, enviado: Date.now() }), {
      TTL: 60 * 60,          // si el equipo está apagado, el servicio push lo guarda 1 hora
      urgency: "high",
    });
    registro.enviadas = (registro.enviadas || 0) + 1;
    almacen.guardar();
    return { ok: true, estado: resultado.statusCode };
  } catch (error) {
    // 404 / 410: la suscripción ya no existe (el usuario quitó el permiso o caducó)
    if (error.statusCode === 404 || error.statusCode === 410) {
      delete suscripciones()[endpoint];
      almacen.guardar();
      return { ok: false, motivo: "la suscripción caducó; vuelve a suscribirte", estado: error.statusCode };
    }
    console.error("Error al enviar push:", error.statusCode, error.body || error.message);
    return { ok: false, motivo: "el servicio push rechazó el mensaje", estado: error.statusCode };
  }
}

function suscripcionValida(s) {
  try {
    const url = new URL(s.endpoint);
    return url.protocol === "https:" && typeof s.keys?.p256dh === "string" && typeof s.keys?.auth === "string"
      && s.keys.p256dh.length < 200 && s.keys.auth.length < 100 && s.endpoint.length < 1000;
  } catch {
    return false;
  }
}

// ---------------- servidor ----------------
const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(encabezados);
app.use("/api", limitePeticiones({ maximo: 40 }), mismoOrigen, express.json({ limit: "8kb" }));

app.get("/api/salud", (req, res) => {
  res.json({ ok: true, servicio: "notificaciones", suscripciones: Object.keys(suscripciones()).length, llaves: llaves.origen });
});

app.get("/api/push/clave", (req, res) => res.json({ clave: llaves.publicKey }));

app.post("/api/push/suscripciones", (req, res) => {
  const suscripcion = req.body?.suscripcion;
  if (!suscripcionValida(suscripcion)) return res.status(400).json({ error: "Suscripción inválida" });
  const previa = suscripciones()[suscripcion.endpoint];
  suscripciones()[suscripcion.endpoint] = {
    suscripcion: { endpoint: suscripcion.endpoint, expirationTime: suscripcion.expirationTime ?? null, keys: suscripcion.keys },
    creada: previa?.creada || new Date().toISOString(),
    enviadas: previa?.enviadas || 0,
  };
  almacen.guardar();
  res.status(previa ? 200 : 201).json({ ok: true, nueva: !previa, servicioPush: new URL(suscripcion.endpoint).host });
});

app.delete("/api/push/suscripciones", (req, res) => {
  const endpoint = req.body?.endpoint;
  const existia = Boolean(endpoint && suscripciones()[endpoint]);
  if (existia) { delete suscripciones()[endpoint]; almacen.guardar(); }
  res.json({ ok: true, borrada: existia });
});

app.post("/api/push/enviar", async (req, res) => {
  const { endpoint, tipo = "prueba", segundos = 0, servicio, hora } = req.body || {};
  if (!MENSAJES[tipo]) return res.status(400).json({ error: "Tipo de mensaje desconocido" });
  if (!endpoint || !suscripciones()[endpoint]) return res.status(404).json({ error: "Primero suscríbete" });
  const espera = Math.min(Math.max(Number(segundos) || 0, 0), 120);
  const mensaje = MENSAJES[tipo]({
    servicio: typeof servicio === "string" ? servicio.slice(0, 40) : undefined,
    hora: /^\d{2}:\d{2}$/.test(hora || "") ? hora : undefined,
  });
  if (espera > 0) {
    setTimeout(() => enviar(endpoint, mensaje), espera * 1000);
    return res.status(202).json({ ok: true, programada: true, segundos: espera });
  }
  const resultado = await enviar(endpoint, mensaje);
  res.status(resultado.ok ? 200 : 502).json(resultado);
});

app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

// Archivos de la PWA. El service worker y el manifiesto nunca se guardan
// en la caché HTTP para que el navegador detecte versiones nuevas.
app.use(express.static(path.join(RAIZ, "public"), {
  setHeaders(res, archivo) {
    if (archivo.endsWith("sw.js") || archivo.endsWith(".webmanifest")) res.set("Cache-Control", "no-cache");
    if (archivo.endsWith(".webmanifest")) res.type("application/manifest+json");
  },
}));

export { app, llaves };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PUERTO, () => {
    console.log(`Notificaciones de Ale Rojas en http://localhost:${PUERTO}  (llaves VAPID: ${llaves.origen})`);
  });
}
