// =====================================================================
// Ale Rojas · Servicios conectados — Subproducto 6 (Unidad I)
// Aplicación orientada a servicios (SOA / microservicios).
//
//   Navegador ──HTTP──▶ API GATEWAY (este proceso, puerto público)
//                          │  enruta, mide, vigila la salud y guarda trazas
//                          ├──▶ catalogo        (proceso aparte, 127.0.0.1:4101)
//                          ├──▶ agenda          (proceso aparte, 127.0.0.1:4102)
//                          ├──▶ lealtad         (proceso aparte, 127.0.0.1:4103)
//                          └──▶ notificaciones  (proceso aparte, 127.0.0.1:4104)
//
// Cada servicio es un programa independiente con sus propios datos. Si uno
// se detiene, los demás siguen funcionando.
// =====================================================================
const path = require("node:path");
const { fork } = require("node:child_process");
const { crearGateway } = require("./gateway");

const PUERTO = Number(process.env.PORT) || 3006;
const REGISTRO = { catalogo: 4101, agenda: 4102, lealtad: 4103, notificaciones: 4104 };
const REINICIO_AUTOMATICO_MS = 60_000; // en la demo pública, un servicio detenido vuelve solo en 1 minuto

// ---------- Supervisor: arranca, detiene y revive los procesos ----------
const procesos = {};
const detenidos = {}; // nombre → hora en que se detuvo a propósito

function iniciar(nombre) {
  if (procesos[nombre]) return false;
  delete detenidos[nombre];
  const hijo = fork(path.join(__dirname, "servicios", `${nombre}.js`), [], {
    env: { ...process.env, PUERTO: String(REGISTRO[nombre]), REGISTRO: JSON.stringify(REGISTRO), PUERTO_GATEWAY: String(PUERTO) },
    stdio: "inherit",
  });
  procesos[nombre] = hijo;
  hijo.on("exit", (codigo) => {
    delete procesos[nombre];
    if (detenidos[nombre]) return; // se detuvo a propósito
    console.log(`[supervisor] ${nombre} terminó (código ${codigo}); se reinicia en 2 s`);
    setTimeout(() => iniciar(nombre), 2000);
  });
  return true;
}

function detener(nombre) {
  const hijo = procesos[nombre];
  if (!hijo) return false;
  detenidos[nombre] = Date.now();
  hijo.kill();
  setTimeout(() => { if (detenidos[nombre]) iniciar(nombre); }, REINICIO_AUTOMATICO_MS).unref();
  return true;
}

const supervisor = {
  iniciar,
  detener,
  estado: (nombre) => ({
    corriendo: !!procesos[nombre],
    pid: procesos[nombre]?.pid || null,
    detenidoDesde: detenidos[nombre] ? new Date(detenidos[nombre]).toISOString() : null,
    vuelveEn: detenidos[nombre] ? Math.max(0, Math.round((detenidos[nombre] + REINICIO_AUTOMATICO_MS - Date.now()) / 1000)) : null,
  }),
};

Object.keys(REGISTRO).forEach(iniciar);

const app = crearGateway({ registro: REGISTRO, supervisor });
const servidor = app.listen(PUERTO, () => console.log(`API Gateway en http://localhost:${PUERTO}`));

function apagar() {
  Object.keys(detenidos).forEach((n) => delete detenidos[n]);
  for (const n of Object.keys(procesos)) { detenidos[n] = Date.now(); procesos[n].kill(); }
  servidor.close(() => process.exit(0));
}
process.on("SIGTERM", apagar);
process.on("SIGINT", apagar);

module.exports = { servidor, supervisor, REGISTRO };
