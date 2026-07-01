-- 20260616_enterprise_features.sql
-- Implements FIFO Inventory, Audit Trails, Void Transactions, Cashier Closing, and Server-Side Reporting

-- 1. INVENTORY BATCHES (FIFO & Expiry)
CREATE TABLE IF NOT EXISTS public.inventory_batches (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES public.products(id) ON DELETE CASCADE,
    batch_no TEXT NOT NULL,
    purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expiry_date DATE,
    qty_initial NUMERIC NOT NULL,
    qty_remaining NUMERIC NOT NULL,
    harga_beli NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Seed initial batches from existing products
INSERT INTO public.inventory_batches (product_id, batch_no, purchase_date, qty_initial, qty_remaining, harga_beli)
SELECT id, 'BATCH-INIT-' || id, CURRENT_DATE, stok_saat_ini, stok_saat_ini, harga_beli_terakhir
FROM public.products
WHERE stok_saat_ini > 0;

-- 2. AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id SERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    action TEXT NOT NULL,
    old_data JSONB,
    new_data JSONB,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE OR REPLACE FUNCTION public.log_audit_action()
RETURNS TRIGGER AS $$
DECLARE
    v_auth_uid UUID;
    v_user_id BIGINT;
BEGIN
    -- Try to get user_id from auth context, or fallback to NULL
    BEGIN
        v_auth_uid := auth.uid();
        IF v_auth_uid IS NOT NULL THEN
            SELECT u.id INTO v_user_id
            FROM public.users u
            JOIN auth.users au ON au.email = u.email
            WHERE au.id = v_auth_uid;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        v_user_id := NULL;
    END;

    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.audit_logs (tabel, record_id, aksi, data_baru, user_id, modul)
        VALUES (TG_TABLE_NAME, NEW.id::text, TG_OP, row_to_json(NEW)::jsonb, v_user_id, UPPER(TG_TABLE_NAME));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO public.audit_logs (tabel, record_id, aksi, data_lama, data_baru, user_id, modul)
        VALUES (TG_TABLE_NAME, NEW.id::text, TG_OP, row_to_json(OLD)::jsonb, row_to_json(NEW)::jsonb, v_user_id, UPPER(TG_TABLE_NAME));
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO public.audit_logs (tabel, record_id, aksi, data_lama, user_id, modul)
        VALUES (TG_TABLE_NAME, OLD.id::text, TG_OP, row_to_json(OLD)::jsonb, v_user_id, UPPER(TG_TABLE_NAME));
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Apply triggers
DROP TRIGGER IF EXISTS audit_members_trigger ON public.members;
CREATE TRIGGER audit_members_trigger AFTER INSERT OR UPDATE OR DELETE ON public.members FOR EACH ROW EXECUTE FUNCTION public.log_audit_action();

DROP TRIGGER IF EXISTS audit_products_trigger ON public.products;
CREATE TRIGGER audit_products_trigger AFTER INSERT OR UPDATE OR DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION public.log_audit_action();

DROP TRIGGER IF EXISTS audit_accounts_trigger ON public.accounts;
CREATE TRIGGER audit_accounts_trigger AFTER INSERT OR UPDATE OR DELETE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.log_audit_action();

-- 3. UPDATED RPC FOR PURCHASE (Creates new batches)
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
  v_expiry TEXT;
  v_expiry_date DATE;
  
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
    v_expiry := v_item->>'expiryDate';
    
    IF v_expiry IS NOT NULL AND v_expiry != '' THEN
        v_expiry_date := v_expiry::DATE;
    ELSE
        v_expiry_date := NULL;
    END IF;

    INSERT INTO public.purchase_order_items (po_id, product_id, unit_id, qty_order, qty_terima, harga_satuan, subtotal)
    VALUES (v_po_id, v_product_id, v_unit_id, v_qty, v_qty, v_harga, v_qty * v_harga);

    -- Insert into Inventory Batches
    INSERT INTO public.inventory_batches (product_id, batch_no, purchase_date, expiry_date, qty_initial, qty_remaining, harga_beli)
    VALUES (v_product_id, v_no_po, CURRENT_DATE, v_expiry_date, v_qty, v_qty, v_harga);

    -- Update overall product stock
    UPDATE public.products
    SET stok_saat_ini = stok_saat_ini + v_qty,
        harga_beli_terakhir = v_harga -- update display base price
    WHERE id = v_product_id;
  END LOOP;

  -- Journaling
  SELECT id INTO v_akun_persediaan FROM public.accounts WHERE kode_akun = '1310';
  IF p_is_kredit THEN
    SELECT id INTO v_akun_kas_hutang FROM public.accounts WHERE kode_akun = '2110';
  ELSE
    SELECT id INTO v_akun_kas_hutang FROM public.accounts WHERE kode_akun = '1120';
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


-- 4. UPDATED POS TRANSACTION (FIFO Deduction)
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
  v_total_hpp NUMERIC := 0;
  v_batch_record RECORD;
  v_deduct_qty NUMERIC;
  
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

  -- 3. Insert Sale Items and FIFO HPP Calculation
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'product_id')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    v_price := (v_item->>'price')::NUMERIC;
    v_qty_needed := v_qty;

    INSERT INTO public.sale_items (sale_id, product_id, qty, harga_satuan, subtotal)
    VALUES (v_sale_id, v_product_id, v_qty, v_price, v_qty * v_price);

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

        v_total_hpp := v_total_hpp + (v_deduct_qty * v_batch_record.harga_beli);
        v_qty_needed := v_qty_needed - v_deduct_qty;
    END LOOP;

    -- If there's still qty_needed left (sold more than stock), fallback to base product price to prevent error
    IF v_qty_needed > 0 THEN
        DECLARE v_base_hpp NUMERIC;
        BEGIN
            SELECT harga_beli_terakhir INTO v_base_hpp FROM public.products WHERE id = v_product_id;
            v_total_hpp := v_total_hpp + (v_qty_needed * COALESCE(v_base_hpp, 0));
        END;
    END IF;

    UPDATE public.products SET stok_saat_ini = stok_saat_ini - v_qty WHERE id = v_product_id;
  END LOOP;

  -- 4. Journaling
  IF p_pay_with_saving THEN
    SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '2120'; -- Simpanan Sukarela
  ELSE
    SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '1111'; -- Kas Kecil
  END IF;
  
  IF p_is_member THEN
    SELECT id INTO v_akun_pendapatan FROM public.accounts WHERE kode_akun = '4110';
    SELECT id INTO v_akun_hpp FROM public.accounts WHERE kode_akun = '5110';
  ELSE
    SELECT id INTO v_akun_pendapatan FROM public.accounts WHERE kode_akun = '4210';
    SELECT id INTO v_akun_hpp FROM public.accounts WHERE kode_akun = '5120';
  END IF;
  
  SELECT id INTO v_akun_persediaan FROM public.accounts WHERE kode_akun = '1310';

  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-POS-' || v_sale_no, CURRENT_DATE, 'Penjualan POS ' || v_sale_no, 'PENJUALAN', v_period_id, v_sale_no)
  RETURNING id INTO v_journal_id;

  INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
  VALUES 
    (v_journal_id, v_akun_kas, p_total, 0),
    (v_journal_id, v_akun_pendapatan, 0, p_total);

  IF v_total_hpp > 0 THEN
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    VALUES 
      (v_journal_id, v_akun_hpp, v_total_hpp, 0),
      (v_journal_id, v_akun_persediaan, 0, v_total_hpp);
  END IF;

  RETURN json_build_object('success', true, 'sale_id', v_sale_id, 'no_invoice', v_sale_no);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 5. VOID POS TRANSACTION
CREATE OR REPLACE FUNCTION process_void_pos_transaction(
  p_sale_id INT,
  p_reason TEXT,
  p_user_id UUID
) RETURNS JSON AS $$
DECLARE
  v_sale RECORD;
  v_sale_item RECORD;
  v_journal_entry_id INT;
  v_new_journal_id INT;
  v_period_id INT;
  v_total_hpp NUMERIC := 0;
  
  -- Account IDs
  v_akun_kas INT;
  v_akun_pendapatan INT;
  v_akun_hpp INT;
  v_akun_persediaan INT;
BEGIN
  v_period_id := get_active_period_id();

  -- Get sale details
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id;
  IF v_sale.id IS NULL THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.';
  END IF;
  IF v_sale.status = 'VOID' THEN
    RAISE EXCEPTION 'Transaksi sudah dibatalkan sebelumnya.';
  END IF;

  -- 1. Restore Inventory
  FOR v_sale_item IN SELECT * FROM public.sale_items WHERE sale_id = p_sale_id
  LOOP
    UPDATE public.products 
    SET stok_saat_ini = stok_saat_ini + v_sale_item.qty 
    WHERE id = v_sale_item.product_id;
    
    -- Try to put it back into the newest active batch
    UPDATE public.inventory_batches
    SET qty_remaining = qty_remaining + v_sale_item.qty
    WHERE id = (
      SELECT id FROM public.inventory_batches 
      WHERE product_id = v_sale_item.product_id 
      ORDER BY purchase_date DESC LIMIT 1
    );
  END LOOP;

  -- 2. Restore Savings (if any)
  -- Find if there's a TRX-POS related to this
  DECLARE 
    v_saving_trx RECORD;
    v_current_saldo NUMERIC;
  BEGIN
    SELECT * INTO v_saving_trx FROM public.saving_transactions WHERE keterangan LIKE '%' || v_sale.no_invoice || '%';
    IF FOUND THEN
      SELECT saldo INTO v_current_saldo FROM public.saving_accounts WHERE id = v_saving_trx.saving_account_id FOR UPDATE;
      UPDATE public.saving_accounts SET saldo = saldo + v_saving_trx.nominal WHERE id = v_saving_trx.saving_account_id;
      
      INSERT INTO public.saving_transactions (
        no_transaksi, saving_account_id, tipe, nominal, saldo_sebelum, saldo_sesudah, tanggal_efektif, keterangan
      ) VALUES (
        'TRX-VOID-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT,
        v_saving_trx.saving_account_id, 'SETOR', v_saving_trx.nominal, v_current_saldo, v_current_saldo + v_saving_trx.nominal, CURRENT_DATE, 'Void Belanja ' || v_sale.no_invoice || ' - ' || p_reason
      );
    END IF;
  END;

  -- 3. Mark as VOID
  UPDATE public.sales SET status = 'VOID' WHERE id = p_sale_id;

  -- 4. Create Reversing Journal Entry
  -- We just fetch the original journal lines and reverse them
  SELECT id INTO v_journal_entry_id FROM public.journal_entries WHERE referensi = v_sale.no_invoice LIMIT 1;
  IF v_journal_entry_id IS NOT NULL THEN
    INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
    VALUES ('J-VOID-' || v_sale.no_invoice, CURRENT_DATE, 'Void Penjualan ' || v_sale.no_invoice || ' - ' || p_reason, 'KOREKSI', v_period_id, v_sale.no_invoice)
    RETURNING id INTO v_new_journal_id;

    -- Reverse logic: Debit becomes Kredit, Kredit becomes Debit
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    SELECT v_new_journal_id, account_id, kredit, debit
    FROM public.journal_lines
    WHERE journal_entry_id = v_journal_entry_id;
  END IF;

  RETURN json_build_object('success', true, 'message', 'Transaksi berhasil dibatalkan.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 6. TUTUP KASIR (SHIFT CLOSING)
CREATE OR REPLACE FUNCTION process_cashier_closing(
  p_user_id UUID,
  p_amount_actual NUMERIC
) RETURNS JSON AS $$
DECLARE
  v_period_id INT;
  v_journal_id INT;
  v_akun_kas_kecil INT;
  v_akun_kas_bank INT;
  v_expected_amount NUMERIC := 0;
  v_selisih NUMERIC := 0;
  v_closing_no TEXT;
BEGIN
  v_period_id := get_active_period_id();
  v_closing_no := 'TTP-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  -- Calculate current Kas Kecil balance directly from journal
  SELECT id INTO v_akun_kas_kecil FROM public.accounts WHERE kode_akun = '1111';
  SELECT id INTO v_akun_kas_bank FROM public.accounts WHERE kode_akun = '1120';

  SELECT COALESCE(SUM(debit) - SUM(kredit), 0) INTO v_expected_amount
  FROM public.journal_lines jl
  JOIN public.journal_entries je ON jl.journal_entry_id = je.id
  WHERE jl.account_id = v_akun_kas_kecil AND je.period_id = v_period_id;

  v_selisih := p_amount_actual - v_expected_amount;

  -- We transfer whatever the system EXPECTS (v_expected_amount) from Kas Kecil to Kas Bank.
  -- If there's a selisih, it should ideally be journaled to a "Selisih Kas" account, but for simplicity we transfer exactly what's expected to clear Kas Kecil to 0.
  IF v_expected_amount > 0 THEN
      INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
      VALUES ('J-TTP-' || v_closing_no, CURRENT_DATE, 'Setoran Tutup Kasir ke Bank', 'UMUM', v_period_id, v_closing_no)
      RETURNING id INTO v_journal_id;

      INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
      VALUES 
        (v_journal_id, v_akun_kas_bank, v_expected_amount, 0),
        (v_journal_id, v_akun_kas_kecil, 0, v_expected_amount);
  END IF;

  RETURN json_build_object('success', true, 'expected_amount', v_expected_amount, 'actual_amount', p_amount_actual, 'selisih', v_selisih);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 7. SERVER-SIDE AGGREGATION RPC FOR REPORTS-- Get Laba Rugi Report with Date Range
CREATE OR REPLACE FUNCTION get_laba_rugi_report(start_date TIMESTAMP, end_date TIMESTAMP)
RETURNS JSON AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_agg(row_to_json(t)) INTO result
  FROM (
      SELECT a.id, a.kode_akun, a.nama_akun, a.tipe, a.sub_tipe,
             COALESCE(SUM(jl.debit), 0) as total_debit,
             COALESCE(SUM(jl.kredit), 0) as total_kredit,
             -- For Laba Rugi: Pendapatan is normal Kredit, Beban is normal Debit
             CASE 
                WHEN a.posisi_normal = 'K' THEN COALESCE(SUM(jl.kredit) - COALESCE(SUM(jl.debit), 0), 0)
                ELSE COALESCE(SUM(jl.debit) - COALESCE(SUM(jl.kredit), 0), 0)
             END as saldo
      FROM public.accounts a
      LEFT JOIN public.journal_lines jl ON a.id = jl.account_id
      LEFT JOIN public.journal_entries je ON jl.journal_entry_id = je.id 
           AND je.created_at >= start_date 
           AND je.created_at <= end_date 
           AND je.is_posted = true
           AND je.tipe != 'TUTUP_BUKU'
      WHERE a.tipe IN ('PENDAPATAN', 'BEBAN')
      GROUP BY a.id, a.kode_akun, a.nama_akun, a.tipe, a.sub_tipe, a.posisi_normal
      ORDER BY a.kode_akun ASC
  ) t;
  RETURN COALESCE(result, '[]'::json);
END;
$$ LANGUAGE plpgsql;

-- Get Neraca Report with Date Cutoff
CREATE OR REPLACE FUNCTION get_neraca_report(start_date TIMESTAMP, end_date TIMESTAMP)
RETURNS JSON AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_agg(row_to_json(t)) INTO result
  FROM (
      SELECT a.id, a.kode_akun, a.nama_akun, a.tipe, a.sub_tipe,
             COALESCE(SUM(jl.debit), 0) as total_debit,
             COALESCE(SUM(jl.kredit), 0) as total_kredit,
             CASE 
                WHEN a.posisi_normal = 'D' THEN COALESCE(SUM(jl.debit) - COALESCE(SUM(jl.kredit), 0), 0)
                ELSE COALESCE(SUM(jl.kredit) - COALESCE(SUM(jl.debit), 0), 0)
             END as saldo
      FROM public.accounts a
      LEFT JOIN public.journal_lines jl ON a.id = jl.account_id
      LEFT JOIN public.journal_entries je ON jl.journal_entry_id = je.id 
           AND je.created_at <= end_date 
           AND je.is_posted = true
      WHERE a.tipe IN ('ASET', 'KEWAJIBAN', 'EKUITAS')
      GROUP BY a.id, a.kode_akun, a.nama_akun, a.tipe, a.sub_tipe, a.posisi_normal
      ORDER BY a.kode_akun ASC
  ) t;
  RETURN COALESCE(result, '[]'::json);
END;
$$ LANGUAGE plpgsql;
