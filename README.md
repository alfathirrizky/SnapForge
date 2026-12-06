# SnapForge — Dynamic Multi-Event Photobooth System (MVP Fase 1)

Implementasi **Fase 1 MVP** dari [prd_dynamic_multi_event_photobooth_system.md](prd_dynamic_multi_event_photobooth_system.md) menggunakan **MySQL**, **Express.js**, **React + Vite**, dan **Node.js**.

## Fitur MVP Fase 1
- **Autentikasi & Multi-Event CRUD**: Registrasi/login JWT, isolasi aset & foto berbasis `event_id`, URL slug unik (`/booth/:slug`), kontrol status (`draft`/`published`), PIN acara opsional, dan Kiosk Mode.
- **Theme Customizer**: Kustomisasi warna primer/latar/teks, font Google Fonts, radius tombol, unggah logo & gambar latar belakang, live camera preview di Welcome Screen, serta teks sambutan/penutup.
- **Visual Frame & Slot Foto**: Unggah frame overlay PNG transparan maupun frame solid/background (deteksi transparansi otomatis), atur resolusi cetak (`1200x1800` dll.), dan atur koordinat slot (`x, y, width, height, rotation`) dengan pratinjau drag-and-drop.
- **Mesin Kamera WebRTC & Canvas Compositor**: Pilihan sumber input kamera (webcam bawaan, kamera eksternal, atau virtual camera), mirror mode, countdown timer, screen flash, pengambilan multi-foto, serta penggabungan gambar di HTML5 Canvas.
- **Hasil, QR Code & Galeri Admin**: Halaman hasil dengan QR Code (`/share/:photoId`), unduh langsung, serta galeri admin dengan fitur hapus dan **Bulk Export ZIP**.

## Menjalankan Proyek

1. **Instalasi dependensi** (root, server, dan client):
   ```bash
   npm run install:all
   ```

2. **Nyalakan MySQL** (Laragon / XAMPP / MySQL Server lokal):
   - Konfigurasi default di `server/.env`:
     ```env
     MYSQL_HOST=127.0.0.1
     MYSQL_PORT=3306
     MYSQL_USER=root
     MYSQL_PASSWORD=
     MYSQL_DATABASE=photobooth_mvp
     ```
   - Saat server backend dijalankan (`npm run dev`), database `photobooth_mvp` dan tabel (`users`, `events`, `photo_sessions`) akan dibuat otomatis. Skema SQL juga tersedia di `server/schema.sql`.
   - Untuk mengakses database, gunakan **HeidiSQL** (bawaan Laragon), **phpMyAdmin** (XAMPP: `http://localhost/phpmyadmin`), atau **MySQL Workbench**.

3. **Jalankan mode development (API + React Vite)**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000`

4. **Menjalankan Pengujian & Build**:
   ```bash
   npm test
   npm run build
   ```
# SnapForge
# SnapForge
