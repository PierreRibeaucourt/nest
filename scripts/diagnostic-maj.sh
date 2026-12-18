#!/usr/bin/env bash
# Diagnostic des mises à jour sans APK, dans l'émulateur du workflow « Diagnostic des mises à jour ».
# Installe l'APK publié, l'ouvre, le passe en arrière-plan, le rouvre, puis le relance à froid,
# et garde le journal d'Android et des captures d'écran.
set -x
APP=fr.ribeaucourt.nest
OUT=diagnostic
mkdir -p "$OUT"
adb logcat -c
adb install -r nest.apk
adb shell pm grant $APP android.permission.POST_NOTIFICATIONS || true

etape() { adb exec-out screencap -p > "$OUT/$1.png"; adb logcat -d > "$OUT/logcat-$1.txt"; }

adb shell am start -W -n $APP/.MainActivity
sleep 45
etape 1-premier-lancement
adb shell input keyevent KEYCODE_HOME
sleep 20
adb shell am start -W -n $APP/.MainActivity
sleep 30
etape 2-retour
adb shell am force-stop $APP
adb shell am start -W -n $APP/.MainActivity
sleep 40
etape 3-relance

adb logcat -d > "$OUT/logcat-complet.txt"
grep -a -i -E "CapgoUpdater|Capacitor|chromium|cr_|WebView|AndroidRuntime|$APP" "$OUT/logcat-complet.txt" > "$OUT/logcat-nest.txt" || true
exit 0
