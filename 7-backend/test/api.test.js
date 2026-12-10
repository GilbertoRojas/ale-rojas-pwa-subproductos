// Pruebas de la API (node --test). Levantan el servidor en un puerto
// libre con una carpeta de datos temporal.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ar-espera-"));
const { app } = await import("../server.js");
const { ahora, sumarDias } = await import("../lib/agenda.js");

let servidor, base;
before(async () => {
  servidor = app.listen(0);
  await new Promise((r) => servidor.once("listening", r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

const pedir = async (metodo, ruta, cuerpo, encabezados = {}) => {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...encabezados },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  return { estado: r.status, datos: await r.json() };
};
const manana = sumarDias(ahora().fecha, 1);
const pasado = sumarDias(ahora().fecha, 2);

test("salud y catálogo", async () => {
  const salud = await pedir("GET", "/api/salud");
  assert.equal(salud.estado, 200);
  assert.equal(salud.datos.ok, true);
  const catalogo = await pedir("GET", "/api/servicios");
  assert.equal(catalogo.datos.servicios.length, 9);
});

test("la agenda de ejemplo deja mañana sin lugares", async () => {
  const { datos } = await pedir("GET", `/api/horarios?fecha=${manana}&servicio=7`);
  assert.ok(datos.horarios.length > 0);
  assert.equal(datos.libres, 0);
});

test("validaciones de entrada", async () => {
  assert.equal((await pedir("GET", "/api/horarios?fecha=ayer&servicio=1")).estado, 400);
  assert.equal((await pedir("GET", `/api/horarios?fecha=${manana}&servicio=99`)).estado, 404);
  const malTel = await pedir("POST", "/api/lista-espera", { servicioId: 7, fecha: manana, nombre: "Ana", telefono: "123" });
  assert.equal(malTel.estado, 400);
  const json = await fetch(base + "/api/citas", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{malo" });
  assert.equal(json.status, 400);
});

test("bloquea peticiones de otro sitio (CSRF)", async () => {
  const r = await pedir("POST", "/api/lista-espera", { servicioId: 7, fecha: manana, nombre: "Ana", telefono: "2221234567" }, { Origin: "https://otro-sitio.com" });
  assert.equal(r.estado, 403);
});

test("lista de espera: anotarse, no repetir y límite de 3", async () => {
  const persona = { nombre: "Ana López", telefono: "2221234567" };
  const primera = await pedir("POST", "/api/lista-espera", { servicioId: 7, fecha: manana, ...persona });
  assert.equal(primera.estado, 201);
  const repetida = await pedir("POST", "/api/lista-espera", { servicioId: 7, fecha: manana, ...persona });
  assert.equal(repetida.estado, 200);
  assert.equal(repetida.datos.nueva, false);
  await pedir("POST", "/api/lista-espera", { servicioId: 1, fecha: manana, ...persona });
  await pedir("POST", "/api/lista-espera", { servicioId: 2, fecha: manana, ...persona });
  const cuarta = await pedir("POST", "/api/lista-espera", { servicioId: 3, fecha: manana, ...persona });
  assert.equal(cuarta.estado, 429);
  const mias = await pedir("GET", `/api/lista-espera?telefono=${persona.telefono}`);
  assert.equal(mias.datos.esperas.length, 3);
});

test("cancelar una cita avisa a quien espera", async () => {
  const { datos } = await pedir("GET", `/api/citas?fecha=${manana}`);
  const corte = datos.citas.find((c) => c.estado !== "CANCELADA" && c.servicio !== "Aplicación de tinte");
  const cancelada = await pedir("DELETE", `/api/citas/${corte.id}`);
  assert.equal(cancelada.estado, 200);
  assert.ok(cancelada.datos.avisos.candidatos >= 1, "debió encontrar candidatas");
  assert.equal(cancelada.datos.avisos.sinSuscripcion, cancelada.datos.avisos.candidatos);
  const otra = await pedir("DELETE", `/api/citas/${corte.id}`);
  assert.equal(otra.estado, 409);
});

test("agendar en un hueco y no permitir doble reserva", async () => {
  const dias = [pasado, sumarDias(ahora().fecha, 4)];
  let libre;
  for (const fecha of dias) {
    const { datos } = await pedir("GET", `/api/horarios?fecha=${fecha}&servicio=4`);
    const h = datos.horarios.find((x) => x.disponible);
    if (h) { libre = { fecha, hora: h.hora }; break; }
  }
  assert.ok(libre, "los días de ejemplo 2 y 4 tienen huecos");
  const cita = { servicioId: 4, ...libre, nombre: "Beto", telefono: "2229876543" };
  assert.equal((await pedir("POST", "/api/citas", cita)).estado, 201);
  assert.equal((await pedir("POST", "/api/citas", cita)).estado, 409);
});

test("salir de la lista exige el mismo teléfono", async () => {
  const { datos } = await pedir("GET", "/api/lista-espera?telefono=2221234567");
  const id = datos.esperas[0].id;
  assert.equal((await pedir("DELETE", `/api/lista-espera/${id}?telefono=2220000001`)).estado, 404);
  assert.equal((await pedir("DELETE", `/api/lista-espera/${id}?telefono=2221234567`)).estado, 200);
});
