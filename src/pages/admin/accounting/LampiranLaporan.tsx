import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { Printer, Filter } from 'lucide-react';

export default function LampiranLaporan() {
  const [loading, setLoading] = useState(false);
  const [asOfDate, setAsOfDate] = useState('');
  
  const [lampiranData, setLampiranData] = useState<{
    lampiran1: Record<string, any[]>,
    lampiran2: Record<string, any[]>
  }>({
    lampiran1: {},
    lampiran2: {}
  });

  useEffect(() => {
    fetchLampiran();
  }, [asOfDate]);

  async function fetchLampiran() {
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
      .select('account_id, debit, kredit, journal_entries!inner(is_posted, tanggal)')
      .eq('journal_entries.is_posted', true);

    if (asOfDate) {
      query = query.lte('journal_entries.tanggal', asOfDate);
    }

    const { data: journalLines } = await query;

    if (!journalLines) {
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

    const mapAccounts = (prefix: string) => {
      return accounts.filter(a => a.kode_akun.startsWith(prefix)).map(a => ({
        ...a,
        balance: balances[a.id] || 0
      })).filter(a => a.balance !== 0);
    };

    setLampiranData({
      lampiran1: {
        'Kas dan Setara Kas': mapAccounts('11'),
        'Piutang Usaha': mapAccounts('12'),
        'Persediaan Barang': mapAccounts('13'),
        'Inventaris Toko & Kantor': mapAccounts('15'),
        'Hutang / Simpanan Sukarela': mapAccounts('21'),
        'Simpanan Anggota': mapAccounts('31'),
      },
      lampiran2: {
        'Penjualan Bersih': mapAccounts('41'),
        'Harga Pokok Penjualan': mapAccounts('51'),
        'Biaya Penjualan, Umum, Administrasi': mapAccounts('61'),
        'Pendapatan Lain-lain': mapAccounts('71'),
        'Biaya Lain-lain': mapAccounts('81'),
      }
    });

    setLoading(false);
  }

  const currentYear = asOfDate ? new Date(asOfDate).getFullYear().toString() : new Date().getFullYear().toString();

  const handlePrint = () => {
    window.print();
  };

  const renderLampiranSection = (title: string, data: Record<string, any[]>) => (
    <div className="mb-10">
      <h3 className="text-xl font-bold text-primary mb-4 pb-2 border-b-2 border-primary/20">{title}</h3>
      {Object.entries(data).map(([groupName, items]) => {
        if (items.length === 0) return null;
        const total = items.reduce((sum, item) => sum + item.balance, 0);
        return (
          <div key={groupName} className="mb-6 page-break-inside-avoid">
            <h4 className="font-bold text-foreground mb-2">{groupName}</h4>
            <div className="bg-card/40 border border-border/50 rounded-xl overflow-hidden print:border-none print:bg-transparent">
              <table className="w-full text-sm text-left">
                <tbody>
                  {items.map(item => (
                    <tr key={item.id} className="border-b border-border/30 last:border-0 hover:bg-muted/30">
                      <td className="py-2 px-4 w-24 text-muted-foreground font-mono">{item.kode_akun}</td>
                      <td className="py-2 px-4 text-foreground">{item.nama_akun}</td>
                      <td className="py-2 px-4 text-right w-40">Rp {item.balance.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  <tr className="bg-primary/5 font-bold text-primary">
                    <td colSpan={2} className="py-3 px-4">Total {groupName}</td>
                    <td className="py-3 px-4 text-right">Rp {total.toLocaleString('id-ID')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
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
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">Lampiran Laporan Keuangan</h2>
            <p className="text-muted-foreground mt-2 text-lg">Koperasi Konsumen Masjid Jami'e Harapan Jaya</p>
            <p className="text-sm font-medium text-primary mt-1 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              Tahun Buku {currentYear}
            </p>
          </div>

          <div className="flex flex-col gap-4 w-full md:w-auto print:hidden">
            {/* Date Filter */}
            <div className="bg-background/80 p-1.5 rounded-xl border border-border/50 flex flex-wrap items-center gap-1">
              <div className="relative group flex-1 min-w-[200px]">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                </div>
                <input 
                  title="Per Tanggal"
                  type="date" 
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="w-full bg-transparent border-none focus:ring-0 text-sm py-2 pl-9 pr-2 text-foreground cursor-pointer"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 w-full">
              <button 
                onClick={handlePrint}
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm hover:shadow rounded-xl font-medium transition-all text-sm"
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
          <p className="mt-4 text-sm font-medium text-muted-foreground animate-pulse">Memuat lampiran...</p>
        </div>
      ) : (
        <div className="max-w-4xl mx-auto print:max-w-none">
          {renderLampiranSection('Lampiran 1 - Neraca', lampiranData.lampiran1)}
          {renderLampiranSection('Lampiran 2 - Laba / Rugi', lampiranData.lampiran2)}
        </div>
      )}
    </div>
  );
}
