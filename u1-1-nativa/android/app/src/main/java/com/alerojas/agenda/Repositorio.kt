package com.alerojas.agenda

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime

/**
 * Guarda las citas en el almacenamiento privado de la app (SharedPreferences),
 * como un texto JSON. Sólo esta app puede leerlo y se borra al desinstalarla.
 */
class Repositorio(context: Context) {
    private val prefs = context.getSharedPreferences("agenda", Context.MODE_PRIVATE)

    fun citas(): List<Cita> {
        val arreglo = try {
            JSONArray(prefs.getString("citas", "[]") ?: "[]")
        } catch (e: Exception) {
            JSONArray()
        }
        return (0 until arreglo.length()).mapNotNull { i ->
            try {
                val o = arreglo.getJSONObject(i)
                Cita(
                    id = o.getLong("id"),
                    servicioId = o.getInt("servicioId"),
                    fecha = LocalDate.parse(o.getString("fecha")),
                    hora = LocalTime.parse(o.getString("hora")),
                    nombre = o.getString("nombre"),
                    telefono = o.getString("telefono"),
                    recordatorio = o.optBoolean("recordatorio", false),
                )
            } catch (e: Exception) {
                null
            }
        }.sortedWith(compareBy({ it.fecha }, { it.hora }))
    }

    private fun guardar(citas: List<Cita>) {
        val arreglo = JSONArray()
        citas.forEach { c ->
            arreglo.put(
                JSONObject()
                    .put("id", c.id)
                    .put("servicioId", c.servicioId)
                    .put("fecha", c.fecha.toString())
                    .put("hora", c.hora.toString())
                    .put("nombre", c.nombre)
                    .put("telefono", c.telefono)
                    .put("recordatorio", c.recordatorio),
            )
        }
        prefs.edit().putString("citas", arreglo.toString()).apply()
    }

    fun agregar(cita: Cita) = guardar(citas() + cita)

    fun quitar(id: Long) = guardar(citas().filterNot { it.id == id })

    /** Citas de ejemplo para la demostración. */
    fun sembrarDemo() {
        val manana = Agenda.ahora().toLocalDate().plusDays(1)
        val pasado = manana.plusDays(1)
        val abre1 = HORARIO.getValue(manana.dayOfWeek).first.plusHours(1)
        val abre2 = HORARIO.getValue(pasado.dayOfWeek).first.plusHours(2)
        guardar(
            listOf(
                Cita(nuevoId(), 7, manana, abre1, "Ana López", "2221234567", true),
                Cita(nuevoId() + 1, 2, pasado, abre2, "Ana López", "2221234567", false),
            ),
        )
    }
}

fun nuevoId(): Long = System.currentTimeMillis() % 1_000_000_000L
