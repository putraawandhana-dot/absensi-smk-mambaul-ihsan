# AbsenKu — Aplikasi Absensi Siswa

Project ini dikembangkan dari template Ionic + Angular yang diberikan. Aplikasi berjalan sebagai website pada browser PC/laptop dan menyimpan data menggunakan Local Storage browser.

## Fitur

- Dashboard ringkasan siswa dan kehadiran hari ini.
- Tambah, edit, hapus, dan cari data siswa.
- Ringkasan kelas otomatis berdasarkan kelas pada data siswa.
- Pendaftaran hingga 3 sampel descriptor wajah per siswa dengan pemuatan model AI di latar belakang dan satu kali inferensi ringan per sampel.
- Absensi dengan deteksi dan pencocokan wajah melalui kamera browser.
- Input absensi manual, koreksi status, dan pencegahan absensi ganda per siswa per hari.
- Jadwal sekolah: masuk pukul 07:00 dan pulang pukul 13:00; absensi Hadir setelah 07:00 otomatis diberi status Terlambat.
- Jam digital pada dashboard mengikuti waktu lokal perangkat; status keterlambatan disimpan pada catatan absensi dan laporan.
- Riwayat dan laporan bulanan, ekspor Excel (.xlsx), PDF, CSV, JSON, serta cetak / simpan PDF melalui dialog browser.
- Backup dan restore semua data melalui file JSON.
- Pengaturan nama sekolah.

## Persyaratan

- Node.js versi yang kompatibel dengan Angular 22.
- Browser modern (disarankan Chrome atau Edge).
- Koneksi internet saat pustaka Face Recognition dan model AI pertama kali dimuat.
- Kamera web.

## Menjalankan project

1. Ekstrak ZIP ini.
2. Buka folder `absensi-siswa` di VS Code.
3. Buka terminal pada folder project.
4. Jalankan:

   ```bash
   npm install
   npm start
   ```

5. Buka alamat yang ditampilkan Angular CLI, biasanya `http://localhost:4200`.
6. Saat pertama kali menggunakan fitur kamera, izinkan akses kamera pada browser.

## Cara menggunakan

1. Buka **Data Siswa** lalu tekan **Tambah Siswa**.
2. Isi NIS, nama, dan kelas. Simpan.
3. Pada tabel siswa, tekan ikon wajah untuk membuka kamera pendaftaran. Gunakan tombol hapus sampel wajah jika perlu mendaftarkan ulang.
4. Ambil hingga 3 sampel. Untuk hasil lebih baik, ubah sedikit sudut wajah atau ekspresi secara wajar antar-sampel.
5. Buka **Absensi Wajah**, tekan **Buka Kamera & Pindai**, lalu tekan **Pindai Wajah**.
6. Sistem mencocokkan descriptor wajah dengan data lokal dan membuat catatan hadir jika siswa belum absen pada tanggal tersebut.
7. Absensi yang tercatat sampai 07:00 berstatus Hadir/tepat waktu; catatan setelah 07:00 otomatis menjadi Terlambat. Jam pulang sekolah ditampilkan sebagai jadwal pukul 13:00.
8. Gunakan **Pengaturan → Backup & Restore** untuk mengunduh salinan data secara berkala.

## Perbaikan kamera dan pengambilan sampel

Versi ini memperbaiki urutan inisialisasi kamera agar elemen video dirender sebelum stream dipasang, menunggu metadata dan frame video benar-benar tersedia, serta mencoba deteksi hingga tiga frame sebelum menyatakan wajah tidak terbaca. Opsi kamera menggunakan `facingMode: ideal` agar webcam PC yang tidak melaporkan kamera depan tetap bisa dipakai. Deteksi menggunakan `detectAllFaces(...).withFaceLandmarks().withFaceDescriptors()` sesuai API Face API. Panduan wajah di preview kamera sekarang berupa kotak biru.

Jika tombol **Ambil Sampel Wajah** tetap belum aktif atau model tidak selesai dimuat, pastikan internet tersambung karena pustaka dan model AI dimuat dari CDN. Jika tombol sudah aktif tetapi wajah belum terbaca, letakkan wajah cukup dekat di tengah kotak biru, hadap kamera, tambah pencahayaan, dan pastikan hanya satu wajah terlihat.

## Catatan penting

- Local Storage bersifat lokal per browser dan perangkat. Data tidak tersinkronisasi ke browser/perangkat lain.
- Membersihkan data situs/browser dapat menghapus semua data aplikasi. Simpan backup JSON secara berkala.
- Sampel wajah disimpan sebagai descriptor biometrik angka, bukan foto wajah mentah. Descriptor biometrik tetap merupakan data sensitif; batasi akses ke perangkat dan file backup.
- Pustaka `@vladmandic/face-api` dan tiga model AI dimuat dari jsDelivr CDN. Karena itu, fitur pengenalan wajah memerlukan internet saat pertama kali model dimuat. Jika ingin deployment offline, unduh pustaka dan file model lalu simpan secara lokal di folder assets.
- Kamera browser memerlukan secure context: gunakan `localhost` pada pengembangan atau HTTPS saat website dipasang di hosting. Mengakses dari alamat HTTP biasa di komputer lain dapat membuat kamera diblokir.
- Fitur ini menggunakan pengenalan kemiripan wajah dasar. Belum ada liveness/anti-spoofing, jadi jangan gunakan sebagai satu-satunya dasar keputusan penting tanpa pengawasan.
- Ambang pencocokan saat ini adalah jarak descriptor 0.52. Kondisi kamera, pencahayaan, posisi wajah, dan kualitas sampel bisa memengaruhi hasil; lakukan pengujian sebelum dipakai sungguhan.
- Satu siswa dapat memiliki satu catatan absensi per tanggal. Status dapat dikoreksi dari menu Riwayat Absensi.

## Struktur utama

```text
src/
  app/
    app.component.ts
    app.routes.ts
    home/
      home.page.ts
      home.page.html
      home.page.scss
  assets/
  environments/
  global.scss
  index.html
  main.ts
```

## Catatan data awal

Project dimulai dengan data kosong. Siswa pertama perlu ditambahkan secara manual melalui menu Data Siswa.
### Perbaikan TypeScript 6

Konfigurasi `baseUrl` sudah dihapus dari `tsconfig.json` karena project ini tidak menggunakan alias path dan opsi tersebut deprecated pada TypeScript 6. Tidak perlu menambahkan `ignoreDeprecations`.


## Optimalisasi kecepatan pendaftaran wajah

Aplikasi mulai mengunduh pustaka dan model AI setelah dashboard dimuat, sehingga pemuatan dapat berjalan sebelum kamera dibuka. Saat kamera diminta, pemuatan model berjalan bersamaan dengan permintaan izin kamera. Deteksi sampel menggunakan Tiny Face Detector dengan input 224 dan satu kali inferensi per klik, bukan mengulang analisis tiga kali. Bila wajah belum terdeteksi, posisikan wajah lebih dekat dan tekan tombol ambil sampel kembali. Tombol **Mulai Absensi** tersedia satu kali di bagian atas dashboard; pintasan Absensi Wajah yang sebelumnya ada di panel Aksi Cepat dihapus agar tidak ada tombol ganda.

## Perbaikan jika muncul TS2307 (modul xlsx / jspdf tidak ditemukan)

Ketiga library ekspor sudah tercantum pada bagian `dependencies` di `package.json`. Error `TS2307` biasanya berarti dependency belum dipasang pada folder project yang sedang dijalankan. Hentikan server (`Ctrl+C`), buka terminal pada folder yang berisi `package.json`, lalu jalankan:

```bash
npm install
npm ls xlsx jspdf jspdf-autotable
npm start
```

Pada Windows PowerShell yang memblokir skrip `npm.ps1`, gunakan `npm.cmd`:

```powershell
npm.cmd install
npm.cmd ls xlsx jspdf jspdf-autotable
npm.cmd start
```

Alternatifnya, jalankan file `PERBAIKI-DEPENDENCY.bat` di folder utama project. File tersebut menjalankan instalasi dan memeriksa ketiga library. Pastikan komputer terhubung ke internet selama instalasi. Jangan menjalankan `npm install` dari dalam folder `src`; jalankan dari folder utama yang berisi `package.json`.

## Ekspor laporan

Pada menu **Laporan**, pilih bulan lalu pilih format ekspor:

- **Excel (.xlsx)** — dapat dibuka di Microsoft Excel atau LibreOffice Calc, dan dapat diunggah/diimpor ke Google Sheets.
- **PDF (.pdf)** — laporan siap dibagikan atau dicetak.
- **CSV (.csv)** — data tabel sederhana yang dapat dibuka dengan aplikasi spreadsheet.
- **JSON (.json)** — data terstruktur untuk diproses aplikasi lain.
- **Cetak / Simpan PDF** — membuka dialog cetak browser; pilih printer atau "Save as PDF".

Semua format menggunakan catatan pada bulan yang sedang dipilih di halaman Laporan. Ekspor berjalan di browser dan tidak mengirim data ke server.

Fitur Excel/PDF memakai library `xlsx` (paket resmi SheetJS 0.20.3), `jspdf` 4.x, dan `jspdf-autotable` 5.x. Ketiganya tercantum di `package.json` dan akan dipasang melalui `npm install`. Paket SheetJS menggunakan tarball dari CDN resmi karena dokumentasi SheetJS menyebut paket `xlsx` pada registry npm publik tertinggal dari rilis resmi terbaru.

## Perbaikan hitung keterlambatan

Waktu baru sekarang disimpan dengan format `HH:mm` yang konsisten. Saat aplikasi dibuka, sistem juga otomatis memigrasikan catatan lama yang memakai format lokal Indonesia seperti `10.22` menjadi `10:22`, lalu menghitung ulang status `Hadir`/`Terlambat` berdasarkan batas masuk 07:00. Karena itu, catatan lama yang sebelumnya salah diberi status Hadir akan ikut diperbaiki tanpa perlu melakukan absensi ulang. Status Izin, Sakit, dan Alfa tidak diubah oleh proses migrasi.

## Build APK tanpa Android Studio di PC

Untuk membuat APK melalui GitHub Actions (build cloud), ikuti panduan `BUILD-APK-GITHUB-ACTIONS.md`. Metode ini cocok untuk PC dengan RAM terbatas karena Android SDK dan Gradle dijalankan di runner GitHub, bukan di PC lokal.
