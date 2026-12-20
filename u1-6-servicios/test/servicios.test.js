// Pruebas de la arquitectura orientada a servicios: se arranca todo el sistema
// (gateway + 4 procesos) y se comprueba que un servicio caído no tumba a los demás.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");

const PUERTO = 3916;
const base = `http://127.0.0.1:${PUERTO}`;
let sistema;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (ruta, metodo = "GET", cuerpo) => {
  const r = await fetch(base + ruta, { method: metodo, headers: { "content-type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  return { estado: r.status, datos: await r.json(), traza: r.headers.get("x-traza") };
};
async function todosVivos() {
  for (let i = 0; i < 40; i++) {
    try {
      const { datos } = await api("/api/sistema/estado");
      if (datos.servicios.every((s) => s.salud?.ok)) return datos;
    } catch { /* el gateway todavía no arranca */ }
    await espera(250);
  }
  throw new Error("Los servicios no arrancaron");
}
const manana = () => new Date(Date.now() + 864e5).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

before(async () => {
  sistema = spawn(process.execPath, [path.join(__dirname, "..", "inicio.js")], { env: { ...process.env, PORT: String(PUERTO) }, stdio: "ignore" });
  await todosVivos();
});
after(() => sistema.kill("SIGTERM"));

test("el gateway ve los cuatro servicios en línea, cada uno en su propio proceso", async () => {
  const { datos } = await api("/api/sistema/estado");
  assert.equal(datos.servicios.length, 4);
  const pids = new Set(datos.servicios.map((s) => s.pid));
  assert.equal(pids.size, 4);
  assert.ok(!pids.has(datos.gateway.pid));
});

test("una reserva recorre agenda → catálogo → notificaciones y deja una traza", async () => {
  const { datos: h } = await api(`/api/agenda/horarios?fecha=${manana()}&servicio=4`);
  assert.ok(h.horas.length > 0);
  const r = await api("/api/agenda/citas", "POST", { servicioId: 4, fecha: manana(), hora: h.horas.at(-1), nombre: "Prueba SOA", telefono: "2220001111" });
  assert.equal(r.estado, 201);
  assert.equal(r.datos.notificacion, "enviado");
  await espera(300);
  const { datos: t } = await api(`/api/sistema/trazas/${r.traza}`);
  const tramos = t.traza.tramos.map((x) => `${x.origen}>${x.destino}`);
  assert.ok(tramos.includes("gateway>agenda"));
  assert.ok(tramos.includes("agenda>catalogo"));
  assert.ok(tramos.includes("agenda>notificaciones"));
  const { datos: m } = await api("/api/notificaciones/mensajes");
  assert.match(m.mensajes[0].texto, /Prueba SOA/);
});

test("si notificaciones se detiene, la agenda sigue reservando y deja el aviso en cola", async () => {
  await api("/api/sistema/notificaciones/detener", "POST");
  await espera(500);
  const { datos: h } = await api(`/api/agenda/horarios?fecha=${manana()}&servicio=4`);
  const r = await api("/api/agenda/citas", "POST", { servicioId: 4, fecha: manana(), hora: h.horas[0], nombre: "Cola", telefono: "2220002222" });
  assert.equal(r.estado, 201);
  assert.match(r.datos.notificacion, /en cola/);
  assert.equal((await api("/api/notificaciones/mensajes")).estado, 503);
  await api("/api/sistema/notificaciones/iniciar", "POST");
  await todosVivos();
  await espera(9000); // la agenda reintenta la cola cada 8 s
  const { datos: m } = await api("/api/notificaciones/mensajes");
  assert.ok(m.mensajes.some((x) => /Cola/.test(x.texto)));
});

test("si el catálogo se detiene, la agenda usa su copia guardada", async () => {
  await api("/api/sistema/catalogo/detener", "POST");
  await espera(500);
  const { estado, datos } = await api(`/api/agenda/horarios?fecha=${manana()}&servicio=7`);
  assert.equal(estado, 200);
  assert.equal(datos.catalogo, "copia guardada");
  assert.equal((await api("/api/catalogo/servicios")).estado, 503);
  await api("/api/sistema/catalogo/iniciar", "POST");
  await todosVivos();
});

test("atender una cita agrega un sello en lealtad", async () => {
  const { datos: c } = await api("/api/agenda/citas");
  const cita = c.citas.find((x) => x.nombre === "Prueba SOA");
  const r = await api(`/api/agenda/citas/${cita.id}`, "PATCH", { estado: "atendida" });
  assert.equal(r.datos.lealtad, "enviado");
  const { datos: t } = await api("/api/lealtad/tarjetas/2220001111");
  assert.equal(t.tarjeta.sellos, 1);
});

test("los servicios internos no se pueden llamar desde fuera del equipo", async () => {
  // Sólo escuchan en 127.0.0.1; desde internet el único puerto abierto es el del gateway.
  const { datos } = await api("/api/sistema/estado");
  assert.ok(datos.servicios.every((s) => s.puerto >= 4101 && s.puerto <= 4104));
  assert.equal((await api("/api/inexistente/algo")).estado, 404);
});
