-- 20260703_accounting_category_mapping.sql
-- Penambahan mapping kategori produk ke bagan akun untuk pemecahan COGS & Revenue

-- 1. Buat tabel mapping
CREATE TABLE IF NOT EXISTS public.kategori_akun (
    kategori TEXT PRIMARY KEY,
    akun_pendapatan_id INT REFERENCES public.accounts(id),
    akun_hpp_id INT REFERENCES public.accounts(id),
    akun_persediaan_id INT REFERENCES public.accounts(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. Update/Insert CoA sesuai divisi
-- UPDATE existing ones just in case they were generic (4110 & 5110)
UPDATE public.accounts SET nama_akun = 'Pendapatan Penjualan Retail' WHERE kode_akun = '4110';
UPDATE public.accounts SET nama_akun = 'HPP Retail' WHERE kode_akun = '5110';

-- We might need a catch-all for "Umum" or we can just map it by category.
-- Let's just insert the missing specific ones
INSERT INTO public.accounts (kode_akun, nama_akun, tipe, sub_tipe, level, posisi_normal, is_header) VALUES
('4120', 'Pendapatan Sapi Qurban', 'PENDAPATAN', 'PENDAPATAN UTAMA', 2, 'K', false),
('4130', 'Pendapatan Sapi Potong', 'PENDAPATAN', 'PENDAPATAN UTAMA', 2, 'K', false),
('4140', 'Pendapatan Kantin & Catering', 'PENDAPATAN', 'PENDAPATAN UTAMA', 2, 'K', false),
('4150', 'Pendapatan Barang Konsumen', 'PENDAPATAN', 'PENDAPATAN UTAMA', 2, 'K', false),
('5120', 'HPP Sapi Qurban', 'BEBAN', 'BEBAN POKOK', 2, 'D', false),
('5130', 'HPP Sapi Potong', 'BEBAN', 'BEBAN POKOK', 2, 'D', false),
('5140', 'HPP Kantin & Catering', 'BEBAN', 'BEBAN POKOK', 2, 'D', false),
('5150', 'HPP Barang Konsumen', 'BEBAN', 'BEBAN POKOK', 2, 'D', false)
ON CONFLICT (kode_akun) DO UPDATE SET 
    nama_akun = EXCLUDED.nama_akun,
    sub_tipe = EXCLUDED.sub_tipe;

-- 3. Populate Mapping Table (using dynamically fetched IDs)
DO $$
DECLARE
    id_pdpt_retail INT; id_hpp_retail INT; id_psd INT;
    id_pdpt_qurban INT; id_hpp_qurban INT;
    id_pdpt_potong INT; id_hpp_potong INT;
    id_pdpt_kantin INT; id_hpp_kantin INT;
    id_pdpt_konsum INT; id_hpp_konsum INT;
BEGIN
    SELECT id INTO id_psd FROM public.accounts WHERE kode_akun = '1310';
    
    SELECT id INTO id_pdpt_retail FROM public.accounts WHERE kode_akun = '4110';
    SELECT id INTO id_hpp_retail FROM public.accounts WHERE kode_akun = '5110';
    
    SELECT id INTO id_pdpt_qurban FROM public.accounts WHERE kode_akun = '4120';
    SELECT id INTO id_hpp_qurban FROM public.accounts WHERE kode_akun = '5120';
    
    SELECT id INTO id_pdpt_potong FROM public.accounts WHERE kode_akun = '4130';
    SELECT id INTO id_hpp_potong FROM public.accounts WHERE kode_akun = '5130';
    
    SELECT id INTO id_pdpt_kantin FROM public.accounts WHERE kode_akun = '4140';
    SELECT id INTO id_hpp_kantin FROM public.accounts WHERE kode_akun = '5140';
    
    SELECT id INTO id_pdpt_konsum FROM public.accounts WHERE kode_akun = '4150';
    SELECT id INTO id_hpp_konsum FROM public.accounts WHERE kode_akun = '5150';

    -- Upsert mapping
    INSERT INTO public.kategori_akun (kategori, akun_pendapatan_id, akun_hpp_id, akun_persediaan_id)
    VALUES 
        ('Retail', id_pdpt_retail, id_hpp_retail, id_psd),
        ('Sapi Qurban', id_pdpt_qurban, id_hpp_qurban, id_psd),
        ('Sapi Potong', id_pdpt_potong, id_hpp_potong, id_psd),
        ('Kantin & Catering', id_pdpt_kantin, id_hpp_kantin, id_psd),
        ('Barang Konsumen', id_pdpt_konsum, id_hpp_konsum, id_psd)
    ON CONFLICT (kategori) DO UPDATE SET 
        akun_pendapatan_id = EXCLUDED.akun_pendapatan_id,
        akun_hpp_id = EXCLUDED.akun_hpp_id,
        akun_persediaan_id = EXCLUDED.akun_persediaan_id;
END $$;

-- 4. Override process_pos_transaction RPC to use this mapping per item
CREATE OR REPLACE FUNCTION process_pos_transaction(
  p_user_id UUID,
  p_member_id INT,
  p_total NUMERIC,
  p_is_member BOOLEAN,
  p_pay_with_saving BOOLEAN,
  p_cart JSONB
) RETURNS JSON AS $$
DECLARE
  v_sale_id INT;
  v_sale_no TEXT;
  v_saving_account_id INT;
  v_current_saldo NUMERIC;
  v_item JSONB;
  v_product_id INT;
  v_qty NUMERIC;
  v_qty_needed NUMERIC;
  v_price NUMERIC;
  v_batch_record RECORD;
  v_deduct_qty NUMERIC;
  
  v_period_id INT;
  v_journal_id INT;
  v_akun_kas INT;
  v_akun_default_pendapatan INT;
  v_akun_default_hpp INT;
  v_akun_default_persediaan INT;
  
  -- Local variables inside loop
  v_product_kategori TEXT;
  v_item_hpp NUMERIC;
  v_item_revenue NUMERIC;
  v_item_akun_pdpt INT;
  v_item_akun_hpp INT;
  v_item_akun_psd INT;
BEGIN
  v_period_id := get_active_period_id();
  v_sale_no := 'INV-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  -- 1. Deduct Saving if applicable
  IF p_pay_with_saving AND p_is_member AND p_member_id IS NOT NULL THEN
    SELECT sa.id, sa.saldo INTO v_saving_account_id, v_current_saldo
    FROM public.saving_accounts sa
    JOIN public.saving_types st ON sa.saving_type_id = st.id
    WHERE sa.member_id = p_member_id AND st.jenis = 'SUKARELA'
    FOR UPDATE
    LIMIT 1;

    IF v_saving_account_id IS NULL OR v_current_saldo < p_total THEN
      RAISE EXCEPTION 'Saldo simpanan sukarela tidak mencukupi.';
    END IF;

    UPDATE public.saving_accounts SET saldo = saldo - p_total WHERE id = v_saving_account_id;

    INSERT INTO public.saving_transactions (
      no_transaksi, saving_account_id, tipe, nominal, saldo_sebelum, saldo_sesudah, tanggal_efektif, keterangan
    ) VALUES (
      'TRX-POS-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT,
      v_saving_account_id, 'TARIK', p_total, v_current_saldo, v_current_saldo - p_total, CURRENT_DATE, 'Pembayaran Belanja POS ' || v_sale_no
    );
  END IF;

  -- 2. Insert Sale
  INSERT INTO public.sales (no_invoice, tanggal_transaksi, member_id, total_nilai, created_by)
  VALUES (v_sale_no, CURRENT_DATE, p_member_id, p_total, p_user_id)
  RETURNING id INTO v_sale_id;

  -- 4. Journal Header Setup
  IF p_pay_with_saving THEN
    SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '2120'; -- Simpanan Sukarela
  ELSE
    SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '1111'; -- Kas Kecil
  END IF;
  
  SELECT id INTO v_akun_default_pendapatan FROM public.accounts WHERE kode_akun = '4110';
  SELECT id INTO v_akun_default_hpp FROM public.accounts WHERE kode_akun = '5110';
  SELECT id INTO v_akun_default_persediaan FROM public.accounts WHERE kode_akun = '1310';

  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-POS-' || v_sale_no, CURRENT_DATE, 'Penjualan POS ' || v_sale_no, 'PENJUALAN', v_period_id, v_sale_no)
  RETURNING id INTO v_journal_id;

  -- Debit Kas/Simpanan for the whole amount
  INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
  VALUES (v_journal_id, v_akun_kas, p_total, 0);


  -- 3. Insert Sale Items, Calculate HPP, and create split Journal Lines!
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'product_id')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    v_price := (v_item->>'price')::NUMERIC;
    v_qty_needed := v_qty;
    v_item_revenue := v_qty * v_price;
    v_item_hpp := 0;
    
    -- Get product category
    SELECT kategori INTO v_product_kategori FROM public.products WHERE id = v_product_id;
    
    -- Resolve specific accounts
    SELECT akun_pendapatan_id, akun_hpp_id, akun_persediaan_id 
    INTO v_item_akun_pdpt, v_item_akun_hpp, v_item_akun_psd 
    FROM public.kategori_akun WHERE kategori = v_product_kategori;
    
    IF v_item_akun_pdpt IS NULL THEN v_item_akun_pdpt := v_akun_default_pendapatan; END IF;
    IF v_item_akun_hpp IS NULL THEN v_item_akun_hpp := v_akun_default_hpp; END IF;
    IF v_item_akun_psd IS NULL THEN v_item_akun_psd := v_akun_default_persediaan; END IF;

    INSERT INTO public.sale_items (sale_id, product_id, qty, harga_satuan, subtotal)
    VALUES (v_sale_id, v_product_id, v_qty, v_price, v_item_revenue);

    -- FIFO Deduction loop
    FOR v_batch_record IN 
        SELECT id, qty_remaining, harga_beli FROM public.inventory_batches 
        WHERE product_id = v_product_id AND qty_remaining > 0 
        ORDER BY purchase_date ASC, id ASC 
        FOR UPDATE
    LOOP
        IF v_qty_needed <= 0 THEN
            EXIT;
        END IF;

        IF v_batch_record.qty_remaining >= v_qty_needed THEN
            v_deduct_qty := v_qty_needed;
        ELSE
            v_deduct_qty := v_batch_record.qty_remaining;
        END IF;

        UPDATE public.inventory_batches 
        SET qty_remaining = qty_remaining - v_deduct_qty 
        WHERE id = v_batch_record.id;

        v_item_hpp := v_item_hpp + (v_deduct_qty * v_batch_record.harga_beli);
        v_qty_needed := v_qty_needed - v_deduct_qty;
    END LOOP;

    -- Fallback base price if out of bounds
    IF v_qty_needed > 0 THEN
        DECLARE v_base_hpp NUMERIC;
        BEGIN
            SELECT harga_beli_terakhir INTO v_base_hpp FROM public.products WHERE id = v_product_id;
            v_item_hpp := v_item_hpp + (v_qty_needed * COALESCE(v_base_hpp, 0));
        END;
    END IF;

    UPDATE public.products SET stok_saat_ini = stok_saat_ini - v_qty WHERE id = v_product_id;
    
    -- Insert specific Journal Lines for this item's Revenue and HPP
    -- Kredit Pendapatan
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    VALUES (v_journal_id, v_item_akun_pdpt, 0, v_item_revenue);
    
    -- Debit HPP, Kredit Persediaan
    IF v_item_hpp > 0 THEN
      INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
      VALUES 
        (v_journal_id, v_item_akun_hpp, v_item_hpp, 0),
        (v_journal_id, v_item_akun_psd, 0, v_item_hpp);
    END IF;

  END LOOP;

  RETURN json_build_object('success', true, 'sale_id', v_sale_id, 'no_invoice', v_sale_no);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
