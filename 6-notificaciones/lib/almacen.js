// Almacén JSON muy simple: lee al iniciar y guarda en disco con un
// pequeño retraso para juntar varios cambios en una sola escritura.
// En el plan gratuito de Render el disco es temporal: los datos se
// reinician cuando el servicio se duerme o se vuelve a publicar.
import fs from "node:fs";
import path from "node:path";

export function crearAlmacen(archivo, inicial) {
  let datos;
  try {
    datos = JSON.parse(fs.readFileSync(archivo, "utf8"));
  } catch {
    datos = typeof inicial === "function" ? inicial() : structuredClone(inicial);
  }
  let pendiente = null;
  function guardar() {
    clearTimeout(pendiente);
    pendiente = setTimeout(() => {
      fs.mkdirSync(path.dirname(archivo), { recursive: true });
      const temporal = archivo + ".tmp";
      fs.writeFileSync(temporal, JSON.stringify(datos, null, 2));
      fs.renameSync(temporal, archivo);   // escritura atómica
    }, 150);
  }
  return {
    get datos() { return datos; },
    guardar,
    reemplazar(nuevos) { datos = nuevos; guardar(); },
  };
}
