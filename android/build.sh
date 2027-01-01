#!/bin/sh
# usage: KS=path/to/arzino.keystore KSPASS=... sh build.sh  (needs aapt, zipalign, apksigner, dalvik-exchange, android-sdk-platform-23)
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
OUT=$(mktemp -d)
mkdir -p "$OUT/classes"
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d "$OUT/classes" src/io/github/arzinoir/app/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"
aapt package -f -M AndroidManifest.xml -S res -A assets -I $JAR -F "$OUT/a.apk"
(cd "$OUT" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$OUT/a.apk" "$OUT/b.apk"
apksigner sign --ks "$KS" --ks-pass env:KSPASS --out "${APK:-arzino.apk}" "$OUT/b.apk"
rm -rf "$OUT"
