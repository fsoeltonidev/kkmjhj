import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { Download, Printer, Filter, CalendarDays, ChevronDown, ChevronRight, FileSpreadsheet } from 'lucide-react';
import { exportNeracaKomparatif } from '../../../lib/ExcelReportGenerator';

export default function LaporanPosisiKeuangan() {
  const [reportData, setReportData] = useState<any>({ asetLancar: [], asetTetap: [], kewajibanLancar: [], ekuitas: [] });
  const [prevReportData, setPrevReportData] = useState<any>({ asetLancar: [], asetTetap: [], kewajibanLancar: [], ekuitas: [] });
  const [curShu, setCurShu] = useState(0);
  const [prevShu, setPrevShu] = useState(0);
  const [loading, setLoading] = useState(false);
  const currentDatetime = new Date().toISOString().slice(0, 16);
  const [asOfDate, setAsOfDate] = useState(currentDatetime);

  // Group expand states
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    asetLancar: true,
    asetTetap: true,
    kewajiban: true,
    ekuitas: true
  });

  const toggleExpand = (key: string) => setExpanded(p => ({ ...p, [key]: !p[key] }));

  useEffect(() => {
    fetchNeraca();
  }, [asOfDate]);

  const setPreset = (preset: 'now' | 'end_month' | 'end_year' | 'all') => {
    const now = new Date();
    if (preset === 'all') {
      setAsOfDate('');
      return;
    }
    
    let target = new Date(now);
    
    if (preset === 'now') {
      target = now;
    } else if (preset === 'end_month') {
      target = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (preset === 'end_year') {
      target = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    }

    const pad = (n: number) => n.toString().padStart(2, '0');
    const localString = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
    
    setAsOfDate(localString);
  };

  async function fetchNeraca() {
    setLoading(true);

    const formatDt = (dt: string) => {
      if (!dt) return null;
      return new Date(dt).toISOString();
    };

    let eDate = asOfDate ? formatDt(asOfDate) : '2099-12-31T23:59:59Z';
    // For SHU (Laba/Rugi), start from Jan 1st of the selected year
    let sDate = asOfDate 
      ? new Date(new Date(asOfDate).getFullYear(), 0, 1).toISOString() 
      : '2000-01-01T00:00:00Z';

    const { data: curNeraca } = await supabase.rpc('get_neraca_report', {
      start_date: sDate,
      end_date: eDate
    });

    const { data: curLabaRugi } = await supabase.rpc('get_laba_rugi_report', {
      start_date: sDate,
      end_date: eDate
    });

    // Previous year
    let prevAsOfDate = '';
    if (asOfDate) {
      const d = new Date(asOfDate);
      d.setFullYear(d.getFullYear() - 1);
      prevAsOfDate = d.toISOString();
    } else {
      const d = new Date();
      d.setFullYear(d.getFullYear() - 1);
      prevAsOfDate = d.toISOString();
    }
    
    let prevSDate = new Date(new Date(prevAsOfDate).getFullYear(), 0, 1).toISOString();

    const { data: prevNeraca } = await supabase.rpc('get_neraca_report', {
      start_date: prevSDate,
      end_date: prevAsOfDate
    });

    const { data: prevLabaRugi } = await supabase.rpc('get_laba_rugi_report', {
      start_date: prevSDate,
      end_date: prevAsOfDate
    });

    const calcShu = (lrData: any[]) => {
      let sum = 0;
      if (lrData) {
        for (const acc of lrData) {
          if (acc.tipe === 'PENDAPATAN') sum += acc.saldo;
          else if (acc.tipe === 'BEBAN') sum -= acc.saldo; 
        }
      }
      return sum;
    };

    setCurShu(calcShu(curLabaRugi || []));
    setPrevShu(calcShu(prevLabaRugi || []));

      const formatData = (rpcData: any[]) => {
      const accounts = rpcData || [];
      return {
        asetLancar: accounts.filter(a => a.tipe === 'ASET' && !a.kode_akun.startsWith('15')).map(a => ({ ...a, balance: a.posisi_normal === 'K' ? -a.saldo : a.saldo })),
        asetTetap: accounts.filter(a => a.tipe === 'ASET' && a.kode_akun.startsWith('15')).map(a => ({ ...a, balance: a.posisi_normal === 'K' ? -a.saldo : a.saldo })),
        kewajibanLancar: accounts.filter(a => a.tipe === 'KEWAJIBAN').map(a => ({ ...a, balance: a.saldo })),
        ekuitas: accounts.filter(a => a.tipe === 'EKUITAS').map(a => ({ ...a, balance: a.saldo }))
      };
    };

    setReportData(formatData(curNeraca || []));
    setPrevReportData(formatData(prevNeraca || []));
    setLoading(false);
  }

  const sumGroup = (arr: any[]) => arr.reduce((acc, curr) => acc + curr.balance, 0);

  const curTotAsetLancar = sumGroup(reportData.asetLancar);
  const curTotAsetTetap = sumGroup(reportData.asetTetap);
  const curTotKewajiban = sumGroup(reportData.kewajibanLancar);
  const curTotEkuitas = sumGroup(reportData.ekuitas);
  const curTotAset = curTotAsetLancar + curTotAsetTetap;
  const curTotPasiva = curTotKewajiban + curTotEkuitas + curShu;

  const prevTotAsetLancar = sumGroup(prevReportData.asetLancar);
  const prevTotAsetTetap = sumGroup(prevReportData.asetTetap);
  const prevTotKewajiban = sumGroup(prevReportData.kewajibanLancar);
  const prevTotEkuitas = sumGroup(prevReportData.ekuitas);
  const prevTotAset = prevTotAsetLancar + prevTotAsetTetap;
  const prevTotPasiva = prevTotKewajiban + prevTotEkuitas + prevShu;

  const currentYear = asOfDate ? new Date(asOfDate).getFullYear().toString() : new Date().getFullYear().toString();
  const prevYear = (parseInt(currentYear) - 1).toString();

  const handleExportExcel = () => {
    exportNeracaKomparatif(currentYear, prevYear, reportData, prevReportData, curShu, prevShu);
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
              <CalendarDays className="w-5 h-5" />
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">Neraca Perbandingan</h2>
            <p className="text-muted-foreground mt-2 text-lg">Koperasi Konsumen Masjid Jami'e Harapan Jaya</p>
            <p className="text-sm font-medium text-primary mt-1 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              Tahun Buku {prevYear} vs {currentYear}
            </p>
          </div>

          <div className="flex flex-col gap-4 w-full md:w-auto print:hidden">
            {/* Date Filter */}
            <div className="bg-background/80 p-1.5 rounded-xl border border-border/50 flex flex-wrap items-center gap-1">
              <div className="relative group flex-1">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                  <Filter className="w-4 h-4"/>
                </div>
                <input 
                  type="datetime-local" 
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="w-full bg-transparent border-none focus:ring-0 text-sm py-2 pl-9 pr-4 text-foreground cursor-pointer"
                />
              </div>
              <div className="h-6 w-px bg-border/50 mx-1 hidden md:block"></div>
              <div className="flex gap-1 overflow-x-auto hide-scrollbar">
                {['now', 'end_month', 'end_year'].map((preset) => (
                  <button 
                    key={preset}
                    onClick={() => setPreset(preset as any)} 
                    className="px-3 py-2 text-xs font-medium rounded-lg bg-transparent hover:bg-secondary text-muted-foreground hover:text-foreground transition-all whitespace-nowrap"
                  >
                    {preset === 'now' ? 'Sekarang' : preset === 'end_month' ? 'Akhir Bulan' : 'Akhir Tahun'}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 w-full">
              <button 
                onClick={handleExportExcel}
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-green-500/10 text-green-600 hover:bg-green-500/20 rounded-xl font-medium transition-all text-sm"
              >
                <FileSpreadsheet className="w-4 h-4" />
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

      {/* Main Content */}
      <div className="max-w-7xl mx-auto">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <div className="relative">
              <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl animate-pulse"></div>
              <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin relative z-10"></div>
            </div>
            <p className="mt-4 text-sm font-medium text-muted-foreground animate-pulse">Memuat data neraca...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8">
            
            <div className="glass-panel rounded-3xl bg-card/40 backdrop-blur-md border border-border/50 overflow-hidden shadow-sm print:border-none print:shadow-none print:bg-transparent">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/20">
                      <th className="px-6 py-5 text-sm font-semibold text-muted-foreground">REKENING (ACCOUNT)</th>
                      <th className="px-6 py-5 text-sm font-semibold text-muted-foreground text-right w-48">TH. {prevYear}</th>
                      <th className="px-6 py-5 text-sm font-semibold text-muted-foreground text-right w-48 border-l border-border/50 bg-primary/5 text-primary">TH. {currentYear}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20 text-sm">
                    
                    {/* ASET LANCAR */}
                    <tr 
                      className="bg-muted/10 cursor-pointer hover:bg-muted/30 transition-colors group"
                      onClick={() => toggleExpand('asetLancar')}
                    >
                      <td colSpan={3} className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-1.5 rounded-md bg-background shadow-sm border border-border transition-transform duration-300 ${expanded.asetLancar ? 'rotate-90' : ''}`}>
                            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                          </div>
                          <span className="font-bold text-foreground">ASET LANCAR (CURRENT ASSETS)</span>
                        </div>
                      </td>
                    </tr>
                    {expanded.asetLancar && reportData.asetLancar.map((item: any, i: number) => (
                      <tr key={item.id} className="hover:bg-muted/20 transition-colors group">
                        <td className="px-6 py-3 pl-[4.5rem]">
                          <span className="text-muted-foreground group-hover:text-foreground transition-colors">{item.nama_akun}</span>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums text-muted-foreground">{prevReportData.asetLancar[i]?.balance.toLocaleString('id-ID')}</td>
                        <td className="px-6 py-3 text-right tabular-nums font-medium border-l border-border/50 bg-primary/5">{item.balance.toLocaleString('id-ID')}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/5 font-semibold">
                      <td className="px-6 py-4 pl-[4.5rem] text-foreground">Jumlah Aset Lancar</td>
                      <td className="px-6 py-4 text-right tabular-nums">{prevTotAsetLancar.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-right tabular-nums border-l border-border/50 bg-primary/10 text-primary">{curTotAsetLancar.toLocaleString('id-ID')}</td>
                    </tr>

                    {/* ASET TETAP */}
                    <tr 
                      className="bg-muted/10 cursor-pointer hover:bg-muted/30 transition-colors group"
                      onClick={() => toggleExpand('asetTetap')}
                    >
                      <td colSpan={3} className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-1.5 rounded-md bg-background shadow-sm border border-border transition-transform duration-300 ${expanded.asetTetap ? 'rotate-90' : ''}`}>
                            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                          </div>
                          <span className="font-bold text-foreground">ASET TIDAK LANCAR (NON CURRENT ASSETS)</span>
                        </div>
                      </td>
                    </tr>
                    {expanded.asetTetap && reportData.asetTetap.map((item: any, i: number) => (
                      <tr key={item.id} className="hover:bg-muted/20 transition-colors group">
                        <td className="px-6 py-3 pl-[4.5rem]">
                          <span className="text-muted-foreground group-hover:text-foreground transition-colors">{item.nama_akun}</span>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums text-muted-foreground">{prevReportData.asetTetap[i]?.balance.toLocaleString('id-ID')}</td>
                        <td className="px-6 py-3 text-right tabular-nums font-medium border-l border-border/50 bg-primary/5">{item.balance.toLocaleString('id-ID')}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/5 font-semibold">
                      <td className="px-6 py-4 pl-[4.5rem] text-foreground">Jumlah Aset Tidak Lancar</td>
                      <td className="px-6 py-4 text-right tabular-nums">{prevTotAsetTetap.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-right tabular-nums border-l border-border/50 bg-primary/10 text-primary">{curTotAsetTetap.toLocaleString('id-ID')}</td>
                    </tr>

                    {/* TOTAL ASET */}
                    <tr className="bg-primary text-primary-foreground">
                      <td className="px-6 py-5 text-base font-bold">JUMLAH ASET (TOTAL ASSETS)</td>
                      <td className="px-6 py-5 text-base font-bold text-right tabular-nums text-primary-foreground/90">{prevTotAset.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-5 text-base font-bold text-right tabular-nums bg-primary-foreground/10">{curTotAset.toLocaleString('id-ID')}</td>
                    </tr>

                    {/* KEWAJIBAN */}
                    <tr 
                      className="bg-rose-500/5 cursor-pointer hover:bg-rose-500/10 transition-colors group"
                      onClick={() => toggleExpand('kewajiban')}
                    >
                      <td colSpan={3} className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-1.5 rounded-md bg-background shadow-sm border border-rose-500/20 transition-transform duration-300 ${expanded.kewajiban ? 'rotate-90' : ''}`}>
                            <ChevronRight className="w-3.5 h-3.5 text-rose-500 group-hover:text-rose-600" />
                          </div>
                          <span className="font-bold text-rose-600 dark:text-rose-400">LIABILITAS LANCAR (CURRENT LIABILITIES)</span>
                        </div>
                      </td>
                    </tr>
                    {expanded.kewajiban && reportData.kewajibanLancar.map((item: any, i: number) => (
                      <tr key={item.id} className="hover:bg-muted/20 transition-colors group">
                        <td className="px-6 py-3 pl-[4.5rem]">
                          <span className="text-muted-foreground group-hover:text-foreground transition-colors">{item.nama_akun}</span>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums text-muted-foreground">{prevReportData.kewajibanLancar[i]?.balance.toLocaleString('id-ID')}</td>
                        <td className="px-6 py-3 text-right tabular-nums font-medium border-l border-border/50 bg-rose-500/5">{item.balance.toLocaleString('id-ID')}</td>
                      </tr>
                    ))}
                    <tr className="bg-rose-500/5 font-semibold text-rose-700 dark:text-rose-300">
                      <td className="px-6 py-4 pl-[4.5rem]">Jumlah Liabilitas Lancar</td>
                      <td className="px-6 py-4 text-right tabular-nums">{prevTotKewajiban.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-right tabular-nums border-l border-rose-500/20 bg-rose-500/10">{curTotKewajiban.toLocaleString('id-ID')}</td>
                    </tr>

                    {/* EKUITAS */}
                    <tr 
                      className="bg-emerald-500/5 cursor-pointer hover:bg-emerald-500/10 transition-colors group"
                      onClick={() => toggleExpand('ekuitas')}
                    >
                      <td colSpan={3} className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-1.5 rounded-md bg-background shadow-sm border border-emerald-500/20 transition-transform duration-300 ${expanded.ekuitas ? 'rotate-90' : ''}`}>
                            <ChevronRight className="w-3.5 h-3.5 text-emerald-500 group-hover:text-emerald-600" />
                          </div>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">ASET NETO (NET EQUITY)</span>
                        </div>
                      </td>
                    </tr>
                    {expanded.ekuitas && reportData.ekuitas.map((item: any, i: number) => (
                      <tr key={item.id} className="hover:bg-muted/20 transition-colors group">
                        <td className="px-6 py-3 pl-[4.5rem]">
                          <span className="text-muted-foreground group-hover:text-foreground transition-colors">{item.nama_akun}</span>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums text-muted-foreground">{prevReportData.ekuitas[i]?.balance.toLocaleString('id-ID')}</td>
                        <td className="px-6 py-3 text-right tabular-nums font-medium border-l border-border/50 bg-emerald-500/5">{item.balance.toLocaleString('id-ID')}</td>
                      </tr>
                    ))}
                    {expanded.ekuitas && (
                      <tr className="hover:bg-muted/20 transition-colors group">
                        <td className="px-6 py-3 pl-[4.5rem]">
                          <span className="text-muted-foreground group-hover:text-foreground transition-colors">Akumulasi Sisa SHU (Laba Tahun Berjalan)</span>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums text-muted-foreground">{prevShu.toLocaleString('id-ID')}</td>
                        <td className="px-6 py-3 text-right tabular-nums font-medium border-l border-border/50 bg-emerald-500/5">{curShu.toLocaleString('id-ID')}</td>
                      </tr>
                    )}
                    <tr className="bg-emerald-500/5 font-semibold text-emerald-700 dark:text-emerald-300">
                      <td className="px-6 py-4 pl-[4.5rem]">Jumlah Aset Neto</td>
                      <td className="px-6 py-4 text-right tabular-nums">{(prevTotEkuitas + prevShu).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-right tabular-nums border-l border-emerald-500/20 bg-emerald-500/10">{(curTotEkuitas + curShu).toLocaleString('id-ID')}</td>
                    </tr>

                    {/* TOTAL PASIVA */}
                    <tr className="bg-primary text-primary-foreground">
                      <td className="px-6 py-5 text-base font-bold">JUMLAH LIABILITAS DAN ASET NETO</td>
                      <td className="px-6 py-5 text-base font-bold text-right tabular-nums text-primary-foreground/90">{prevTotPasiva.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-5 text-base font-bold text-right tabular-nums bg-primary-foreground/10">{curTotPasiva.toLocaleString('id-ID')}</td>
                    </tr>

                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

