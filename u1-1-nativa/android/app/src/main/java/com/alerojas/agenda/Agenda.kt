package com.alerojas.agenda

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

/** Reglas de la agenda: qué horas están libres y si el salón está abierto. */
object Agenda {
    const val PASO_MIN = 30L          // las citas empiezan cada 30 minutos
    const val ANTICIPACION_MIN = 30L  // no se puede reservar con menos de 30 minutos
    const val DIAS_ADELANTE = 30L     // se puede reservar hasta 30 días adelante

    fun ahora(): LocalDateTime = LocalDateTime.now(ZONA_SALON)

    /** Horas en las que cabe el servicio completo sin chocar con otra cita. */
    fun horariosLibres(
        fecha: LocalDate,
        servicio: Servicio,
        citas: List<Cita>,
        momento: LocalDateTime = ahora(),
    ): List<LocalTime> {
        val (abre, cierra) = HORARIO.getValue(fecha.dayOfWeek)
        val delDia = citas.filter { it.fecha == fecha }
        val minimo = momento.plusMinutes(ANTICIPACION_MIN)
        val libres = mutableListOf<LocalTime>()
        var inicio = abre
        while (!inicio.plusMinutes(servicio.minutos.toLong()).isAfter(cierra)) {
            val fin = inicio.plusMinutes(servicio.minutos.toLong())
            val yaPaso = LocalDateTime.of(fecha, inicio).isBefore(minimo)
            val choca = delDia.any { inicio.isBefore(it.fin) && fin.isAfter(it.hora) }
            if (!yaPaso && !choca) libres += inicio
            inicio = inicio.plusMinutes(PASO_MIN)
        }
        return libres
    }

    /** Primer día (desde hoy) que todavía tiene lugar para ese servicio. */
    fun primerDiaConLugar(servicio: Servicio, citas: List<Cita>): LocalDate {
        val hoy = ahora().toLocalDate()
        for (i in 0..DIAS_ADELANTE) {
            val dia = hoy.plusDays(i)
            if (horariosLibres(dia, servicio, citas).isNotEmpty()) return dia
        }
        return hoy
    }

    /** ¿Está abierto en este momento? Devuelve (abierto, texto para mostrar). */
    fun estado(momento: LocalDateTime = ahora()): Pair<Boolean, String> {
        val (abre, cierra) = HORARIO.getValue(momento.dayOfWeek)
        val t = momento.toLocalTime()
        return when {
            !t.isBefore(abre) && t.isBefore(cierra) ->
                true to "Abierto ahora · cierra a las ${cierra.format(FORMATO_HORA)}"
            t.isBefore(abre) ->
                false to "Cerrado · hoy abre a las ${abre.format(FORMATO_HORA)}"
            else -> {
                val manana = momento.toLocalDate().plusDays(1)
                val abreManana = HORARIO.getValue(manana.dayOfWeek).first
                false to "Cerrado · abre el ${nombreDia(manana).lowercase()} a las ${abreManana.format(FORMATO_HORA)}"
            }
        }
    }
}
