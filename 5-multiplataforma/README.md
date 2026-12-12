# Ale Rojas · Mi cita — aplicación multiplataforma

Subproducto 5 de la Unidad I (Aplicaciones Web Progresivas, UTP).

Un **solo código base** (HTML, CSS y JavaScript con Ionic y Capacitor) que se ejecuta en:

| Plataforma | Cómo se obtiene |
|---|---|
| Web | `npm run build` → carpeta `dist/`, publicada en Render: https://ale-rojas-multiplataforma.onrender.com |
| Android | `npx cap sync android` → proyecto `android/` (Android Studio o GitHub Actions generan el APK) |
| iPhone y iPad | `npx cap sync ios` → proyecto `ios/` (se compila con Xcode en una Mac) |
| Windows, macOS y Linux | Se instala como PWA desde Chrome o Edge (manifiesto + service worker) |

- **Ionic** dibuja la interfaz y adapta el estilo: Material Design en Android y computadora, Cupertino en iPhone.
- **Capacitor** da una sola API para el dispositivo: `Preferences` (guardar citas), `Share` (compartir),
  `Haptics` (vibrar) y `Device` (datos del equipo y batería). En cada sistema llama a su API nativa.

## Probar

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # versión web en dist/
npm run android    # abre el proyecto en Android Studio
```

El APK de Android se compila solo con GitHub Actions (`.github/workflows/apk-multiplataforma.yml`)
y queda en la sección **Releases** del repositorio.
