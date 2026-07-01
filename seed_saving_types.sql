INSERT INTO saving_types (name, description, is_mandatory, min_amount)
VALUES 
    ('Simpanan Pokok', 'Simpanan awal yang dibayar sekali saat mendaftar menjadi anggota koperasi', true, 100000),
    ('Simpanan Wajib', 'Simpanan yang wajib dibayarkan setiap bulan', true, 50000),
    ('Simpanan Sukarela', 'Simpanan bebas yang dapat disetor dan ditarik kapan saja', false, 0)
ON CONFLICT (id) DO NOTHING;
