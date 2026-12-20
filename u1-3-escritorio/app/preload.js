// =====================================================================
// preload.js — el puente seguro entre la interfaz y el proceso principal.
// Corre antes que la página y publica SOLO estas funciones en
// window.escritorio. La página nunca recibe acceso completo a Node.js.
// =====================================================================
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("escritorio", {
  leer: () => ipcRenderer.invoke("datos:leer"),
  guardar: (datos) => ipcRenderer.invoke("datos:guardar", datos),
  guardarRespaldo: (datos) => ipcRenderer.invoke("respaldo:guardar", datos),
  abrirRespaldo: () => ipcRenderer.invoke("respaldo:abrir"),
  exportarCSV: (texto, nombre) => ipcRenderer.invoke("csv:exportar", texto, nombre),
  corteEnPDF: (nombre) => ipcRenderer.invoke("pdf:corte", nombre),
  notificar: (titulo, cuerpo) => ipcRenderer.invoke("notificar", titulo, cuerpo),
  info: () => ipcRenderer.invoke("sistema:info"),
  abrirCarpeta: () => ipcRenderer.invoke("abrir:carpeta"),
  alMenu: (fn) => ipcRenderer.on("menu", (_evento, accion) => fn(accion)),
});
