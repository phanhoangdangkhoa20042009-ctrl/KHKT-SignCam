#!/bin/bash
set -e
cd "$(dirname "$0")/../.."

echo "========================================================"
echo "  🤖 SIGNCAM v2.9 - AUTOMATIC ANDROID APK BUILD SCRIPT"
echo "========================================================"

echo "[1/3] Copying MediaPipe WASM..."
node scripts/build/copy-wasm.mjs

echo "[2/3] Building Web assets..."
npm run build

echo "[3/3] Syncing Capacitor Android project..."
npx cap sync android

if [ -f "android/gradlew" ]; then
    echo "Running Gradle assembleDebug..."
    cd android
    chmod +x gradlew
    ./gradlew assembleDebug || echo "Opening Android Studio..."
    cd ..
fi

echo "APK location: android/app/build/outputs/apk/debug/app-debug.apk"
