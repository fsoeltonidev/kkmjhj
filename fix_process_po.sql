CREATE OR REPLACE FUNCTION public.process_purchase_transaction(p_supplier_id integer, p_user_id integer, p_total numeric, p_cart jsonb, p_is_kredit boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_po_id BIGINT;
  v_no_po TEXT;
  v_item JSONB;
  v_product_id BIGINT;
  v_unit_id BIGINT;
  v_qty NUMERIC;
  v_harga NUMERIC;
  v_expiry TEXT;
  v_expiry_date DATE;
  v_period_id BIGINT;
  v_journal_id BIGINT;
  v_akun_persediaan BIGINT;
  v_akun_lawan BIGINT;
  v_tanggal DATE := CURRENT_DATE;
BEGIN
  v_no_po := 'PO-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  -- Insert PO
  INSERT INTO purchase_orders (no_po, supplier_id, tanggal_po, total_nilai, total_akhir, status, created_by)
  VALUES (v_no_po, p_supplier_id, v_tanggal, p_total, p_total, 'SELESAI', p_user_id)
  RETURNING id INTO v_po_id;

  -- Loop cart items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart) LOOP
    v_product_id := (v_item->>'productId')::BIGINT;
    v_unit_id    := (v_item->>'unitId')::BIGINT;
    v_qty        := (v_item->>'qty')::NUMERIC;
    v_harga      := (v_item->>'harga')::NUMERIC;
    v_expiry     := v_item->>'expiryDate';
    
    IF v_expiry IS NOT NULL AND v_expiry != '' THEN
        v_expiry_date := v_expiry::DATE;
    ELSE
        v_expiry_date := NULL;
    END IF;

    INSERT INTO purchase_order_items (po_id, product_id, unit_id, qty_order, qty_terima, harga_satuan, subtotal)
    VALUES (v_po_id, v_product_id, v_unit_id, v_qty, v_qty, v_harga, v_qty * v_harga);

    -- Insert into Inventory Batches
    INSERT INTO public.inventory_batches (product_id, batch_no, purchase_date, expiry_date, qty_initial, qty_remaining, harga_beli)
    VALUES (v_product_id, v_no_po, CURRENT_DATE, v_expiry_date, v_qty, v_qty, v_harga);

    -- Update stok dan harga_beli_terakhir (FIFO - update dengan harga beli terbaru)
    UPDATE products
    SET stok_saat_ini = COALESCE(stok_saat_ini, 0) + v_qty,
        harga_beli_terakhir = v_harga
    WHERE id = v_product_id;
  END LOOP;

  -- Buat Jurnal Otomatis DALAM RPC
  v_period_id := get_active_period_id(v_tanggal);
  IF v_period_id IS NOT NULL THEN
    v_akun_persediaan := get_account_id('1310');
    v_akun_lawan := CASE WHEN p_is_kredit THEN get_account_id('2110') ELSE get_account_id('1120') END;

    INSERT INTO journal_entries (no_jurnal, tanggal, period_id, tipe, keterangan, total_debit, total_kredit, is_posted, created_by)
    VALUES (
      'JV-PO-'||v_no_po, v_tanggal, v_period_id, 'AUTO_BELI',
      'Pembelian Barang (PO: '||v_no_po||') - '||(CASE WHEN p_is_kredit THEN 'Kredit' ELSE 'Tunai' END),
      p_total, p_total, TRUE, p_user_id
    ) RETURNING id INTO v_journal_id;

    INSERT INTO journal_lines (journal_id, account_id, debit, kredit, keterangan) VALUES
      (v_journal_id, v_akun_persediaan, p_total, 0,       'Penambahan Persediaan Barang'),
      (v_journal_id, v_akun_lawan,      0,       p_total, CASE WHEN p_is_kredit THEN 'Hutang Pembelian ke Supplier' ELSE 'Pembayaran Kas Pembelian' END);

    UPDATE purchase_orders SET approved_by = p_user_id WHERE id = v_po_id;
  END IF;

  RETURN json_build_object('success', true, 'po_id', v_po_id, 'no_po', v_no_po, 'jurnal_id', v_journal_id);
END;
$function$;