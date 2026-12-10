import { SERVICIOS, HORARIO, DIAS, dinero, duracion, estadoDelSalon, ahoraEnSalon,
  vigilarConexion, aviso, el, modoVisualizacion } from "/salon.js";

// ---------------- catálogo ----------------
const parametros = new URLSearchParams(location.search);
const CATEGORIAS = ["Todas", ...new Set(SERVICIOS.map((s) => s.categoria))];
let categoria = CATEGORIAS.includes(parametros.get("categoria")) ? parametros.get("categoria") : "Todas";

function pintarFiltros() {
  const caja = document.getElementById("filtros");
  caja.replaceChildren(...CATEGORIAS.map((c) => el("button", {
    class: "chip", type: "button", "aria-pressed": String(c === categoria),
    onclick: () => {
      categoria = c;
      const url = new URL(location.href);
      c === "Todas" ? url.searchParams.delete("categoria") : url.searchParams.set("categoria", c);
      history.replaceState(null, "", url);
      pintarFiltros(); pintarServicios();
    },
  }, c)));
}

function pintarServicios() {
  const lista = SERVICIOS.filter((s) => categoria === "Todas" || s.categoria === categoria);
  document.getElementById("listaServicios").replaceChildren(...lista.map((s) =>
    el("article", { class: "tarjeta servicio" },
      el("span", { class: "chip chip--borde", style: "align-self:flex-start" }, s.categoria),
      el("h3", {}, s.nombre),
      el("p", { class: "meta" }, s.descripcion),
      el("div", { class: "servicio__pie" },
        el("span", { class: "precio" }, dinero(s.precio)),
        el("span", { class: "muted pequeno" }, duracion(s.minutos))),
    )));
}

function pintarHorario() {
  const hoy = ahoraEnSalon().dia;
  const orden = [1, 2, 3, 4, 5, 6, 0];
  document.getElementById("tablaHorario").replaceChildren(...orden.map((d) =>
    el("tr", { class: d === hoy ? "hoy" : "" },
      el("td", {}, DIAS[d] + (d === hoy ? " (hoy)" : "")),
      el("td", {}, HORARIO[d][0]), el("td", {}, HORARIO[d][1]))));
  const estado = estadoDelSalon();
  const chip = document.getElementById("estadoSalon");
  chip.textContent = estado.texto;
  chip.className = "chip " + (estado.abierto ? "chip--ok" : "chip--dorado");
}

// ---------------- de dónde se abrió ----------------
function pintarOrigen() {
  const origen = parametros.get("origen");
  const banda = document.getElementById("bandaOrigen");
  if (origen === "app-instalada") banda.textContent = "Abriste la app instalada: entraste por el start_url del manifiesto (/?origen=app-instalada).";
  else if (origen === "atajo") banda.textContent = "Entraste por un atajo del ícono (miembro shortcuts del manifiesto).";
  else return;
  banda.classList.add("visible");
}

// ---------------- evidencia del manifiesto ----------------
const EXPLICACION = {
  id: "Identidad única de la app. Si cambia el start_url, el navegador sigue reconociendo que es la misma app instalada.",
  name: "Nombre completo: se muestra al instalar y en la ventana de bienvenida (splash).",
  short_name: "Nombre corto para la pantalla de inicio, donde hay poco espacio.",
  description: "Explica qué hace la app; aparece en la ventana de instalación y en tiendas.",
  lang: "Idioma principal de los textos del manifiesto.",
  dir: "Dirección del texto (ltr: de izquierda a derecha).",
  start_url: "Página con la que abre la app instalada. El parámetro ?origen=app-instalada permite saber que se abrió desde el ícono.",
  scope: "Rutas que pertenecen a la app. Un enlace fuera de este alcance se abre en el navegador.",
  display: "Cómo se ve la app: standalone abre en su propia ventana, sin barra de direcciones.",
  display_override: "Lista de modos en orden de preferencia; el navegador usa el primero que soporte.",
  orientation: "Orientación preferida en celulares.",
  background_color: "Color de fondo de la pantalla de arranque mientras carga la app.",
  theme_color: "Color de la barra de título o de estado del sistema.",
  categories: "Categorías que ayudan a clasificar la app (belleza, estilo de vida, compras).",
  prefer_related_applications: "false: el navegador no recomienda una app nativa en lugar de esta PWA.",
  launch_handler: "Qué hacer si la app ya está abierta y se vuelve a lanzar: reutilizar la ventana existente.",
  icons: "Íconos en varios tamaños; purpose maskable indica que el sistema puede recortarlo con su forma.",
  screenshots: "Capturas que Chrome muestra en la ventana enriquecida de instalación (narrow = celular, wide = escritorio).",
  shortcuts: "Accesos directos al mantener presionado el ícono o con clic derecho en la barra de tareas.",
};

function valorCorto(clave, valor) {
  if (clave === "icons") return `${valor.length} íconos (${[...new Set(valor.map((i) => i.purpose || "any"))].join(", ")})`;
  if (clave === "screenshots") return `${valor.length} capturas (${valor.map((s) => s.form_factor).join(", ")})`;
  if (clave === "shortcuts") return `${valor.length} atajos: ${valor.map((s) => s.short_name || s.name).join(", ")}`;
  if (Array.isArray(valor)) return valor.join(", ");
  if (typeof valor === "object") return JSON.stringify(valor);
  return String(valor);
}

function estado(id, clase, texto) {
  const nodo = document.getElementById(id);
  nodo.replaceChildren(el("i", { class: `punto punto--${clase}` }), texto);
}

async function pintarManifiesto() {
  const enlace = document.querySelector('link[rel="manifest"]');
  let manifiesto;
  try {
    const resp = await fetch(enlace.href);
    manifiesto = await resp.json();
    estado("estManifiesto", "ok", `Sí · ${new URL(enlace.href).pathname}`);
  } catch (e) {
    estado("estManifiesto", "mal", "No se pudo leer");
    return;
  }
  const base = new URL(enlace.href);

  document.getElementById("tablaManifiesto").replaceChildren(...Object.entries(manifiesto).map(([clave, valor]) => {
    const celdaValor = el("td", {});
    if (clave.endsWith("_color")) celdaValor.append(el("span", { class: "swatch", style: `background:${valor}` }));
    celdaValor.append(el("code", {}, valorCorto(clave, valor)));
    return el("tr", {}, el("td", { class: "miembro" }, el("code", {}, clave)), celdaValor,
      el("td", { class: "pequeno" }, EXPLICACION[clave] || "—"));
  }));

  const iconos = [];
  for (const icono of manifiesto.icons) {
    const src = new URL(icono.src, base).href;
    const etiqueta = `${icono.sizes} · ${icono.purpose || "any"}`;
    if (icono.purpose === "maskable") {
      iconos.push(el("div", { class: "icono icono--circulo" }, el("img", { src, alt: "" }), etiqueta + " (círculo)"));
      iconos.push(el("div", { class: "icono icono--squircle" }, el("img", { src, alt: "" }), etiqueta + " (squircle)"));
    } else {
      iconos.push(el("div", { class: "icono" }, el("img", { src, alt: "" }), etiqueta));
    }
  }
  document.getElementById("iconos").replaceChildren(...iconos);

  document.getElementById("capturas").replaceChildren(...manifiesto.screenshots.map((s) =>
    el("figure", {}, el("img", { src: new URL(s.src, base).href, alt: s.label, loading: "lazy" }),
      el("figcaption", {}, `${s.form_factor} · ${s.sizes} — ${s.label}`))));

  document.getElementById("atajos").replaceChildren(...manifiesto.shortcuts.map((a) =>
    el("a", { class: "boton boton--borde boton--chico", href: a.url }, a.name)));

  document.getElementById("jsonManifiesto").textContent = JSON.stringify(manifiesto, null, 2);
}

// ---------------- instalación ----------------
let eventoInstalar = null;
const botonInstalar = document.getElementById("botonInstalar");

function pintarModo() {
  const modo = modoVisualizacion();
  const instalada = modo !== "browser";
  estado("estModo", instalada ? "ok" : "aviso", modo === "browser" ? "browser (pestaña normal)" : modo);
  document.getElementById("textoModo").textContent = instalada
    ? `La estás viendo como app instalada (modo ${modo}).`
    : "Ahora la estás viendo en una pestaña del navegador.";
  if (instalada) estado("estInstalacion", "ok", "Instalada y abierta como app");
  else if (!eventoInstalar) estado("estInstalacion", "aviso", "Esperando a que el navegador la ofrezca…");
}

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();               // guardamos el aviso para mostrarlo con nuestro botón
  eventoInstalar = e;
  botonInstalar.classList.remove("oculto");
  estado("estInstalacion", "ok", "Disponible: el navegador acepta el manifiesto");
});

botonInstalar.addEventListener("click", async () => {
  if (!eventoInstalar) return;
  eventoInstalar.prompt();
  const { outcome } = await eventoInstalar.userChoice;
  aviso(outcome === "accepted" ? "¡Instalando la app!" : "Instalación cancelada");
  eventoInstalar = null;
  botonInstalar.classList.add("oculto");
});

addEventListener("appinstalled", () => {
  estado("estInstalacion", "ok", "Instalada en este equipo");
  aviso("App instalada: búscala como “AR Servicios”");
});

matchMedia("(display-mode: standalone)").addEventListener("change", pintarModo);

// ---------------- service worker (sólo para funcionar sin conexión) ----------------
async function registrarSW() {
  if (!("serviceWorker" in navigator)) { estado("estSW", "mal", "No soportado"); return; }
  try {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    estado("estSW", "ok", "Activo (catálogo disponible sin conexión)");
  } catch (e) {
    estado("estSW", "mal", "No se pudo registrar");
  }
}

pintarFiltros();
pintarServicios();
pintarHorario();
pintarOrigen();
pintarModo();
pintarManifiesto();
registrarSW();
vigilarConexion();
setInterval(pintarHorario, 60_000);
