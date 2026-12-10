@echo off
cd /d "%~dp0"
title Perbaiki Dependency Export AbsenKu

echo ==============================================
echo   MEMASANG LIBRARY EKSPOR ABSENKU
echo ==============================================
echo.

if not exist package.json (
  echo [ERROR] package.json tidak ditemukan.
  echo Pastikan file BAT berada di folder utama project.
  pause
  exit /b 1
)

echo Menginstal semua dependency yang tercantum di package.json...
call npm install
if errorlevel 1 (
  echo.
  echo [ERROR] npm install gagal. Periksa koneksi internet dan pesan error di atas.
  pause
  exit /b 1
)

echo.
echo Memeriksa tiga library ekspor...
call npm ls xlsx jspdf jspdf-autotable
if errorlevel 1 (
  echo.
  echo [ERROR] Ada library yang belum terpasang dengan benar.
  pause
  exit /b 1
)

echo.
echo [BERHASIL] Library ekspor sudah terpasang.
echo Jalankan aplikasi dengan: npm start
pause
