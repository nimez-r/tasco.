#!/usr/bin/env bash
set -euo pipefail

echo "Installing dependencies..."
npm install --legacy-peer-deps

echo "Building web assets..."
npm run build

echo "Adding Capacitor Android project..."
npm install --no-save --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android
if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android
node scripts/sync-mobile-icons.mjs

echo "Building release APK..."
cd android
chmod +x gradlew
./gradlew assembleRelease
cd ..

RELEASE_DIR="android/app/build/outputs/apk/release"
UNSIGNED_APK="$RELEASE_DIR/app-release-unsigned.apk"
if [ ! -f "$UNSIGNED_APK" ]; then
  UNSIGNED_APK="$RELEASE_DIR/app-release.apk"
fi

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
BUILD_TOOLS_DIR=""
if [ -n "$SDK_ROOT" ] && [ -d "$SDK_ROOT/build-tools" ]; then
  BUILD_TOOLS_DIR=$(ls -d "$SDK_ROOT"/build-tools/* 2>/dev/null | sort -V | tail -n 1)
fi

if [ -n "$BUILD_TOOLS_DIR" ] && [ -x "$BUILD_TOOLS_DIR/apksigner" ]; then
  KEYSTORE="tasco-release.keystore"
  if [ ! -f "$KEYSTORE" ]; then
    echo "Generating local release keystore ($KEYSTORE)..."
    keytool -genkeypair -noprompt -v \
      -keystore "$KEYSTORE" \
      -alias tasco-release \
      -keyalg RSA \
      -keysize 2048 \
      -validity 10000 \
      -storepass tasco1234 \
      -keypass tasco1234 \
      -dname "CN=tasco., OU=Mobile, O=tasco Sri Lanka, L=Colombo, S=Western, C=LK"
  fi
  "$BUILD_TOOLS_DIR/zipalign" -f -p 4 "$UNSIGNED_APK" "$RELEASE_DIR/app-release-aligned.apk"
  "$BUILD_TOOLS_DIR/apksigner" sign \
    --ks "$KEYSTORE" \
    --ks-key-alias tasco-release \
    --ks-pass pass:tasco1234 \
    --key-pass pass:tasco1234 \
    --out "$RELEASE_DIR/app-release.apk" \
    "$RELEASE_DIR/app-release-aligned.apk"
  rm -f "$RELEASE_DIR/app-release-aligned.apk"
  echo ""
  echo "Done! Your signed Release APK is at:"
  echo "  $RELEASE_DIR/app-release.apk"
else
  echo ""
  echo "Release APK built (unsigned) at:"
  echo "  $UNSIGNED_APK"
  echo "Tip: Set ANDROID_HOME to sign automatically with zipalign + apksigner, or open Android Studio (npx cap open android) -> Build -> Generate Signed Bundle / APK."
fi
