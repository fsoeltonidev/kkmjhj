-- Seed Dummy Supplier
INSERT INTO suppliers (kode_supplier, nama, tipe)
VALUES ('SUP-001', 'Supplier Utama Koperasi', 'DISTRIBUTOR')
ON CONFLICT (kode_supplier) DO NOTHING;

-- Seed Units
INSERT INTO units (kode_unit, nama, skala_dasar) VALUES 
('PCS', 'Pieces', 1),
('DUS', 'Kardus', 1),
('KG', 'Kilogram', 1)
ON CONFLICT (kode_unit) DO NOTHING;
