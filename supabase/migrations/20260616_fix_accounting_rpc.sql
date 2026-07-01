-- 20260616_fix_accounting_rpc.sql
-- Fix Accounting-Operation Gap by wrapping POS, Purchase, and Savings in atomic transactions with Journals

-- Helper function to get active period
CREATE OR REPLACE FUNCTION get_active_period_id() RETURNS INT AS $$
DECLARE
  v_period_id INT;
BEGIN
  SELECT id INTO v_period_id 
  FROM public.accounting_periods 
  WHERE status = 'BUKA' AND CURRENT_DATE BETWEEN tanggal_mulai AND tanggal_selesai
  LIMIT 1;
  
  IF v_period_id IS NULL THEN
    RAISE EXCEPTION 'Tidak ada periode akuntansi yang BUKA untuk tanggal ini.';
  END IF;
  
  RETURN v_period_id;
END;
$$ LANGUAGE plpgsql;


-- 1. POS Transaction RPC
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
  v_price NUMERIC;
  v_hpp_satuan NUMERIC;
  v_total_hpp NUMERIC := 0;
  
  v_period_id INT;
  v_journal_id INT;
  v_akun_kas INT;
  v_akun_pendapatan INT;
  v_akun_hpp INT;
  v_akun_persediaan INT;
BEGIN
  v_period_id := get_active_period_id();
  v_sale_no := 'INV-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  -- 1. Deduct Saving if applicable
  IF p_pay_with_saving AND p_is_member AND p_member_id IS NOT NULL THEN
    -- Get saving type SUKARELA
    SELECT sa.id, sa.saldo INTO v_saving_account_id, v_current_saldo
    FROM public.saving_accounts sa
    JOIN public.saving_types st ON sa.saving_type_id = st.id
    WHERE sa.member_id = p_member_id AND st.jenis = 'SUKARELA'
    LIMIT 1;

    IF v_saving_account_id IS NULL OR v_current_saldo < p_total THEN
      RAISE EXCEPTION 'Saldo simpanan sukarela tidak mencukupi.';
    END IF;

    UPDATE public.saving_accounts
    SET saldo = saldo - p_total
    WHERE id = v_saving_account_id;

    INSERT INTO public.saving_transactions (
      no_transaksi, saving_account_id, tipe, nominal, saldo_sebelum, saldo_sesudah, tanggal_efektif, keterangan
    ) VALUES (
      'TRX-POS-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT,
      v_saving_account_id,
      'TARIK',
      p_total,
      v_current_saldo,
      v_current_saldo - p_total,
      CURRENT_DATE,
      'Pembayaran Belanja POS ' || v_sale_no
    );
  END IF;

  -- 2. Insert Sale
  INSERT INTO public.sales (no_invoice, tanggal_transaksi, member_id, total_nilai, created_by)
  VALUES (v_sale_no, CURRENT_DATE, p_member_id, p_total, p_user_id)
  RETURNING id INTO v_sale_id;

  -- 3. Insert Sale Items and Update Stock, calc HPP
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'product_id')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    v_price := (v_item->>'price')::NUMERIC;

    -- get hpp from products
    SELECT harga_beli INTO v_hpp_satuan FROM public.products WHERE id = v_product_id;
    v_total_hpp := v_total_hpp + (v_qty * v_hpp_satuan);

    INSERT INTO public.sale_items (sale_id, product_id, qty, harga_satuan, subtotal)
    VALUES (v_sale_id, v_product_id, v_qty, v_price, v_qty * v_price);

    UPDATE public.products
    SET stok_saat_ini = stok_saat_ini - v_qty
    WHERE id = v_product_id;
  END LOOP;

  -- 4. Journaling
  -- Get Account IDs
  IF p_pay_with_saving THEN
    SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '2120'; -- Simpanan Sukarela (Kewajiban berkurang = Debit)
  ELSE
    SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '1110'; -- Kas Kecil
  END IF;
  
  IF p_is_member THEN
    SELECT id INTO v_akun_pendapatan FROM public.accounts WHERE kode_akun = '4110'; -- Penjualan ke Anggota
    SELECT id INTO v_akun_hpp FROM public.accounts WHERE kode_akun = '5110'; -- HPP Anggota
  ELSE
    SELECT id INTO v_akun_pendapatan FROM public.accounts WHERE kode_akun = '4210'; -- Penjualan ke Umum
    SELECT id INTO v_akun_hpp FROM public.accounts WHERE kode_akun = '5120'; -- HPP Umum
  END IF;
  
  SELECT id INTO v_akun_persediaan FROM public.accounts WHERE kode_akun = '1310'; -- Persediaan Barang Dagangan

  -- Insert Header
  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-POS-' || v_sale_no, CURRENT_DATE, 'Penjualan POS ' || v_sale_no, 'PENJUALAN', v_period_id, v_sale_no)
  RETURNING id INTO v_journal_id;

  -- Insert Lines: Sales (Nilai Jual)
  INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
  VALUES 
    (v_journal_id, v_akun_kas, p_total, 0),
    (v_journal_id, v_akun_pendapatan, 0, p_total);

  -- Insert Lines: COGS (HPP)
  IF v_total_hpp > 0 THEN
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    VALUES 
      (v_journal_id, v_akun_hpp, v_total_hpp, 0),
      (v_journal_id, v_akun_persediaan, 0, v_total_hpp);
  END IF;

  RETURN json_build_object('success', true, 'sale_id', v_sale_id, 'no_invoice', v_sale_no);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 2. Purchase Transaction RPC
CREATE OR REPLACE FUNCTION process_purchase_transaction(
  p_user_id UUID,
  p_supplier_id INT,
  p_total NUMERIC,
  p_cart JSONB,
  p_is_kredit BOOLEAN DEFAULT false
) RETURNS JSON AS $$
DECLARE
  v_po_id INT;
  v_no_po TEXT;
  v_item JSONB;
  v_product_id INT;
  v_unit_id INT;
  v_qty NUMERIC;
  v_harga NUMERIC;
  
  v_period_id INT;
  v_journal_id INT;
  v_akun_persediaan INT;
  v_akun_kas_hutang INT;
BEGIN
  v_period_id := get_active_period_id();
  v_no_po := 'PO-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  INSERT INTO public.purchase_orders (no_po, supplier_id, tanggal_po, total_nilai, total_akhir, status, created_by)
  VALUES (v_no_po, CURRENT_DATE, p_supplier_id, p_total, p_total, 'SELESAI', p_user_id)
  RETURNING id INTO v_po_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'productId')::INT;
    v_unit_id := (v_item->>'unitId')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    v_harga := (v_item->>'harga')::NUMERIC;

    INSERT INTO public.purchase_order_items (po_id, product_id, unit_id, qty_order, qty_terima, harga_satuan, subtotal)
    VALUES (v_po_id, v_product_id, v_unit_id, v_qty, v_qty, v_harga, v_qty * v_harga);

    UPDATE public.products
    SET stok_saat_ini = stok_saat_ini + v_qty,
        harga_beli = v_harga
    WHERE id = v_product_id;
  END LOOP;

  -- 4. Journaling
  SELECT id INTO v_akun_persediaan FROM public.accounts WHERE kode_akun = '1310'; -- Persediaan Barang Dagangan
  IF p_is_kredit THEN
    SELECT id INTO v_akun_kas_hutang FROM public.accounts WHERE kode_akun = '2110'; -- Hutang Usaha
  ELSE
    SELECT id INTO v_akun_kas_hutang FROM public.accounts WHERE kode_akun = '1120'; -- Kas Bank
  END IF;

  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-PO-' || v_no_po, CURRENT_DATE, 'Pembelian Barang ' || v_no_po, 'PEMBELIAN', v_period_id, v_no_po)
  RETURNING id INTO v_journal_id;

  INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
  VALUES 
    (v_journal_id, v_akun_persediaan, p_total, 0),
    (v_journal_id, v_akun_kas_hutang, 0, p_total);

  RETURN json_build_object('success', true, 'po_id', v_po_id, 'no_po', v_no_po);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 3. Savings Transaction RPC
CREATE OR REPLACE FUNCTION process_saving_transaction(
  p_member_id INT,
  p_saving_type_id INT,
  p_is_deposit BOOLEAN,
  p_amount NUMERIC,
  p_user_id UUID
) RETURNS JSON AS $$
DECLARE
  v_acc_id INT;
  v_saldo NUMERIC;
  v_new_saldo NUMERIC;
  v_jenis_simpanan TEXT;
  
  v_period_id INT;
  v_journal_id INT;
  v_akun_kas INT;
  v_akun_simpanan INT;
  v_no_trx TEXT;
BEGIN
  v_period_id := get_active_period_id();

  SELECT jenis INTO v_jenis_simpanan FROM public.saving_types WHERE id = p_saving_type_id;

  IF NOT p_is_deposit AND v_jenis_simpanan IN ('POKOK', 'WAJIB') THEN
    RAISE EXCEPTION 'Simpanan Pokok dan Wajib tidak dapat ditarik sesuai aturan koperasi.';
  END IF;

  SELECT id, saldo INTO v_acc_id, v_saldo
  FROM public.saving_accounts
  WHERE member_id = p_member_id AND saving_type_id = p_saving_type_id
  FOR UPDATE;

  IF v_acc_id IS NULL THEN
    INSERT INTO public.saving_accounts (member_id, saving_type_id, no_rekening, tanggal_buka, saldo)
    VALUES (p_member_id, p_saving_type_id, 'REK-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT, CURRENT_DATE, 0)
    RETURNING id, saldo INTO v_acc_id, v_saldo;
  END IF;

  IF p_is_deposit THEN
    v_new_saldo := v_saldo + p_amount;
  ELSE
    v_new_saldo := v_saldo - p_amount;
    IF v_new_saldo < 0 THEN
      RAISE EXCEPTION 'Saldo tidak mencukupi untuk penarikan.';
    END IF;
  END IF;

  UPDATE public.saving_accounts
  SET saldo = v_new_saldo
  WHERE id = v_acc_id;

  v_no_trx := 'TRX-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  INSERT INTO public.saving_transactions (
    no_transaksi, saving_account_id, tipe, nominal, saldo_sebelum, saldo_sesudah, tanggal_efektif, keterangan
  ) VALUES (
    v_no_trx,
    v_acc_id,
    CASE WHEN p_is_deposit THEN 'SETOR' ELSE 'TARIK' END,
    p_amount,
    v_saldo,
    v_new_saldo,
    CURRENT_DATE,
    'Transaksi Langsung Kasir'
  );

  -- 4. Journaling
  SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '1120'; -- Kas Bank / Utama
  
  IF v_jenis_simpanan = 'POKOK' THEN
    SELECT id INTO v_akun_simpanan FROM public.accounts WHERE kode_akun = '3100';
  ELSIF v_jenis_simpanan = 'WAJIB' THEN
    SELECT id INTO v_akun_simpanan FROM public.accounts WHERE kode_akun = '3200';
  ELSE
    SELECT id INTO v_akun_simpanan FROM public.accounts WHERE kode_akun = '2120';
  END IF;

  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-SIMP-' || v_no_trx, CURRENT_DATE, (CASE WHEN p_is_deposit THEN 'Setoran ' ELSE 'Penarikan ' END) || v_jenis_simpanan, 'SIMPANAN', v_period_id, v_no_trx)
  RETURNING id INTO v_journal_id;

  IF p_is_deposit THEN
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    VALUES 
      (v_journal_id, v_akun_kas, p_amount, 0),
      (v_journal_id, v_akun_simpanan, 0, p_amount);
  ELSE
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    VALUES 
      (v_journal_id, v_akun_simpanan, p_amount, 0),
      (v_journal_id, v_akun_kas, 0, p_amount);
  END IF;

  RETURN json_build_object('success', true, 'new_balance', v_new_saldo);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
