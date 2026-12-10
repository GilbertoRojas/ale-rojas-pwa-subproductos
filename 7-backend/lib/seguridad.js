// Encabezados de seguridad, límite de peticiones y verificación de
// origen para que otro sitio no pueda usar la API desde el navegador
// de un visitante (CSRF).
export function encabezados(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
      "script-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; " +
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  });
  if (req.secure || req.headers["x-forwarded-proto"] === "https") {
    res.set("Strict-Transport-Security", "max-age=31536000");
  }
  next();
}

export function limitePeticiones({ ventanaMs = 60_000, maximo = 60 } = {}) {
  const conteos = new Map();
  setInterval(() => conteos.clear(), ventanaMs).unref();
  return (req, res, next) => {
    const clave = req.ip;
    const n = (conteos.get(clave) || 0) + 1;
    conteos.set(clave, n);
    if (n > maximo) return res.status(429).json({ error: "Demasiadas peticiones, espera un minuto." });
    next();
  };
}

export function mismoOrigen(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origen = req.get("origin");
  if (!origen) return next();   // herramientas como curl o pruebas no mandan Origin
  const anfitrion = req.get("x-forwarded-host") || req.get("host");
  if (new URL(origen).host !== anfitrion) {
    return res.status(403).json({ error: "Origen no permitido" });
  }
  next();
}
