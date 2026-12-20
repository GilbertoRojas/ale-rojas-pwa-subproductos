package com.alerojas.agenda

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge

/**
 * Punto de entrada de la app. Android crea esta actividad al tocar el ícono.
 * Los "extras" opcionales (pestana, servicio, demo) sirven para abrir una
 * pantalla concreta, por ejemplo desde una notificación o para las capturas.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        Notificaciones.crearCanal(this)

        val repo = Repositorio(this)
        if (intent.getBooleanExtra("demo", false) && repo.citas().isEmpty()) repo.sembrarDemo()
        if (intent.getBooleanExtra("probar_notificacion", false)) {
            Notificaciones.mostrar(
                this, 999, "Tu cita es en una hora",
                "Corte y peinado a las 12:00 en ${Salon.NOMBRE}.",
            )
        }

        val pestana = intent.getStringExtra("pestana")
        val servicio = intent.getIntExtra("servicio", 0)
        setContent {
            TemaSalon {
                AppAgenda(repo = repo, pestanaInicial = pestana, servicioInicial = servicio)
            }
        }
    }
}
