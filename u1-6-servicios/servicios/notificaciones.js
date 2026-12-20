// =====================================================================
// SERVICIO DE NOTIFICACIONES — envía mensajes a las clientas.
// Aquí el envío es simulado: los mensajes quedan en una bandeja de salida
// que se puede ver en el tablero. Cambiar a WhatsApp o SMS reales sólo
// tocaría este servicio; los demás no se enteran.
// =====================================================================
const crypto = require("node:crypto");
const { crearServicio, ErrorDeServicio } = require("../comun/servicio");

const s = crearServicio("notificaciones", { descripcion: "Mensajes a clientas (WhatsApp simulado)" });
const mensajes = [];

s.app.post("/mensajes", (req, res) => {
  const { telefono, texto, tipo = "aviso" } = req.body || {};
  if (!/^\d{10}$/.test(String(telefono || ""))) throw new ErrorDeServicio("Teléfono no válido");
  if (!texto || String(texto).length > 300) throw new ErrorDeServicio("Texto no válido");
  const mensaje = {
    id: crypto.randomUUID().slice(0, 8), telefono: String(telefono), texto: String(texto), tipo,
    canal: "WhatsApp (simulado)", enviado: new Date().toISOString(), traza: req.traza,
  };
  mensajes.unshift(mensaje);
  mensajes.splice(50); // se guardan los últimos 50
  res.status(201).json({ mensaje });
});

s.app.get("/mensajes", (req, res) => res.json({ mensajes: mensajes.slice(0, Math.min(Number(req.query.limite) || 20, 50)) }));

s.alSalud(() => ({ mensajes: mensajes.length }));
s.escuchar();
