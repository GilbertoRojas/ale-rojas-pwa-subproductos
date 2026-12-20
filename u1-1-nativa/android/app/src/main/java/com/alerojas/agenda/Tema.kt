package com.alerojas.agenda

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Lila = Color(0xFF8A6BB5)
val VerdeAbierto = Color(0xFFE3F2E6)

private val esquema = lightColorScheme(
    primary = Lila,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFEDE4F7),
    onPrimaryContainer = Color(0xFF3B2A55),
    secondaryContainer = Color(0xFFEDE4F7),
    onSecondaryContainer = Color(0xFF3B2A55),
    background = Color(0xFFFAF8FB),
    surface = Color(0xFFFAF8FB),
    surfaceVariant = Color(0xFFF1EBF8),
)

@Composable
fun TemaSalon(contenido: @Composable () -> Unit) {
    MaterialTheme(colorScheme = esquema, content = contenido)
}
