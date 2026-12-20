// =====================================================================
// AR Caja y Agenda — proceso principal de Electron (Subproducto 3, Unidad I)
//
// Electron tiene dos tipos de proceso:
//   · El proceso PRINCIPAL (este archivo) corre con Node.js. Crea ventanas,
//     el menú, el ícono de la bandeja, los diálogos de Abrir/Guardar,
//     las notificaciones del sistema y lee o escribe archivos en el disco.
//   · El proceso de RENDERIZADO (carpeta renderer/) es la interfaz: HTML,
//     CSS y JavaScript dentro de la ventana. No toca el disco directamente:
//     le pide las cosas al principal por IPC, a través de preload.js.
// =====================================================================
const { app, BrowserWindow, Menu, Tray, ipcMain, dialog, Notification, shell, nativeImage } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

const NOMBRE = "AR Caja y Agenda";
const PAGINA = "https://ale-rojas-escritorio.onrender.com";
const APP_WEB = "https://estetica-qogl.onrender.com";
const ICONO = path.join(__dirname, "build", "icon.png");
const ICONO_BANDEJA = path.join(__dirname, "build", "bandeja.png");

// Modo "capturas": abre la app, toma una imagen de cada pantalla y se cierra.
const iCapt = process.argv.indexOf("--capturas");
const CARPETA_CAPTURAS = iCapt > -1 ? path.resolve(process.argv[iCapt + 1] || "capturas") : null;

let ventana = null;
let bandeja = null;
let saliendo = false;
let avisoBandeja = false;

app.setName(NOMBRE);
if (process.platform === "win32") app.setAppUserModelId("com.alerojas.caja");

// ---------- Una sola instancia: si ya está abierta, se muestra esa ----------
if (!CARPETA_CAPTURAS && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", mostrar);
}

// ---------- Datos en el disco (carpeta de la app del usuario) ----------
const rutaDatos = () => path.join(app.getPath("userData"), "datos.json");

function leerDatos() {
  try {
    return JSON.parse(fs.readFileSync(rutaDatos(), "utf8"));
  } catch {
    return null; // primera vez: el renderizador carga datos de ejemplo
  }
}

function guardarDatos(datos) {
  fs.mkdirSync(path.dirname(rutaDatos()), { recursive: true });
  const temporal = rutaDatos() + ".tmp";
  fs.writeFileSync(temporal, JSON.stringify(datos, null, 2), "utf8");
  fs.renameSync(temporal, rutaDatos()); // escritura atómica: nunca queda a medias
  return rutaDatos();
}

const hoy = () => new Date().toISOString().slice(0, 10);

// ---------- Ventana principal ----------
function crearVentana() {
  ventana = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 640,
    title: NOMBRE,
    icon: ICONO,
    backgroundColor: "#faf8fb",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, // la página no ve las variables de Node
      nodeIntegration: false, // la página no puede usar require()
      sandbox: true,
    },
  });
  ventana.loadFile(path.join(__dirname, "renderer", "index.html"));
  ventana.once("ready-to-show", () => {
    ventana.show();
    if (CARPETA_CAPTURAS) tomarCapturas();
  });

  // Cerrar la ventana la manda a la bandeja; la app sigue avisando de las citas.
  ventana.on("close", (e) => {
    if (saliendo || CARPETA_CAPTURAS || !bandeja) return;
    e.preventDefault();
    ventana.hide();
    if (!avisoBandeja) {
      avisoBandeja = true;
      notificar("Sigo abierta en la bandeja", "Te avisaré de las próximas citas. Para salir usa Archivo → Salir.");
    }
  });

  // Los enlaces externos se abren en el navegador, no dentro de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
}

function mostrar() {
  if (!ventana) return;
  if (ventana.isMinimized()) ventana.restore();
  ventana.show();
  ventana.focus();
}

const enviar = (accion) => {
  mostrar();
  ventana?.webContents.send("menu", accion);
};

// ---------- Menú nativo con atajos de teclado ----------
function crearMenu() {
  const plantilla = [
    {
      label: "Archivo",
      submenu: [
        { label: "Nueva cita", accelerator: "CmdOrCtrl+N", click: () => enviar("nueva-cita") },
        { label: "Registrar cobro sin cita", accelerator: "CmdOrCtrl+Shift+N", click: () => enviar("nuevo-cobro") },
        { type: "separator" },
        { label: "Guardar respaldo…", accelerator: "CmdOrCtrl+S", click: () => enviar("guardar-respaldo") },
        { label: "Abrir respaldo…", accelerator: "CmdOrCtrl+O", click: () => enviar("abrir-respaldo") },
        { label: "Exportar citas a CSV (Excel)…", accelerator: "CmdOrCtrl+E", click: () => enviar("exportar-csv") },
        { label: "Corte de caja en PDF…", accelerator: "CmdOrCtrl+P", click: () => enviar("corte-pdf") },
        { type: "separator" },
        { label: "Abrir carpeta de datos", click: () => shell.openPath(app.getPath("userData")) },
        { type: "separator" },
        { label: "Salir", accelerator: "CmdOrCtrl+Q", click: salir },
      ],
    },
    {
      label: "Ver",
      submenu: [
        { label: "Agenda de la semana", accelerator: "CmdOrCtrl+1", click: () => enviar("ver-agenda") },
        { label: "Caja del día", accelerator: "CmdOrCtrl+2", click: () => enviar("ver-caja") },
        { label: "Clientas", accelerator: "CmdOrCtrl+3", click: () => enviar("ver-clientas") },
        { label: "Ajustes", accelerator: "CmdOrCtrl+4", click: () => enviar("ver-ajustes") },
        { type: "separator" },
        { label: "Buscar clienta", accelerator: "CmdOrCtrl+F", click: () => enviar("buscar") },
        { label: "Ir a hoy", accelerator: "CmdOrCtrl+H", click: () => enviar("hoy") },
        { type: "separator" },
        { role: "resetZoom", label: "Tamaño normal" },
        { role: "zoomIn", label: "Acercar" },
        { role: "zoomOut", label: "Alejar" },
        { role: "togglefullscreen", label: "Pantalla completa" },
      ],
    },
    {
      label: "Ayuda",
      submenu: [
        { label: "Página de la app", click: () => shell.openExternal(PAGINA) },
        { label: "App web principal del salón", click: () => shell.openExternal(APP_WEB) },
        { type: "separator" },
        {
          label: `Acerca de ${NOMBRE}`,
          click: () =>
            dialog.showMessageBox(ventana, {
              type: "info",
              title: NOMBRE,
              message: `${NOMBRE} ${app.getVersion()}`,
              detail:
                "App de escritorio de Ale Rojas · Salón y Spa.\n" +
                `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node.js ${process.versions.node}\n\n` +
                "Subproducto 3 de la Unidad I — Gilberto Rojas Juárez (UTP).",
              icon: nativeImage.createFromPath(ICONO),
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(plantilla));
}

// ---------- Ícono en la bandeja del sistema (junto al reloj) ----------
function crearBandeja() {
  bandeja = new Tray(nativeImage.createFromPath(ICONO_BANDEJA));
  bandeja.setToolTip(NOMBRE);
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Mostrar", click: mostrar },
      { label: "Nueva cita", click: () => enviar("nueva-cita") },
      { label: "Caja del día", click: () => enviar("ver-caja") },
      { type: "separator" },
      { label: "Salir", click: salir },
    ]),
  );
  bandeja.on("click", mostrar);
}

function salir() {
  saliendo = true;
  app.quit();
}

// ---------- Notificaciones nativas del sistema operativo ----------
function notificar(titulo, cuerpo) {
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title: titulo, body: cuerpo, icon: ICONO });
  n.on("click", mostrar);
  n.show();
  return true;
}

// ---------- Canales IPC: lo que el renderizador puede pedir ----------
ipcMain.handle("datos:leer", () => (CARPETA_CAPTURAS ? null : leerDatos()));
ipcMain.handle("datos:guardar", (_e, datos) => (CARPETA_CAPTURAS ? rutaDatos() : guardarDatos(datos)));

ipcMain.handle("respaldo:guardar", async (_e, datos) => {
  const { canceled, filePath } = await dialog.showSaveDialog(ventana, {
    title: "Guardar respaldo",
    defaultPath: path.join(app.getPath("documents"), `respaldo-ale-rojas-${hoy()}.json`),
    filters: [{ name: "Respaldo de AR Caja", extensions: ["json"] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, JSON.stringify(datos, null, 2), "utf8");
  return filePath;
});

ipcMain.handle("respaldo:abrir", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(ventana, {
    title: "Abrir respaldo",
    properties: ["openFile"],
    filters: [{ name: "Respaldo de AR Caja", extensions: ["json"] }],
  });
  if (canceled || !filePaths.length) return null;
  const datos = JSON.parse(fs.readFileSync(filePaths[0], "utf8"));
  if (!Array.isArray(datos.citas) || !Array.isArray(datos.cobros)) throw new Error("El archivo no es un respaldo de AR Caja.");
  return datos;
});

ipcMain.handle("csv:exportar", async (_e, texto, nombre) => {
  const { canceled, filePath } = await dialog.showSaveDialog(ventana, {
    title: "Exportar a CSV",
    defaultPath: path.join(app.getPath("documents"), nombre),
    filters: [{ name: "CSV (Excel)", extensions: ["csv"] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, "\uFEFF" + texto, "utf8"); // BOM: Excel lee bien los acentos
  return filePath;
});

ipcMain.handle("pdf:corte", async (_e, nombre) => {
  const { canceled, filePath } = await dialog.showSaveDialog(ventana, {
    title: "Guardar corte de caja",
    defaultPath: path.join(app.getPath("documents"), nombre),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (canceled || !filePath) return null;
  const pdf = await ventana.webContents.printToPDF({ pageSize: "Letter", printBackground: true });
  fs.writeFileSync(filePath, pdf);
  shell.openPath(filePath);
  return filePath;
});

ipcMain.handle("notificar", (_e, titulo, cuerpo) => notificar(titulo, cuerpo));
ipcMain.handle("abrir:carpeta", () => shell.openPath(app.getPath("userData")));
ipcMain.handle("sistema:info", () => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  sistema: `${os.type()} ${os.release()} (${process.arch})`,
  equipo: os.hostname(),
  rutaDatos: rutaDatos(),
}));

// ---------- Capturas automáticas (para la documentación) ----------
async function tomarCapturas() {
  fs.mkdirSync(CARPETA_CAPTURAS, { recursive: true });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  await espera(1500);
  const pantallas = ["agenda", "nueva-cita", "cobro", "caja", "clientas", "ajustes"];
  for (const [i, p] of pantallas.entries()) {
    await ventana.webContents.executeJavaScript(`window.mostrarParaCaptura && window.mostrarParaCaptura(${JSON.stringify(p)})`);
    await espera(900);
    const imagen = await ventana.webContents.capturePage();
    fs.writeFileSync(path.join(CARPETA_CAPTURAS, `${i + 1}-${p}.png`), imagen.toPNG());
    console.log("captura", p);
  }
  app.exit(0);
}

// ---------- Ciclo de vida de la app ----------
app.whenReady().then(() => {
  crearMenu();
  crearVentana();
  if (!CARPETA_CAPTURAS) crearBandeja();
});

app.on("before-quit", () => {
  saliendo = true;
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
