import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';

import { Download, Printer, Filter } from 'lucide-react';
import { exportSumberPenggunaanDana } from '../../../lib/ExcelReportGenerator';

export default function LaporanArusKas() {
  const [loading, setLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  const [reportData, setReportData] = useState({
    shuTahunIni: 0,
    asetNetoAwal: 0,
    kenaikanSimpanan: 0,
    pembayaranSHU: 0,
    asetNetoAkhir: 0
  });

  useEffect(() => {
    fetchArusKas();
  }, [startDate, endDate]);

  async function fetchArusKas() {
    setLoading(true);

    const { data: accounts } = await supabase
      .from('accounts')
      .select('id, kode_akun, nama_akun, tipe, posisi_normal')
      .order('kode_akun');

    if (!accounts || accounts.length === 0) {
      setLoading(false);
      return;
    }

    let query = supabase
      .from('journal_lines')
      .select('account_id, debit, kredit, journal_entries!inner(is_posted, created_at, keterangan)')
      .eq('journal_entries.is_posted', true);

    if (startDate) query = query.gte('journal_entries.created_at', startDate);
    if (endDate) query = query.lte('journal_entries.created_at', endDate);

    const { data: journalLines } = await query;

    // Previous year
    let prevStartDate = '';
    let prevEndDate = '';
    if (startDate) {
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() - 1);
      prevStartDate = d.toISOString().split('T')[0];
    }
    if (endDate) {
      const d = new Date(endDate);
      d.setFullYear(d.getFullYear() - 1);
      prevEndDate = d.toISOString().split('T')[0];
    } else {
      const d = new Date();
      d.setFullYear(d.getFullYear() - 1);
      prevEndDate = d.toISOString().split('T')[0];
    }

    let prevQuery = supabase
      .from('journal_lines')
      .select('account_id, debit, kredit, journal_entries!inner(is_posted, created_at)')
      .eq('journal_entries.is_posted', true);
      
    if (prevStartDate) prevQuery = prevQuery.gte('journal_entries.created_at', prevStartDate);
    if (prevEndDate) prevQuery = prevQuery.lte('journal_entries.created_at', prevEndDate);

    const { data: prevJournalLines } = await prevQuery;

    if (!journalLines || !prevJournalLines) {
      setLoading(false);
      return;
    }

    const calcShu = (lines: any[]) => {
      let sum = 0;
      for (const line of lines) {
        const acc = accounts.find(a => a.id === line.account_id);
        if (acc) {
          if (acc.tipe === 'PENDAPATAN') sum += (line.kredit - line.debit);
          if (acc.tipe === 'BEBAN') sum -= (line.debit - line.kredit);
        }
      }
      return sum;
    };

    const calcEkuitas = (lines: any[]) => {
      let sum = 0;
      for (const line of lines) {
        const acc = accounts.find(a => a.id === line.account_id);
        if (acc && acc.tipe === 'EKUITAS') {
          sum += (line.kredit - line.debit);
        }
      }
      return sum;
    };

    // Calculate pembagian SHU by finding debits to Ekuitas accounts that are described as SHU distribution
    // Alternatively, for simplicity since no standard way, we just assume 0 or look at specific account
    // We'll leave it as 0 for now as an assumption unless specified in journal
    let pembayaranSHU = 0;
    // (Optional: loop journalLines to find Pembagian SHU)

    const shuTahunIni = calcShu(journalLines);
    const prevShu = calcShu(prevJournalLines);
    
    const curEkuitas = calcEkuitas(journalLines);
    const prevEkuitas = calcEkuitas(prevJournalLines);

    const asetNetoAwal = prevEkuitas + prevShu;
    const kenaikanSimpanan = curEkuitas - prevEkuitas;
    const asetNetoAkhir = asetNetoAwal - pembayaranSHU + shuTahunIni + kenaikanSimpanan;

    setReportData({
      shuTahunIni,
      asetNetoAwal,
      kenaikanSimpanan,
      pembayaranSHU,
      asetNetoAkhir
    });
    setLoading(false);
  }

  const currentYear = endDate ? new Date(endDate).getFullYear().toString() : new Date().getFullYear().toString();
  const prevYear = (parseInt(currentYear) - 1).toString();

  const handleExportExcel = () => {
    exportSumberPenggunaanDana(currentYear, prevYear, reportData.shuTahunIni, reportData.asetNetoAwal, reportData.kenaikanSimpanan, reportData.pembayaranSHU);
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
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">Laporan Arus Kas</h2>
            <p className="text-muted-foreground mt-2 text-lg">Koperasi Konsumen Masjid Jami'e Harapan Jaya</p>
            <p className="text-sm font-medium text-primary mt-1 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              Tahun Buku {currentYear}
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
          
          <div className="glass-panel rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 overflow-hidden print:border-none print:shadow-none print:bg-transparent">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-primary/5 text-muted-foreground text-sm uppercase print:bg-transparent print:text-foreground">
                  <th className="px-6 py-4 font-semibold border-b border-border/50">AKUN (ACCOUNT)</th>
                  <th className="px-6 py-4 font-semibold border-b border-border/50 w-48 text-right">{currentYear}</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                <tr>
                  <td colSpan={2} className="px-6 pt-6 pb-2 font-bold text-primary">Sumber Dana :</td>
                </tr>
                <tr className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-2 pl-10 text-muted-foreground">SHU Sebelum Pajak</td>
                  <td className="px-6 py-2 text-right">{reportData.shuTahunIni.toLocaleString('id-ID')}</td>
                </tr>
                <tr className="bg-primary/5 font-bold">
                  <td className="px-6 py-3 pl-10">Jumlah Sumber Dana Operasional</td>
                  <td className="px-6 py-3 text-right">{reportData.shuTahunIni.toLocaleString('id-ID')}</td>
                </tr>

                <tr>
                  <td colSpan={2} className="px-6 pt-6 pb-2 font-bold text-rose-500">Penggunaan Dana :</td>
                </tr>
                <tr className="bg-rose-500/5 font-bold">
                  <td className="px-6 py-3 pl-10">Jumlah Penggunaan Dana</td>
                  <td className="px-6 py-3 text-right">0</td>
                </tr>

                <tr className="bg-emerald-500/10 font-bold text-emerald-600">
                  <td className="px-6 py-4">Kelebihan / (Kekurangan) Kas dan Setara Kas Operasional Usaha</td>
                  <td className="px-6 py-4 text-right">{reportData.shuTahunIni.toLocaleString('id-ID')}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="glass-panel rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 overflow-hidden print:border-none print:shadow-none print:bg-transparent mt-8">
            <div className="bg-primary/10 px-6 py-4 border-b border-primary/20">
              <h3 className="font-bold text-primary">LAPORAN ARUS ASET NETO (EQUITY)</h3>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-primary/5 text-muted-foreground text-sm uppercase print:bg-transparent print:text-foreground">
                  <th className="px-6 py-4 font-semibold border-b border-border/50">AKUN (ACCOUNT)</th>
                  <th className="px-6 py-4 font-semibold border-b border-border/50 w-40 text-right">{currentYear}</th>
                  <th className="px-6 py-4 font-semibold border-b border-border/50 w-40 text-right">{prevYear}</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                <tr className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3 text-muted-foreground">Jumlah Aset Neto</td>
                  <td className="px-6 py-3 text-right">{reportData.asetNetoAwal.toLocaleString('id-ID')}</td>
                  <td className="px-6 py-3 text-right">0</td>
                </tr>
                <tr className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3 text-rose-500">Dikurangi Pembayaran SHU</td>
                  <td className="px-6 py-3 text-right text-rose-500">{(reportData.pembayaranSHU > 0 ? -reportData.pembayaranSHU : 0).toLocaleString('id-ID')}</td>
                  <td className="px-6 py-3 text-right text-rose-500">0</td>
                </tr>
                <tr className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3 text-emerald-600">Ditambah SHU Tahun Berjalan</td>
                  <td className="px-6 py-3 text-right text-emerald-600">{reportData.shuTahunIni.toLocaleString('id-ID')}</td>
                  <td className="px-6 py-3 text-right text-emerald-600">0</td>
                </tr>
                <tr className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3 text-emerald-600">Ditambah Kenaikan Simpanan Anggota</td>
                  <td className="px-6 py-3 text-right text-emerald-600">{reportData.kenaikanSimpanan.toLocaleString('id-ID')}</td>
                  <td className="px-6 py-3 text-right text-emerald-600">0</td>
                </tr>
                <tr className="bg-primary font-bold text-primary-foreground print:bg-transparent print:text-foreground print:border-y-2 print:border-x-0">
                  <td className="px-6 py-4 text-base">JUMLAH ASET NETO (TOTAL EQUITY)</td>
                  <td className="px-6 py-4 text-right text-base">{reportData.asetNetoAkhir.toLocaleString('id-ID')}</td>
                  <td className="px-6 py-4 text-right text-base">0</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
