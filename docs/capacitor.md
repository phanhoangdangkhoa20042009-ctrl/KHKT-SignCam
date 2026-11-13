# 📱 Hướng Dẫn Đóng Gói Thành Ứng Dụng Android APK (Capacitor)

SignCam được thiết kế theo kiến trúc Web Tiêu chuẩn (Vanilla JS + Vite), cho phép đóng gói 100% mã nguồn thành ứng dụng Android Native (.apk) bằng Capacitor mà không cần viết lại ứng dụng.

## 1. Các bước thực hiện đóng gói

### Bước 1: Cài đặt Capacitor
Chạy lệnh trong thư mục dự án:
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "SignCam AI" "vn.signcam.app" --web-dir dist
```

### Bước 2: Build gói web sản phẩm
```bash
npm run build
```

### Bước 3: Thêm nền tảng Android
```bash
npx cap add android
```

### Bước 4: Cấp quyền Camera, Micro và Bluetooth trong `android/app/src/main/AndroidManifest.xml`
Thêm các dòng quyền sau vào bên trong thẻ `<manifest>`:
```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.BLUETOOTH" />
<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" />
<uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
```
Cho phép kết nối HTTP/Cleartext tới địa chỉ ESP32 `192.168.4.1` bằng cách thêm vào thẻ `<application>`:
```xml
android:usesCleartextTraffic="true"
```

### Bước 5: Mở Android Studio và Build APK
```bash
npx cap sync
npx cap open android
```
Trong Android Studio, chọn **Build > Build Bundle(s) / APK(s) > Build APK(s)** để xuất file `app-debug.apk` cài đặt trực tiếp lên điện thoại Android.
