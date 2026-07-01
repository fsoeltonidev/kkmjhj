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
BEGIN
  v_sale_no := 'INV-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  -- 1. Deduct Saving if applicable
  IF p_pay_with_saving AND p_is_member AND p_member_id IS NOT NULL THEN
    SELECT id, saldo INTO v_saving_account_id, v_current_saldo
    FROM public.saving_accounts
    WHERE member_id = p_member_id
    ORDER BY saldo DESC LIMIT 1;

    IF v_saving_account_id IS NULL OR v_current_saldo < p_total THEN
      RAISE EXCEPTION 'Saldo simpanan tidak mencukupi.';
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

  -- 3. Insert Sale Items and Update Stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'product_id')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    v_price := (v_item->>'price')::NUMERIC;

    INSERT INTO public.sale_items (sale_id, product_id, qty, harga_satuan, subtotal)
    VALUES (v_sale_id, v_product_id, v_qty, v_price, v_qty * v_price);

    UPDATE public.products
    SET stok_saat_ini = stok_saat_ini - v_qty
    WHERE id = v_product_id;
  END LOOP;

  RETURN json_build_object('success', true, 'sale_id', v_sale_id, 'no_invoice', v_sale_no);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Purchase Transaction RPC
CREATE OR REPLACE FUNCTION process_purchase_transaction(
  p_user_id UUID,
  p_supplier_id INT,
  p_total NUMERIC,
  p_cart JSONB
) RETURNS JSON AS $$
DECLARE
  v_po_id INT;
  v_no_po TEXT;
  v_item JSONB;
  v_product_id INT;
  v_unit_id INT;
  v_qty NUMERIC;
  v_harga NUMERIC;
BEGIN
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

  RETURN json_build_object('success', true, 'po_id', v_po_id, 'no_po', v_no_po);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Distribute SHU RPC
CREATE OR REPLACE FUNCTION distribute_shu(
  p_total_jasa NUMERIC
) RETURNS JSON AS $$
DECLARE
  v_acc RECORD;
  v_rata NUMERIC;
  v_count INT;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.saving_accounts;
  
  IF v_count = 0 THEN
    RAISE EXCEPTION 'Tidak ada rekening simpanan aktif.';
  END IF;

  v_rata := p_total_jasa / v_count;

  FOR v_acc IN SELECT id, saldo FROM public.saving_accounts
  LOOP
    UPDATE public.saving_accounts
    SET saldo = saldo + v_rata
    WHERE id = v_acc.id;

    INSERT INTO public.saving_transactions (
      no_transaksi, saving_account_id, tipe, nominal, saldo_sebelum, saldo_sesudah, tanggal_efektif, keterangan
    ) VALUES (
      'SHU-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT || '-' || v_acc.id,
      v_acc.id,
      'BAGI_HASIL',
      v_rata,
      v_acc.saldo,
      v_acc.saldo + v_rata,
      CURRENT_DATE,
      'Distribusi SHU Tahun Berjalan'
    );
  END LOOP;

  RETURN json_build_object('success', true, 'total_distributed', p_total_jasa, 'accounts_affected', v_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Savings Transaction RPC
CREATE OR REPLACE FUNCTION process_saving_transaction(
  p_member_id INT,
  p_saving_type_id INT,
  p_is_deposit BOOLEAN,
  p_amount NUMERIC
) RETURNS JSON AS $$
DECLARE
  v_acc_id INT;
  v_saldo NUMERIC;
  v_new_saldo NUMERIC;
BEGIN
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

  INSERT INTO public.saving_transactions (
    no_transaksi, saving_account_id, tipe, nominal, saldo_sebelum, saldo_sesudah, tanggal_efektif, keterangan
  ) VALUES (
    'TRX-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT,
    v_acc_id,
    CASE WHEN p_is_deposit THEN 'SETOR' ELSE 'TARIK' END,
    p_amount,
    v_saldo,
    v_new_saldo,
    CURRENT_DATE,
    'Transaksi Langsung Kasir'
  );

  RETURN json_build_object('success', true, 'new_balance', v_new_saldo);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. RLS Setup
-- Create a generic function to check if user is Admin or Kasir
CREATE OR REPLACE FUNCTION public.is_admin_or_kasir()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT r.kode INTO v_role
  FROM public.users u
  JOIN public.roles r ON u.role_id = r.id
  WHERE u.email = (SELECT email FROM auth.users WHERE id = auth.uid());
  
  RETURN v_role IN ('ADMIN', 'KASIR');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable RLS on core tables
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saving_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saving_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;

-- Allow all authenticated users to read products
CREATE POLICY "Products are viewable by all authenticated users"
ON public.products FOR SELECT
TO authenticated USING (true);

-- Allow admin/kasir to manage products
CREATE POLICY "Products are manageable by admin or kasir"
ON public.products FOR ALL
TO authenticated USING (public.is_admin_or_kasir());

-- Sales Policies
CREATE POLICY "Sales viewable by admin or kasir"
ON public.sales FOR SELECT
TO authenticated USING (public.is_admin_or_kasir());
CREATE POLICY "Sales insertable by admin or kasir"
ON public.sales FOR INSERT
TO authenticated WITH CHECK (public.is_admin_or_kasir());

CREATE POLICY "Sale_items viewable by admin or kasir"
ON public.sale_items FOR SELECT
TO authenticated USING (public.is_admin_or_kasir());
CREATE POLICY "Sale_items insertable by admin or kasir"
ON public.sale_items FOR INSERT
TO authenticated WITH CHECK (public.is_admin_or_kasir());

-- PO Policies
CREATE POLICY "PO manageable by admin or kasir"
ON public.purchase_orders FOR ALL
TO authenticated USING (public.is_admin_or_kasir());
CREATE POLICY "PO items manageable by admin or kasir"
ON public.purchase_order_items FOR ALL
TO authenticated USING (public.is_admin_or_kasir());

-- Journals
CREATE POLICY "Journals manageable by admin or kasir"
ON public.journal_entries FOR ALL
TO authenticated USING (public.is_admin_or_kasir());
CREATE POLICY "Journal lines manageable by admin or kasir"
ON public.journal_lines FOR ALL
TO authenticated USING (public.is_admin_or_kasir());

-- Savings (Members can see their own, Admins can see/manage all)
-- Assuming members table maps to auth.users somehow, but the system uses email to link.
CREATE POLICY "Admins can manage saving_accounts"
ON public.saving_accounts FOR ALL
TO authenticated USING (public.is_admin_or_kasir());
CREATE POLICY "Members can view own saving_accounts"
ON public.saving_accounts FOR SELECT
TO authenticated USING (
  member_id IN (
    SELECT id FROM public.members WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
  )
);

CREATE POLICY "Admins can manage saving_transactions"
ON public.saving_transactions FOR ALL
TO authenticated USING (public.is_admin_or_kasir());
CREATE POLICY "Members can view own saving_transactions"
ON public.saving_transactions FOR SELECT
TO authenticated USING (
  saving_account_id IN (
    SELECT id FROM public.saving_accounts WHERE member_id IN (
      SELECT id FROM public.members WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  )
);
