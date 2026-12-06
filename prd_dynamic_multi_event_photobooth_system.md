# Product Requirements Document (PRD)
## Dynamic Multi-Event & Advance Customizable Photobooth System

| Informasi Dokumen | Detail |
| :--- | :--- |
| **Nama Produk** | Dynamic Multi-Event Photobooth System |
| **Versi Dokumen** | 1.0 (Ready for Development) |
| **Status** | Draft / Review |
| **Tanggal Dibuat** | 5 Desember 2026 |
| **Target Rilis** | Q1 2027 |

---

## 1. Ringkasan Eksekutif (Executive Summary)

### 1.1 Latar Belakang
Penyelenggara acara (*event organizer*), penyedia jasa *photobooth*, dan agensi aktivasi merek (*brand activation*) sering menghadapi kendala efisiensi ketika harus menyediakan pengalaman *photobooth* digital yang sesuai dengan identitas visual setiap acara. Membuat aplikasi atau *microsite* terpisah untuk setiap acara memakan waktu pengembangan yang lama serta biaya operasional yang tinggi.

### 1.2 Tujuan Produk
Membangun satu platform *photobooth* berbasis web dengan arsitektur **multi-event** dan mesin kustomisasi tingkat lanjut (*advance customization engine*). Melalui satu *dashboard* terpusat, pengguna dapat membuat, mengatur tema visual, menyesuaikan alur interaktif, dan menerbitkan berbagai halaman *photobooth* unik dalam hitungan menit tanpa perlu menulis kode (*no-code*).

### 1.3 Ruang Lingkup Produk
* **In-Scope:** Manajemen multi-acara, pembuatan URL unik (*slug* & *custom domain*), *visual theme & layout builder*, mesin kamera berbasis web (WebRTC), editor koordinat *frame* visual, filter & efek *real-time*, pembuatan GIF/Boomerang, serta distribusi hasil via QR Code/Email/WhatsApp.
* **Out-of-Scope (Versi 1.0):** Integrasi pembayaran *payment gateway* mandiri untuk langganan SaaS, aplikasi *native* iOS/Android terpisah, dan pengolahan *green screen* berbasis AI kompleks (dijadwalkan untuk fase berikutnya).

---

## 2. Target Pengguna (User Personas)

1. **Super Admin (Platform Owner)**
   * **Peran:** Mengelola infrastruktur sistem, akun klien/vendor, kuota acara, pustaka *template* global, dan analitik penggunaan platform secara keseluruhan.
2. **Event Creator / Vendor Admin**
   * **Peran:** Membuat halaman *photobooth* untuk klien mereka, mendesain tema UI/UX acara, mengunggah aset bingkai (*frame*) dan stiker, serta mengelola galeri hasil foto acara.
3. **End-User / Tamu Acara**
   * **Peran:** Mengakses halaman *photobooth* baik melalui perangkat pribadi (ponsel/tablet) maupun perangkat *kiosk* di lokasi acara (iPad/PC), melakukan sesi foto, menambahkan efek, dan mengunduh/membagikan hasilnya.

---

## 3. Kebutuhan Fungsional (Functional Requirements)

### 3.1 Manajemen Multi-Event & Routing
| ID | Fitur | Deskripsi & Kriteria Penerimaan (Acceptance Criteria) | Prioritas |
| :--- | :--- | :--- | :--- |
| **FR-01** | **Multi-Event Instance** | Satu akun Event Creator dapat membuat dan mengelola banyak acara secara bersamaan dengan konfigurasi dan aset yang terisolasi per acara. | P0 (Wajib) |
| **FR-02** | **Dynamic URL & Custom Domain** | Setiap acara memiliki URL unik berbasis *slug* (misal: `booth.domain.com/wedding-budi-ani`) dan opsi menghubungkan *custom domain* (CNAME) untuk acara korporat. | P0 (Wajib) |
| **FR-03** | **Jadwal & Kontrol Akses** | Admin dapat mengatur waktu aktif halaman (tanggal & jam mulai/selesai), mengaktifkan proteksi PIN acara, serta mengaktifkan **Kiosk Mode** (mencegah pengguna keluar/kembali ke halaman pengaturan). | P1 (Tinggi) |
| **FR-04** | **Duplikasi Acara (Clone)** | Admin dapat menyalin konfigurasi tema dan tata letak dari acara sebelumnya untuk mempercepat proses pembuatan acara baru. | P1 (Tinggi) |

### 3.2 Advance Theme & UI/UX Customizer (No-Code Builder)
| ID | Fitur | Deskripsi & Kriteria Penerimaan (Acceptance Criteria) | Prioritas |
| :--- | :--- | :--- | :--- |
| **FR-05** | **Global Branding & Tipografi** | Kustomisasi warna primer, sekunder, warna teks, gaya tombol (*border-radius*, bayangan, gradien), serta pemilihan jenis huruf (integrasi Google Fonts & unggah *custom font*). | P0 (Wajib) |
| **FR-06** | **Screen-by-Screen UI Builder** | Kustomisasi tampilan terpisah untuk setiap tahapan:<br>• **Welcome Screen:** Unggah gambar/video latar belakang, logo acara, judul sambutan, dan teks tombol mulai.<br>• **Capture Screen:** Gaya *countdown timer* (angka/animasi), efek *screen flash*, dan panduan posisi wajah.<br>• **Preview & Edit Screen:** Tata letak pilihan *frame*, filter, dan stiker.<br>• **Result Screen:** Pesan penutup, tampilan QR Code, dan tombol *share*. | P0 (Wajib) |
| **FR-07** | **Live Preview Mode** | Pratinjau interaktif langsung di dalam *dashboard* dengan simulasi ukuran layar (Mobile Portrait, Tablet/iPad, dan Desktop Kiosk). | P1 (Tinggi) |
| **FR-08** | **Custom CSS Injection** | Kolom khusus bagi pengguna tingkat lanjut untuk menyisipkan kode CSS kustom guna memodifikasi elemen UI secara spesifik. | P2 (Sedang) |

### 3.3 Mesin Kamera, Frame Builder & Pengolahan Gambar
| ID | Fitur | Deskripsi & Kriteria Penerimaan (Acceptance Criteria) | Prioritas |
| :--- | :--- | :--- | :--- |
| **FR-09** | **Multi-Source Camera Support** | Mendukung akses kamera depan/belakang ponsel, webcam bawaan laptop/iPad, serta kamera eksternal (DSLR/Mirrorless via *virtual webcam utility*) melalui standar WebRTC. | P0 (Wajib) |
| **FR-10** | **Visual Frame & Slot Builder** | Admin dapat mengunggah *overlay frame* berformat PNG/SVG transparan dan menentukan posisi serta ukuran area foto (*bounding box* koordinat X, Y, Width, Height, dan rotasi) secara visual (*drag-and-drop*). | P0 (Wajib) |
| **FR-11** | **Multi-Frame Selection** | Admin dapat menyediakan lebih dari satu pilihan desain bingkai dalam satu acara agar tamu dapat memilih desain favoritnya sebelum/sesudah berfoto. | P1 (Tinggi) |
| **FR-12** | **Real-Time Filters & Retouch** | Filter warna instan pada hasil foto (Original, B&W, Sepia, Vintage, Vibrant, dan efek *Soft Skin Smoothing*). | P1 (Tinggi) |
| **FR-13** | **Digital Stickers & Drawing** | Tamu dapat menambahkan stiker khusus acara (yang diunggah admin) dengan fitur *drag, pinch-to-zoom, rotate*, serta fitur coretan tangan (*freehand signature*). | P2 (Sedang) |
| **FR-14** | **GIF & Boomerang Generator** | Sistem secara otomatis merangkai seluruh jepretan foto dalam satu sesi menjadi file animasi GIF/MP4 (Boomerang) selain gambar statis berbingkai. | P2 (Sedang) |

### 3.4 Distribusi Hasil & Manajemen Galeri
| ID | Fitur | Deskripsi & Kriteria Penerimaan (Acceptance Criteria) | Prioritas |
| :--- | :--- | :--- | :--- |
| **FR-15** | **Instant QR Code Download** | Menghasilkan QR Code unik setelah foto selesai dirender agar tamu dapat langsung memindai dan mengunduh foto ke ponsel mereka tanpa menginstal aplikasi. | P0 (Wajib) |
| **FR-16** | **Direct Social & Message Share** | Tombol berbagi cepat ke WhatsApp, Email (dengan lampiran foto otomatis), dan Web Share API bawaan perangkat seluler. | P1 (Tinggi) |
| **FR-17** | **Event Gallery & Bulk Export** | Dashboard galeri per acara bagi admin untuk memantau foto masuk, menghapus foto yang tidak pantas, dan mengunduh seluruh foto (mentah & berbingkai) dalam satu file ZIP. | P0 (Wajib) |
| **FR-18** | **Live Event Wall (Slideshow)** | URL khusus layar proyektor yang menampilkan foto-foto terbaru dari acara secara *real-time* dalam bentuk kisi (*grid*) atau *slideshow* dinamis. | P2 (Sedang) |

---

## 4. Alur Pengguna (User Flows)

### 4.1 Alur Konfigurasi Acara (Event Creator)
```text
[Login Dashboard] 
       │
       ▼
[Buat Acara Baru] ──► (Input Nama Acara, Tanggal Aktif, & URL Slug)
       │
       ▼
[Pilih Dasar Tema] ──► (Mulai dari Kosong / Gunakan Template / Clone Acara Lama)
       │
       ▼
[Kustomisasi Tampilan] ──► (Atur Warna, Font, Background, & Teks per Halaman)
       │
       ▼
[Konfigurasi Kamera & Frame] ──► (Unggah Frame PNG, Atur Slot Foto Drag & Drop, Pilih Filter)
       │
       ▼
[Pengaturan Sharing] ──► (Aktifkan QR Code, Email/WA, & Batas Retensi Data)
       │
       ▼
[Pratinjau & Publikasi] ──► (Bagikan URL / QR Code Akses ke Lokasi Acara)
```

### 4.2 Alur Sesi Foto (Tamu Acara)
```text
[Akses URL / Scan QR Acara]
       │
       ▼
[Welcome Screen] ──► (Klik Tombol "Mulai Berfoto")
       │
       ▼
[Pilih Frame / Layout] ──► (Opsional: Muncul jika admin menyediakan >1 frame)
       │
       ▼
[Sesi Pengambilan Foto] ──► (Countdown 3-2-1 ➔ Capture Slot 1 ➔ Ulangi hingga semua slot terisi)
       │
       ▼
[Preview & Kustomisasi] ──► (Ulangi foto jika perlu, pilih Filter, tempel Stiker/Tanda Tangan)
       │
       ▼
[Proses Rendering] ──► (Penggabungan foto + filter + frame overlay < 3 detik)
       │
       ▼
[Result & Share Screen] ──► (Scan QR Code / Download Langsung / Kirim Email & WA)
```

---

## 5. Kebutuhan Non-Fungsional (Non-Functional Requirements)

1. **Performa & Kecepatan (Performance)**
   * Waktu muat awal (*First Contentful Paint*) halaman acara maksimal **2 detik** pada koneksi 4G standar.
   * Proses penggabungan gambar (*image compositing* via HTML5 Canvas / WebGL di sisi klien maupun *worker* server) harus selesai dalam waktu maksimal **3 detik** untuk resolusi cetak standar (minimal `1200x1800 px` atau `1800x1200 px` pada 300 DPI).
2. **Kompatibilitas Perangkat (Compatibility)**
   * Mendukung peramban modern berbasis Chromium (Chrome, Edge), Safari (iOS 15+ dan iPadOS), serta Firefox.
   * Seluruh koneksi wajib menggunakan protokol **HTTPS** untuk memenuhi persyaratan keamanan akses kamera WebRTC (`navigator.mediaDevices.getUserMedia`).
3. **Skalabilitas & Ketersediaan (Scalability & Availability)**
   * Aset statis (*frame*, *background*, stiker) dan hasil foto disajikan melalui **CDN (Content Delivery Network)** untuk menangani lonjakan trafik bersamaan saat ratusan tamu mengakses halaman secara serentak.
   * Target *uptime* sistem sebesar **99,9%**, terutama pada akhir pekan (waktu puncak penyelenggaraan acara).
4. **Keamanan & Privasi Data (Security & Privacy)**
   * Isolasi penyimpanan berbasis `event_id` agar aset dan foto antar acara tidak saling tercampur.
   * Fitur **Auto-Purge / Data Retention**: Admin dapat mengatur penghapusan otomatis foto tamu dari server setelah periode tertentu (misal: 7, 14, atau 30 hari pasca-acara) sesuai regulasi privasi data.

---

## 6. Spesifikasi Teknis & Skema Konfigurasi Data

Setiap halaman acara dirender secara dinamis berdasarkan objek konfigurasi JSON yang disimpan di basis data. Berikut adalah struktur skema konfigurasi utama:

```json
{
  "event_id": "evt_2026_8841",
  "slug": "annual-gala-2026",
  "custom_domain": "photobooth.perusahaan.co.id",
  "status": "published",
  "schedule": {
    "start_at": "2026-12-20T18:00:00+07:00",
    "end_at": "2026-12-20T23:59:59+07:00",
    "pin_code": null,
    "kiosk_mode": true
  },
  "theme_config": {
    "primary_color": "#D4AF37",
    "secondary_color": "#111827",
    "text_color": "#FFFFFF",
    "font_family": "Playfair Display",
    "button_radius": "12px",
    "screens": {
      "welcome": {
        "background_type": "image",
        "background_url": "https://cdn.example.com/evt_2026_8841/welcome-bg.jpg",
        "logo_url": "https://cdn.example.com/evt_2026_8841/logo.png",
        "title_text": "Annual Gala Dinner 2026",
        "subtitle_text": "Abadikan momen terbaik Anda malam ini",
        "cta_text": "Mulai Berfoto"
      },
      "capture": {
        "countdown_seconds": 3,
        "enable_screen_flash": true,
        "mirror_camera": true
      },
      "result": {
        "thank_you_text": "Terima kasih telah hadir!",
        "enable_qr": true,
        "enable_email": true,
        "enable_whatsapp": true
      }
    },
    "custom_css": ".cta-button { letter-spacing: 2px; text-transform: uppercase; }"
  },
  "media_config": {
    "available_filters": ["normal", "bw", "vintage", "glam_smooth"],
    "enable_stickers": true,
    "stickers_urls": [
      "https://cdn.example.com/evt_2026_8841/sticker-1.png",
      "https://cdn.example.com/evt_2026_8841/sticker-2.png"
    ],
    "enable_gif_boomerang": true
  },
  "frames": [
    {
      "frame_id": "frm_strip_01",
      "name": "Classic Gold Strip",
      "overlay_url": "https://cdn.example.com/evt_2026_8841/frame-gold.png",
      "output_resolution": {
        "width": 1200,
        "height": 1800
      },
      "photo_slots": [
        { "slot_index": 1, "x": 100, "y": 120, "width": 1000, "height": 480, "rotation": 0 },
        { "slot_index": 2, "x": 100, "y": 640, "width": 1000, "height": 480, "rotation": 0 },
        { "slot_index": 3, "x": 100, "y": 1160, "width": 1000, "height": 480, "rotation": 0 }
      ]
    }
  ]
}
```

---

## 7. Metrik Keberhasilan (Success Metrics / KPI)

| Metrik | Definisi | Target Keberhasilan |
| :--- | :--- | :--- |
| **Event Setup Time** | Rata-rata waktu yang dibutuhkan admin untuk membuat dan menerbitkan halaman acara baru dari awal. | **< 15 Menit** |
| **Session Completion Rate** | Persentase tamu yang menekan tombol "Mulai" hingga berhasil merender dan mengunduh/memindai hasil foto. | **> 85%** |
| **Render Latency** | Rata-rata waktu pemrosesan penggabungan foto dan *overlay frame*. | **< 2,5 Detik** |
| **Camera Init Failure Rate** | Persentase kegagalan inisialisasi kamera pada perangkat yang didukung. | **< 0,5%** |

---

## 8. Rencana Tahapan Pengembangan (Roadmap)

### Fase 1: MVP (Core Multi-Event & Photobooth Engine)
* Autentikasi pengguna & manajemen dasar multi-event (CRUD acara, URL *slug*).
* Kustomisasi tema dasar (warna utama, gambar *background*, logo, teks sambutan).
* Mesin kamera WebRTC dengan *countdown* dan pengambilan multi-foto.
* Unggah *frame* PNG tunggal dengan pengaturan koordinat slot foto dan *image compositing*.
* Halaman hasil dengan tombol unduh langsung, QR Code, dan galeri admin (ZIP download).

### Fase 2: Advance Customizer & Interactive Features
* *Visual Drag-and-Drop Frame Slot Editor* (pengaturan koordinat & rotasi interaktif tanpa input angka manual).
* *Screen-by-Screen UI Builder* lengkap dengan *Live Device Preview* dan *Custom CSS Injection*.
* Dukungan banyak pilihan *frame* dalam satu acara dan filter warna *real-time*.
* Integrasi berbagi langsung via Email dan WhatsApp.

### Fase 3: Engagement & Enterprise Scale
* Pembuatan otomatis animasi **GIF / Boomerang**.
* Editor pasca-foto interaktif (stiker digital *drag/resize/rotate* dan tanda tangan layar sentuh).
* *Live Event Wall* untuk tampilan layar proyektor acara secara *real-time*.
* Dukungan *Custom Domain* otomatis (SSL provisioning) dan fitur *Auto-Purge* retensi data.