@echo off
setlocal
cd /d "%~dp0"
title Build APK - Absensi SMK Mambaul Ihsan

echo ================================================
echo   BUILD APK - ABSENSI SMK MAMBA'UL IHSAN
echo ================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] Node.js belum terpasang. Pasang Node.js 22 LTS atau lebih baru.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] npm tidak ditemukan. Instal ulang Node.js.
  pause
  exit /b 1
)
where java >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] Java tidak ditemukan. Instal Android Studio dan pilih JDK 21 di pengaturan Gradle.
  pause
  exit /b 1
)

echo [1/6] Memasang dependency...
call npm install
if errorlevel 1 goto fail

echo.
echo [2/6] Build web untuk Android...
call npm run build:android
if errorlevel 1 goto fail

echo.
if not exist "android\app\src\main\AndroidManifest.xml" (
  echo [3/6] Membuat project Android...
  call npx cap add android
  if errorlevel 1 goto fail
) else (
  echo [3/6] Project Android sudah tersedia.
)

echo.
echo [4/6] Menambahkan izin kamera...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\add-android-camera-permission.ps1"
if errorlevel 1 goto fail

echo.
echo [5/6] Sinkronisasi aplikasi ke Android...
call npx cap sync android
if errorlevel 1 goto fail

echo.
echo [6/6] Membuat APK debug...
pushd android
call gradlew.bat assembleDebug
if errorlevel 1 (
  popd
  goto fail
)
popd

echo.
echo ================================================
echo   BUILD BERHASIL!
echo ================================================
echo APK: android\app\build\outputs\apk\debug\app-debug.apk
echo.
explorer "%~dp0android\app\build\outputs\apk\debug"
pause
exit /b 0

:fail
echo.
echo [GAGAL] Build berhenti. Periksa pesan error di atas.
echo Pastikan Android Studio, Android SDK API 36, Build Tools, dan JDK 21 sudah terpasang.
echo Bila ini build pertama, pastikan internet aktif untuk mengunduh dependency.
pause
exit /b 1
