// Datos reales del salón (los mismos de la app web principal) y utilidades de fecha.
const SALON = {
  nombre: "Ale Rojas · Salón y Spa",
  telefono: "2223918341",
  whatsapp: "522223918341",
  zonaHoraria: "America/Mexico_City",
  appPrincipal: "https://estetica-qogl.onrender.com",
};

const SERVICIOS = [
  ["Manicura y pedicura", "Uñas", 90, 350, "Manos y pies, esmaltado incluido"],
  ["Limpieza facial", "Facial", 60, 450, "Limpieza profunda e hidratación"],
  ["Maquillaje", "Facial", 60, 450, "Social, de novia o de evento"],
  ["Depilación con cera", "Facial", 30, 150, "Ceja, bozo, axila, piernas"],
  ["Laminado de cejas", "Facial", 60, 400, "Cejas alineadas por semanas"],
  ["Tratamiento capilar", "Cabello", 60, 350, "Hidratación profunda"],
  ["Corte y peinado", "Cabello", 60, 250, "Dama y caballero"],
  ["Aplicación de tinte", "Cabello", 120, 600, "Retoque de raíz o color completo"],
  ["Body y face painting", "Arte", 60, 300, "Diseños para fiestas y eventos"],
].map(([nombre, categoria, minutos, precio, descripcion], i) => ({ id: i + 1, nombre, categoria, minutos, precio, descripcion }));

const CATEGORIAS = ["Uñas", "Facial", "Cabello", "Arte"];

// 0 = domingo … 6 = sábado
const HORARIO = {
  0: ["08:00", "14:00"], 1: ["11:00", "20:00"], 2: ["11:00", "20:00"], 3: ["11:00", "20:00"],
  4: ["11:00", "20:00"], 5: ["11:00", "20:00"], 6: ["08:00", "14:00"],
};
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const dinero = (n) => pesos.format(n);
const aMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const servicio = (id) => SERVICIOS.find((s) => s.id === Number(id));

function duracion(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Fecha y hora actuales en la Ciudad de México, aunque el servidor esté en otra zona (Render usa UTC). */
function ahoraEnSalon(fecha = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: SALON.zonaHoraria, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(fecha).map((x) => [x.type, x.value]));
  const iso = `${p.year}-${p.month}-${p.day}`;
  return { fecha: iso, minutos: Number(p.hour) * 60 + Number(p.minute), dia: diaSemana(iso) };
}

const diaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
function sumarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const fechaLarga = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-MX", {
  weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
});

function estadoDelSalon() {
  const a = ahoraEnSalon();
  const [abre, cierra] = HORARIO[a.dia].map(aMin);
  if (a.minutos >= abre && a.minutos < cierra) return { abierto: true, texto: `Abierto ahora · cierra a las ${aHora(cierra)}` };
  if (a.minutos < abre) return { abierto: false, texto: `Cerrado · hoy abre a las ${aHora(abre)}` };
  const m = (a.dia + 1) % 7;
  return { abierto: false, texto: `Cerrado · abre el ${DIAS[m].toLowerCase()} a las ${HORARIO[m][0]}` };
}

module.exports = {
  SALON, SERVICIOS, CATEGORIAS, HORARIO, DIAS, dinero, duracion, aMin, aHora, servicio,
  ahoraEnSalon, diaSemana, sumarDias, fechaLarga, estadoDelSalon,
};
