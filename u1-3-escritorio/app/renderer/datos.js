// Datos reales del salón (los mismos de la app web principal).
/* exported SALON, SERVICIOS, HORARIO, DIAS, METODOS */
const SALON = {
  nombre: "Ale Rojas · Salón y Spa",
  telefono: "2223918341",
};

const SERVICIOS = [
  { id: 1, nombre: "Manicura y pedicura", categoria: "Uñas", minutos: 90, precio: 350 },
  { id: 2, nombre: "Limpieza facial", categoria: "Facial", minutos: 60, precio: 450 },
  { id: 3, nombre: "Maquillaje", categoria: "Facial", minutos: 60, precio: 450 },
  { id: 4, nombre: "Depilación con cera", categoria: "Facial", minutos: 30, precio: 150 },
  { id: 5, nombre: "Laminado de cejas", categoria: "Facial", minutos: 60, precio: 400 },
  { id: 6, nombre: "Tratamiento capilar", categoria: "Cabello", minutos: 60, precio: 350 },
  { id: 7, nombre: "Corte y peinado", categoria: "Cabello", minutos: 60, precio: 250 },
  { id: 8, nombre: "Aplicación de tinte", categoria: "Cabello", minutos: 120, precio: 600 },
  { id: 9, nombre: "Body y face painting", categoria: "Arte", minutos: 60, precio: 300 },
];

// 0 = domingo … 6 = sábado
const HORARIO = {
  0: ["08:00", "14:00"],
  1: ["11:00", "20:00"],
  2: ["11:00", "20:00"],
  3: ["11:00", "20:00"],
  4: ["11:00", "20:00"],
  5: ["11:00", "20:00"],
  6: ["08:00", "14:00"],
};

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const METODOS = ["Efectivo", "Tarjeta", "Transferencia"];
