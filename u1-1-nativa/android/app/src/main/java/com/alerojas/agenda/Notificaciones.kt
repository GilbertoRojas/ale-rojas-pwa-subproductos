package com.alerojas.agenda

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.time.LocalDateTime

/** Notificaciones del sistema Android: canal, aviso inmediato y alarma programada. */
object Notificaciones {
    private const val CANAL = "recordatorios"

    fun crearCanal(context: Context) {
        val canal = NotificationChannel(
            CANAL,
            context.getString(R.string.canal_recordatorios),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply { description = context.getString(R.string.canal_descripcion) }
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
    }

    /** En Android 13 o más nuevo el usuario debe dar permiso. */
    fun puedeNotificar(context: Context): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    fun mostrar(context: Context, id: Int, titulo: String, texto: String) {
        if (!puedeNotificar(context)) return
        val abrir = PendingIntent.getActivity(
            context,
            id,
            Intent(context, MainActivity::class.java)
                .putExtra("pestana", "citas")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val aviso = NotificationCompat.Builder(context, CANAL)
            .setSmallIcon(R.drawable.ic_notificacion)
            .setColor(0xFF8A6BB5.toInt())
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(abrir)
            .build()
        NotificationManagerCompat.from(context).notify(id, aviso)
    }

    /** Programa el recordatorio una hora antes con el AlarmManager del sistema. */
    fun programar(context: Context, cita: Cita): Boolean {
        val cuando = LocalDateTime.of(cita.fecha, cita.hora).minusHours(1)
        val millis = cuando.atZone(ZONA_SALON).toInstant().toEpochMilli()
        if (millis <= System.currentTimeMillis()) return false
        val alarmas = context.getSystemService(AlarmManager::class.java)
        alarmas.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis, intentRecordatorio(context, cita))
        return true
    }

    fun cancelar(context: Context, cita: Cita) {
        context.getSystemService(AlarmManager::class.java).cancel(intentRecordatorio(context, cita))
    }

    private fun intentRecordatorio(context: Context, cita: Cita): PendingIntent {
        val intent = Intent(context, RecordatorioReceiver::class.java)
            .putExtra("id", cita.id.toInt())
            .putExtra("titulo", "Tu cita es en una hora")
            .putExtra("texto", "${cita.servicio.nombre} a las ${cita.hora.format(FORMATO_HORA)} en ${Salon.NOMBRE}.")
        return PendingIntent.getBroadcast(
            context,
            cita.id.toInt(),
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
    }
}

/** Android llama a esta clase cuando suena la alarma, aunque la app esté cerrada. */
class RecordatorioReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Notificaciones.mostrar(
            context,
            intent.getIntExtra("id", 1),
            intent.getStringExtra("titulo") ?: "Recordatorio",
            intent.getStringExtra("texto") ?: "",
        )
    }
}
