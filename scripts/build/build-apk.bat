@echo off
chcp 65001 > nul
pushd "%~dp0..\.."
echo ========================================================
echo   🤖 SIGNCAM v2.9 - TRÌNH ĐÓNG GÓI TỰ ĐỘNG ANDROID APK
echo ========================================================
echo.

echo [1/4] Đang đồng bộ thư viện WASM nội bộ...
call node scripts/build/copy-wasm.mjs

echo.
echo [2/4] Đang build ứng dụng Web sạch (Vite Build)...
call npm run build

echo.
echo [3/4] Đang đồng bộ mã nguồn sang Native Android (Capacitor Sync)...
call npx cap sync android

echo.
echo [4/4] Đang kiểm tra môi trường biên dịch APK...
where gradlew.bat >nul 2>&1
if exist "android\gradlew.bat" (
    echo Đã tìm thấy Gradle Wrapper trong android/!
    cd android
    echo Đang thực hiện build APK: gradlew assembleDebug...
    call gradlew.bat assembleDebug
    if %ERRORLEVEL% EQU 0 (
        echo.
        echo ========================================================
        echo  🎉 CHÚC MỪNG! FILE APK ĐÃ ĐƯỢC TẠO THÀNH CÔNG:
        echo  Vị trí file APK:
        echo  android\app\build\outputs\apk\debug\app-debug.apk
        echo ========================================================
        explorer "app\build\outputs\apk\debug"
    ) else (
        echo.
        echo [LƯU Ý]: Máy tính chưa thiết lập biến môi trường JAVA_HOME / Android SDK.
        echo Đang tự động mở thư mục dự án Android Studio...
        cd ..
        call npx cap open android
    )
    cd ..
) else (
    echo Mở Android Studio để hoàn tất build một chạm...
    call npx cap open android
)

echo.
echo Hoàn tất quy trình!
popd
pause
