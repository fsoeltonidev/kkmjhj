-- 20260702_ecommerce.sql
-- Fase 3: Pemesanan Online (E-Commerce)

-- 1. Online Orders Table
CREATE TABLE IF NOT EXISTS public.online_orders (
    id SERIAL PRIMARY KEY,
    no_order TEXT NOT NULL UNIQUE,
    member_id INT REFERENCES public.members(id) ON DELETE SET NULL,
    guest_name TEXT,
    guest_phone TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'CONFIRMED', 'READY', 'COMPLETED', 'CANCELLED')),
    metode_pengambilan TEXT NOT NULL DEFAULT 'PICKUP'
        CHECK (metode_pengambilan IN ('PICKUP', 'DELIVERY')),
    delivery_address TEXT,
    metode_bayar TEXT NOT NULL DEFAULT 'TRANSFER'
        CHECK (metode_bayar IN ('TRANSFER', 'COD', 'SIMPANAN', 'CASH_ON_PICKUP')),
    subtotal NUMERIC NOT NULL DEFAULT 0,
    discount_amount NUMERIC NOT NULL DEFAULT 0,
    total_akhir NUMERIC NOT NULL DEFAULT 0,
    catatan TEXT,
    bukti_transfer TEXT, -- URL/path to uploaded proof of payment
    processed_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. Online Order Items Table
CREATE TABLE IF NOT EXISTS public.online_order_items (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES public.online_orders(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    qty NUMERIC NOT NULL,
    harga_satuan NUMERIC NOT NULL,
    subtotal NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 3. Create an RPC to atomically place an order and check stock
CREATE OR REPLACE FUNCTION place_online_order(
  p_member_id INT,
  p_guest_name TEXT,
  p_guest_phone TEXT,
  p_metode_pengambilan TEXT,
  p_delivery_address TEXT,
  p_metode_bayar TEXT,
  p_catatan TEXT,
  p_cart JSONB  -- [{product_id, qty, price}]
) RETURNS JSON AS $$
DECLARE
  v_order_id INT;
  v_no_order TEXT;
  v_item JSONB;
  v_product_id INT;
  v_qty NUMERIC;
  v_price NUMERIC;
  v_stok NUMERIC;
  v_subtotal NUMERIC := 0;
  v_is_member BOOLEAN;
BEGIN
  v_is_member := p_member_id IS NOT NULL;
  v_no_order := 'ORD-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT;

  -- Validate stock for each item
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'product_id')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    
    SELECT stok_saat_ini INTO v_stok FROM public.products WHERE id = v_product_id;
    
    IF v_stok IS NULL THEN
      RAISE EXCEPTION 'Produk ID % tidak ditemukan.', v_product_id;
    END IF;
    
    IF v_stok < v_qty THEN
      DECLARE v_prod_name TEXT;
      BEGIN
        SELECT nama INTO v_prod_name FROM public.products WHERE id = v_product_id;
        RAISE EXCEPTION 'Stok % tidak mencukupi. Tersisa: %.', v_prod_name, v_stok;
      END;
    END IF;
    
    v_price := (v_item->>'price')::NUMERIC;
    v_subtotal := v_subtotal + (v_qty * v_price);
  END LOOP;

  -- Insert Order
  INSERT INTO public.online_orders (
    no_order, member_id, guest_name, guest_phone,
    metode_pengambilan, delivery_address, metode_bayar, catatan,
    subtotal, total_akhir
  ) VALUES (
    v_no_order, p_member_id, p_guest_name, p_guest_phone,
    p_metode_pengambilan, p_delivery_address, p_metode_bayar, p_catatan,
    v_subtotal, v_subtotal
  ) RETURNING id INTO v_order_id;

  -- Insert Order Items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cart)
  LOOP
    v_product_id := (v_item->>'product_id')::INT;
    v_qty := (v_item->>'qty')::NUMERIC;
    v_price := (v_item->>'price')::NUMERIC;

    INSERT INTO public.online_order_items (order_id, product_id, qty, harga_satuan, subtotal)
    VALUES (v_order_id, v_product_id, v_qty, v_price, v_qty * v_price);
  END LOOP;

  RETURN json_build_object('success', true, 'order_id', v_order_id, 'no_order', v_no_order, 'total', v_subtotal);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Create an RPC to complete/fulfill an order (reduce stock + journal)
CREATE OR REPLACE FUNCTION complete_online_order(
  p_order_id INT,
  p_admin_user_id UUID
) RETURNS JSON AS $$
DECLARE
  v_order RECORD;
  v_item RECORD;
  v_period_id INT;
  v_journal_id INT;
  v_total_hpp NUMERIC := 0;
  v_batch_record RECORD;
  v_qty_needed NUMERIC;
  v_deduct_qty NUMERIC;
  v_akun_ar INT;        -- 1150: Piutang Usaha / Kas Dibayar
  v_akun_pendapatan INT;
  v_akun_hpp INT;
  v_akun_persediaan INT;
  v_akun_kas INT;
BEGIN
  v_period_id := get_active_period_id();

  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;
  IF v_order.status = 'COMPLETED' THEN
    RAISE EXCEPTION 'Pesanan sudah selesai.';
  END IF;
  IF v_order.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Pesanan sudah dibatalkan.';
  END IF;

  -- Deduct stock (FIFO)
  FOR v_item IN SELECT * FROM public.online_order_items WHERE order_id = p_order_id
  LOOP
    v_qty_needed := v_item.qty;

    FOR v_batch_record IN
        SELECT id, qty_remaining, harga_beli FROM public.inventory_batches
        WHERE product_id = v_item.product_id AND qty_remaining > 0
        ORDER BY purchase_date ASC, id ASC
        FOR UPDATE
    LOOP
        IF v_qty_needed <= 0 THEN EXIT; END IF;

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

    UPDATE public.products SET stok_saat_ini = stok_saat_ini - v_item.qty WHERE id = v_item.product_id;
  END LOOP;

  -- Update Order Status
  UPDATE public.online_orders
  SET status = 'COMPLETED', processed_by = p_admin_user_id, updated_at = NOW()
  WHERE id = p_order_id;

  -- Journaling: same as POS but source is PENJUALAN_ONLINE
  IF v_order.member_id IS NOT NULL THEN
    SELECT id INTO v_akun_pendapatan FROM public.accounts WHERE kode_akun = '4110';
    SELECT id INTO v_akun_hpp FROM public.accounts WHERE kode_akun = '5110';
  ELSE
    SELECT id INTO v_akun_pendapatan FROM public.accounts WHERE kode_akun = '4210';
    SELECT id INTO v_akun_hpp FROM public.accounts WHERE kode_akun = '5120';
  END IF;
  SELECT id INTO v_akun_persediaan FROM public.accounts WHERE kode_akun = '1310';
  SELECT id INTO v_akun_kas FROM public.accounts WHERE kode_akun = '1120'; -- Kas Bank untuk penerimaan order online

  INSERT INTO public.journal_entries (no_jurnal, tanggal, deskripsi, tipe, period_id, referensi)
  VALUES ('J-ORD-' || v_order.no_order, CURRENT_DATE, 'Selesai Pesanan Online ' || v_order.no_order, 'PENJUALAN', v_period_id, v_order.no_order)
  RETURNING id INTO v_journal_id;

  INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
  VALUES
    (v_journal_id, v_akun_kas, v_order.total_akhir, 0),
    (v_journal_id, v_akun_pendapatan, 0, v_order.total_akhir);

  IF v_total_hpp > 0 THEN
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, kredit)
    VALUES
      (v_journal_id, v_akun_hpp, v_total_hpp, 0),
      (v_journal_id, v_akun_persediaan, 0, v_total_hpp);
  END IF;

  RETURN json_build_object('success', true, 'message', 'Pesanan berhasil diselesaikan dan dijurnal.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. RLS Policies for online_orders (Members can only see their own orders)
ALTER TABLE public.online_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_order_items ENABLE ROW LEVEL SECURITY;

-- Admin & Kasir can see all
CREATE POLICY "admin_view_orders" ON public.online_orders
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.users u WHERE u.auth_id = auth.uid() AND u.role IN ('ADMIN', 'KASIR')
    )
  );

-- Members can see their own orders
CREATE POLICY "member_view_own_orders" ON public.online_orders
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.members m 
      JOIN public.users u ON u.auth_id = auth.uid()
      WHERE m.id = online_orders.member_id AND m.user_id = u.id
    )
  );

-- Anyone can INSERT (for guest checkout)
CREATE POLICY "anyone_can_place_order" ON public.online_orders
  FOR INSERT WITH CHECK (true);

-- Online order items: follow parent order's RLS
CREATE POLICY "admin_view_order_items" ON public.online_order_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.users u WHERE u.auth_id = auth.uid() AND u.role IN ('ADMIN', 'KASIR')
    )
  );

CREATE POLICY "member_view_own_order_items" ON public.online_order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.online_orders oo 
      JOIN public.members m ON m.id = oo.member_id
      JOIN public.users u ON u.auth_id = auth.uid() AND u.id = m.user_id
      WHERE oo.id = online_order_items.order_id
    )
  );

CREATE POLICY "anyone_can_insert_order_items" ON public.online_order_items
  FOR INSERT WITH CHECK (true);
