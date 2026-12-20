@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.alerojas.agenda

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime

private const val DIA_MS = 86_400_000L

enum class Pestana(val titulo: String, val clave: String) {
    SERVICIOS("Servicios", "servicios"),
    RESERVAR("Reservar", "reservar"),
    CITAS("Mis citas", "citas"),
    SALON("Salón", "salon"),
}

private fun icono(p: Pestana): ImageVector = when (p) {
    Pestana.SERVICIOS -> Icons.Filled.Star
    Pestana.RESERVAR -> Icons.Filled.DateRange
    Pestana.CITAS -> Icons.Filled.CheckCircle
    Pestana.SALON -> Icons.Filled.Home
}

/** Estructura general: barra superior, contenido de la pestaña y barra de navegación inferior. */
@Composable
fun AppAgenda(repo: Repositorio, pestanaInicial: String?, servicioInicial: Int) {
    val context = LocalContext.current
    var pestana by rememberSaveable {
        mutableStateOf(Pestana.entries.firstOrNull { it.clave == pestanaInicial } ?: Pestana.SERVICIOS)
    }
    var servicioElegido by rememberSaveable { mutableIntStateOf(servicioInicial) }
    var citas by remember { mutableStateOf(repo.citas()) }
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    fun avisar(texto: String) {
        scope.launch { snackbar.showSnackbar(texto) }
    }

    fun notificacionDePrueba() = Notificaciones.mostrar(
        context, 999, "¡Hola desde AR Agenda!",
        "Así se ve el recordatorio que llega una hora antes de tu cita.",
    )
    val permisoPrueba = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) notificacionDePrueba() else avisar("Sin permiso, Android no deja mostrar notificaciones.")
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(pestana.titulo, fontWeight = FontWeight.SemiBold)
                        Text(Salon.NOMBRE, style = MaterialTheme.typography.labelMedium)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    titleContentColor = MaterialTheme.colorScheme.onPrimary,
                ),
            )
        },
        bottomBar = {
            NavigationBar {
                Pestana.entries.forEach { p ->
                    NavigationBarItem(
                        selected = p == pestana,
                        onClick = { pestana = p },
                        icon = {
                            BadgedBox(badge = {
                                if (p == Pestana.CITAS && citas.isNotEmpty()) Badge { Text("${citas.size}") }
                            }) { Icon(icono(p), contentDescription = null) }
                        },
                        label = { Text(p.titulo) },
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { relleno ->
        Box(Modifier.padding(relleno).fillMaxSize()) {
            when (pestana) {
                Pestana.SERVICIOS -> PantallaServicios(onReservar = { id ->
                    servicioElegido = id
                    pestana = Pestana.RESERVAR
                })
                Pestana.RESERVAR -> PantallaReservar(
                    servicioInicial = servicioElegido,
                    citas = citas,
                    onConfirmar = { cita ->
                        repo.agregar(cita)
                        citas = repo.citas()
                        val programado = cita.recordatorio && Notificaciones.programar(context, cita)
                        avisar(
                            if (programado) "Cita guardada. Te avisaremos una hora antes."
                            else "Cita guardada en este teléfono.",
                        )
                        pestana = Pestana.CITAS
                    },
                )
                Pestana.CITAS -> PantallaCitas(
                    citas = citas,
                    onCancelar = { cita ->
                        Notificaciones.cancelar(context, cita)
                        repo.quitar(cita.id)
                        citas = repo.citas()
                        avisar("Cita cancelada.")
                    },
                    onIrAReservar = { pestana = Pestana.RESERVAR },
                )
                Pestana.SALON -> PantallaSalon(onProbarNotificacion = {
                    if (Notificaciones.puedeNotificar(context)) notificacionDePrueba()
                    else permisoPrueba.launch(Manifest.permission.POST_NOTIFICATIONS)
                })
            }
        }
    }
}

// =====================================================================
// Pestaña 1: catálogo de servicios
// =====================================================================
@Composable
fun PantallaServicios(onReservar: (Int) -> Unit) {
    var categoria by rememberSaveable { mutableStateOf("Todas") }
    val (abierto, texto) = remember { Agenda.estado() }
    val visibles = SERVICIOS.filter { categoria == "Todas" || it.categoria == categoria }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (abierto) VerdeAbierto else MaterialTheme.colorScheme.surfaceVariant,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(16.dp)) {
                    Text(texto, fontWeight = FontWeight.Bold)
                    Text("Elige un servicio y toca «Reservar».", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        item {
            Row(
                Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                CATEGORIAS.forEach { c ->
                    FilterChip(selected = c == categoria, onClick = { categoria = c }, label = { Text(c) })
                }
            }
        }
        items(visibles, key = { it.id }) { s -> TarjetaServicio(s, onReservar) }
    }
}

@Composable
fun TarjetaServicio(s: Servicio, onReservar: (Int) -> Unit) {
    ElevatedCard(Modifier.fillMaxWidth()) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(s.nombre, style = MaterialTheme.typography.titleMedium)
                Text(
                    s.descripcion,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "${s.categoria} · ${duracion(s.minutos)}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    dinero(s.precio),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                )
                Spacer(Modifier.height(6.dp))
                FilledTonalButton(onClick = { onReservar(s.id) }) { Text("Reservar") }
            }
        }
    }
}

// =====================================================================
// Pestaña 2: reservar
// =====================================================================
@Composable
fun PantallaReservar(servicioInicial: Int, citas: List<Cita>, onConfirmar: (Cita) -> Unit) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    var servicioId by rememberSaveable {
        mutableIntStateOf(if (servicioInicial > 0) servicioInicial else SERVICIOS.first().id)
    }
    val servicio = SERVICIOS.first { it.id == servicioId }
    var fecha by remember(servicioId) { mutableStateOf(Agenda.primerDiaConLugar(servicio, citas)) }
    var hora by remember(servicioId, fecha) { mutableStateOf<LocalTime?>(null) }
    var nombre by rememberSaveable { mutableStateOf("") }
    var telefono by rememberSaveable { mutableStateOf("") }
    var recordatorio by rememberSaveable { mutableStateOf(true) }
    var verMenu by remember { mutableStateOf(false) }
    var verCalendario by remember { mutableStateOf(false) }
    var confirmar by remember { mutableStateOf(false) }
    val libres = remember(servicioId, fecha, citas) { Agenda.horariosLibres(fecha, servicio, citas) }
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (!ok) recordatorio = false
    }

    val telefonoValido = telefono.length == 10
    val listo = hora != null && nombre.trim().length >= 2 && telefonoValido
    val (abre, cierra) = HORARIO.getValue(fecha.dayOfWeek)

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Servicio", style = MaterialTheme.typography.titleSmall)
        Box {
            OutlinedButton(onClick = { verMenu = true }, modifier = Modifier.fillMaxWidth()) {
                Text("${servicio.nombre} · ${dinero(servicio.precio)}", modifier = Modifier.weight(1f))
                Icon(Icons.Filled.ArrowDropDown, contentDescription = null)
            }
            DropdownMenu(expanded = verMenu, onDismissRequest = { verMenu = false }) {
                SERVICIOS.forEach { s ->
                    DropdownMenuItem(
                        text = { Text("${s.nombre} · ${dinero(s.precio)}") },
                        onClick = {
                            servicioId = s.id
                            verMenu = false
                        },
                    )
                }
            }
        }

        Text("Día", style = MaterialTheme.typography.titleSmall)
        OutlinedButton(onClick = { verCalendario = true }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Filled.DateRange, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text(fechaLarga(fecha))
        }

        Text("Hora", style = MaterialTheme.typography.titleSmall)
        if (libres.isEmpty()) {
            Text("Ya no hay lugares ese día. Elige otro día.", color = MaterialTheme.colorScheme.error)
        } else {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                libres.forEach { h ->
                    FilterChip(
                        selected = h == hora,
                        onClick = {
                            hora = h
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        },
                        label = { Text(h.format(FORMATO_HORA)) },
                    )
                }
            }
        }
        Text(
            "El ${nombreDia(fecha).lowercase()} abrimos de ${abre.format(FORMATO_HORA)} a " +
                "${cierra.format(FORMATO_HORA)}. ${servicio.nombre} dura ${duracion(servicio.minutos)}.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        OutlinedTextField(
            value = nombre,
            onValueChange = { nombre = it.take(60) },
            label = { Text("Tu nombre") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Words,
                imeAction = ImeAction.Next,
            ),
        )
        OutlinedTextField(
            value = telefono,
            onValueChange = { telefono = it.filter { c -> c.isDigit() }.take(10) },
            label = { Text("Teléfono (10 dígitos)") },
            singleLine = true,
            isError = telefono.isNotEmpty() && !telefonoValido,
            modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
        )

        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Recordarme una hora antes")
                Text(
                    "Notificación del sistema Android",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Switch(checked = recordatorio, onCheckedChange = { activo ->
                recordatorio = activo
                if (activo && Build.VERSION.SDK_INT >= 33 && !Notificaciones.puedeNotificar(context)) {
                    permiso.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            })
        }

        Button(onClick = { confirmar = true }, enabled = listo, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Filled.Check, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Confirmar cita")
        }
        Text(
            "La cita se guarda en este teléfono. Para apartar en la agenda real del salón usa la app web principal.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }

    if (verCalendario) {
        val hoy = Agenda.ahora().toLocalDate()
        val estado = rememberDatePickerState(
            initialSelectedDateMillis = fecha.toEpochDay() * DIA_MS,
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean {
                    val dia = LocalDate.ofEpochDay(utcTimeMillis / DIA_MS)
                    return !dia.isBefore(hoy) && !dia.isAfter(hoy.plusDays(Agenda.DIAS_ADELANTE))
                }
            },
        )
        DatePickerDialog(
            onDismissRequest = { verCalendario = false },
            confirmButton = {
                TextButton(onClick = {
                    estado.selectedDateMillis?.let { fecha = LocalDate.ofEpochDay(it / DIA_MS) }
                    verCalendario = false
                }) { Text("Aceptar") }
            },
            dismissButton = { TextButton(onClick = { verCalendario = false }) { Text("Cancelar") } },
        ) {
            DatePicker(state = estado)
        }
    }

    val horaElegida = hora
    if (confirmar && horaElegida != null) {
        AlertDialog(
            onDismissRequest = { confirmar = false },
            title = { Text("¿Confirmar cita?") },
            text = {
                Text(
                    "${servicio.nombre}\n${fechaLarga(fecha)} a las ${horaElegida.format(FORMATO_HORA)}\n" +
                        "${dinero(servicio.precio)} · ${duracion(servicio.minutos)}",
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmar = false
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                    onConfirmar(
                        Cita(nuevoId(), servicio.id, fecha, horaElegida, nombre.trim(), telefono, recordatorio),
                    )
                }) { Text("Confirmar") }
            },
            dismissButton = { TextButton(onClick = { confirmar = false }) { Text("Cancelar") } },
        )
    }
}

// =====================================================================
// Pestaña 3: mis citas
// =====================================================================
@Composable
fun PantallaCitas(citas: List<Cita>, onCancelar: (Cita) -> Unit, onIrAReservar: () -> Unit) {
    val context = LocalContext.current
    var porCancelar by remember { mutableStateOf<Cita?>(null) }

    if (citas.isEmpty()) {
        Column(
            Modifier.fillMaxSize().padding(32.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(
                Icons.Filled.DateRange, contentDescription = null,
                modifier = Modifier.size(64.dp), tint = MaterialTheme.colorScheme.primary,
            )
            Spacer(Modifier.height(12.dp))
            Text("Todavía no tienes citas", style = MaterialTheme.typography.titleMedium)
            Text("Aparta tu lugar desde Servicios o Reservar.", textAlign = TextAlign.Center)
            Spacer(Modifier.height(12.dp))
            Button(onClick = onIrAReservar) { Text("Reservar ahora") }
        }
        return
    }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        items(citas, key = { it.id }) { c ->
            ElevatedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(c.servicio.nombre, style = MaterialTheme.typography.titleMedium)
                    Text("${fechaLarga(c.fecha)} · ${c.hora.format(FORMATO_HORA)} a ${c.fin.format(FORMATO_HORA)}")
                    Text(
                        "${c.nombre} · ${dinero(c.servicio.precio)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (c.recordatorio) {
                        AssistChip(
                            onClick = {},
                            label = { Text("Recordatorio 1 h antes") },
                            leadingIcon = { Icon(Icons.Filled.Notifications, null, Modifier.size(18.dp)) },
                        )
                    }
                    Row {
                        TextButton(onClick = { Acciones.agregarCalendario(context, c) }) { Text("Calendario") }
                        TextButton(onClick = { Acciones.compartir(context, textoCita(c)) }) { Text("Compartir") }
                        TextButton(
                            onClick = { porCancelar = c },
                            colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        ) { Text("Cancelar") }
                    }
                }
            }
        }
    }

    val pendiente = porCancelar
    if (pendiente != null) {
        AlertDialog(
            onDismissRequest = { porCancelar = null },
            title = { Text("¿Cancelar la cita?") },
            text = { Text("${pendiente.servicio.nombre}, ${fechaLarga(pendiente.fecha)} a las ${pendiente.hora.format(FORMATO_HORA)}.") },
            confirmButton = {
                TextButton(onClick = {
                    porCancelar = null
                    onCancelar(pendiente)
                }) { Text("Sí, cancelar") }
            },
            dismissButton = { TextButton(onClick = { porCancelar = null }) { Text("No") } },
        )
    }
}

// =====================================================================
// Pestaña 4: el salón y las funciones nativas del teléfono
// =====================================================================
@Composable
fun PantallaSalon(onProbarNotificacion: () -> Unit) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val (abierto, texto) = remember { Agenda.estado() }
    val dias = listOf(
        DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY,
        DayOfWeek.FRIDAY, DayOfWeek.SATURDAY, DayOfWeek.SUNDAY,
    )

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(Salon.NOMBRE, style = MaterialTheme.typography.titleLarge)
                Text(texto, color = if (abierto) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { Acciones.llamar(context) }) {
                        Icon(Icons.Filled.Call, null)
                        Spacer(Modifier.width(6.dp))
                        Text("Llamar")
                    }
                    OutlinedButton(onClick = { Acciones.whatsapp(context, "Hola, quiero información de una cita.") }) {
                        Icon(Icons.Filled.Email, null)
                        Spacer(Modifier.width(6.dp))
                        Text("WhatsApp")
                    }
                }
            }
        }

        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp)) {
                Text("Horario", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                dias.forEach { d ->
                    val (abre, cierra) = HORARIO.getValue(d)
                    val hoy = d == Agenda.ahora().dayOfWeek
                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                        Text(
                            nombreDia(LocalDate.now().with(d)),
                            Modifier.weight(1f),
                            fontWeight = if (hoy) FontWeight.Bold else FontWeight.Normal,
                        )
                        Text(
                            "${abre.format(FORMATO_HORA)} – ${cierra.format(FORMATO_HORA)}",
                            fontWeight = if (hoy) FontWeight.Bold else FontWeight.Normal,
                        )
                    }
                }
            }
        }

        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Funciones nativas de Android", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Esta app usa directamente las API del sistema: notificaciones, alarmas, " +
                        "calendario, teléfono, compartir y vibración.",
                    style = MaterialTheme.typography.bodySmall,
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton(onClick = onProbarNotificacion) {
                        Icon(Icons.Filled.Notifications, null)
                        Spacer(Modifier.width(6.dp))
                        Text("Probar notificación")
                    }
                    FilledTonalButton(onClick = { haptic.performHapticFeedback(HapticFeedbackType.LongPress) }) {
                        Text("Vibrar")
                    }
                }
            }
        }

        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Este teléfono", style = MaterialTheme.typography.titleMedium)
                HorizontalDivider()
                Text("Modelo: ${Build.MANUFACTURER} ${Build.MODEL}")
                Text("Sistema: Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
                Text("App: nativa, escrita en Kotlin con Jetpack Compose")
            }
        }

        OutlinedButton(onClick = { Acciones.abrirWeb(context, Salon.APP_WEB) }, modifier = Modifier.fillMaxWidth()) {
            Text("Abrir la app web principal del salón")
        }
    }
}
