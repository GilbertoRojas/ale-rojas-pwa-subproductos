# Ale Rojas · Salón y Spa — una PWA por subproducto

Materia: **Aplicaciones Web Progresivas** · UTP · 10.º B
Alumno: **Gilberto Rojas Juárez** · Profesora: Mather Xochitl Mendoza Piscil
Material de clase: <https://web.dev/learn/pwa/welcome?hl=es-419>
App principal del salón: <https://estetica-qogl.onrender.com>

Cada subproducto de la Unidad II tiene su propia aplicación, con su propio manifiesto,
íconos y service worker. Todas usan los datos reales del salón (servicios, precios y horario).

| Subproducto | Aplicación | Qué demuestra | Carpeta | Tipo en Render | Enlace |
|---|---|---|---|---|---|
| 2 · Manifest | Catálogo de servicios | Todos los miembros del manifiesto explicados en vivo, íconos `maskable`, capturas, atajos e instalación con `beforeinstallprompt` | `2-manifest/` | Sitio estático | https://ale-rojas-manifest.onrender.com |
| 3 · Service Worker | Horarios del salón | Ciclo de vida (register → install → waiting → activate → fetch/message), actualización con `skipWaiting`, bitácora en IndexedDB, página offline | `3-service-worker/` | Sitio estático | https://ale-rojas-service-worker.onrender.com |
| 4 · API Cache | Precios y galería | Los 12 métodos de la API (`caches.open/has/keys/delete/match`, `cache.add/addAll/put/match/matchAll/keys/delete`), 3 estrategias y explorador de cachés | `4-cache/` | Sitio estático | https://ale-rojas-cache.onrender.com |
| 6 · Notificaciones | Recordatorios | Permiso, suscripción push con VAPID, notificación local, push desde el servidor, recordatorio programado con acciones, promoción con imagen | `6-notificaciones/` | Node.js + Express + web-push | https://ale-rojas-notificaciones.onrender.com |
| 7 · Aportación Backend | Lista de espera | API REST de “Avísame si se libera un lugar”: horarios, citas, lista de espera, aviso push al cancelar, cola sin conexión con Background Sync | `7-backend/` | Node.js + Express + web-push | https://ale-rojas-lista-espera.onrender.com |

### Unidad I · Subproducto 5: aplicación multiplataforma

| Subproducto | Aplicación | Qué demuestra | Carpeta | Tipo en Render | Enlace |
|---|---|---|---|---|---|
| 5 · Multiplataforma (Unidad I) | Mi cita | Un solo código con **Ionic + Capacitor** para web, Android (APK), iPhone (Xcode) y escritorio (PWA); estilo Material o Cupertino según el sistema; APIs de Capacitor (`Preferences`, `Share`, `Haptics`, `Device`) | `5-multiplataforma/` | Sitio estático (Vite) | https://ale-rojas-multiplataforma.onrender.com |

El APK de Android lo compila GitHub Actions y queda en **Releases**:
https://github.com/GilbertoRojas/ale-rojas-pwa-subproductos/releases/tag/apk-multiplataforma

> Si Render tuvo que cambiar algún nombre porque ya estaba ocupado, el enlace real es el que aparece en el panel de Render.

## Probar en la computadora

Sitios estáticos (2, 3 y 4): cualquier servidor estático sirve, por ejemplo

```bash
npx serve 2-manifest
```

Servicios Node.js (6 y 7):

```bash
cd 7-backend
npm install
npm start          # http://localhost:3007
npm test           # 8 pruebas de la API
```

En local las llaves VAPID se generan solas y se guardan en `datos/llaves-vapid.json`.

## Publicar en Render

1. En Render: **New → Blueprint** y elegir este repositorio.
2. Render lee `render.yaml` y crea los 5 servicios. No hay que escribir ninguna variable:
   `VAPID_SEMILLA` la genera Render y de ella el servidor deriva siempre las mismas llaves VAPID.
3. Cada `git push` vuelve a publicar.

Notas del plan gratuito:

- Los servicios Node.js se duermen tras 15 minutos sin visitas; la primera visita tarda alrededor de un minuto en despertarlos.
- Su disco es temporal: la agenda vuelve a los datos de ejemplo cuando el servicio se duerme. Al abrir la app,
  el navegador vuelve a registrar su suscripción push para que los avisos sigan llegando.
- En iPhone las notificaciones push funcionan con iOS 16.4 o más, y sólo si la app se agregó a la pantalla de inicio.
