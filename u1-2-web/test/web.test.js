// Pruebas de la aplicación web: se levanta el servidor en un puerto libre
// y se navega como lo haría un navegador (con cookie de sesión y formularios).
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

fs.rmSync(path.join(__dirname, "..", "datos"), { recursive: true, force: true });
const { app } = require("../server");
const { ahoraEnSalon, sumarDias } = require("../lib/salon");

let servidor, base;
before(async () => {
  servidor = app.listen(0);
  await new Promise((r) => servidor.once("listening", r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

/** Navegador mínimo: guarda la cookie de sesión y lee el token CSRF de la página. */
function navegador() {
  let cookie = "";
  const pedir = async (ruta, opciones = {}) => {
    const r = await fetch(base + ruta, { redirect: "manual", ...opciones, headers: { cookie, ...(opciones.headers || {}) } });
    const nueva = r.headers.get("set-cookie");
    if (nueva) cookie = nueva.split(";")[0];
    return r;
  };
  return {
    get: (ruta) => pedir(ruta),
    post: (ruta, campos) => pedir(ruta, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(campos),
    }),
  };
}
const token = (html) => html.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
const manana = () => sumarDias(ahoraEnSalon().fecha, 1);

test("la página de inicio responde con HTML y cabeceras de seguridad", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/html/);
  assert.match(r.headers.get("content-security-policy"), /default-src 'self'/);
  assert.match(await r.text(), /Agenda tu cita en línea/);
});

test("el servidor filtra el catálogo por categoría", async () => {
  const html = await (await fetch(base + "/servicios?categoria=Cabello")).text();
  assert.match(html, /Corte y peinado/);
  assert.doesNotMatch(html, /Manicura y pedicura<\/h3>/);
});

test("reservar crea una cita con folio y ocupa ese horario", async () => {
  const b = navegador();
  const pagina = await (await b.get(`/reservar?servicio=7&fecha=${manana()}`)).text();
  const hora = pagina.match(/name="hora" value="(\d\d:\d\d)"/)[1];
  const r = await b.post("/reservar", { _csrf: token(pagina), servicio: "7", fecha: manana(), hora, nombre: "Prueba Web", telefono: "2220001111" });
  assert.equal(r.status, 303);
  assert.match(r.headers.get("location"), /^\/confirmacion\/AR-[A-Z0-9]{4}$/);
  const conf = await (await b.get(r.headers.get("location"))).text();
  assert.match(conf, /¡Cita confirmada!/);
  const otra = await (await b.get(`/reservar?servicio=7&fecha=${manana()}`)).text();
  assert.doesNotMatch(otra, new RegExp(`name="hora" value="${hora}"`));
});

test("un formulario sin token CSRF se rechaza", async () => {
  const r = await navegador().post("/reservar", { servicio: "7", fecha: manana(), hora: "12:00", nombre: "X", telefono: "1" });
  assert.equal(r.status, 403);
});

test("la clienta consulta y cancela su cita con folio y teléfono", async () => {
  const b = navegador();
  const pagina = await (await b.get(`/reservar?servicio=4&fecha=${manana()}`)).text();
  const hora = pagina.match(/name="hora" value="(\d\d:\d\d)"/)[1];
  const r = await b.post("/reservar", { _csrf: token(pagina), servicio: "4", fecha: manana(), hora, nombre: "Clienta Folio", telefono: "2223334444" });
  const folio = r.headers.get("location").split("/").pop();
  const otra = navegador(); // otra computadora: sólo con folio y teléfono
  const t = token(await (await otra.get("/mi-cita")).text());
  const malo = await otra.post("/mi-cita", { _csrf: t, folio, telefono: "0000000000" });
  assert.equal(malo.status, 404);
  const bueno = await (await otra.post("/mi-cita", { _csrf: t, folio, telefono: "2223334444" })).text();
  assert.match(bueno, /Clienta Folio/);
  const c = await otra.post("/mi-cita/cancelar", { _csrf: t, folio, telefono: "2223334444" });
  assert.equal(c.status, 303);
  const despues = await (await otra.post("/mi-cita", { _csrf: t, folio, telefono: "2223334444" })).text();
  assert.match(despues, /estado cancelada/);
});

test("el panel pide contraseña y la encargada cambia el estado de una cita", async () => {
  const b = navegador();
  assert.equal((await b.get("/panel")).status, 303);
  const t = token(await (await b.get("/panel/entrar")).text());
  assert.equal((await b.post("/panel/entrar", { _csrf: t, usuario: "encargada", clave: "mala" })).status, 401);
  const ok = await b.post("/panel/entrar", { _csrf: t, usuario: "encargada", clave: "ale2026" });
  assert.equal(ok.status, 303);
  const panel = await (await b.get(`/panel?fecha=${manana()}`)).text();
  assert.match(panel, /Agenda del día/);
  const id = panel.match(/\/panel\/citas\/([0-9a-f-]{36})\/estado/)[1];
  const t2 = token(panel);
  const r = await b.post(`/panel/citas/${id}/estado`, { _csrf: t2, estado: "atendida" });
  assert.equal(r.status, 303);
  assert.match(await (await b.get(`/panel?fecha=${manana()}`)).text(), /atendida/);
});

test("rutas inexistentes devuelven 404", async () => {
  assert.equal((await fetch(base + "/no-existe")).status, 404);
});
