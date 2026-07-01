import { supabase } from './supabaseClient';

export class AccountingService {
  /**
   * Mendapatkan periode akuntansi aktif
   */
  static async getActivePeriod(tanggal: string) {
    const { data } = await supabase
      .from('accounting_periods')
      .select('id, fiscal_year_id')
      .lte('tanggal_mulai', tanggal)
      .gte('tanggal_selesai', tanggal)
      .eq('status', 'BUKA')
      .single();
    
    return data;
  }

  /**
   * Membuat Jurnal Otomatis untuk Transaksi POS
   * FIX PSAK #3: HPP kini menggunakan harga_beli_terakhir aktual dari tabel products,
   * bukan estimasi 70%. Jika harga_beli_terakhir belum tersedia, fallback ke 70%.
   */
  static async journalizeSale(sale: any, items: any[], kasirId: number) {
    const period = await this.getActivePeriod(sale.tanggal.split('T')[0]);
    if (!period) throw new Error('Periode akuntansi belum dibuka untuk tanggal transaksi ini');

    // Ambil harga beli aktual tiap produk untuk kalkulasi HPP yang akurat
    const productIds = items.map(i => i.product_id).filter(Boolean);
    let hargaBeliMap: Record<number, number> = {};
    if (productIds.length > 0) {
      const { data: prodData } = await supabase
        .from('products')
        .select('id, harga_beli_terakhir')
        .in('id', productIds);
      if (prodData) {
        for (const p of prodData) {
          hargaBeliMap[p.id] = p.harga_beli_terakhir || 0;
        }
      }
    }

    // Hitung HPP: Gunakan harga beli aktual * qty, fallback 70% jika data tidak tersedia
    const totalHPP = items.reduce((sum, item) => {
      const hargaBeli = hargaBeliMap[item.product_id];
      if (hargaBeli && hargaBeli > 0) {
        return sum + (hargaBeli * item.qty);
      }
      // Fallback: estimasi 70% dari subtotal jika harga beli belum di-input
      return sum + (item.subtotal * 0.7);
    }, 0);

    // 1. Dapatkan referensi akun dari COA
    const { data: accounts } = await supabase.from('accounts').select('id, kode_akun').in('kode_akun', [
      '1120', // Kas Bank / Kas Kasir
      '1310', // Persediaan
      '2120', // Simpanan Sukarela (Hutang)
      '4110', // Penjualan ke Anggota
      '4210', // Penjualan ke Umum
      '5110', // HPP Anggota
      '5120'  // HPP Umum
    ]);

    const getAccountId = (kode: string) => accounts?.find(a => a.kode_akun === kode)?.id;

    // Header Jurnal
    const { data: journal } = await supabase.from('journal_entries').insert({
      no_jurnal: `JV-POS-${sale.no_transaksi}`,
      tanggal: sale.tanggal.split('T')[0],
      period_id: period.id,
      tipe: 'AUTO_JUAL',
      keterangan: `Penjualan Kasir POS #${sale.no_transaksi}`,
      referensi_tipe: 'SALE',
      referensi_id: sale.id,
      total_debit: sale.total_bayar + totalHPP,
      total_kredit: sale.total_bayar + totalHPP,
      created_by: kasirId
    }).select().single();

    if (!journal) throw new Error('Gagal membuat header jurnal');

    const isMember = !!sale.member_id;
    const accountPenjualan = getAccountId(isMember ? '4110' : '4210');
    const accountHpp = getAccountId(isMember ? '5110' : '5120');
    const accountDebitSales = getAccountId(sale.pay_with_saving ? '2120' : '1120');

    const lines = [
      // Debit: Kas atau Simpanan (Penerimaan/Pemotongan Pembayaran)
      {
        journal_id: journal.id,
        account_id: accountDebitSales,
        debit: sale.total_bayar,
        kredit: 0,
        keterangan: sale.pay_with_saving ? 'Pemotongan Simpanan Penjualan' : 'Penerimaan Kas Penjualan'
      },
      // Kredit: Penjualan
      {
        journal_id: journal.id,
        account_id: accountPenjualan,
        debit: 0,
        kredit: sale.total_bayar,
        keterangan: 'Pendapatan Penjualan'
      },
      // Debit: HPP (menggunakan harga beli aktual)
      {
        journal_id: journal.id,
        account_id: accountHpp,
        debit: totalHPP,
        kredit: 0,
        keterangan: 'Harga Pokok Penjualan (Aktual)'
      },
      // Kredit: Persediaan
      {
        journal_id: journal.id,
        account_id: getAccountId('1310'),
        debit: 0,
        kredit: totalHPP,
        keterangan: 'Pengurangan Persediaan'
      }
    ];

    await supabase.from('journal_lines').insert(lines);
  }

  /**
   * Membuat Jurnal Otomatis untuk Simpanan (Setoran & Penarikan)
   * FIX PSAK #5: Simpanan Pokok & Wajib dikreditkan ke akun Ekuitas (3100/3200),
   * Simpanan Sukarela tetap di Kewajiban (2120) — sesuai SAK ETAP Koperasi.
   */
  static async journalizeSaving(trx: any, _memberId: number, adminId: number) {
    const period = await this.getActivePeriod(trx.tanggal_efektif);
    if (!period) throw new Error('Periode akuntansi belum dibuka');

    const { data: accounts } = await supabase.from('accounts').select('id, kode_akun').in('kode_akun', [
      '1120', // Kas Bank
      '3100', // Simpanan Pokok (Ekuitas)
      '3200', // Simpanan Wajib (Ekuitas)
      '2120'  // Simpanan Sukarela (Kewajiban)
    ]);

    const getAccountId = (kode: string) => accounts?.find(a => a.kode_akun === kode)?.id;
    const isDeposit = trx.tipe === 'SETOR';

    // Tentukan akun lawan berdasarkan jenis simpanan
    // Simpanan Pokok → Ekuitas (3100)
    // Simpanan Wajib → Ekuitas (3200)
    // Simpanan Sukarela → Kewajiban (2120)
    let akunSimpanan = '2120'; // default Sukarela
    if (trx.jenis_simpanan === 'POKOK') akunSimpanan = '3100';
    else if (trx.jenis_simpanan === 'WAJIB') akunSimpanan = '3200';

    const { data: journal } = await supabase.from('journal_entries').insert({
      no_jurnal: `JV-SAV-${trx.no_transaksi}`,
      tanggal: trx.tanggal_efektif,
      period_id: period.id,
      tipe: 'AUTO_SIMPAN',
      keterangan: `${isDeposit ? 'Setoran' : 'Penarikan'} Simpanan ${trx.jenis_simpanan || 'SUKARELA'} #${trx.no_transaksi}`,
      referensi_tipe: 'SAVING_TRX',
      referensi_id: trx.id,
      total_debit: trx.nominal,
      total_kredit: trx.nominal,
      created_by: adminId
    }).select().single();

    if (!journal) return;

    const lines = isDeposit ? [
      {
        journal_id: journal.id,
        account_id: getAccountId('1120'),
        debit: trx.nominal,
        kredit: 0,
        keterangan: 'Penerimaan Setoran Kas'
      },
      {
        journal_id: journal.id,
        account_id: getAccountId(akunSimpanan),
        debit: 0,
        kredit: trx.nominal,
        keterangan: `Simpanan ${trx.jenis_simpanan || 'Sukarela'} Anggota Bertambah`
      }
    ] : [
      {
        journal_id: journal.id,
        account_id: getAccountId(akunSimpanan),
        debit: trx.nominal,
        kredit: 0,
        keterangan: `Simpanan ${trx.jenis_simpanan || 'Sukarela'} Anggota Berkurang`
      },
      {
        journal_id: journal.id,
        account_id: getAccountId('1120'),
        debit: 0,
        kredit: trx.nominal,
        keterangan: 'Pengeluaran Kas Penarikan'
      }
    ];

    await supabase.from('journal_lines').insert(lines);
  }

  /**
   * Membuat Jurnal Otomatis untuk Pembelian Barang (Purchase)
   * FIX: Pembelian ke Hutang Usaha (2110) jika kredit, bukan langsung potong Kas
   * (mengikuti matching principle — beban baru dicatat ketika sudah terjadi)
   */
  static async journalizePurchase(po: any, adminId: number) {
    const period = await this.getActivePeriod(po.tanggal_po);
    if (!period) throw new Error('Periode akuntansi belum dibuka');

    const { data: accounts } = await supabase.from('accounts').select('id, kode_akun').in('kode_akun', [
      '1120', // Kas Bank
      '1310', // Persediaan Barang
      '2110', // Hutang Usaha (untuk pembelian kredit)
    ]);

    const getAccountId = (kode: string) => accounts?.find(a => a.kode_akun === kode)?.id;
    
    // Tentukan lawan akun: Kas jika tunai, Hutang Usaha jika kredit
    const isKredit = po.is_kredit || false;
    const akunLawan = isKredit ? '2110' : '1120';

    const { data: journal } = await supabase.from('journal_entries').insert({
      no_jurnal: `JV-PO-${po.no_po}`,
      tanggal: po.tanggal_po,
      period_id: period.id,
      tipe: 'AUTO_BELI',
      keterangan: `Pembelian Persediaan (PO: ${po.no_po}) - ${isKredit ? 'Kredit' : 'Tunai'}`,
      referensi_tipe: 'PURCHASE',
      referensi_id: po.id,
      total_debit: po.total_akhir,
      total_kredit: po.total_akhir,
      created_by: adminId
    }).select().single();

    if (!journal) return;

    const lines = [
      {
        journal_id: journal.id,
        account_id: getAccountId('1310'),
        debit: po.total_akhir,
        kredit: 0,
        keterangan: 'Penambahan Persediaan Barang'
      },
      {
        journal_id: journal.id,
        account_id: getAccountId(akunLawan),
        debit: 0,
        kredit: po.total_akhir,
        keterangan: isKredit ? 'Hutang Pembelian ke Supplier' : 'Pembayaran Kas Pembelian'
      }
    ];

    await supabase.from('journal_lines').insert(lines);
  }

  /**
   * Jurnal Penyesuaian Penyusutan Aset Tetap (Depreciation Adjustment)
   * FIX PSAK #4: Harus dijalankan setiap akhir bulan oleh Admin.
   * Metode: Garis Lurus (Straight-Line)
   */
  static async journalizeDepreciation(tanggal: string, nilaiPenyusutan: number, adminId: number) {
    const period = await this.getActivePeriod(tanggal);
    if (!period) throw new Error('Periode akuntansi belum dibuka untuk tanggal ini');

    const { data: accounts } = await supabase.from('accounts').select('id, kode_akun').in('kode_akun', [
      '6130', // Beban Penyusutan
      '1590', // Akumulasi Penyusutan Aset Tetap
    ]);

    const getAccountId = (kode: string) => accounts?.find(a => a.kode_akun === kode)?.id;

    const noJurnal = `JV-DEP-${tanggal.replace(/-/g, '')}`;

    const { data: journal } = await supabase.from('journal_entries').insert({
      no_jurnal: noJurnal,
      tanggal,
      period_id: period.id,
      tipe: 'KOREKSI',
      keterangan: `Jurnal Penyesuaian Penyusutan Aset Tetap - ${tanggal}`,
      total_debit: nilaiPenyusutan,
      total_kredit: nilaiPenyusutan,
      created_by: adminId
    }).select().single();

    if (!journal) throw new Error('Gagal membuat jurnal penyusutan');

    await supabase.from('journal_lines').insert([
      {
        journal_id: journal.id,
        account_id: getAccountId('6130'),
        debit: nilaiPenyusutan,
        kredit: 0,
        keterangan: 'Beban Penyusutan Aset Tetap Bulan Ini'
      },
      {
        journal_id: journal.id,
        account_id: getAccountId('1590'),
        debit: 0,
        kredit: nilaiPenyusutan,
        keterangan: 'Akumulasi Penyusutan Aset Tetap'
      }
    ]);

    return journal;
  }

  /**
   * JURNAL PENUTUP (CLOSING ENTRY) — FIX PSAK #2
   * Menutup semua akun nominal (Pendapatan & Beban) ke akun SHU Belum Dibagi (3400)
   * di akhir periode. Harus dijalankan 1x per tahun buku.
   */
  static async performClosingEntry(tahun: number, adminId: number): Promise<{ success: boolean; shu: number }> {
    const tanggalTutup = `${tahun}-12-31`;
    const period = await this.getActivePeriod(tanggalTutup);
    if (!period) throw new Error(`Periode Desember ${tahun} belum dibuka`);

    // Ambil semua akun Pendapatan dan Beban
    const { data: accounts } = await supabase
      .from('accounts')
      .select('id, kode_akun, nama_akun, tipe, posisi_normal')
      .in('tipe', ['PENDAPATAN', 'BEBAN']);

    if (!accounts) throw new Error('Gagal mengambil data akun');

    // Ambil semua journal lines untuk tahun ini
    const { data: lines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, kredit, journal_entries!inner(is_posted, tanggal, tipe)')
      .eq('journal_entries.is_posted', true)
      .gte('journal_entries.tanggal', `${tahun}-01-01`)
      .lte('journal_entries.tanggal', tanggalTutup)
      .neq('journal_entries.tipe', 'CLOSING'); // Jangan ambil closing entry sebelumnya

    if (!lines) throw new Error('Gagal mengambil data jurnal');

    // Hitung saldo per akun
    const balances: Record<number, number> = {};
    for (const line of lines) {
      if (!balances[line.account_id]) balances[line.account_id] = 0;
      const acc = accounts.find(a => a.id === line.account_id);
      if (acc) {
        if (acc.posisi_normal === 'K') {
          balances[line.account_id] += (line.kredit - line.debit);
        } else {
          balances[line.account_id] += (line.debit - line.kredit);
        }
      }
    }

    // Hitung SHU = Total Pendapatan - Total Beban
    let totalPendapatan = 0;
    let totalBeban = 0;
    for (const acc of accounts) {
      const bal = balances[acc.id] || 0;
      if (acc.tipe === 'PENDAPATAN') totalPendapatan += bal;
      if (acc.tipe === 'BEBAN') totalBeban += bal;
    }
    const shu = totalPendapatan - totalBeban;

    // Ambil akun SHU Belum Dibagi (3400) & semua akun nominal
    const { data: allAccounts } = await supabase
      .from('accounts')
      .select('id, kode_akun')
      .in('kode_akun', ['3400', ...accounts.map(a => a.kode_akun)]);

    const getAccountId = (kode: string) => allAccounts?.find(a => a.kode_akun === kode)?.id;

    const totalNominal = Math.abs(totalPendapatan) + Math.abs(totalBeban);
    const { data: journal } = await supabase.from('journal_entries').insert({
      no_jurnal: `JV-CLOSING-${tahun}`,
      tanggal: tanggalTutup,
      period_id: period.id,
      tipe: 'CLOSING',
      keterangan: `Jurnal Penutup Akhir Tahun Buku ${tahun}`,
      total_debit: totalNominal,
      total_kredit: totalNominal,
      created_by: adminId
    }).select().single();

    if (!journal) throw new Error('Gagal membuat jurnal penutup');

    // Buat closing lines: nol-kan semua akun nominal, selisih ke SHU Belum Dibagi
    const closingLines: any[] = [];

    for (const acc of accounts) {
      const bal = balances[acc.id] || 0;
      if (bal === 0) continue;

      if (acc.tipe === 'PENDAPATAN') {
        // Debit pendapatan untuk nol-kan
        closingLines.push({
          journal_id: journal.id,
          account_id: acc.id,
          debit: bal,
          kredit: 0,
          keterangan: `Penutupan akun ${acc.nama_akun}`
        });
      } else if (acc.tipe === 'BEBAN') {
        // Kredit beban untuk nol-kan
        closingLines.push({
          journal_id: journal.id,
          account_id: acc.id,
          debit: 0,
          kredit: bal,
          keterangan: `Penutupan akun ${acc.nama_akun}`
        });
      }
    }

    // Masukkan SHU bersih ke akun 3400 SHU Belum Dibagi
    const akunShuId = getAccountId('3400');
    if (akunShuId) {
      if (shu >= 0) {
        // Laba: Kredit SHU Belum Dibagi
        closingLines.push({
          journal_id: journal.id,
          account_id: akunShuId,
          debit: 0,
          kredit: shu,
          keterangan: `SHU Bersih Tahun ${tahun} dipindahkan ke Ekuitas`
        });
      } else {
        // Rugi: Debit SHU Belum Dibagi
        closingLines.push({
          journal_id: journal.id,
          account_id: akunShuId,
          debit: Math.abs(shu),
          kredit: 0,
          keterangan: `Rugi Tahun ${tahun} dipindahkan ke Ekuitas`
        });
      }
    }

    await supabase.from('journal_lines').insert(closingLines);

    return { success: true, shu };
  }
}
