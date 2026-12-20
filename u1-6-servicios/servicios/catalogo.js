// =====================================================================
// SERVICIO DE CATÁLOGO — dueño de los servicios, precios y horario.
// Nadie más guarda precios: quien los necesite se los pide a este servicio.
// =====================================================================
const { crearServicio, ErrorDeServicio } = require("../comun/servicio");

const s = crearServicio("catalogo", { descripcion: "Servicios, precios y horario del salón" });

const SERVICIOS = [
  ["Manicura y pedicura", "Uñas", 90, 350], ["Limpieza facial", "Facial", 60, 450],
  ["Maquillaje", "Facial", 60, 450], ["Depilación con cera", "Facial", 30, 150],
  ["Laminado de cejas", "Facial", 60, 400], ["Tratamiento capilar", "Cabello", 60, 350],
  ["Corte y peinado", "Cabello", 60, 250], ["Aplicación de tinte", "Cabello", 120, 600],
  ["Body y face painting", "Arte", 60, 300],
].map(([nombre, categoria, minutos, precio], i) => ({ id: i + 1, nombre, categoria, minutos, precio }));

// 0 = domingo … 6 = sábado
const HORARIO = {
  0: ["08:00", "14:00"], 1: ["11:00", "20:00"], 2: ["11:00", "20:00"], 3: ["11:00", "20:00"],
  4: ["11:00", "20:00"], 5: ["11:00", "20:00"], 6: ["08:00", "14:00"],
};

s.app.get("/servicios", (req, res) => {
  const cat = req.query.categoria;
  res.json({ servicios: cat ? SERVICIOS.filter((x) => x.categoria === cat) : SERVICIOS });
});

s.app.get("/servicios/:id", (req, res) => {
  const servicio = SERVICIOS.find((x) => x.id === Number(req.params.id));
  if (!servicio) throw new ErrorDeServicio("Ese servicio no existe", 404);
  res.json({ servicio });
});

s.app.get("/horario", (req, res) => res.json({ horario: HORARIO, zonaHoraria: "America/Mexico_City" }));

s.alSalud(() => ({ servicios: SERVICIOS.length }));
s.escuchar();
