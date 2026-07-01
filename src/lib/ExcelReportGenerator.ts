import * as XLSX from 'xlsx';

const DIVISIONS = [
  { id: 'konsolidasi', name: 'KONSOLIDASI' },
  { id: 'retail', name: 'RETAIL' },
  { id: 'sapi', name: 'PENGADAAN SAPI' },
  { id: 'kantin', name: 'KANTIN / PKS' },
  { id: 'konsumen', name: 'BRG KONSUMEN' }
];

export const exportLabaRugiKomparatif = (
  currentYear: string,
  prevYear: string,
  currentData: { pendapatan: any[], hpp: any[], beban: any[] },
  prevData: { pendapatan: any[], hpp: any[], beban: any[] }
) => {
  const sumGroup = (arr: any[], div: string) => arr.reduce((acc, curr) => {
    if (div === 'konsolidasi') return acc + curr.balance;
    return curr.division === div ? acc + curr.balance : acc;
  }, 0);

  const getDivisionSums = (groupName: 'pendapatan' | 'hpp' | 'beban', isPrev: boolean) => {
    const data = isPrev ? prevData[groupName] : currentData[groupName];
    const sums: Record<string, number> = {};
    DIVISIONS.forEach(div => {
      sums[div.id] = sumGroup(data, div.id);
    });
    return sums;
  };

  const curPend = getDivisionSums('pendapatan', false);
  const curHpp = getDivisionSums('hpp', false);
  const curBeban = getDivisionSums('beban', false);
  
  const prevPend = getDivisionSums('pendapatan', true);
  const prevHpp = getDivisionSums('hpp', true);
  const prevBeban = getDivisionSums('beban', true);

  const headerRow1 = ['KETERANGAN'];
  const headerRow2 = [''];

  DIVISIONS.forEach(div => {
    headerRow1.push(div.name, '');
    headerRow2.push(`TH. ${prevYear}`, `TH. ${currentYear}`);
  });

  const getBal = (arr: any[], id: string, div: string) => {
    const account = arr.find((a: any) => a.id === id);
    if (!account) return 0;
    if (div === 'konsolidasi') return account.balance;
    return account.division === div ? account.balance : 0;
  };

  const wsData: any[][] = [
    ['LAPORAN LABA / RUGI ( INCOME STATEMENT )'],
    [`KOPERASI KONSUMEN MANDIRI MJHJ TAHUN ${prevYear} DAN ${currentYear}`],
    [],
    headerRow1,
    headerRow2,
    ['1. PENJUALAN BERSIH ( Net Sales )']
  ];

  currentData.pendapatan.forEach(item => {
    const row = [item.nama_akun];
    DIVISIONS.forEach(div => {
      row.push(getBal(prevData.pendapatan, item.id, div.id), getBal(currentData.pendapatan, item.id, div.id));
    });
    wsData.push(row);
  });

  const totalPendapatanRow: (string | number)[] = ['Total Penjualan'];
  DIVISIONS.forEach(div => {
    totalPendapatanRow.push(prevPend[div.id], curPend[div.id]);
  });
  wsData.push(totalPendapatanRow, []);

  wsData.push(['2. HARGA POKOK BARANG TERJUAL (COGS)']);
  currentData.hpp.forEach(item => {
    const row = [item.nama_akun];
    DIVISIONS.forEach(div => {
      row.push(getBal(prevData.hpp, item.id, div.id), getBal(currentData.hpp, item.id, div.id));
    });
    wsData.push(row);
  });

  const totalHppRow: (string | number)[] = ['Jumlah Harga Pokok Barang Yang Terjual'];
  DIVISIONS.forEach(div => {
    totalHppRow.push(prevHpp[div.id], curHpp[div.id]);
  });
  wsData.push(totalHppRow, []);

  const labaKotorRow: (string | number)[] = ['LABA KOTOR ( Gross Profit )'];
  DIVISIONS.forEach(div => {
    labaKotorRow.push(prevPend[div.id] - prevHpp[div.id], curPend[div.id] - curHpp[div.id]);
  });
  wsData.push(labaKotorRow, []);

  wsData.push(['3. BIAYA PENJUALAN, UMUM DAN ADMINISTRASI']);
  currentData.beban.forEach(item => {
    const row = [item.nama_akun];
    DIVISIONS.forEach(div => {
      row.push(getBal(prevData.beban, item.id, div.id), getBal(currentData.beban, item.id, div.id));
    });
    wsData.push(row);
  });

  const totalBebanRow: (string | number)[] = ['Jumlah Beban Operasional'];
  DIVISIONS.forEach(div => {
    totalBebanRow.push(prevBeban[div.id], curBeban[div.id]);
  });
  wsData.push(totalBebanRow, []);

  const labaOpsRow: (string | number)[] = ['LABA OPERASIONAL ( OPERATING PROFIT )'];
  DIVISIONS.forEach(div => {
    labaOpsRow.push(prevPend[div.id] - prevHpp[div.id] - prevBeban[div.id], curPend[div.id] - curHpp[div.id] - curBeban[div.id]);
  });
  wsData.push(labaOpsRow, []);

  wsData.push(['4. PENDAPATAN / BIAYA LAIN-LAIN']);
  const emptyRow1: (string | number)[] = ['Biaya Lain-lain ( Other Expenses )'];
  const emptyRow2: (string | number)[] = ['Pendapatan Lain-lain ( Other Income )'];
  const emptyRow3: (string | number)[] = ['Infaq Keuntungan Penjualan Sapi Qurban'];
  DIVISIONS.forEach(() => {
    emptyRow1.push(0, 0);
    emptyRow2.push(0, 0);
    emptyRow3.push(0, 0);
  });
  wsData.push(emptyRow1, emptyRow2, emptyRow3, []);

  const shuBersihRow: (string | number)[] = ['LABA HASIL USAHA SEBELUM PAJAK ( SHU BEFORE TAX )'];
  DIVISIONS.forEach(div => {
    shuBersihRow.push(prevPend[div.id] - prevHpp[div.id] - prevBeban[div.id], curPend[div.id] - curHpp[div.id] - curBeban[div.id]);
  });
  wsData.push(shuBersihRow);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [{ wch: 45 }];
  DIVISIONS.forEach(() => ws['!cols']?.push({ wch: 15 }, { wch: 15 }));
  
  // Merge division headers
  ws['!merges'] = [];
  let colIndex = 1;
  DIVISIONS.forEach(() => {
    ws['!merges']?.push({ s: { r: 3, c: colIndex }, e: { r: 3, c: colIndex + 1 } });
    colIndex += 2;
  });

  XLSX.utils.book_append_sheet(wb, ws, "Laba Rugi Komparatif");
  XLSX.writeFile(wb, `Laba_Rugi_Komparatif_${prevYear}_${currentYear}.xlsx`);
};

export const exportNeracaKomparatif = (
  currentYear: string,
  prevYear: string,
  currentData: { asetLancar: any[], asetTetap: any[], kewajibanLancar: any[], ekuitas: any[] },
  prevData: { asetLancar: any[], asetTetap: any[], kewajibanLancar: any[], ekuitas: any[] },
  curShu: number,
  prevShu: number
) => {
  const sumGroup = (arr: any[]) => arr.reduce((acc, curr) => acc + curr.balance, 0);

  const curTotAsetLancar = sumGroup(currentData.asetLancar);
  const curTotAsetTetap = sumGroup(currentData.asetTetap);
  const curTotKewajiban = sumGroup(currentData.kewajibanLancar);
  const curTotEkuitas = sumGroup(currentData.ekuitas);
  
  const prevTotAsetLancar = sumGroup(prevData.asetLancar);
  const prevTotAsetTetap = sumGroup(prevData.asetTetap);
  const prevTotKewajiban = sumGroup(prevData.kewajibanLancar);
  const prevTotEkuitas = sumGroup(prevData.ekuitas);

  const wb = XLSX.utils.book_new();
  const wsData = [
    ['NERACA PERBANDINGAN'],
    ['(COMPARATIVE BALANCE SHEET)'],
    ['KOPERASI KONSUMEN MANDIRI MASJID JAMIE HARAPAN JAYA '],
    [`Tahun Buku ${prevYear} dan ${currentYear}`],
    [],
    ['ASET (ASSETS)', null, 'Dalam Rupiah'],
    ['Rekening (Account)', 'Lampiran', prevYear, currentYear],
    ['ASET LANCAR (CURRENT ASSETS)'],
    ['Kas dan Setara Kas', 'Lampiran 1 No.1', prevData.asetLancar.find(a => a.kode_akun === '1100')?.balance || 0, currentData.asetLancar.find(a => a.kode_akun === '1100')?.balance || 0],
    ['Piutang Usaha', 'Lampiran 1 No.2', prevData.asetLancar.find(a => a.kode_akun === '1200')?.balance || 0, currentData.asetLancar.find(a => a.kode_akun === '1200')?.balance || 0],
    ['Persediaan Barang', 'Lampiran 1 No.4', prevData.asetLancar.find(a => a.kode_akun === '1300')?.balance || 0, currentData.asetLancar.find(a => a.kode_akun === '1300')?.balance || 0],
    ['Jumlah Aset Lancar (Total Current Assets)', null, prevTotAsetLancar, curTotAsetLancar],
    [],
    ['ASET TIDAK LANCAR (NON CURRENT ASSETS) :'],
    ['Inventaris Toko & Kantor', null, prevData.asetTetap.find(a => a.kode_akun === '1500')?.balance || 0, currentData.asetTetap.find(a => a.kode_akun === '1500')?.balance || 0],
    ['Jumlah Aset Tidak Lancar (Total Non Current Assets)', 'Lampiran 1 No.5', prevTotAsetTetap, curTotAsetTetap],
    ['JUMLAH ASET (TOTAL ASSETS)', null, prevTotAsetLancar + prevTotAsetTetap, curTotAsetLancar + curTotAsetTetap],
    [],
    ['LIABILITAS & ASET NETO (TOTAL EQUITY AND LIABILITIES) '],
    ['LIABILITAS LANCAR (CURRENT LIABILITIES) :'],
    ['Hutang Anggota / Simpanan Sukarela', null, prevData.kewajibanLancar.find(a => a.kode_akun === '2100')?.balance || 0, currentData.kewajibanLancar.find(a => a.kode_akun === '2100')?.balance || 0],
    ['JUMLAH LIABILITAS LANCAR (TOTAL CURRENT LIABILITIES)', null, prevTotKewajiban, curTotKewajiban],
    [],
    ['ASET NETO (NET EQUITY) :'],
    ['Simpanan Anggota', 'Lampiran No.10', prevTotEkuitas, curTotEkuitas],
    ['Akumulasi Sisa SHU ', 'Lampiran 1 No.11', prevShu, curShu],
    ['JUMLAH ASET NETO (TOTAL EQUITY)', null, prevTotEkuitas + prevShu, curTotEkuitas + curShu],
    ['JUMLAH LIABILITAS DAN ASET NETO (TOTAL EQUITY AND LIABILITIES)', null, prevTotKewajiban + prevTotEkuitas + prevShu, curTotKewajiban + curTotEkuitas + curShu]
  ];

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [{ wch: 45 }, { wch: 20 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, ws, "Neraca");
  XLSX.writeFile(wb, `Neraca_Komparatif_${prevYear}_${currentYear}.xlsx`);
};

export const exportSumberPenggunaanDana = (
  currentYear: string,
  prevYear: string,
  shuTahunIni: number,
  asetNetoAwal: number,
  kenaikanSimpanan: number,
  pembayaranSHU: number
) => {
  const asetNetoAkhir = asetNetoAwal - pembayaranSHU + shuTahunIni + kenaikanSimpanan;

  const wb = XLSX.utils.book_new();
  const wsData = [
    ['LAPORAN SUMBER DAN PENGUNAAN DANA (STATEMENT SOURCES AND USED OF FUND)'],
    ['KOPERASI KONSUMEN MANDIRI MJHJ '],
    [],
    [null, 'dalam Rupiah'],
    ['AKUN (ACCOUNT)', currentYear],
    ['Sumber Dana :'],
    ['SHU Sebelum Pajak ', shuTahunIni],
    ['Jumlah Sumber Dana Operasional', shuTahunIni],
    [],
    ['Penggunaan Dana : '],
    ['Jumlah Penggunaan Dana', 0],
    ['Kelebihan / (Kekurangan) Kas dan Setara Kas Operasional Usaha', shuTahunIni],
    [],
    ['LAPORAN ARUS ASET NETO (EQUITY) ', 'dalam Rupiah'],
    ['AKUN (ACCOUNT)', currentYear, prevYear],
    ['Jumlah Aset Neto ', asetNetoAwal, 0],
    ['Dikurangi Pembayaran SHU ', -pembayaranSHU, 0],
    ['Ditambah SHU Tahun Berjalan', shuTahunIni, 0],
    ['Ditambah Kenaikan Simpanan Anggota', kenaikanSimpanan, 0],
    ['JUMLAH ASET NETO (TOTAL EQUITY)', asetNetoAkhir, 0]
  ];

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [{ wch: 55 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, ws, "Sumber_Dana_dan_Modal");
  XLSX.writeFile(wb, `Sumber_Dana_Modal_${currentYear}.xlsx`);
};
