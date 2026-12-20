#!/usr/bin/env bash
# Instala el APK en el emulador de GitHub Actions y toma capturas de cada pantalla.
set -u
PAQ=com.alerojas.agenda
APK=app/build/outputs/apk/debug/app-debug.apk
mkdir -p capturas
adb install -r "$APK"
adb shell pm grant $PAQ android.permission.POST_NOTIFICATIONS || true
adb shell settings put system screen_off_timeout 600000 || true

abrir() {
  adb shell am force-stop $PAQ
  adb shell am start -W -n $PAQ/.MainActivity "$@" >/dev/null
  sleep 7
}
foto() { adb exec-out screencap -p > "capturas/$1.png"; echo "captura $1"; }

abrir --ez demo true --es pestana servicios;   foto 1-servicios
abrir --es pestana reservar --ei servicio 7;    foto 2-reservar
abrir --es pestana citas;                       foto 3-mis-citas
abrir --es pestana salon;                       foto 4-salon
abrir --ez probar_notificacion true --es pestana salon
adb shell cmd statusbar expand-notifications; sleep 3; foto 5-notificacion
adb shell cmd statusbar collapse
adb shell input keyevent KEYCODE_HOME; sleep 3;  foto 6-inicio-android
ls -la capturas
