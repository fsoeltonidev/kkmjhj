CREATE OR REPLACE FUNCTION process_yearly_closing(
  p_tahun INT,
  p_user_id INT
) RETURNS JSONB AS $$
DECLARE
  v_fiscal_year_id BIGINT;
  v_period_id BIGINT;
  v_journal_id BIGINT;
  v_total_pendapatan NUMERIC := 0;
  v_total_beban NUMERIC := 0;
  v_shu NUMERIC := 0;
  v_account_shu_id BIGINT;
  v_record RECORD;
BEGIN
  -- 1. Check if the fiscal year exists and is open
  SELECT id INTO v_fiscal_year_id FROM fiscal_years WHERE tahun = p_tahun AND status = 'BUKA';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Tahun fiskal ' || p_tahun || ' tidak ditemukan atau sudah ditutup');
  END IF;

  -- Get any open period for this year to attach the journal to, preferably December
  SELECT id INTO v_period_id FROM accounting_periods WHERE fiscal_year_id = v_fiscal_year_id AND bulan = 12 LIMIT 1;
  IF v_period_id IS NULL THEN
    SELECT id INTO v_period_id FROM accounting_periods WHERE fiscal_year_id = v_fiscal_year_id LIMIT 1;
  END IF;

  -- 2. Find SHU account (3400)
  SELECT id INTO v_account_shu_id FROM accounts WHERE kode_akun = '3400';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akun SHU Belum Dibagi (3400) tidak ditemukan');
  END IF;

  -- 3. Calculate sum of balances for all PENDAPATAN and BEBAN accounts for this year
  -- We exclude 'TUTUP_BUKU' entries just in case it was run before or something, but actually we just sum all
  -- Let's create the journal header first
  INSERT INTO journal_entries (
    no_jurnal, tanggal, period_id, tipe, keterangan, 
    total_debit, total_kredit, is_posted, created_by, created_at
  ) VALUES (
    'CL-' || p_tahun || '-001', 
    (p_tahun || '-12-31')::DATE, 
    v_period_id, 
    'TUTUP_BUKU', 
    'Jurnal Penutup Tahun ' || p_tahun, 
    0, 0, true, p_user_id, NOW()
  ) RETURNING id INTO v_journal_id;

  -- 4. Process PENDAPATAN
  FOR v_record IN 
    SELECT a.id, a.nama_akun, 
           SUM(jl.kredit - jl.debit) as balance
    FROM journal_lines jl
    JOIN journal_entries je ON jl.journal_id = je.id
    JOIN accounts a ON jl.account_id = a.id
    WHERE a.tipe = 'PENDAPATAN' 
      AND EXTRACT(YEAR FROM je.tanggal) = p_tahun
      AND je.is_posted = true
      AND je.tipe != 'TUTUP_BUKU'
    GROUP BY a.id, a.nama_akun
  LOOP
    v_total_pendapatan := v_total_pendapatan + v_record.balance;
    -- Pendapatan normalnya Kredit, di-nol-kan dengan Debit
    INSERT INTO journal_lines (journal_id, account_id, debit, kredit, keterangan)
    VALUES (v_journal_id, v_record.id, v_record.balance, 0, 'Tutup Pendapatan ' || v_record.nama_akun);
  END LOOP;

  -- 5. Process BEBAN
  FOR v_record IN 
    SELECT a.id, a.nama_akun, 
           SUM(jl.debit - jl.kredit) as balance
    FROM journal_lines jl
    JOIN journal_entries je ON jl.journal_id = je.id
    JOIN accounts a ON jl.account_id = a.id
    WHERE a.tipe = 'BEBAN' 
      AND EXTRACT(YEAR FROM je.tanggal) = p_tahun
      AND je.is_posted = true
      AND je.tipe != 'TUTUP_BUKU'
    GROUP BY a.id, a.nama_akun
  LOOP
    v_total_beban := v_total_beban + v_record.balance;
    -- Beban normalnya Debit, di-nol-kan dengan Kredit
    INSERT INTO journal_lines (journal_id, account_id, debit, kredit, keterangan)
    VALUES (v_journal_id, v_record.id, 0, v_record.balance, 'Tutup Beban ' || v_record.nama_akun);
  END LOOP;

  v_shu := v_total_pendapatan - v_total_beban;

  -- 6. Insert SHU line
  IF v_shu > 0 THEN
    -- Profit (Credit SHU)
    INSERT INTO journal_lines (journal_id, account_id, debit, kredit, keterangan)
    VALUES (v_journal_id, v_account_shu_id, 0, v_shu, 'Laba Bersih Tahun ' || p_tahun);
  ELSIF v_shu < 0 THEN
    -- Loss (Debit SHU)
    INSERT INTO journal_lines (journal_id, account_id, debit, kredit, keterangan)
    VALUES (v_journal_id, v_account_shu_id, ABS(v_shu), 0, 'Rugi Bersih Tahun ' || p_tahun);
  END IF;

  -- Update Journal Totals
  UPDATE journal_entries
  SET total_debit = (SELECT SUM(debit) FROM journal_lines WHERE journal_id = v_journal_id),
      total_kredit = (SELECT SUM(kredit) FROM journal_lines WHERE journal_id = v_journal_id)
  WHERE id = v_journal_id;

  -- 7. Close fiscal year and periods
  UPDATE accounting_periods SET status = 'TUTUP', closed_by = p_user_id, closed_at = NOW() 
  WHERE fiscal_year_id = v_fiscal_year_id AND status = 'BUKA';

  UPDATE fiscal_years SET status = 'TUTUP', closed_by = p_user_id, closed_at = NOW()
  WHERE id = v_fiscal_year_id;

  RETURN jsonb_build_object('success', true, 'message', 'Tahun ' || p_tahun || ' berhasil ditutup. Laba Bersih: ' || v_shu);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$ LANGUAGE plpgsql;
