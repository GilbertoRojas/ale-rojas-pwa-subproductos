package com.alerojas.agenda

import java.text.NumberFormat
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

// ---------------------------------------------------------------
// Datos reales del salón (los mismos de la app web principal).
// ---------------------------------------------------------------

val ES_MX: Locale = Locale.forLanguageTag("es-MX")

/** La agenda siempre usa la hora de la Ciudad de México, aunque el teléfono esté en otra zona. */
val ZONA_SALON: ZoneId = ZoneId.of("America/Mexico_City")

object Salon {
    const val NOMBRE = "Ale Rojas · Salón y Spa"
    const val TELEFONO = "2223918341"
    const val WHATSAPP = "522223918341"
    const val APP_WEB = "https://estetica-qogl.onrender.com"
}

data class Servicio(
    val id: Int,
    val nombre: String,
    val categoria: String,
    val minutos: Int,
    val precio: Int,
    val descripcion: String,
)

val SERVICIOS = listOf(
    Servicio(1, "Manicura y pedicura", "Uñas", 90, 350, "Manos y pies, esmaltado incluido"),
    Servicio(2, "Limpieza facial", "Facial", 60, 450, "Limpieza profunda e hidratación"),
    Servicio(3, "Maquillaje", "Facial", 60, 450, "Social, de novia o de evento"),
    Servicio(4, "Depilación con cera", "Facial", 30, 150, "Ceja, bozo, axila, piernas"),
    Servicio(5, "Laminado de cejas", "Facial", 60, 400, "Cejas alineadas por semanas"),
    Servicio(6, "Tratamiento capilar", "Cabello", 60, 350, "Hidratación profunda"),
    Servicio(7, "Corte y peinado", "Cabello", 60, 250, "Dama y caballero"),
    Servicio(8, "Aplicación de tinte", "Cabello", 120, 600, "Retoque de raíz o color completo"),
    Servicio(9, "Body y face painting", "Arte", 60, 300, "Diseños para fiestas y eventos"),
)

val CATEGORIAS = listOf("Todas", "Uñas", "Facial", "Cabello", "Arte")

/** Horario de apertura y cierre de cada día. */
val HORARIO: Map<DayOfWeek, Pair<LocalTime, LocalTime>> = mapOf(
    DayOfWeek.MONDAY to (LocalTime.of(11, 0) to LocalTime.of(20, 0)),
    DayOfWeek.TUESDAY to (LocalTime.of(11, 0) to LocalTime.of(20, 0)),
    DayOfWeek.WEDNESDAY to (LocalTime.of(11, 0) to LocalTime.of(20, 0)),
    DayOfWeek.THURSDAY to (LocalTime.of(11, 0) to LocalTime.of(20, 0)),
    DayOfWeek.FRIDAY to (LocalTime.of(11, 0) to LocalTime.of(20, 0)),
    DayOfWeek.SATURDAY to (LocalTime.of(8, 0) to LocalTime.of(14, 0)),
    DayOfWeek.SUNDAY to (LocalTime.of(8, 0) to LocalTime.of(14, 0)),
)

/** Una cita guardada en el teléfono. */
data class Cita(
    val id: Long,
    val servicioId: Int,
    val fecha: LocalDate,
    val hora: LocalTime,
    val nombre: String,
    val telefono: String,
    val recordatorio: Boolean,
) {
    val servicio: Servicio get() = SERVICIOS.first { it.id == servicioId }
    val fin: LocalTime get() = hora.plusMinutes(servicio.minutos.toLong())
}

// ---------- formatos ----------
val FORMATO_HORA: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
private val FORMATO_FECHA: DateTimeFormatter = DateTimeFormatter.ofPattern("d 'de' MMMM", ES_MX)

fun dinero(pesos: Int): String =
    NumberFormat.getCurrencyInstance(ES_MX).apply { maximumFractionDigits = 0 }.format(pesos)

fun duracion(minutos: Int): String {
    if (minutos < 60) return "$minutos min"
    val h = minutos / 60
    val m = minutos % 60
    return if (m == 0) "$h h" else "$h h $m min"
}

fun nombreDia(fecha: LocalDate): String =
    fecha.dayOfWeek.getDisplayName(TextStyle.FULL, ES_MX).replaceFirstChar { it.uppercase() }

fun fechaLarga(fecha: LocalDate): String = "${nombreDia(fecha)} ${fecha.format(FORMATO_FECHA)}"

fun textoCita(c: Cita): String =
    "Mi cita en ${Salon.NOMBRE}: ${c.servicio.nombre}, ${fechaLarga(c.fecha)} a las ${c.hora.format(FORMATO_HORA)}."
