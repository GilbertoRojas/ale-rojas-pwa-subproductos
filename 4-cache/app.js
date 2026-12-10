import { dinero, duracion, vigilarConexion, aviso, el } from "/salon.js";

const $ = (id) => document.getElementById(id);
const LAB = "ar-laboratorio";
const GALERIA = "ar-precios-galeria";
let galeria = [];

// ---------------- precios (los sirve el SW con "red primero") ----------------
async function pintarPrecios() {
  try {
    const respuesta = await fetch("/datos/precios.json");
    if (!respuesta.ok) throw new Error(respuesta.status);
    const datos = await respuesta.json();
    galeria = datos.galeria;
    const fuente = respuesta.headers.get("X-Fuente");
    const chip = $("fuentePrecios");
    chip.textContent = fuente === "cache" ? "Desde la caché (sin red)" : fuente === "red" ? "Desde la red · copia actualizada" : "Desde la red";
    chip.className = "chip " + (fuente === "cache" ? "chip--dorado" : "chip--ok");
    $("fechaPrecios").textContent = `Actualizados el ${datos.actualizado}`;
    $("tablaPrecios").replaceChildren(...datos.servicios.map((s) => el("tr", {},
      el("td", {}, s.nombre), el("td", {}, s.categoria), el("td", {}, duracion(s.minutos)),
      el("td", {}, el("strong", {}, dinero(s.precio))))));
  } catch {
    $("fuentePrecios").textContent = "Sin precios: abre la app una vez con conexión";
    $("fuentePrecios").className = "chip chip--mal";
  }
  await pintarGaleria();
}

async function pintarGaleria() {
  const tarjetas = await Promise.all(galeria.map(async (g) => {
    const guardada = await caches.match(g.archivo);
    return el("figure", {},
      el("img", { src: g.archivo, alt: `${g.tipo}: ${g.titulo}`, loading: "lazy" }),
      el("figcaption", {}, el("span", {}, g.titulo),
        el("span", { class: "chip " + (guardada ? "chip--ok" : "chip--borde") }, guardada ? "Sin conexión ✓" : "Sólo en línea")));
  }));
  $("listaGaleria").replaceChildren(...tarjetas);
}

$("botonGuardarGaleria").addEventListener("click", async () => {
  try {
    const cache = await caches.open(GALERIA);
    await cache.addAll(galeria.map((g) => g.archivo));
    aviso(`Galería guardada: ${galeria.length} diseños disponibles sin conexión`);
  } catch {
    aviso("No se pudo guardar: necesitas conexión para descargarla");
  }
  await pintarGaleria();
  await pintarExplorador();
  await pintarEspacio();
});

// ---------------- laboratorio: cada método de la API ----------------
const abrir = () => caches.open(LAB);
const rutas = (peticiones) => peticiones.map((p) => new URL(p.url).pathname);

const METODOS = [
  {
    nombre: "caches.open()",
    descripcion: "Abre una caché por su nombre; si no existe, la crea. Devuelve un objeto Cache.",
    codigo: `const cache = await caches.open("${LAB}");`,
    correr: async () => { const cache = await abrir(); return `Caché lista: "${LAB}" (${cache.constructor.name})`; },
  },
  {
    nombre: "cache.add()",
    descripcion: "Descarga una URL y guarda la respuesta: hace fetch() y put() en un solo paso.",
    codigo: `await cache.add("/datos/promociones.json");`,
    correr: async () => { await (await abrir()).add("/datos/promociones.json"); return "Guardada /datos/promociones.json"; },
  },
  {
    nombre: "cache.addAll()",
    descripcion: "Igual que add() con varias URL. Es atómico: si una falla, no se guarda ninguna.",
    codigo: `await cache.addAll([\n  "/galeria/unas-flores.svg",\n  "/galeria/tinte-cobrizo.svg",\n]);`,
    correr: async () => {
      const lista = ["/galeria/unas-flores.svg", "/galeria/tinte-cobrizo.svg"];
      await (await abrir()).addAll(lista);
      return `Guardadas ${lista.length} imágenes:\n${lista.join("\n")}`;
    },
  },
  {
    nombre: "cache.put()",
    descripcion: "Guarda una respuesta que ya tienes o que construyes tú; no descarga nada.",
    codigo: `const nota = { texto: "Hoy hay lugar a las 18:00", guardada: new Date().toISOString() };\nawait cache.put("/nota-del-dia", new Response(JSON.stringify(nota), {\n  headers: { "Content-Type": "application/json" },\n}));`,
    correr: async () => {
      const nota = { texto: "Hoy hay lugar a las 18:00", guardada: new Date().toISOString() };
      await (await abrir()).put("/nota-del-dia", new Response(JSON.stringify(nota), { headers: { "Content-Type": "application/json" } }));
      return `Guardada /nota-del-dia → ${JSON.stringify(nota)}`;
    },
  },
  {
    nombre: "cache.match()",
    descripcion: "Busca una petición en ESTA caché. Devuelve la respuesta guardada o undefined.",
    codigo: `const respuesta = await cache.match("/nota-del-dia");\nconst nota = respuesta ? await respuesta.json() : null;`,
    correr: async () => {
      const respuesta = await (await abrir()).match("/nota-del-dia");
      return respuesta ? `Encontrada:\n${JSON.stringify(await respuesta.json(), null, 2)}` : "undefined: no está guardada (ejecuta primero cache.put())";
    },
  },
  {
    nombre: "caches.match()",
    descripcion: "Busca en TODAS las cachés del sitio, en el orden en que se crearon.",
    codigo: `const imagen = await caches.match("/galeria/unas-flores.svg");`,
    correr: async () => {
      const respuesta = await caches.match("/galeria/unas-flores.svg");
      if (!respuesta) return "undefined: ninguna caché tiene esa imagen (ejecuta addAll() o guarda la galería)";
      const url = URL.createObjectURL(await respuesta.blob());
      return [`Encontrada (${respuesta.headers.get("Content-Type")}):`, el("img", { src: url, alt: "Imagen leída de la caché" })];
    },
  },
  {
    nombre: "cache.matchAll()",
    descripcion: "Devuelve todas las respuestas que coinciden; sin argumentos, todas las de la caché.",
    codigo: `const respuestas = await cache.matchAll();`,
    correr: async () => {
      const respuestas = await (await abrir()).matchAll();
      const tipos = respuestas.map((r) => r.headers.get("Content-Type")?.split(";")[0] || "sin tipo");
      return `${respuestas.length} respuestas guardadas\n${tipos.join("\n")}`;
    },
  },
  {
    nombre: "cache.keys()",
    descripcion: "Lista las peticiones (objetos Request) que tiene guardadas la caché.",
    codigo: `const peticiones = await cache.keys();\npeticiones.map((p) => new URL(p.url).pathname);`,
    correr: async () => {
      const lista = rutas(await (await abrir()).keys());
      return lista.length ? lista.join("\n") : "[] (la caché está vacía)";
    },
  },
  {
    nombre: "cache.delete()",
    descripcion: "Borra una entrada de la caché. Devuelve true si existía.",
    codigo: `const borrada = await cache.delete("/nota-del-dia");`,
    correr: async () => `${await (await abrir()).delete("/nota-del-dia")}`,
  },
  {
    nombre: "caches.has()",
    descripcion: "Indica si existe una caché con ese nombre.",
    codigo: `const existe = await caches.has("${LAB}");`,
    correr: async () => `${await caches.has(LAB)}`,
  },
  {
    nombre: "caches.keys()",
    descripcion: "Devuelve los nombres de todas las cachés del sitio.",
    codigo: `const nombres = await caches.keys();`,
    correr: async () => JSON.stringify(await caches.keys(), null, 2),
  },
  {
    nombre: "caches.delete()",
    descripcion: "Borra una caché completa con todo lo que tiene. Devuelve true si existía.",
    codigo: `const borrada = await caches.delete("${LAB}");`,
    correr: async () => `${await caches.delete(LAB)}`,
  },
];

function pintarMetodos() {
  $("metodos").replaceChildren(...METODOS.map((m) => {
    const salida = el("div", { class: "salida", "aria-live": "polite" }, "—");
    return el("article", { class: "tarjeta metodo" },
      el("h3", {}, m.nombre), el("p", {}, m.descripcion),
      el("pre", { class: "codigo" }, m.codigo), salida,
      el("button", {
        class: "boton boton--acento boton--chico", type: "button",
        onclick: async () => {
          try {
            const resultado = await m.correr();
            salida.replaceChildren(...[resultado].flat());
          } catch (e) {
            salida.textContent = `Error: ${e.message}`;
          }
          await Promise.all([pintarExplorador(), pintarEspacio(), pintarGaleria()]);
        },
      }, "Ejecutar"));
  }));
}

// ---------------- explorador ----------------
function bytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(2)} MB`;
}

async function pintarExplorador() {
  const selector = $("selectorCache");
  const nombres = await caches.keys();
  const elegido = nombres.includes(selector.value) ? selector.value : nombres[0];
  selector.replaceChildren(...nombres.map((n) => el("option", { value: n }, n)));
  if (elegido) selector.value = elegido;
  const cuerpo = $("tablaEntradas");
  if (!elegido) { cuerpo.replaceChildren(el("tr", {}, el("td", { colspan: 5, class: "muted" }, "No hay cachés todavía."))); return; }
  const cache = await caches.open(elegido);
  const peticiones = await cache.keys();
  const filas = await Promise.all(peticiones.map(async (peticion) => {
    const respuesta = await cache.match(peticion);
    const blob = await respuesta.clone().blob();
    const fecha = respuesta.headers.get("Date");
    const ruta = new URL(peticion.url).pathname;
    return el("tr", {},
      el("td", {}, el("code", {}, ruta)),
      el("td", {}, (respuesta.headers.get("Content-Type") || "—").split(";")[0]),
      el("td", {}, bytes(blob.size)),
      el("td", { class: "pequeno" }, fecha ? new Date(fecha).toLocaleString("es-MX") : "creada en la página"),
      el("td", {}, el("div", { class: "botones" },
        el("button", { class: "boton boton--borde boton--chico", type: "button", onclick: () => verEntrada(ruta, respuesta.clone()) }, "Ver"),
        el("button", { class: "boton boton--peligro boton--chico", type: "button", onclick: async () => { await cache.delete(peticion); aviso(`Borrada ${ruta}`); pintarExplorador(); pintarGaleria(); pintarEspacio(); } }, "Borrar"))));
  }));
  cuerpo.replaceChildren(...(filas.length ? filas : [el("tr", {}, el("td", { colspan: 5, class: "muted" }, "Esta caché está vacía."))]));
}

async function verEntrada(ruta, respuesta) {
  $("vistaPrevia").classList.remove("oculto");
  $("vistaTitulo").textContent = ruta;
  const tipo = respuesta.headers.get("Content-Type") || "";
  if (tipo.startsWith("image/")) {
    $("vistaContenido").replaceChildren(el("img", { src: URL.createObjectURL(await respuesta.blob()), alt: ruta }));
  } else {
    const texto = await respuesta.text();
    $("vistaContenido").replaceChildren(el("pre", { class: "codigo" }, texto.length > 4000 ? texto.slice(0, 4000) + "\n…" : texto));
  }
  $("vistaPrevia").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

$("selectorCache").addEventListener("change", pintarExplorador);
$("botonRefrescar").addEventListener("click", () => { pintarExplorador(); pintarEspacio(); });

// ---------------- espacio de almacenamiento ----------------
async function pintarEspacio() {
  if (!navigator.storage?.estimate) { $("textoEspacio").textContent = "Este navegador no informa el espacio."; return; }
  const { usage = 0, quota = 1 } = await navigator.storage.estimate();
  const persistente = navigator.storage.persisted ? await navigator.storage.persisted() : false;
  $("barraEspacio").style.width = `${Math.max(1, (usage / quota) * 100)}%`;
  $("textoEspacio").textContent = `Usado ${bytes(usage)} de ${bytes(quota)} disponibles · ` +
    (persistente ? "almacenamiento persistente: el navegador no lo borrará solo." : "almacenamiento normal: el navegador podría liberarlo si falta espacio.");
}
$("botonPersistir").addEventListener("click", async () => {
  if (!navigator.storage?.persist) return aviso("Este navegador no lo permite");
  const otorgado = await navigator.storage.persist();
  aviso(otorgado ? "Almacenamiento persistente concedido" : "El navegador no lo concedió (suele darlo a apps instaladas)");
  pintarEspacio();
});

// ---------------- inicio ----------------
vigilarConexion();
pintarMetodos();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js");
  // En la primera visita el SW toma el control después de cargar la página:
  // se vuelven a pedir los precios para que queden en la caché "ar-precios-datos".
  navigator.serviceWorker.addEventListener("controllerchange", async () => {
    await pintarPrecios();
    await pintarExplorador();
    await pintarEspacio();
  });
}
await pintarPrecios();
await pintarExplorador();
await pintarEspacio();
