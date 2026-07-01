import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';

export default function LaporanNeracaAwal() {
  const [reportData, setReportData] = useState<any>({ aset: [], kewajiban: [], ekuitas: [] });
  const [loading, setLoading] = useState(true);
  const [totalAset, setTotalAset] = useState(0);
  const [totalPasiva, setTotalPasiva] = useState(0);
  
  // Default ke 1 Januari tahun berjalan jam 00:00
  const [tanggalCutoff, setTanggalCutoff] = useState(`${new Date().getFullYear()}-01-01T00:00`);

  useEffect(() => {
    fetchNeracaAwal();
  }, [tanggalCutoff]);

  async function fetchNeracaAwal() {
    setLoading(true);

    const { data: accounts } = await supabase
      .from('accounts')
      .select('id, kode_akun, nama_akun, tipe, posisi_normal')
      .in('tipe', ['ASET', 'KEWAJIBAN', 'EKUITAS'])
      .order('kode_akun');

    // Ambil jurnal hanya sampai tanggal cutoff
    const { data: journalLines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, kredit, journal_entries!inner(is_posted, created_at)')
      .eq('journal_entries.is_posted', true)
      .lte('journal_entries.created_at', tanggalCutoff);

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

    const aset = accounts.filter(a => a.tipe === 'ASET').map(a => ({ ...a, balance: balances[a.id] || 0 }));
    const kewajiban = accounts.filter(a => a.tipe === 'KEWAJIBAN').map(a => ({ ...a, balance: balances[a.id] || 0 }));
    const ekuitas = accounts.filter(a => a.tipe === 'EKUITAS').map(a => ({ ...a, balance: balances[a.id] || 0 }));

    const sumAset = aset.reduce((acc, curr) => acc + curr.balance, 0);
    const sumPasiva = kewajiban.reduce((acc, curr) => acc + curr.balance, 0) + ekuitas.reduce((acc, curr) => acc + curr.balance, 0);

    setReportData({ aset, kewajiban, ekuitas });
    setTotalAset(sumAset);
    setTotalPasiva(sumPasiva);
    setLoading(false);
  }

  const renderAccountGroup = (title: string, accounts: any[]) => (
    <div className="mb-6">
      <h3 className="font-bold text-foreground border-b border-border/50 pb-2 mb-3">{title}</h3>
      <div className="space-y-3">
        {accounts.map(acc => (
          <div key={acc.id} className="flex justify-between text-sm">
            <span className="text-muted-foreground">{acc.kode_akun} - {acc.nama_akun}</span>
            <span className="font-medium text-foreground">Rp {acc.balance.toLocaleString('id-ID')}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between font-bold text-foreground border-t border-border/50 mt-3 pt-3">
        <span>Total {title}</span>
        <span>Rp {accounts.reduce((sum, a) => sum + a.balance, 0).toLocaleString('id-ID')}</span>
      </div>
    </div>
  );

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
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">Laporan Neraca Awal</h2>
            <p className="text-muted-foreground mt-2 text-lg">Koperasi Konsumen Masjid Jami'e Harapan Jaya</p>
            <p className="text-sm font-medium text-primary mt-1 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              Menampilkan posisi keuangan pada awal periode
            </p>
          </div>

          <div className="flex flex-col gap-4 w-full md:w-auto print:hidden">
            {/* Date Filter */}
            <div className="bg-background/80 p-1.5 rounded-xl border border-border/50 flex flex-wrap items-center gap-1">
              <div className="relative group flex-1 min-w-[200px]">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
                </div>
                <input 
                  title="Waktu Cut-off"
                  type="datetime-local" 
                  value={tanggalCutoff}
                  onChange={(e) => setTanggalCutoff(e.target.value)}
                  className="w-full bg-transparent border-none focus:ring-0 text-sm py-2 pl-9 pr-2 text-foreground cursor-pointer"
                />
              </div>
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Aset */}
          <div className="glass-panel p-6 rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border/50">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-primary tracking-tight">Aset</h2>
            </div>
            
            {renderAccountGroup('Aset Lancar & Tetap', reportData.aset)}
            
            <div className="flex justify-between font-bold text-lg text-primary mt-8 pt-6 border-t-2 border-primary/20">
              <span>TOTAL ASET AWAL</span>
              <span>Rp {totalAset.toLocaleString('id-ID')}</span>
            </div>
          </div>

          {/* Kewajiban & Ekuitas */}
          <div className="glass-panel p-6 rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border/50">
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4z" />
                  <path fillRule="evenodd" d="M18 9H2v5a2 2 0 002 2h12a2 2 0 002-2V9zM4 13a1 1 0 011-1h1a1 1 0 110 2H5a1 1 0 01-1-1zm5-1a1 1 0 100 2h1a1 1 0 100-2H9z" clipRule="evenodd" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-emerald-600 tracking-tight">Kewajiban & Ekuitas</h2>
            </div>

            {renderAccountGroup('Kewajiban', reportData.kewajiban)}
            <div className="my-6"></div>
            {renderAccountGroup('Ekuitas', reportData.ekuitas)}

            <div className="flex justify-between font-bold text-lg text-emerald-600 mt-8 pt-6 border-t-2 border-emerald-500/20">
              <span>TOTAL PASIVA AWAL</span>
              <span>Rp {totalPasiva.toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
