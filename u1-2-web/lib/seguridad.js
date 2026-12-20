// Medidas de seguridad de la aplicación web.
const crypto = require("node:crypto");

/** Cabeceras HTTP que endurecen el navegador contra ataques comunes. */
function cabeceras(req, res, next) {
  res.set({
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  next();
}

/** Token CSRF: cada formulario lleva un valor secreto que sólo conoce la sesión de quien lo abrió. */
function csrf(req, res, next) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString("hex");
  res.locals.csrf = req.session.csrf;
  if (req.method === "POST") {
    const enviado = String(req.body?._csrf || "");
    const esperado = req.session.csrf;
    const ok = enviado.length === esperado.length && crypto.timingSafeEqual(Buffer.from(enviado), Buffer.from(esperado));
    if (!ok) return res.status(403).render("error", { titulo: "Formulario vencido", mensaje: "Vuelve a cargar la página e inténtalo otra vez." });
  }
  next();
}

/** Limita los intentos de inicio de sesión por dirección IP (contra ataques de fuerza bruta). */
function limiteIntentos({ maximo = 5, ventanaMs = 10 * 60 * 1000 } = {}) {
  const intentos = new Map();
  return {
    bloqueado(ip) {
      const r = intentos.get(ip);
      if (!r || Date.now() - r.desde > ventanaMs) return false;
      return r.n >= maximo;
    },
    fallo(ip) {
      const r = intentos.get(ip);
      if (!r || Date.now() - r.desde > ventanaMs) intentos.set(ip, { n: 1, desde: Date.now() });
      else r.n += 1;
    },
    limpiar(ip) { intentos.delete(ip); },
  };
}

/** Compara la contraseña sin revelar por el tiempo de respuesta cuántos caracteres acertó. */
function igualSeguro(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

module.exports = { cabeceras, csrf, limiteIntentos, igualSeguro };
