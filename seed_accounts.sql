-- seed_accounts.sql
-- SAK ETAP / EP Koperasi COA

INSERT INTO accounts (kode_akun, nama_akun, tipe, sub_tipe, level, posisi_normal, is_header) VALUES
-- ASET LANCAR
('1100', 'KAS DAN SETARA KAS', 'ASET', 'ASET LANCAR', 1, 'D', true),
('1110', 'Kas Kecil', 'ASET', 'ASET LANCAR', 2, 'D', false),
('1120', 'Kas Bank', 'ASET', 'ASET LANCAR', 2, 'D', false),
('1200', 'PIUTANG', 'ASET', 'ASET LANCAR', 1, 'D', true),
('1210', 'Piutang Anggota (Pinjaman)', 'ASET', 'ASET LANCAR', 2, 'D', false),
('1220', 'Piutang Usaha (Non-Anggota)', 'ASET', 'ASET LANCAR', 2, 'D', false),
('1300', 'PERSEDIAAN', 'ASET', 'ASET LANCAR', 1, 'D', true),
('1310', 'Persediaan Barang Dagangan', 'ASET', 'ASET LANCAR', 2, 'D', false),

-- ASET TETAP
('1500', 'ASET TETAP', 'ASET', 'ASET TIDAK LANCAR', 1, 'D', true),
('1510', 'Inventaris Kantor', 'ASET', 'ASET TIDAK LANCAR', 2, 'D', false),
('1590', 'Akumulasi Penyusutan Aset Tetap', 'ASET', 'ASET TIDAK LANCAR', 2, 'K', false),

-- KEWAJIBAN LANCAR
('2100', 'KEWAJIBAN JANGKA PENDEK', 'KEWAJIBAN', 'KEWAJIBAN LANCAR', 1, 'K', true),
('2110', 'Hutang Usaha', 'KEWAJIBAN', 'KEWAJIBAN LANCAR', 2, 'K', false),
('2120', 'Simpanan Sukarela', 'KEWAJIBAN', 'KEWAJIBAN LANCAR', 2, 'K', false),
('2130', 'Dana Titipan (ZIS)', 'KEWAJIBAN', 'KEWAJIBAN LANCAR', 2, 'K', false),

-- EKUITAS (MODAL SENDIRI KOPERASI)
('3100', 'SIMPANAN POKOK', 'EKUITAS', 'MODAL KOPERASI', 1, 'K', false),
('3200', 'SIMPANAN WAJIB', 'EKUITAS', 'MODAL KOPERASI', 1, 'K', false),
('3300', 'CADANGAN KOPERASI', 'EKUITAS', 'MODAL KOPERASI', 1, 'K', false),
('3400', 'SHU BELUM DIBAGI', 'EKUITAS', 'MODAL KOPERASI', 1, 'K', false),

-- PENDAPATAN (PARTISIPASI ANGGOTA & NON-ANGGOTA)
('4100', 'PARTISIPASI BRUTO ANGGOTA', 'PENDAPATAN', 'PENDAPATAN UTAMA', 1, 'K', true),
('4110', 'Penjualan ke Anggota', 'PENDAPATAN', 'PENDAPATAN UTAMA', 2, 'K', false),
('4200', 'PENDAPATAN NON-ANGGOTA', 'PENDAPATAN', 'PENDAPATAN UTAMA', 1, 'K', true),
('4210', 'Penjualan ke Umum', 'PENDAPATAN', 'PENDAPATAN UTAMA', 2, 'K', false),

-- BEBAN / HARGA POKOK
('5100', 'BEBAN POKOK (HPP)', 'BEBAN', 'BEBAN POKOK', 1, 'D', true),
('5110', 'HPP Penjualan Anggota', 'BEBAN', 'BEBAN POKOK', 2, 'D', false),
('5120', 'HPP Penjualan Umum', 'BEBAN', 'BEBAN POKOK', 2, 'D', false),

-- BEBAN OPERASIONAL
('6100', 'BEBAN OPERASIONAL', 'BEBAN', 'BEBAN OPERASIONAL', 1, 'D', true),
('6110', 'Beban Gaji & Tunjangan', 'BEBAN', 'BEBAN OPERASIONAL', 2, 'D', false),
('6120', 'Beban Listrik, Air, Telepon', 'BEBAN', 'BEBAN OPERASIONAL', 2, 'D', false),
('6130', 'Beban Penyusutan', 'BEBAN', 'BEBAN OPERASIONAL', 2, 'D', false)
ON CONFLICT (kode_akun) DO NOTHING;

-- Buka Tahun Fiskal 2026 dan Periode Juni 2026 (Sebagai contoh)
INSERT INTO fiscal_years (tahun, tanggal_mulai, tanggal_selesai, status) 
VALUES (2026, '2026-01-01', '2026-12-31', 'AKTIF')
ON CONFLICT (tahun) DO NOTHING;

INSERT INTO accounting_periods (fiscal_year_id, bulan, tahun, tanggal_mulai, tanggal_selesai, status)
SELECT id, 6, 2026, '2026-06-01', '2026-06-30', 'BUKA' FROM fiscal_years WHERE tahun = 2026
ON CONFLICT (fiscal_year_id, bulan) DO NOTHING;
