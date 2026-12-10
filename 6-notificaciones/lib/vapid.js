// ------------------------------------------------------------------
// Llaves VAPID (identifican a este servidor ante el servicio push).
//
// Orden de búsqueda:
//   1. VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY en variables de entorno.
//   2. VAPID_SEMILLA: un valor aleatorio que Render genera solo
//      (render.yaml → generateValue). De él se deriva SIEMPRE la misma
//      llave privada P-256 y su llave pública, así no hay que copiar
//      llaves a mano y no cambian entre reinicios.
//   3. En local: se generan una vez y se guardan en datos/llaves-vapid.json.
// ------------------------------------------------------------------
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import webpush from "web-push";

const base64url = (buf) => Buffer.from(buf).toString("base64url");

export function derivarDeSemilla(semilla) {
  let privada = crypto.createHash("sha256").update(String(semilla)).digest();
  for (let intento = 0; intento < 5; intento++) {
    try {
      const ecdh = crypto.createECDH("prime256v1");
      ecdh.setPrivateKey(privada);
      return { publicKey: base64url(ecdh.getPublicKey()), privateKey: base64url(privada) };
    } catch {
      // probabilidad casi nula: el número quedó fuera de la curva; se vuelve a mezclar
      privada = crypto.createHash("sha256").update(privada).digest();
    }
  }
  throw new Error("No se pudo derivar una llave VAPID válida");
}

export function obtenerLlaves(carpetaDatos) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SEMILLA } = process.env;
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
    return { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY, origen: "variables de entorno" };
  }
  if (VAPID_SEMILLA) return { ...derivarDeSemilla(VAPID_SEMILLA), origen: "derivadas de VAPID_SEMILLA" };

  const archivo = path.join(carpetaDatos, "llaves-vapid.json");
  try {
    return { ...JSON.parse(fs.readFileSync(archivo, "utf8")), origen: "datos/llaves-vapid.json" };
  } catch {
    const nuevas = webpush.generateVAPIDKeys();
    fs.mkdirSync(carpetaDatos, { recursive: true });
    fs.writeFileSync(archivo, JSON.stringify(nuevas, null, 2));
    return { ...nuevas, origen: "generadas en este equipo" };
  }
}
