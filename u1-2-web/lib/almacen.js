// Almacén JSON sencillo: lee el archivo al iniciar y lo vuelve a escribir en
// cada cambio (primero a un archivo temporal y luego lo renombra, para que un
// corte de luz nunca lo deje a medias).
const fs = require("node:fs");
const path = require("node:path");

function crearAlmacen(archivo, inicial) {
  let datos;
  try {
    datos = JSON.parse(fs.readFileSync(archivo, "utf8"));
  } catch {
    datos = inicial();
  }
  return {
    get datos() { return datos; },
    guardar() {
      fs.mkdirSync(path.dirname(archivo), { recursive: true });
      const temporal = `${archivo}.tmp`;
      fs.writeFileSync(temporal, JSON.stringify(datos, null, 2));
      fs.renameSync(temporal, archivo);
    },
  };
}

module.exports = { crearAlmacen };
