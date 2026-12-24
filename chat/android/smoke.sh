#!/usr/bin/env bash
# Installs the app on a running emulator, connects it to a local server and checks that the page appears.
set -euo pipefail
cd -- "$(dirname -- "$0")/../.."
data=$(mktemp -d); DATA=$data node chat/host.cjs & server=$!
trap 'kill $server; adb logcat -d -t 400 > android-log.txt || true; adb exec-out screencap -p > android-screen.png || true' EXIT
adb reverse tcp:4790 tcp:4790
adb install -r chat/android/app/build/outputs/apk/debug/app-debug.apk
screen(){ adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null || true; }
see(){ for _ in $(seq 40); do if screen | grep -qF "$1"; then echo "Found: $1"; return; fi; sleep 2; done; echo "Missing: $1"; screen; exit 1; }
tap(){ read -r x y < <(screen | grep -oE "<node[^>]*$1[^>]*>" | head -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' | awk '{print int(($1+$3)/2),int(($2+$4)/2)}'); adb shell input tap "$x" "$y"; }
adb shell am start -W -n app.openstream.chat/.MainActivity
see "Connect to a server"
tap 'class="android.widget.EditText"'; sleep 1; adb shell input text 127.0.0.1:4790; adb shell input keyevent 111; sleep 1
tap 'class="android.widget.Button"'
see "Set up your server"
# Android's own test tool can crash too, so only a crash of this app counts.
if adb logcat -d | grep -A2 "FATAL EXCEPTION" | grep "Process: app.openstream.chat"; then exit 1; fi
echo "Android app: installs, connects and shows the server page"
node chat/android/notify.mjs
if adb logcat -d | grep -A2 "FATAL EXCEPTION" | grep "Process: app.openstream.chat"; then exit 1; fi
