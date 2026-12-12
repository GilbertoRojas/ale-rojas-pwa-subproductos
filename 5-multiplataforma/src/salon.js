// ---------------------------------------------------------------
// Datos reales del salón (los mismos de sql/datos-ale-rojas.sql
// de la app principal) y utilidades que comparten las mini-PWA.
// ---------------------------------------------------------------

export const SALON = {
  nombre: "Ale Rojas · Salón y Spa",
  telefono: "2223918341",
  zonaHoraria: "America/Mexico_City",
  appPrincipal: "https://estetica-qogl.onrender.com",
};

// [nombre, categoría, minutos, precio en pesos, descripción]
export const SERVICIOS = [
  ["Manicura y pedicura", "Uñas", 90, 350, "Manos y pies, esmaltado incluido"],
  ["Limpieza facial", "Facial", 60, 450, "Limpieza profunda e hidratación"],
  ["Maquillaje", "Facial", 60, 450, "Social, de novia o de evento"],
  ["Depilación con cera", "Facial", 30, 150, "Ceja, bozo, axila, piernas"],
  ["Laminado de cejas", "Facial", 60, 400, "Cejas alineadas por semanas"],
  ["Tratamiento capilar", "Cabello", 60, 350, "Hidratación profunda"],
  ["Corte y peinado", "Cabello", 60, 250, "Dama y caballero"],
  ["Aplicación de tinte", "Cabello", 120, 600, "Retoque de raíz o color completo"],
  ["Body y face painting", "Arte", 60, 300, "Diseños para fiestas y eventos"],
].map(([nombre, categoria, minutos, precio, descripcion], i) => ({
  id: i + 1, nombre, categoria, minutos, precio, descripcion,
}));

// 0 = domingo … 6 = sábado
export const HORARIO = {
  0: ["08:00", "14:00"],
  1: ["11:00", "20:00"],
  2: ["11:00", "20:00"],
  3: ["11:00", "20:00"],
  4: ["11:00", "20:00"],
  5: ["11:00", "20:00"],
  6: ["08:00", "14:00"],
};
export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
export const dinero = (n) => pesos.format(n);

export function duracion(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Fecha y hora actuales en la Ciudad de México, sin importar la zona del equipo. */
export function ahoraEnSalon() {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: SALON.zonaHoraria, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
    }).formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    dia: dias[partes.weekday],
    minutos: Number(partes.hour) * 60 + Number(partes.minute),
    hora: `${partes.hour}:${partes.minute}`,
  };
}

const aMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** ¿El salón está abierto en este momento? */
export function estadoDelSalon() {
  const ahora = ahoraEnSalon();
  const [abre, cierra] = HORARIO[ahora.dia];
  const abierto = ahora.minutos >= aMin(abre) && ahora.minutos < aMin(cierra);
  if (abierto) return { abierto, texto: `Abierto ahora · cierra a las ${cierra}` };
  if (ahora.minutos < aMin(abre)) return { abierto, texto: `Cerrado · hoy abre a las ${abre}` };
  const manana = (ahora.dia + 1) % 7;
  return { abierto, texto: `Cerrado · abre ${DIAS[manana].toLowerCase()} a las ${HORARIO[manana][0]}` };
}

// ---------- interfaz ----------
let temporizador;
export function aviso(texto) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = texto;
  el.classList.add("visible");
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove("visible"), 3200);
}

/** Muestra la franja negra de "sin conexión" mientras no haya red. */
export function vigilarConexion() {
  const banda = document.querySelector(".banner--offline");
  const pintar = () => banda && banda.classList.toggle("visible", !navigator.onLine);
  addEventListener("online", () => { pintar(); aviso("Conexión recuperada"); });
  addEventListener("offline", () => { pintar(); aviso("Sin conexión: sigues usando la app"); });
  pintar();
}

/** Crea un elemento con texto seguro (nunca innerHTML con datos). */
export function el(etiqueta, props = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") nodo.className = v;
    else if (k.startsWith("on")) nodo.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) nodo.setAttribute(k, v);
  }
  for (const h of hijos.flat()) {
    if (h === null || h === undefined || h === false) continue;
    nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return nodo;
}

export function horaCorta(fecha = new Date()) {
  return fecha.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Modo en que se abrió la app (pestaña normal o instalada). */
export function modoVisualizacion() {
  for (const modo of ["window-controls-overlay", "fullscreen", "standalone", "minimal-ui"]) {
    if (matchMedia(`(display-mode: ${modo})`).matches) return modo;
  }
  if (navigator.standalone) return "standalone";
  return "browser";
}
