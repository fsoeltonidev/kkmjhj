-- 20260702_inventory_enhancements.sql
-- Fase 2: Manajemen Inventori Lanjutan

-- 1. Add min_stock_level to products
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS min_stock_level NUMERIC NOT NULL DEFAULT 10;

-- 2. Create stock_adjustments table (Audit Trail for Stok Opname)
CREATE TABLE IF NOT EXISTS public.stock_adjustments (
    id SERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    batch_id INT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
    qty_system NUMERIC NOT NULL,
    qty_actual NUMERIC NOT NULL,
    qty_difference NUMERIC NOT NULL, -- negative if lost, positive if gained
    reason TEXT NOT NULL,
    adjustment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 3. Create RPC to process stock adjustment and auto-journal
CREATE OR REPLACE FUNCTION process_stock_adjustment(
  p_product_id INT,
  p_batch_id INT,
  p_qty_actual NUMERIC,
  p_reason TEXT,
  p_user_id UUID
) RETURNS JSON AS $$
DECLARE
  v_qty_system NUMERIC;
  v_qty_diff NUMERIC;
  v_harga_beli NUMERIC;
  v_total_value NUMERIC;
  v_period_id INT;
  v_journal_id INT;
  v_akun_persediaan INT;
  v_akun_beban_selisih INT;
BEGIN
  v_period_id := get_active_period_id();

  -- Get system qty for the batch (or overall product if batch is null)
  IF p_batch_id IS NOT NULL THEN
      SELECT qty_remaining, harga_beli INTO v_qty_system, v_harga_beli 
      FROM public.inventory_batches 
      WHERE id = p_batch_id FOR UPDATE;
  ELSE
      -- Simplified: if adjusting overall stock without batch (not recommended but supported)
      SELECT stok_saat_ini, harga_beli_terakhir INTO v_qty_system, v_harga_beli 
      FROM public.products 
      WHERE id = p_product_id FOR UPDATE;
  END IF;

  v_qty_diff := p_qty_actual - v_qty_system;
  
  IF v_qty_diff = 0 THEN
      RETURN json_build_object('success', false, 'message', 'Tidak ada selisih stok.');
  END IF;

  v_total_value := ABS(v_qty_diff) * v_harga_beli;

  -- Insert adjustment record
  INSERT INTO public.stock_adjustments (product_id, batch_id, qty_system, qty_actual, qty_difference, reason, created_by)
  VALUES (p_product_id, p_batch_id, v_qty_system, p_qty_actual, v_qty_diff, p_reason, p_user_id);

  -- Update batch and product
  IF p_batch_id IS NOT NULL THEN
      UPDATE public.inventory_batches SET qty_remaining = p_qty_actual WHERE id = p_batch_id;
  END IF;
  
  -- Always update total product stock
  UPDATE public.products SET stok_saat_ini = stok_saat_ini + v_qty_diff WHERE id = p_product_id;

  -- Journaling
  SELECT id INTO v_akun_persediaan FROM public.accounts WHERE kode_akun = '1310';
  
  -- Kita butuh akun Beban Selisih Stok (misal: 5130). Jika tidak ada, fallback ke HPP 5110 atau Beban Operasional
  SELECT id INTO v_akun_beban_selisih FROM public.accounts WHERE kode_akun = '5130';
  IF v_akun_beban_selisih IS NULL THEN
      -- Create the account if not exists
      INSERT INTO public.accounts (kode_akun, nama_akun, tipe, sub_tipe, posisi_normal, is_active)
      VALUES ('5130', 'Beban Selisih Stok / Kehilangan', 'BEBAN', 'BEBAN_OPERASIONAL', 'D', true)
      RETURNING id INTO v_akun_beban_selisih;
  END IF;

  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-ADJ-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT, CURRENT_DATE, 'Penyesuaian Stok Produk ID ' || p_product_id, 'KOREKSI', v_period_id, 'STK-ADJ')
  RETURNING id INTO v_journal_id;

  IF v_qty_diff < 0 THEN
      -- Barang Hilang / Berkurang (Debit Beban, Kredit Persediaan)
      INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
      VALUES 
        (v_journal_id, v_akun_beban_selisih, v_total_value, 0),
        (v_journal_id, v_akun_persediaan, 0, v_total_value);
  ELSE
      -- Barang Bertambah (Debit Persediaan, Kredit Beban/Pendapatan Lain)
      -- Di sini kita kreditkan beban selisih stok untuk mengurangi beban
      INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
      VALUES 
        (v_journal_id, v_akun_persediaan, v_total_value, 0),
        (v_journal_id, v_akun_beban_selisih, 0, v_total_value);
  END IF;

  RETURN json_build_object('success', true, 'message', 'Penyesuaian stok berhasil.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
