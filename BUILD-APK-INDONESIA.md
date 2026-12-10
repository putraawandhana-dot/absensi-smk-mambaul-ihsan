# Build APK Absensi SMK Mamba'ul Ihsan

Proyek ini sudah disiapkan menggunakan Capacitor 8 untuk dibungkus menjadi aplikasi Android.

## Persiapan sekali saja di Windows 10/11

1. Pasang **Node.js 22 atau lebih baru**.
2. Pasang **Android Studio 2025.2.1 atau lebih baru**.
3. Di Android Studio, buka **Tools > SDK Manager** lalu pasang Android SDK Platform **API 36**, Android SDK Build-Tools, Android SDK Command-line Tools, dan Android SDK Platform-Tools.
4. Di **Settings > Build, Execution, Deployment > Build Tools > Gradle**, pilih **JDK 21**. Android Studio biasanya sudah menyertakan JDK tersebut.
5. Pastikan internet aktif saat build pertama karena npm dan Gradle perlu mengunduh dependency.

## Membuat APK

1. Ekstrak seluruh folder proyek.
2. Buka folder `absensi` hasil ekstrak.
3. Klik dua kali `build-apk.bat`.
4. Tunggu sampai muncul pesan **BUILD BERHASIL**.

File APK debug akan berada di:

`android/app/build/outputs/apk/debug/app-debug.apk`

Salin file tersebut ke HP Android untuk memasangnya. Saat pertama kali memakai pemindaian wajah, izinkan aplikasi mengakses kamera.

## Build manual (opsional)

Jalankan dari terminal di folder proyek:

```powershell
npm install
npm run build:android
npx cap add android
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

Jika folder `android` sudah ada, lewati perintah `npx cap add android`. Jalankan skrip `scripts/add-android-camera-permission.ps1` setelah Android dibuat agar izin kamera tercantum di manifest.

## Catatan aplikasi

- ID aplikasi Android: `id.sch.mambaulihsan.absensi`.
- Nama aplikasi: `Absensi SMK Mamba'ul Ihsan`.
- Konfigurasi build Android mematikan Angular service worker agar tidak mengganggu integrasi WebView Capacitor.
- Data absensi masih menggunakan **localStorage** sesuai proyek asal. Data tersimpan lokal pada perangkat yang menjalankan aplikasi dan tidak otomatis tersinkron ke HP/perangkat lain. Menghapus data aplikasi atau meng-uninstall aplikasi dapat menghapus data lokal.
- APK yang dibuat oleh skrip ini adalah **debug APK** untuk instalasi/pengujian. APK rilis untuk distribusi luas perlu ditandatangani dengan keystore.
