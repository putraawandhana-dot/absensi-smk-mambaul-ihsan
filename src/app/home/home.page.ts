import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

interface Student {
  id: string;
  nis: string;
  name: string;
  className: string;
  major: string;
  faceDescriptors: number[][];
  createdAt: string;
}

type AttendanceStatus = 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Alfa';
interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  nis: string;
  className: string;
  date: string;
  time: string;
  status: AttendanceStatus;
  method: 'Wajah' | 'Manual';
}
interface AppData {
  students: Student[];
  attendance: AttendanceRecord[];
  schoolName: string;
}

type FaceApi = any;
type ExportFormat = 'xlsx' | 'pdf' | 'csv' | 'json' | 'print';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule],
})
export class HomePage implements OnInit, OnDestroy {
  private readonly storageKey = 'absensi-siswa-local-v1';
  // Pustaka dan model wajah disajikan dari aplikasi sendiri (disalin dari paket npm
  // @vladmandic/face-api lewat konfigurasi assets di angular.json), sehingga
  // pengenalan wajah berjalan tanpa internet.
  private readonly faceApiScript = 'assets/face-api/face-api.js';
  private readonly faceModelUrl = 'assets/face-api/model';

  @ViewChild('cameraVideo') cameraVideo?: ElementRef<HTMLVideoElement>;

  students: Student[] = [];
  attendance: AttendanceRecord[] = [];
  schoolName = 'SMA Harapan Bangsa';
  activePage = 'dashboard';
  searchText = '';
  studentClassFilter = 'Semua kelas';
  readonly classOptions = ['XII', 'XI', 'X'];
  readonly majorOptions = ['ATPH', 'KULINER', 'RPL', 'DPB'];
  attendanceDate = this.todayKey();
  reportMonth = this.todayKey().slice(0, 7);
  exportFormat: ExportFormat = 'xlsx';
  showStudentModal = false;
  editingStudentId: string | null = null;
  studentForm = this.emptyStudentForm();
  showManualModal = false;
  manualForm = { studentId: '', status: 'Hadir' as AttendanceStatus };
  showCamera = false;
  cameraPurpose: 'enroll' | 'attendance' = 'attendance';
  cameraStudentId: string | null = null;
  cameraMessage = 'Menyiapkan kamera...';
  cameraBusy = false;
  faceApiReady = false;
  faceApiError = '';
  restoreMessage = '';
  private faceapi: FaceApi = null;
  private faceApiScriptPromise: Promise<void> | null = null;
  private modelLoadPromise: Promise<void> | null = null;
  private mediaStream: MediaStream | null = null;
  private lastRecognizedName = '';
  private readonly statusOptions: AttendanceStatus[] = ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alfa'];
  readonly schoolEntryTime = '07:00';
  readonly schoolDismissalTime = '13:00';
  clockNow = this.nowTime();
  private clockTimer: number | null = null;

  constructor(private readonly cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadData();
    // Saat dipasang sebagai PWA, minta browser agar tidak menghapus data aplikasi
    // ketika penyimpanan HP menipis. Jika ditolak, aplikasi tetap berjalan normal.
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => undefined);
    }
    this.clockTimer = window.setInterval(() => {
      this.clockNow = this.nowTime();
      this.cdr.detectChanges();
    }, 1000);

    // Unduh pustaka dan model AI di latar belakang agar tidak perlu menunggu
    // lama ketika pengguna pertama kali membuka pendaftaran/absensi wajah.
    window.setTimeout(() => {
      void this.loadFaceApi().catch((error: unknown) => {
        // Kegagalan preload tidak mengganggu fitur lain; pengguna mendapat pesan
        // yang jelas saat membuka kamera dan dapat mencoba kembali.
        console.warn('Preload Face Recognition belum berhasil:', error);
      });
    }, 350);
  }

  ngOnDestroy(): void {
    this.stopCamera();
    if (this.clockTimer !== null) window.clearInterval(this.clockTimer);
  }

  private emptyStudentForm() {
    return { nis: '', name: '', className: '', major: '' };
  }

  private loadData(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<AppData>;
      this.students = Array.isArray(data.students) ? data.students : [];
      const savedAttendance = Array.isArray(data.attendance) ? data.attendance : [];
      this.attendance = savedAttendance.map((record) => {
        const time = this.normalizeTime(record.time);
        // Migrasi catatan lama: versi sebelumnya menyimpan waktu lokal sebagai 10.22
        // (titik), sementara pemeriksa keterlambatan hanya memahami format 10:22.
        // Status dihitung ulang HANYA untuk catatan berformat lama tersebut. Catatan
        // yang sudah berformat HH:mm tidak disentuh, supaya koreksi status oleh guru
        // (mis. Terlambat -> Hadir) tidak dikembalikan setiap aplikasi dimuat.
        const isLegacyTime = time !== record.time;
        const status: AttendanceStatus = (isLegacyTime && (record.status === 'Hadir' || record.status === 'Terlambat'))
          ? (this.isLateTime(time) ? 'Terlambat' : 'Hadir')
          : record.status;
        return { ...record, time, status };
      });
      this.schoolName = data.schoolName || this.schoolName;
      const attendanceMigrated = this.attendance.some((record, index) =>
        record.time !== savedAttendance[index]?.time || record.status !== savedAttendance[index]?.status,
      );
      if (attendanceMigrated) this.saveData();
    } catch (error) {
      console.error('Gagal membaca data lokal:', error);
      this.restoreMessage = 'Data lokal tidak dapat dibaca. Coba pulihkan dari file backup.';
    }
  }

  private saveData(): void {
    const data: AppData = { students: this.students, attendance: this.attendance, schoolName: this.schoolName };
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    } catch (error) {
      console.error('Gagal menyimpan data:', error);
      alert('Penyimpanan browser penuh. Hapus sebagian data atau unduh backup terlebih dahulu.');
    }
  }

  private todayKey(): string {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  private nowTime(): string {
    // Bangun format HH:mm secara eksplisit agar tidak berubah menjadi HH.mm
    // pada locale Indonesia. Semua logika waktu menggunakan format ini.
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  private normalizeTime(time: string): string {
    const match = /^(\d{1,2})[.:](\d{2})$/.exec(String(time ?? '').trim());
    if (!match) return String(time ?? '');
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return String(time);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  get pageTitle(): string {
    const titles: Record<string, string> = {
      dashboard: 'Dashboard', students: 'Data Siswa', classes: 'Data Kelas', scan: 'Absensi Wajah',
      history: 'Riwayat Absensi', reports: 'Laporan', settings: 'Pengaturan',
    };
    return titles[this.activePage] || 'Dashboard';
  }

  get classes(): string[] {
    return [...new Set(this.students.map((s) => s.className.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
  }

  get filteredStudents(): Student[] {
    const q = this.searchText.toLowerCase().trim();
    return this.students.filter((s) => {
      const matchQuery = !q || [s.nis, s.name, s.className, s.major].some((v) => v.toLowerCase().includes(q));
      const matchClass = this.studentClassFilter === 'Semua kelas' || s.className === this.studentClassFilter;
      return matchQuery && matchClass;
    }).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  get todayAttendance(): AttendanceRecord[] {
    return this.attendance.filter((r) => r.date === this.todayKey()).sort((a, b) => b.time.localeCompare(a.time));
  }

  get filteredAttendance(): AttendanceRecord[] {
    return this.attendance.filter((r) => r.date === this.attendanceDate).sort((a, b) => b.time.localeCompare(a.time));
  }

  get reportAttendance(): AttendanceRecord[] {
    return this.attendance.filter((r) => r.date.startsWith(this.reportMonth));
  }

  // Statistik dashboard hanya menghitung siswa yang masih terdaftar. Catatan milik
  // siswa yang sudah dihapus tetap tampil di riwayat, tetapi tidak ikut dihitung
  // agar persentase kehadiran tidak melebihi 100% dan "Belum Absen" tidak salah.
  private get todayStudentAttendance(): AttendanceRecord[] {
    const activeIds = new Set(this.students.map((s) => s.id));
    return this.todayAttendance.filter((r) => activeIds.has(r.studentId));
  }
  get presentCount(): number { return this.todayStudentAttendance.filter((r) => r.status === 'Hadir' || r.status === 'Terlambat').length; }
  get lateCount(): number { return this.todayStudentAttendance.filter((r) => r.status === 'Terlambat').length; }
  get lateOrOtherCount(): number { return this.todayStudentAttendance.filter((r) => r.status === 'Izin' || r.status === 'Sakit' || r.status === 'Alfa').length; }
  get notRecordedCount(): number { return Math.max(0, this.students.length - this.todayStudentAttendance.length); }
  get attendanceRate(): number { return this.students.length ? Math.round((this.presentCount / this.students.length) * 100) : 0; }
  get enrolledFaceCount(): number { return this.students.filter((s) => s.faceDescriptors?.length).length; }
  get reportPresentCount(): number { return this.reportAttendance.filter((r) => r.status === 'Hadir' || r.status === 'Terlambat').length; }
  get reportLateCount(): number { return this.reportAttendance.filter((r) => r.status === 'Terlambat').length; }
  get reportExcusedCount(): number { return this.reportAttendance.filter((r) => r.status === 'Izin').length; }
  get reportSickCount(): number { return this.reportAttendance.filter((r) => r.status === 'Sakit').length; }
  get reportAbsentCount(): number { return this.reportAttendance.filter((r) => r.status === 'Alfa').length; }
  countStudentsInClass(className: string): number { return this.students.filter((s) => s.className === className).length; }
  get statusOptionsList(): AttendanceStatus[] { return this.statusOptions; }

  navigate(page: string): void {
    this.activePage = page;
    this.searchText = '';
  }

  openAddStudent(): void {
    this.editingStudentId = null;
    this.studentForm = this.emptyStudentForm();
    this.showStudentModal = true;
  }

  editStudent(student: Student): void {
    this.editingStudentId = student.id;
    this.studentForm = { nis: student.nis, name: student.name, className: student.className, major: student.major };
    this.showStudentModal = true;
  }

  saveStudent(): void {
    const nis = this.studentForm.nis.trim();
    const name = this.studentForm.name.trim();
    const className = this.studentForm.className.trim();
    const major = this.studentForm.major.trim();
    if (!nis || !name || !className || !major) {
      alert('NIS, nama siswa, kelas, dan jurusan wajib diisi.');
      return;
    }
    const duplicate = this.students.some((s) => s.nis.toLowerCase() === nis.toLowerCase() && s.id !== this.editingStudentId);
    if (duplicate) {
      alert('NIS tersebut sudah terdaftar. Gunakan NIS yang berbeda.');
      return;
    }
    if (this.editingStudentId) {
      this.students = this.students.map((s) => s.id === this.editingStudentId ? { ...s, nis, name, className, major } : s);
    } else {
      this.students = [...this.students, {
        id: this.makeId(), nis, name, className, major, faceDescriptors: [], createdAt: new Date().toISOString(),
      }];
    }
    this.saveData();
    this.showStudentModal = false;
  }

  deleteStudent(student: Student): void {
    const ok = confirm(`Hapus data siswa ${student.name}? Riwayat absensi lama akan tetap disimpan.`);
    if (!ok) return;
    this.students = this.students.filter((s) => s.id !== student.id);
    this.saveData();
  }

  openManualAttendance(): void {
    this.manualForm = { studentId: this.students[0]?.id || '', status: 'Hadir' };
    this.showManualModal = true;
  }

  saveManualAttendance(): void {
    const student = this.students.find((s) => s.id === this.manualForm.studentId);
    if (!student) { alert('Pilih siswa terlebih dahulu.'); return; }
    const already = this.attendance.some((r) => r.studentId === student.id && r.date === this.todayKey());
    if (already) { alert('Siswa ini sudah memiliki catatan absensi hari ini.'); return; }
    this.addAttendance(student, this.manualForm.status, 'Manual');
    this.showManualModal = false;
  }

  // Tandai semua siswa yang belum punya catatan hari ini sebagai Alfa.
  // Dibuat sebagai aksi manual (bukan otomatis) supaya hari libur dan akhir pekan
  // tidak ikut menghasilkan catatan Alfa. Siswa yang sudah tercatat tidak disentuh.
  markUnrecordedAbsent(): void {
    const today = this.todayKey();
    const recordedIds = new Set(this.attendance.filter((r) => r.date === today).map((r) => r.studentId));
    const pending = this.students.filter((s) => !recordedIds.has(s.id));
    if (!pending.length) {
      alert('Semua siswa sudah memiliki catatan absensi hari ini.');
      return;
    }
    const ok = confirm(`Tandai ${pending.length} siswa yang belum absen hari ini sebagai Alfa? Status dapat diubah kembali di Riwayat Absensi.`);
    if (!ok) return;
    const time = this.nowTime();
    const records: AttendanceRecord[] = pending.map((student) => ({
      id: this.makeId(), studentId: student.id, studentName: student.name, nis: student.nis,
      className: student.className, date: today, time, status: 'Alfa' as AttendanceStatus, method: 'Manual' as const,
    }));
    this.attendance = [...records, ...this.attendance];
    this.saveData();
  }

  private addAttendance(student: Student, status: AttendanceStatus, method: 'Wajah' | 'Manual'): AttendanceStatus {
    const time = this.nowTime();
    // Pemindaian wajah setelah 07:00 otomatis menjadi Terlambat. Input manual oleh
    // guru dihormati apa adanya: status yang dipilih guru tidak diubah otomatis.
    const finalStatus: AttendanceStatus = method === 'Wajah' && status === 'Hadir' && this.isLateTime(time) ? 'Terlambat' : status;
    const record: AttendanceRecord = {
      id: this.makeId(), studentId: student.id, studentName: student.name, nis: student.nis,
      className: student.className, date: this.todayKey(), time, status: finalStatus, method,
    };
    this.attendance = [record, ...this.attendance];
    this.saveData();
    return finalStatus;
  }

  private isLateTime(time: string): boolean {
    // Terima format baru HH:mm maupun format lama HH.mm dari browser Indonesia.
    const normalized = this.normalizeTime(time);
    const match = /^(\d{2}):(\d{2})$/.exec(normalized);
    if (!match) return false;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours * 60 + minutes > 7 * 60;
  }

  changeAttendanceStatus(record: AttendanceRecord, status: AttendanceStatus): void {
    // Koreksi oleh guru dihormati apa adanya, termasuk Terlambat -> Hadir.
    this.attendance = this.attendance.map((r) => r.id === record.id ? { ...r, status } : r);
    this.saveData();
  }

  deleteAttendance(record: AttendanceRecord): void {
    if (!confirm(`Hapus catatan absensi ${record.studentName} tanggal ${this.formatDate(record.date)}?`)) return;
    this.attendance = this.attendance.filter((r) => r.id !== record.id);
    this.saveData();
  }

  async openFaceAttendance(): Promise<void> {
    this.cameraPurpose = 'attendance';
    this.cameraStudentId = null;
    this.lastRecognizedName = '';
    await this.openCamera();
  }

  async enrollFace(student: Student): Promise<void> {
    const consent = confirm(`Pastikan sekolah telah memperoleh persetujuan yang diperlukan dari siswa dan orang tua/wali untuk pemrosesan data biometrik wajah ${student.name}. Lanjutkan pendaftaran wajah?`);
    if (!consent) return;
    this.cameraPurpose = 'enroll';
    this.cameraStudentId = student.id;
    this.lastRecognizedName = '';
    await this.openCamera();
  }

  private async openCamera(): Promise<void> {
    this.faceApiError = '';
    this.cameraBusy = false;
    this.cameraMessage = 'Menyiapkan area kamera...';
    this.showCamera = true;

    // Render modal terlebih dahulu agar elemen <video> sudah tersedia.
    this.cdr.detectChanges();

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser tidak menyediakan akses kamera. Gunakan Chrome/Edge terbaru melalui localhost atau HTTPS.');
      }
      if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
        throw new Error('Kamera membutuhkan koneksi aman. Buka aplikasi melalui localhost atau HTTPS.');
      }

      this.cameraMessage = 'Menghubungkan kamera dan menyiapkan AI...';
      this.cdr.detectChanges();

      // Muat model bersamaan dengan permintaan kamera, bukan sesudah kamera siap.
      // Hasil error ditangani di promise agar tidak menjadi unhandled rejection
      // jika pengguna menolak izin kamera.
      const modelLoadPromise = this.loadFaceApi().then(
        () => ({ loaded: true as const }),
        (error: unknown) => ({ loaded: false as const, error }),
      );

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          // Resolusi sedang cukup untuk pengenalan wajah dan lebih ringan untuk webcam.
          facingMode: { ideal: 'user' },
          width: { ideal: 960 },
          height: { ideal: 540 },
        },
      });

      // Jika modal ditutup ketika dialog izin masih terbuka, hentikan stream baru.
      if (!this.showCamera) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      this.mediaStream = stream;
      const video = this.cameraVideo?.nativeElement;
      if (!video) throw new Error('Area video belum siap. Tutup lalu buka kamera kembali.');

      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;
      video.srcObject = stream;
      await this.waitForVideoReady(video);
      await video.play();
      await this.waitForVideoFrame(video);

      this.cameraMessage = 'Kamera aktif. Menyelesaikan persiapan AI...';
      this.cdr.detectChanges();
      const modelLoadResult = await modelLoadPromise;
      if (!modelLoadResult.loaded) throw modelLoadResult.error;
      if (!this.showCamera) return;

      this.cameraMessage = this.cameraPurpose === 'enroll'
        ? 'Kamera siap. Posisikan satu wajah di dalam kotak biru, tunggu gambar stabil, lalu tekan Ambil Sampel Wajah.'
        : 'Kamera siap. Posisikan satu wajah di dalam kotak biru, lalu tekan Pindai Wajah.';
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Kamera atau model wajah gagal dimuat.';
      this.faceApiError = message;
      this.cameraMessage = message;
      this.mediaStream?.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    } finally {
      this.cdr.detectChanges();
    }
  }

  private waitForVideoReady(video: HTMLVideoElement): Promise<void> {
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) return Promise.resolve();

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadedmetadata', checkReady);
        video.removeEventListener('loadeddata', checkReady);
        video.removeEventListener('canplay', checkReady);
        video.removeEventListener('error', onError);
      };
      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const checkReady = () => {
        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) finish();
      };
      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Video kamera tidak dapat dimulai. Periksa apakah kamera sedang digunakan aplikasi lain.'));
      };
      const timeoutId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Kamera menyala, tetapi gambar video belum siap. Tutup aplikasi lain yang memakai kamera lalu coba lagi.'));
      }, 10000);

      video.addEventListener('loadedmetadata', checkReady);
      video.addEventListener('loadeddata', checkReady);
      video.addEventListener('canplay', checkReady);
      video.addEventListener('error', onError);
      checkReady();
    });
  }

  private async waitForVideoFrame(video: HTMLVideoElement): Promise<void> {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      await this.waitForVideoReady(video);
    }
    // Beri browser kesempatan menggambar frame kamera terbaru sebelum inferensi AI.
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
    });
  }

  private async loadFaceApi(): Promise<void> {
    if (!(window as any).faceapi) {
      if (!this.faceApiScriptPromise) {
        this.faceApiScriptPromise = new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>('script[data-face-api="true"]');
          if (existing) {
            if ((window as any).faceapi) { resolve(); return; }
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('Gagal memuat pustaka Face Recognition lokal. Pastikan paket @vladmandic/face-api sudah dipasang (npm install), lalu jalankan ulang aplikasi.')), { once: true });
            return;
          }

          const script = document.createElement('script');
          script.src = this.faceApiScript;
          script.async = true;
          script.dataset['faceApi'] = 'true';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Gagal memuat pustaka Face Recognition lokal. Pastikan paket @vladmandic/face-api sudah dipasang (npm install), lalu jalankan ulang aplikasi.'));
          document.head.appendChild(script);
        }).catch((error: unknown) => {
          this.faceApiScriptPromise = null;
          document.querySelector<HTMLScriptElement>('script[data-face-api="true"]')?.remove();
          throw error;
        });
      }
      await this.faceApiScriptPromise;
    }

    this.faceapi = (window as any).faceapi;
    if (!this.faceapi) throw new Error('Pustaka Face Recognition tidak tersedia setelah diunduh. Muat ulang halaman dan coba lagi.');

    if (!this.modelLoadPromise) {
      this.modelLoadPromise = Promise.all([
        this.faceapi.nets.tinyFaceDetector.loadFromUri(this.faceModelUrl),
        this.faceapi.nets.faceLandmark68Net.loadFromUri(this.faceModelUrl),
        this.faceapi.nets.faceRecognitionNet.loadFromUri(this.faceModelUrl),
      ]).then(() => undefined).catch((error: unknown) => {
        this.modelLoadPromise = null;
        throw new Error(`Model AI wajah gagal dimuat: ${error instanceof Error ? error.message : 'periksa folder assets/face-api/model dan coba lagi'}`);
      });
    }

    await this.modelLoadPromise;
    this.faceApiReady = true;
  }

  async processFace(): Promise<void> {
    if (this.cameraBusy) return;
    const video = this.cameraVideo?.nativeElement;
    if (!video || !this.faceapi || !this.faceApiReady) {
      this.cameraMessage = 'Mesin wajah belum siap. Tunggu sampai pemuatan model selesai.';
      return;
    }
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      this.cameraMessage = 'Kamera aktif tetapi gambar belum siap. Tunggu sebentar, lalu coba lagi.';
      return;
    }

    this.cameraBusy = true;
    this.faceApiError = '';
    this.cameraMessage = 'Menganalisis gambar kamera...';
    this.cdr.detectChanges();

    try {
      await this.waitForVideoFrame(video);
      // Input 224 jauh lebih ringan daripada 416. Satu kali inferensi per klik
      // menghindari tiga putaran deteksi yang membuat pendaftaran terasa lambat.
      const options = new this.faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.25 });
      const results = await this.faceapi.detectAllFaces(video, options)
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (!results.length) {
        this.cameraMessage = 'Wajah belum terdeteksi. Hadapkan wajah ke kamera, dekatkan sedikit, dan pastikan pencahayaan cukup. Tekan Ambil Sampel lagi.';
        return;
      }
      if (results.length > 1) {
        this.cameraMessage = 'Terdeteksi lebih dari satu wajah. Pastikan hanya satu siswa berada di depan kamera.';
        return;
      }

      const descriptor = Array.from(results[0].descriptor as Float32Array) as number[];
      if (descriptor.length !== 128 || descriptor.some((value) => !Number.isFinite(value))) {
        throw new Error('Sampel wajah tidak valid. Atur posisi wajah dan ambil sampel kembali.');
      }

      if (this.cameraPurpose === 'enroll') {
        const student = this.students.find((s) => s.id === this.cameraStudentId);
        if (!student) {
          this.cameraMessage = 'Data siswa tidak ditemukan. Tutup kamera dan coba lagi.';
          return;
        }
        const current = student.faceDescriptors || [];
        if (current.length >= 3) {
          this.cameraMessage = 'Sudah ada 3 sampel wajah. Hapus sampel lama melalui tombol reset wajah sebelum mendaftar ulang.';
          return;
        }

        const updatedStudent = { ...student, faceDescriptors: [...current, descriptor] };
        this.students = this.students.map((s) => s.id === student.id ? updatedStudent : s);
        this.saveData();
        this.cameraMessage = `Sampel wajah ${updatedStudent.faceDescriptors.length}/3 berhasil disimpan untuk ${updatedStudent.name}. Ubah sedikit sudut wajah untuk sampel berikutnya.`;
        if (updatedStudent.faceDescriptors.length >= 3) {
          this.cameraMessage += ' Pendaftaran selesai; kamera dapat ditutup.';
        }
      } else {
        const match = this.findBestMatch(descriptor);
        if (!match) {
          this.cameraMessage = 'Wajah terdeteksi, tetapi belum cocok dengan siswa terdaftar. Daftarkan 2–3 sampel wajah siswa terlebih dahulu.';
          return;
        }
        this.lastRecognizedName = match.student.name;
        const already = this.attendance.some((r) => r.studentId === match.student.id && r.date === this.todayKey());
        if (already) {
          this.cameraMessage = `${match.student.name} sudah tercatat absensi hari ini.`;
          return;
        }
        const recordedStatus = this.addAttendance(match.student, 'Hadir', 'Wajah');
        const statusMessage = recordedStatus === 'Terlambat' ? 'TERLAMBAT' : 'TEPAT WAKTU';
        this.cameraMessage = `Berhasil! ${match.student.name} (${match.student.className}) tercatat ${statusMessage} pukul ${this.nowTime()}.`;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat memproses wajah.';
      this.cameraMessage = message;
      console.error('Face recognition error:', error);
    } finally {
      this.cameraBusy = false;
      this.cdr.detectChanges();
    }
  }

  private findBestMatch(descriptor: number[]): { student: Student; distance: number } | null {
    let best: { student: Student; distance: number } | null = null;
    for (const student of this.students) {
      for (const saved of student.faceDescriptors || []) {
        if (saved.length !== descriptor.length) continue;
        let sum = 0;
        for (let i = 0; i < descriptor.length; i++) sum += (descriptor[i] - saved[i]) ** 2;
        const distance = Math.sqrt(sum);
        if (!best || distance < best.distance) best = { student, distance };
      }
    }
    return best && best.distance <= 0.52 ? best : null;
  }

  clearFace(student: Student): void {
    if (!confirm(`Hapus semua sampel wajah ${student.name}?`)) return;
    this.students = this.students.map((s) => s.id === student.id ? { ...s, faceDescriptors: [] } : s);
    this.saveData();
  }

  closeCamera(): void {
    this.showCamera = false;
    this.cameraBusy = false;
    this.stopCamera();
    this.cameraStudentId = null;
    this.cdr.detectChanges();
  }

  private stopCamera(): void {
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    this.mediaStream = null;
    const video = this.cameraVideo?.nativeElement;
    if (video) video.srcObject = null;
  }

  saveSchoolName(): void {
    this.schoolName = this.schoolName.trim() || 'Aplikasi Absensi Siswa';
    this.saveData();
    alert('Pengaturan berhasil disimpan.');
  }

  downloadBackup(): void {
    const payload: AppData = { students: this.students, attendance: this.attendance, schoolName: this.schoolName };
    this.downloadFile(`backup-absensi-${this.todayKey()}.json`, JSON.stringify(payload, null, 2), 'application/json');
  }

  restoreBackup(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result)) as Partial<AppData>;
        if (!Array.isArray(data.students) || !Array.isArray(data.attendance)) throw new Error('Struktur file backup tidak sesuai.');
        if (!confirm(`Pulihkan ${data.students.length} siswa dan ${data.attendance.length} catatan absensi? Data saat ini akan diganti.`)) return;
        this.students = data.students;
        this.attendance = data.attendance;
        this.schoolName = data.schoolName || this.schoolName;
        this.saveData();
        this.restoreMessage = 'Backup berhasil dipulihkan.';
      } catch (error) {
        this.restoreMessage = error instanceof Error ? error.message : 'File backup tidak valid.';
      } finally { input.value = ''; }
    };
    reader.readAsText(file);
  }

  get exportButtonLabel(): string {
    const labels: Record<ExportFormat, string> = {
      xlsx: 'Export Excel', pdf: 'Export PDF', csv: 'Export CSV', json: 'Export JSON', print: 'Buka Cetak',
    };
    return labels[this.exportFormat];
  }

  exportReport(): void {
    switch (this.exportFormat) {
      case 'xlsx': this.exportExcel(); break;
      case 'pdf': this.exportPdf(); break;
      case 'csv': this.exportCsv(); break;
      case 'json': this.exportJson(); break;
      case 'print': this.printReport(); break;
    }
  }

  private reportHeaders(): string[] {
    return ['Tanggal', 'Waktu', 'NIS', 'Nama Siswa', 'Kelas', 'Status', 'Metode'];
  }

  private reportRows(): string[][] {
    return this.reportAttendance.map((r) => [r.date, r.time, r.nis, r.studentName, r.className, r.status, r.method]);
  }

  private exportExcel(): void {
    const rows: (string | number)[][] = [
      [this.schoolName],
      ['Laporan Absensi Siswa'],
      ['Periode', this.monthLabel(this.reportMonth)],
      ['Total Catatan', this.reportAttendance.length],
      ['Hadir', this.reportPresentCount, 'Terlambat', this.reportLateCount],
      ['Izin', this.reportExcusedCount, 'Sakit', this.reportSickCount, 'Alfa', this.reportAbsentCount],
      [],
      this.reportHeaders(),
      ...this.reportRows(),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 28 }, { wch: 12 }, { wch: 15 }, { wch: 12 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Laporan Absensi');
    workbook.Props = {
      Title: `Laporan Absensi ${this.reportMonth}`,
      Subject: 'Rekap kehadiran siswa',
      Author: this.schoolName,
      CreatedDate: new Date(),
    };
    XLSX.writeFile(workbook, `laporan-absensi-${this.reportMonth}.xlsx`);
  }

  private exportPdf(): void {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.text('Laporan Absensi Siswa', 14, 15);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(this.schoolName, 14, 22);
    pdf.text(`Periode: ${this.monthLabel(this.reportMonth)}`, 14, 28);
    pdf.setFontSize(9);
    const summaryText = `Total: ${this.reportAttendance.length}  |  Hadir: ${this.reportPresentCount}  |  Terlambat: ${this.reportLateCount}  |  Izin: ${this.reportExcusedCount}  |  Sakit: ${this.reportSickCount}  |  Alfa: ${this.reportAbsentCount}`;
    const summaryLines = pdf.splitTextToSize(summaryText, pdf.internal.pageSize.getWidth() - 28);
    pdf.text(summaryLines, 14, 34);
    autoTable(pdf, {
      startY: 34 + (summaryLines.length * 4) + 3,
      head: [this.reportHeaders()],
      body: this.reportRows(),
      theme: 'grid',
      margin: { left: 14, right: 14 },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
      headStyles: { fillColor: [53, 103, 232], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [246, 248, 251] },
    });
    const pageCount = pdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page++) {
      pdf.setPage(page);
      pdf.setFontSize(8);
      pdf.setTextColor(130);
      pdf.text(`Halaman ${page} dari ${pageCount}`, pdf.internal.pageSize.getWidth() - 14, pdf.internal.pageSize.getHeight() - 7, { align: 'right' });
    }
    pdf.save(`laporan-absensi-${this.reportMonth}.pdf`);
  }

  private exportCsv(): void {
    const rows = [this.reportHeaders(), ...this.reportRows()];
    // Cegah nilai nama/NIS yang diawali karakter formula dieksekusi spreadsheet saat CSV dibuka.
    const csv = '\uFEFF' + rows.map((row) => row.map((v) => {
      const safeValue = String(v).replace(/^\s*[=+@-]/, (match) => `'${match}`);
      return `"${safeValue.replace(/"/g, '""')}"`;
    }).join(';')).join('\r\n');
    this.downloadFile(`laporan-absensi-${this.reportMonth}.csv`, csv, 'text/csv;charset=utf-8');
  }

  private exportJson(): void {
    const payload = {
      sekolah: this.schoolName,
      judul: 'Laporan Absensi Siswa',
      periode: this.reportMonth,
      dibuatPada: new Date().toISOString(),
      ringkasan: {
        totalCatatan: this.reportAttendance.length,
        hadir: this.reportPresentCount,
        terlambat: this.reportLateCount,
        izin: this.reportExcusedCount,
        sakit: this.reportSickCount,
        alfa: this.reportAbsentCount,
      },
      data: this.reportAttendance,
    };
    this.downloadFile(`laporan-absensi-${this.reportMonth}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  }

  private printReport(): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      return;
    }
    const escapeHtml = (value: unknown): string => {
      const replacements: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      return String(value ?? '').replace(/[&<>"']/g, (char) => replacements[char] ?? char);
    };
    const body = this.reportAttendance.map((r) => `
      <tr><td>${escapeHtml(this.formatDate(r.date))}</td><td>${escapeHtml(r.time)}</td><td>${escapeHtml(r.nis)}</td>
      <td>${escapeHtml(r.studentName)}</td><td>${escapeHtml(r.className)}</td><td>${escapeHtml(r.status)}</td><td>${escapeHtml(r.method)}</td></tr>
    `).join('');
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Absensi ${escapeHtml(this.reportMonth)}</title>
      <style>body{font-family:Arial,sans-serif;color:#202b3c;padding:24px}h1{font-size:22px;margin:0 0 6px}p{margin:4px 0 18px;color:#526078;font-size:12px}.summary{margin-bottom:16px;font-size:12px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #d9e0eb;padding:8px;text-align:left}th{background:#edf3ff}@media print{body{padding:0}}</style></head>
      <body><h1>Laporan Absensi Siswa</h1><p>${escapeHtml(this.schoolName)} · Periode ${escapeHtml(this.monthLabel(this.reportMonth))}</p>
      <div class="summary">Total: ${this.reportAttendance.length} | Hadir: ${this.reportPresentCount} | Terlambat: ${this.reportLateCount} | Izin: ${this.reportExcusedCount} | Sakit: ${this.reportSickCount} | Alfa: ${this.reportAbsentCount}</div>
      <table><thead><tr>${this.reportHeaders().map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody>${body || '<tr><td colspan="7">Belum ada data pada periode ini.</td></tr>'}</tbody></table></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 250);
  }

  private downloadFile(name: string, content: string, type: string): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = name; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  formatDate(date: string): string {
    if (!date) return '-';
    return new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  monthLabel(month: string): string {
    if (!month) return '';
    return new Date(`${month}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }

  statusClass(status: AttendanceStatus): string { return status.toLowerCase(); }
  byId(_index: number, item: { id: string }): string { return item.id; }
  private makeId(): string { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`; }
}
