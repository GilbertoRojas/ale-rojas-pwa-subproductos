package com.alerojas.agenda

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import android.widget.Toast
import java.time.LocalDateTime

/**
 * Intents: la forma nativa de pedirle a otra app del teléfono que haga algo
 * (marcar, abrir WhatsApp, compartir, crear un evento en el calendario).
 */
object Acciones {
    private fun abrir(context: Context, intent: Intent, siFalla: String) {
        try {
            context.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(context, siFalla, Toast.LENGTH_LONG).show()
        }
    }

    fun llamar(context: Context) =
        abrir(context, Intent(Intent.ACTION_DIAL, Uri.parse("tel:${Salon.TELEFONO}")), "No hay app de teléfono")

    fun whatsapp(context: Context, texto: String) =
        abrir(
            context,
            Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/${Salon.WHATSAPP}?text=${Uri.encode(texto)}")),
            "No se pudo abrir WhatsApp",
        )

    fun compartir(context: Context, texto: String) {
        val enviar = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto)
        abrir(context, Intent.createChooser(enviar, "Compartir cita"), "No hay apps para compartir")
    }

    fun agregarCalendario(context: Context, c: Cita) {
        val inicio = LocalDateTime.of(c.fecha, c.hora).atZone(ZONA_SALON).toInstant().toEpochMilli()
        val fin = inicio + c.servicio.minutos * 60_000L
        val evento = Intent(Intent.ACTION_INSERT)
            .setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, inicio)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, fin)
            .putExtra(CalendarContract.Events.TITLE, "${c.servicio.nombre} · Ale Rojas")
            .putExtra(CalendarContract.Events.EVENT_LOCATION, Salon.NOMBRE)
            .putExtra(CalendarContract.Events.DESCRIPTION, "Cita a nombre de ${c.nombre}. Tel. del salón: ${Salon.TELEFONO}")
        abrir(context, evento, "No hay app de calendario")
    }

    fun abrirWeb(context: Context, url: String) =
        abrir(context, Intent(Intent.ACTION_VIEW, Uri.parse(url)), "No hay navegador")
}
