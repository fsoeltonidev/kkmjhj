import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';

import { Download, Printer, Filter } from 'lucide-react';
import { exportLabaRugiKomparatif } from '../../../lib/ExcelReportGenerator';

const DIVISIONS = [
  { id: 'konsolidasi', name: 'KONSOLIDASI' },
  { id: 'retail', name: 'RETAIL' },
  { id: 'sapi', name: 'PENGADAAN SAPI' },
  { id: 'kantin', name: 'KANTIN / PKS' },
  { id: 'konsumen', name: 'BRG KONSUMEN' }
];

function getDivisionFromKode(kode: string) {
  if (!kode) return 'konsolidasi';
  // 411, 412, 511, 512 -> Retail
  if (kode.startsWith('411') || kode.startsWith('412') || kode.startsWith('511') || kode.startsWith('512')) return 'retail';
  // 413, 513 -> Sapi
  if (kode.startsWith('413') || kode.startsWith('513')) return 'sapi';
  // 414, 514 -> Kantin
  if (kode.startsWith('414') || kode.startsWith('514')) return 'kantin';
  // 415, 515 -> Barang Konsumen
  if (kode.startsWith('415') || kode.startsWith('515')) return 'konsumen';
  
  return 'konsolidasi'; // Default if not mapped
}

export default function LaporanHasilUsaha() {
  const [reportData, setReportData] = useState<any>({ pendapatan: [], hpp: [], beban: [] });
  const [prevReportData, setPrevReportData] = useState<any>({ pendapatan: [], hpp: [], beban: [] });
  const [loading, setLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [activeTab, setActiveTab] = useState('konsolidasi');

  useEffect(() => {
    fetchLabaRugi();
  }, [startDate, endDate]);

  const setPreset = (preset: 'today' | 'week' | 'month' | 'year' | 'all') => {
    const now = new Date();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    
    let start = new Date(now);
    let end = new Date(now);
    
    if (preset === 'today') {
      start.setHours(0,0,0,0);
      end.setHours(23,59,59,999);
    } else if (preset === 'week') {
      const day = now.getDay() || 7;
      start.setDate(now.getDate() - day + 1);
      start.setHours(0,0,0,0);
      end.setHours(23,59,59,999);
    } else if (preset === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (preset === 'year') {
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    }

    const toLocalString = (date: Date) => {
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };

    setStartDate(toLocalString(start));
    setEndDate(toLocalString(end));
  };

  async function fetchLabaRugi() {
    setLoading(true);

    const formatDt = (dt: string) => {
      if (!dt) return null;
      return new Date(dt).toISOString();
    };

    let sDate = startDate ? formatDt(startDate) : '2000-01-01T00:00:00Z';
    let eDate = endDate ? formatDt(endDate) : '2099-12-31T23:59:59Z';

    const { data: curData } = await supabase.rpc('get_laba_rugi_report', {
      start_date: sDate,
      end_date: eDate
    });

    let prevStartDate = '2000-01-01T00:00:00Z';
    let prevEndDate = '2099-12-31T23:59:59Z';
    
    if (startDate) {
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() - 1);
      prevStartDate = d.toISOString();
    }
    if (endDate) {
      const d = new Date(endDate);
      d.setFullYear(d.getFullYear() - 1);
      prevEndDate = d.toISOString();
    } else {
      const d = new Date();
      d.setFullYear(d.getFullYear() - 1);
      prevEndDate = d.toISOString();
    }

    const { data: prevData } = await supabase.rpc('get_laba_rugi_report', {
      start_date: prevStartDate,
      end_date: prevEndDate
    });

    const formatData = (rpcData: any[]) => {
      const accounts = rpcData || [];
      return {
        pendapatan: accounts.filter(a => a.tipe === 'PENDAPATAN').map(a => ({ ...a, balance: a.saldo, division: getDivisionFromKode(a.kode_akun) })),
        hpp: accounts.filter(a => a.tipe === 'BEBAN' && a.kode_akun.startsWith('5')).map(a => ({ ...a, balance: a.saldo, division: getDivisionFromKode(a.kode_akun) })),
        beban: accounts.filter(a => a.tipe === 'BEBAN' && a.kode_akun.startsWith('6')).map(a => ({ ...a, balance: a.saldo, division: getDivisionFromKode(a.kode_akun) }))
      };
    };

    setReportData(formatData(curData || []));
    setPrevReportData(formatData(prevData || []));
    setLoading(false);
  }

  const sumGroup = (arr: any[], div: string) => arr.reduce((acc, curr) => {
    if (div === 'konsolidasi') return acc + curr.balance; // konsolidasi is the total of all
    return curr.division === div ? acc + curr.balance : acc;
  }, 0);

  const getBal = (arr: any[], id: string, div: string) => {
    const account = arr.find((a: any) => a.id === id);
    if (!account) return 0;
    if (div === 'konsolidasi') return account.balance;
    if (account.division === div) return account.balance;
    // For non-mapped accounts (like Beban Operasional), should they appear in divisions?
    // By PSAK strict rules, operational expenses might only be consolidated unless specifically mapped.
    // Let's assume if it's not mapped to a division, it's 0 for that division, except konsolidasi.
    return 0;
  };

  const getDivisionSums = (groupName: 'pendapatan' | 'hpp' | 'beban', isPrev: boolean) => {
    const data = isPrev ? prevReportData[groupName] : reportData[groupName];
    const sums: Record<string, number> = {};
    DIVISIONS.forEach(div => {
      sums[div.id] = sumGroup(data, div.id);
    });
    return sums;
  };

  const currentYear = endDate ? new Date(endDate).getFullYear().toString() : new Date().getFullYear().toString();
  const prevYear = (parseInt(currentYear) - 1).toString();

  const handleExportExcel = () => {
    exportLabaRugiKomparatif(currentYear, prevYear, reportData, prevReportData);
  };

  const handlePrint = () => {
    window.print();
  };

  const renderHeaders = () => (
    <>
      <tr className="bg-slate-100 text-slate-500 text-[10px] font-bold uppercase print:bg-transparent print:text-black border-y border-slate-200">
        <th className="px-4 py-3 font-semibold border-r border-slate-200 w-64" rowSpan={2}>KETERANGAN</th>
        {DIVISIONS.map(div => (
          <th key={div.id} colSpan={2} className={`px-4 py-2 font-semibold border-r border-slate-200 text-center tracking-wider bg-slate-50 ${div.id === activeTab ? '' : 'hidden print:table-cell'}`}>
            {div.name}
          </th>
        ))}
      </tr>
      <tr className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase print:bg-transparent print:text-black border-b border-slate-200">
        {DIVISIONS.map(div => (
          <td key={div.id + '_cols'} className={`p-0 border-r border-slate-200 ${div.id === activeTab ? '' : 'hidden print:table-cell'}`}>
            <div className="flex w-full">
              <div className="w-1/2 px-2 py-2 text-right border-r border-slate-200">TH. {prevYear}</div>
              <div className="w-1/2 px-2 py-2 text-right text-emerald-700 bg-emerald-50/50">TH. {currentYear}</div>
            </div>
          </td>
        ))}
      </tr>
    </>
  );

  const renderDataRows = (groupKey: 'pendapatan' | 'hpp' | 'beban') => {
    return reportData[groupKey].map((item: any) => (
      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-100/50 text-[11px] print:text-[10px]">
        <td className="px-4 py-2 border-r border-slate-200 text-slate-700 font-medium">
          {item.kode_akun} - {item.nama_akun}
        </td>
        {DIVISIONS.map(div => (
          <td key={div.id} className={`p-0 border-r border-slate-200 ${div.id === activeTab ? '' : 'hidden print:table-cell'}`}>
            <div className="flex w-full h-full">
              <div className="w-1/2 px-2 py-2 text-right border-r border-slate-200 text-slate-600">
                {getBal(prevReportData[groupKey], item.id, div.id).toLocaleString('id-ID')}
              </div>
              <div className="w-1/2 px-2 py-2 text-right text-slate-900 font-semibold bg-emerald-50/10">
                {getBal(reportData[groupKey], item.id, div.id).toLocaleString('id-ID')}
              </div>
            </div>
          </td>
        ))}
      </tr>
    ));
  };

  const renderTotalRow = (label: string, groupKey: 'pendapatan' | 'hpp' | 'beban' | 'labakotor' | 'shubersih') => {
    let curSums: Record<string, number> = {};
    let prevSums: Record<string, number> = {};

    if (groupKey === 'labakotor') {
      const curPend = getDivisionSums('pendapatan', false);
      const curHpp = getDivisionSums('hpp', false);
      const prevPend = getDivisionSums('pendapatan', true);
      const prevHpp = getDivisionSums('hpp', true);
      DIVISIONS.forEach(div => {
        curSums[div.id] = (curPend[div.id] || 0) - (curHpp[div.id] || 0);
        prevSums[div.id] = (prevPend[div.id] || 0) - (prevHpp[div.id] || 0);
      });
    } else if (groupKey === 'shubersih') {
      const curPend = getDivisionSums('pendapatan', false);
      const curHpp = getDivisionSums('hpp', false);
      const curBeban = getDivisionSums('beban', false);
      const prevPend = getDivisionSums('pendapatan', true);
      const prevHpp = getDivisionSums('hpp', true);
      const prevBeban = getDivisionSums('beban', true);
      DIVISIONS.forEach(div => {
        curSums[div.id] = (curPend[div.id] || 0) - (curHpp[div.id] || 0) - (curBeban[div.id] || 0);
        prevSums[div.id] = (prevPend[div.id] || 0) - (prevHpp[div.id] || 0) - (prevBeban[div.id] || 0);
      });
    } else {
      curSums = getDivisionSums(groupKey, false);
      prevSums = getDivisionSums(groupKey, true);
    }

    const isTotalEnd = groupKey === 'shubersih';

    return (
      <tr className={`border-b font-bold text-[11px] print:text-[10px] ${isTotalEnd ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 border-slate-200'}`}>
        <td className={`px-4 py-2.5 border-r ${isTotalEnd ? 'border-slate-800' : 'border-slate-200'}`}>{label}</td>
        {DIVISIONS.map(div => (
          <td key={div.id} className={`p-0 border-r ${isTotalEnd ? 'border-slate-800' : 'border-slate-200'} ${div.id === activeTab ? '' : 'hidden print:table-cell'}`}>
            <div className="flex w-full">
              <div className={`w-1/2 px-2 py-2.5 text-right border-r ${isTotalEnd ? 'border-slate-800' : 'border-slate-200'}`}>
                {prevSums[div.id].toLocaleString('id-ID')}
              </div>
              <div className={`w-1/2 px-2 py-2.5 text-right ${isTotalEnd ? 'text-emerald-400' : 'text-emerald-700'}`}>
                {curSums[div.id].toLocaleString('id-ID')}
              </div>
            </div>
          </td>
        ))}
      </tr>
    );
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 mx-auto w-full">
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200/60 p-6 md:p-8 mb-6 print:p-0 print:border-none print:shadow-none print:mb-4">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight uppercase">LAPORAN LABA RUGI KOMPARATIF</h2>
          <p className="text-sm font-semibold text-slate-500 mt-1 uppercase tracking-widest">Koperasi Konsumen YMJHJ</p>
          <p className="text-xs font-medium text-slate-400 mt-1">
            Periode: Tahun {prevYear} vs {currentYear}
          </p>
        </div>

        {/* Control Panel - Hidden on Print */}
        <div className="flex flex-col md:flex-row justify-between items-end gap-4 mb-8 bg-slate-50 p-4 rounded-2xl border border-slate-100 print:hidden">
          <div className="flex flex-col md:flex-row gap-4 w-full md:w-auto">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5"><Filter className="w-3.5 h-3.5"/> Dari Waktu</label>
              <input 
                type="datetime-local" 
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full md:w-auto text-sm px-3 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5"><Filter className="w-3.5 h-3.5"/> Sampai Waktu</label>
              <input 
                type="datetime-local" 
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full md:w-auto text-sm px-3 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 w-full md:w-auto mt-4 md:mt-0 items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-2 hidden md:inline">Preset:</span>
            <button onClick={() => setPreset('today')} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-600 transition-all btn-press">Hari Ini</button>
            <button onClick={() => setPreset('week')} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-600 transition-all btn-press">Minggu Ini</button>
            <button onClick={() => setPreset('month')} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-600 transition-all btn-press">Bulan Ini</button>
            <button onClick={() => setPreset('year')} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-600 transition-all btn-press">Tahun Ini</button>
            <button onClick={() => setPreset('all')} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-all btn-press shadow-sm">Semua</button>
          </div>
          
          <div className="flex gap-2 w-full md:w-auto">
            <button 
              onClick={handleExportExcel}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-50 transition-all shadow-sm btn-press"
            >
              <Download className="w-4 h-4" />
              <span>Excel</span>
            </button>
            <button 
              onClick={handlePrint}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-emerald-500 text-white font-semibold text-sm rounded-xl hover:bg-emerald-600 transition-all shadow-sm shadow-emerald-500/20 btn-press"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak PDF</span>
            </button>
          </div>
        </div>

        {/* Tabs Divisi - Hidden on Print */}
        <div className="flex flex-wrap gap-2 mb-4 print:hidden">
          {DIVISIONS.map(div => (
            <button
              key={div.id}
              onClick={() => setActiveTab(div.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm ${
                activeTab === div.id
                  ? 'bg-emerald-500 text-white border border-emerald-600'
                  : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {div.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-20 print:hidden">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
          </div>
        ) : (
          <div className="w-full overflow-x-auto pb-4">
            <div className="w-full min-w-max print:min-w-[1000px]">
              <table className="w-full text-left border-collapse border border-slate-200">
                <thead>
                  {renderHeaders()}
                </thead>
                <tbody>
                  {/* PENDAPATAN */}
                  <tr>
                    <td colSpan={11} className="px-4 pt-6 pb-2 text-[11px] font-extrabold text-slate-900 tracking-wider bg-white">1. PENJUALAN BERSIH (Net Sales)</td>
                  </tr>
                  {renderDataRows('pendapatan')}
                  {renderTotalRow('Total Penjualan', 'pendapatan')}

                  {/* HPP */}
                  <tr>
                    <td colSpan={11} className="px-4 pt-6 pb-2 text-[11px] font-extrabold text-slate-900 tracking-wider bg-white">2. HARGA POKOK BARANG TERJUAL (COGS)</td>
                  </tr>
                  {renderDataRows('hpp')}
                  {renderTotalRow('Jumlah HPP', 'hpp')}

                  {/* LABA KOTOR */}
                  {renderTotalRow('LABA KOTOR (Gross Profit)', 'labakotor')}

                  {/* BEBAN OPERASIONAL */}
                  <tr>
                    <td colSpan={11} className="px-4 pt-6 pb-2 text-[11px] font-extrabold text-slate-900 tracking-wider bg-white">3. BIAYA PENJUALAN, UMUM DAN ADMINISTRASI</td>
                  </tr>
                  {renderDataRows('beban')}
                  {renderTotalRow('Jumlah Beban Operasional', 'beban')}

                  {/* PENDAPATAN / BIAYA LAIN */}
                  <tr>
                    <td colSpan={11} className="px-4 pt-6 pb-2 text-[11px] font-extrabold text-slate-900 tracking-wider bg-white">4. PENDAPATAN / BIAYA LAIN-LAIN</td>
                  </tr>
                  <tr className="border-b border-slate-100 text-[11px] text-slate-500 italic">
                    <td className="px-4 py-2 border-r border-slate-200">Biaya / Pendapatan Lain-lain</td>
                    <td colSpan={10} className="px-4 py-2 text-center text-slate-400">-</td>
                  </tr>

                  {/* SHU BERSIH */}
                  {renderTotalRow('S H U BERSIH (Net Income)', 'shubersih')}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
