# Cara Membuat APK melalui GitHub Actions (Cloud)

Metode ini menjalankan proses build di komputer cloud GitHub. PC Windows tidak perlu memasang Android Studio, Android SDK, atau Gradle.

## Yang dibutuhkan

- Akun GitHub.
- File proyek hasil ekstrak ZIP ini.
- Koneksi internet.
- GitHub Desktop (disarankan untuk mengunggah proyek tanpa perintah Git).

## A. Buat repository GitHub

1. Buka https://github.com dan masuk ke akun GitHub.
2. Klik tombol **New repository**.
3. Isi nama, misalnya `absensi-smk-mambaul-ihsan`.
4. Pilih **Private** agar kode proyek tidak dapat dilihat publik.
5. Klik **Create repository**.

## B. Unggah proyek memakai GitHub Desktop

1. Pasang GitHub Desktop dari https://desktop.github.com/ lalu masuk dengan akun GitHub.
2. Pilih **File > Clone Repository**.
3. Pilih repository `absensi-smk-mambaul-ihsan`, lalu klik **Clone**.
4. Buka folder hasil clone melalui File Explorer.
5. Salin **isi folder `absensi`** dari ZIP ini ke folder hasil clone. Pastikan `package.json` berada langsung di folder repository, bukan di dalam folder `absensi` bertingkat.
6. Pastikan folder tersembunyi `.github` ikut tersalin. Di dalamnya harus ada `.github/workflows/build-android.yml`.
7. Kembali ke GitHub Desktop. Isi ringkasan commit, misalnya `Tambahkan proyek absensi dan workflow APK`.
8. Klik **Commit to main**, kemudian klik **Push origin**.

## C. Jalankan build APK

1. Buka repository kamu di https://github.com.
2. Klik tab **Actions**.
3. Pilih workflow **Build APK Android** di sisi kiri.
4. Klik **Run workflow**, lalu klik tombol hijau **Run workflow**.
5. Tunggu sampai workflow selesai. Status hijau berarti build berhasil; status merah berarti ada error dan log perlu diperiksa.

## D. Unduh APK

1. Klik proses workflow yang sudah selesai dengan status hijau.
2. Buka halaman ringkasan proses tersebut.
3. Cari bagian **Artifacts** di bagian bawah.
4. Klik `absensi-smk-mambaul-ihsan-debug-apk` untuk mengunduh ZIP artifact.
5. Ekstrak ZIP itu. File di dalamnya bernama `app-debug.apk`.
6. Kirim APK ke HP Android, buka file tersebut, lalu izinkan pemasangan aplikasi dari sumber ini bila Android memintanya.

## Catatan

- Workflow ini menghasilkan **debug APK** untuk pengujian, belum APK release bertanda tangan untuk distribusi resmi.
- Hasil build disimpan sebagai artifact selama 14 hari.
- Jangan masukkan data siswa sungguhan, foto wajah, kredensial, file database, atau data pribadi ke repository.
- Kode aplikasi menggunakan localStorage. Data absensi tidak otomatis tersinkron antarperangkat.
- Build pertama dapat memakan waktu lebih lama karena dependency dan komponen Android perlu diunduh.
- Jika proses gagal, buka job yang merah di tab Actions dan salin bagian error paling bawah untuk diperiksa.
