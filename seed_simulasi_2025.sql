-- Hapus data simulasi sebelumnya jika ada untuk menghindari duplikasi
DELETE FROM journal_entries WHERE nomor_referensi IN ('SIM-2024-001', 'SIM-2025-001');

-- Pastikan akun Beban Lain-lain tersedia
INSERT INTO accounts (kode_akun, nama_akun, tipe, sub_tipe, level, posisi_normal, is_header)
VALUES ('6140', 'Beban Lain-Lain', 'BEBAN', 'BEBAN OPERASIONAL', 2, 'D', false)
ON CONFLICT (kode_akun) DO NOTHING;

-- 1. Buka Tahun Fiskal 2024 & 2025
INSERT INTO fiscal_years (tahun, tanggal_mulai, tanggal_selesai, status) 
VALUES 
  (2024, '2024-01-01', '2024-12-31', 'AKTIF'),
  (2025, '2025-01-01', '2025-12-31', 'AKTIF')
ON CONFLICT (tahun) DO UPDATE SET status = 'AKTIF';

-- 2. Transaksi Simulasi Tahun 2024
WITH new_journal_2024 AS (
  INSERT INTO journal_entries (tanggal, nomor_referensi, deskripsi, is_posted)
  VALUES ('2024-12-31', 'SIM-2024-001', 'Simulasi Data Laporan Keuangan 2024', true)
  RETURNING id
)
INSERT INTO journal_lines (journal_entry_id, account_id, debit, kredit)
SELECT 
  new_journal_2024.id,
  a.id,
  v.debit,
  v.kredit
FROM new_journal_2024
CROSS JOIN (
  VALUES 
    -- Debit 2024
    ('1120', 26334834, 0),     -- Kas Bank
    ('1220', 100000000, 0),    -- Piutang Usaha
    ('1310', 25780050, 0),     -- Persediaan
    ('5120', 800000000, 0),    -- HPP
    ('6110', 27820000, 0),     -- Beban Gaji
    ('6140', 62889662, 0),     -- Beban Lain
    -- Kredit 2024
    ('4210', 0, 987626000),    -- Penjualan
    ('3100', 0, 55198546)      -- Modal (Balancing Figure)
) AS v(kode_akun, debit, kredit)
JOIN accounts a ON a.kode_akun = v.kode_akun;


-- 3. Transaksi Simulasi Tahun 2025
WITH new_journal_2025 AS (
  INSERT INTO journal_entries (tanggal, nomor_referensi, deskripsi, is_posted)
  VALUES ('2025-12-31', 'SIM-2025-001', 'Simulasi Data Laporan Keuangan 2025', true)
  RETURNING id
)
INSERT INTO journal_lines (journal_entry_id, account_id, debit, kredit)
SELECT 
  new_journal_2025.id,
  a.id,
  v.debit,
  v.kredit
FROM new_journal_2025
CROSS JOIN (
  VALUES 
    -- Debit 2025
    ('1120', 48471042, 0),     -- Kas Bank
    ('1220', 170440000, 0),    -- Piutang Usaha
    ('1310', 30346750, 0),     -- Persediaan
    ('5120', 600000000, 0),    -- HPP
    ('6110', 27900000, 0),     -- Beban Gaji
    ('6120', 6805848, 0),      -- Beban Listrik
    ('6130', 4467500, 0),      -- Beban Penyusutan
    ('6140', 30666327, 0),     -- Beban Lain
    -- Kredit 2025
    ('4210', 0, 824231500),    -- Penjualan
    ('3100', 0, 94865967)      -- Modal (Balancing Figure)
) AS v(kode_akun, debit, kredit)
JOIN accounts a ON a.kode_akun = v.kode_akun;
