import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import * as XLSX from 'xlsx';
import { Download, Printer, Filter } from 'lucide-react';

export default function LaporanPerubahanModal() {
  const [reportData, setReportData] = useState<any>({ ekuitas: [], shuBersih: 0 });
  const [loading, setLoading] = useState(false);
  const [totalEkuitas, setTotalEkuitas] = useState(0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    fetchPerubahanModal();
  }, [startDate, endDate]);

  async function fetchPerubahanModal() {
    setLoading(true);

    const { data: accounts } = await supabase
      .from('accounts')
      .select('id, kode_akun, nama_akun, tipe, posisi_normal')
      .in('tipe', ['EKUITAS', 'PENDAPATAN', 'BEBAN'])
      .order('kode_akun');

    let query = supabase
      .from('journal_lines')
      .select('account_id, debit, kredit, journal_entries!inner(is_posted, created_at)')
      .eq('journal_entries.is_posted', true);

    if (startDate) query = query.gte('journal_entries.created_at', startDate);
    if (endDate) query = query.lte('journal_entries.created_at', endDate);

    const { data: journalLines } = await query;

    if (!accounts || !journalLines) {
      setLoading(false);
      return;
    }

    const balances: Record<number, number> = {};
    for (const line of journalLines) {
      if (!balances[line.account_id]) balances[line.account_id] = 0;
      const acc = accounts.find(a => a.id === line.account_id);
      if (acc) {
        if (acc.posisi_normal === 'D') {
          balances[line.account_id] += (line.debit - line.kredit);
        } else {
          balances[line.account_id] += (line.kredit - line.debit);
        }
      }
    }

    // 1. Ekuitas Awal / Saldo Ekuitas
    const ekuitas = accounts
      .filter(a => a.tipe === 'EKUITAS')
      .map(a => ({ ...a, balance: balances[a.id] || 0 }));
      
    const sumEkuitas = ekuitas.reduce((acc, curr) => acc + curr.balance, 0);

    // 2. SHU Berjalan (Pendapatan - HPP - Beban)
    const pendapatan = accounts.filter(a => a.tipe === 'PENDAPATAN').map(a => balances[a.id] || 0).reduce((a, b) => a + b, 0);
    const bebanHpp = accounts.filter(a => a.tipe === 'BEBAN').map(a => balances[a.id] || 0).reduce((a, b) => a + b, 0);
    const shuBersih = pendapatan - bebanHpp;

    setReportData({ ekuitas, shuBersih });
    setTotalEkuitas(sumEkuitas + shuBersih);
    setLoading(false);
  }

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ['LAPORAN PERUBAHAN MODAL'],
      ['Koperasi Konsumen Masjid Jami\'e Harapan Jaya'],
      [`Periode: ${startDate || 'Awal'} s.d ${endDate || 'Sekarang'}`],
      [],
      ['KOMPONEN MODAL & EKUITAS', '', 'SALDO (Rp)'],
      ...reportData.ekuitas.map((a: any) => [a.kode_akun, a.nama_akun, a.balance]),
      ['SISA HASIL USAHA (SHU) BERJALAN', 'Laba Bersih', reportData.shuBersih],
      [],
      ['MODAL AKHIR', '', totalEkuitas]
    ];

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 25 }, { wch: 30 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws, "Perubahan_Modal");
    XLSX.writeFile(wb, `Perubahan_Modal_${startDate || 'Awal'}_${endDate || 'Akhir'}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen p-4 md:p-8 animate-in fade-in slide-in-from-bottom-4 duration-700 font-sans bg-background">
      
      {/* Header Section */}
      <div className="max-w-7xl mx-auto mb-8 relative">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-transparent to-transparent rounded-3xl -z-10 blur-xl"></div>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 bg-card/40 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-border/50 shadow-sm">
          <div>
            <div className="inline-flex items-center justify-center p-2 bg-primary/10 rounded-xl mb-4 text-primary">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">Laporan Perubahan Modal</h2>
            <p className="text-muted-foreground mt-2 text-lg">Koperasi Konsumen Masjid Jami'e Harapan Jaya</p>
            <p className="text-sm font-medium text-primary mt-1 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              Periode: {startDate ? new Date(startDate).toLocaleString('id-ID') : 'Awal'} s.d {endDate ? new Date(endDate).toLocaleString('id-ID') : 'Sekarang'}
            </p>
          </div>

          <div className="flex flex-col gap-4 w-full md:w-auto print:hidden">
            {/* Date Filter */}
            <div className="bg-background/80 p-1.5 rounded-xl border border-border/50 flex flex-wrap items-center gap-1">
              <div className="relative group flex-1 min-w-[150px]">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                  <Filter className="w-4 h-4"/>
                </div>
                <input 
                  title="Dari Waktu"
                  type="datetime-local" 
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-transparent border-none focus:ring-0 text-sm py-2 pl-9 pr-2 text-foreground cursor-pointer"
                />
              </div>
              <div className="h-6 w-px bg-border/50 mx-1 hidden md:block"></div>
              <div className="relative group flex-1 min-w-[150px]">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                  <Filter className="w-4 h-4"/>
                </div>
                <input 
                  title="Sampai Waktu"
                  type="datetime-local" 
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-transparent border-none focus:ring-0 text-sm py-2 pl-9 pr-2 text-foreground cursor-pointer"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 w-full">
              <button 
                onClick={handleExportExcel}
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-green-500/10 text-green-600 hover:bg-green-500/20 rounded-xl font-medium transition-all text-sm"
              >
                <Download className="w-4 h-4" />
                <span>Export Excel</span>
              </button>
              <button 
                onClick={handlePrint}
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm hover:shadow rounded-xl font-medium transition-all text-sm"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak PDF</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-32 print:hidden">
          <div className="relative">
            <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl animate-pulse"></div>
            <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin relative z-10"></div>
          </div>
          <p className="mt-4 text-sm font-medium text-muted-foreground animate-pulse">Memuat laporan...</p>
        </div>
      ) : (
        <div className="max-w-4xl mx-auto space-y-8 print:max-w-none">
          
          <div className="glass-panel p-6 rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 print:border-none print:shadow-none print:p-0 print:bg-transparent">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border/50">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M10.394 2.08a1 1 0 00-.788 0l-7 3a1 1 0 000 1.84L5.25 8.051a.999.999 0 01.356-.257l4-1.714a1 1 0 11.788 1.838L7.667 9.088l1.94.831a1 1 0 00.787 0l7-3a1 1 0 000-1.838l-7-3zM3.31 9.397L5 10.12v4.102a8.969 8.969 0 00-1.05-.174 1 1 0 01-.89-.89 11.115 11.115 0 01.25-3.762zM9.3 16.573A9.026 9.026 0 007 14.935v-3.957l1.818.78a3 3 0 002.364 0l5.508-2.361a11.026 11.026 0 01.25 3.762 1 1 0 01-.89.89 8.968 8.968 0 00-5.35 2.524 1 1 0 01-1.4 0zM6 18a1 1 0 001-1v-2.065a8.935 8.935 0 00-2-.712V17a1 1 0 001 1z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-primary tracking-tight">Komponen Modal & Ekuitas</h2>
            </div>
            
            <div className="space-y-3 pl-2">
              {reportData.ekuitas.map((acc: any) => (
                <div key={acc.id} className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{acc.kode_akun} - {acc.nama_akun}</span>
                  <span className="font-medium text-foreground">Rp {acc.balance.toLocaleString('id-ID')}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel p-6 rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 print:border-none print:shadow-none print:p-0 print:bg-transparent">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border/50">
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M12 7a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0V8.414l-4.293 4.293a1 1 0 01-1.414 0L8 10.414l-4.293 4.293a1 1 0 01-1.414-1.414l5-5a1 1 0 011.414 0L11 10.586 14.586 7H12z" clipRule="evenodd" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-emerald-600 tracking-tight">Sisa Hasil Usaha (SHU) Berjalan</h2>
            </div>
            
            <div className="flex justify-between text-sm pl-2">
              <span className="text-muted-foreground">SHU Tahun Berjalan (Laba Bersih)</span>
              <span className="font-medium text-emerald-600">Rp {reportData.shuBersih.toLocaleString('id-ID')}</span>
            </div>
          </div>

          <div className="flex justify-between items-center text-xl font-bold text-primary-foreground bg-primary p-6 rounded-2xl shadow-md mt-8 print:bg-transparent print:text-foreground print:border-y-2 print:border-x-0 print:rounded-none print:shadow-none">
            <span>MODAL AKHIR</span>
            <span>Rp {totalEkuitas.toLocaleString('id-ID')}</span>
          </div>

        </div>
      )}
    </div>
  );
}
