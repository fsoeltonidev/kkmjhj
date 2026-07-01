# Ringkasan Eksekutif
**Sistem Informasi Manajemen Koperasi Konsumen Mandiri Masjid Jamie Harapan Jaya**

Penerapan perangkat lunak Koperasi Konsumen Mandiri Masjid Jamie Harapan Jaya ditujukan untuk mendigitalisasi operasional koperasi dalam satu toko fisik. Cakupan sistem meliputi penjualan (Point of Sale/POS), manajemen anggota koperasi, pengelolaan inventori, pembelian dari *supplier*, hingga akuntansi dan laporan keuangan yang sesuai dengan standar koperasi di Indonesia.

Sistem dirancang sebagai platform terintegrasi; seluruh transaksi penjualan, pembelian, perubahan stok, simpanan anggota, dan transaksi keuangan tercatat secara otomatis dalam satu basis data tunggal (PostgreSQL) tanpa memerlukan proses pencatatan ulang.

### Modul Utama
1. **Point of Sale (POS)**: Aplikasi kasir untuk transaksi langsung di toko.
2. **Manajemen Produk & Pembelian**: Pengelolaan katalog barang, data *supplier*, dan *Purchase Order* (PO).
3. **Manajemen Inventori**: Pengelolaan stok secara *real-time* dengan perhitungan Harga Pokok Penjualan (HPP) menggunakan metode **FIFO** (*First In, First Out*).
4. **Manajemen Keanggotaan**: Pendaftaran anggota baru, persetujuan admin, serta portal mandiri untuk masing-masing anggota.
5. **Pengelolaan Simpanan**: Pencatatan Simpanan Pokok, Simpanan Wajib, dan Simpanan Sukarela.
6. **Perhitungan SHU**: Mesin perhitungan Sisa Hasil Usaha (SHU) berdasarkan partisipasi transaksi dan simpanan anggota.
7. **Akuntansi Terintegrasi**: Jurnal umum otomatis (*auto-journaling*) dari setiap aktivitas operasional.
8. **Laporan Keuangan**: Penyajian laporan *real-time* termasuk Neraca (Posisi Keuangan), Laba Rugi, dan Arus Kas.

Karena koperasi tidak menjalankan usaha simpan pinjam, sistem tidak mencakup modul pinjaman, angsuran, bunga, maupun pengelolaan piutang anggota. Fokus aplikasi diarahkan sepenuhnya pada tata kelola operasional koperasi konsumen dan toko.

### Fungsionalitas Sistem
*   **Operasional Toko (POS):** Mendukung pencarian produk cepat, kompatibilitas input *barcode scanner*, berbagai metode pembayaran (tunai, transfer bank, QRIS), serta fitur pencetakan struk transaksi.
*   **Inventori & Pembelian:** Penerimaan barang secara langsung menambah stok dan membentuk jurnal utang/kas secara otomatis. Stok akan berkurang tepat sesuai urutan barang masuk (FIFO).
*   **Portal Anggota:** Menggunakan mekanisme *magic link* (tanpa *password*) untuk *login*. Anggota dapat memantau saldo simpanan, riwayat transaksi, serta status keanggotaan secara transparan melalui gawai (ponsel) masing-masing.
*   **Akuntansi Standar (SAK & Permenkop):** Memiliki *Chart of Accounts* (CoA) baku. Jurnal, Buku Besar, Neraca Saldo, Laporan Posisi Keuangan, dan Laporan Laba Rugi diproduksi oleh sistem tanpa intervensi manual, memastikan data selalu siap untuk keperluan Rapat Anggota Tahunan (RAT).

### Keamanan & Tata Kelola
Sistem menerapkan **Role-Based Access Control (RBAC)** untuk membedakan hak akses secara ketat antara Administrator, Kasir, Member (Anggota Aktif), dan Calon Anggota. Otorisasi berjalan di level aplikasi dan di level basis data (*Row Level Security*). Transaksi krusial direkam untuk mencegah manipulasi dan mendukung akuntabilitas pengurus.

### Aspek Non-Fungsional & Teknis
Sistem memiliki antarmuka yang modern, bersih, intuitif, dan responsif (*mobile-friendly*), terinspirasi dari filosofi desain minimalis. Aplikasi mendukung bahasa Indonesia dan format mata uang Rupiah secara bawaan.

Secara teknis, perangkat lunak ini dibangun di atas arsitektur *cloud-native* berbasis **Progressive Web App (PWA)**:
*   **Frontend:** React.js dengan *build-tool* Vite.
*   **Backend & Database:** Supabase (menggunakan PostgreSQL yang tangguh, sistem Otentikasi, dan *Remote Procedure Calls*).
*   **Hosting:** Skema *serverless* yang memastikan biaya operasional efisien namun tetap siap menghadapi skalabilitas lalu lintas (*traffic*) di masa mendatang.

Roadmap implementasi sistem ini sepenuhnya berfokus untuk memberikan efisiensi operasional toko, menyajikan data keuangan yang presisi secara *real-time*, dan mengokohkan pilar transparansi bagi seluruh anggota Koperasi Konsumen Mandiri Masjid Jamie Harapan Jaya.
