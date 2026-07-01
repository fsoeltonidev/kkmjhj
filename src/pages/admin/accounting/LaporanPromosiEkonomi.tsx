import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';

export default function LaporanPromosiEkonomi() {
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    
    // 1. Manfaat dari Penjualan POS (Selisih Harga Anggota vs Umum)
    // We calculate this from sale_items where is_returned = false and sale has member_id
    const { data: sales } = await supabase
      .from('sales')
      .select(`
        id, member_id, 
        sale_items (product_id, qty, harga_satuan, products (harga_jual_umum))
      `)
      .not('member_id', 'is', null)
      .eq('status', 'SELESAI');

    let penghematanHarga = 0;
    if (sales) {
      for (const sale of sales) {
        for (const item of sale.sale_items) {
          const prod: any = item.products;
          const hargaUmum = prod?.harga_jual_umum || item.harga_satuan;
          const selisih = (hargaUmum - item.harga_satuan) * item.qty;
          if (selisih > 0) penghematanHarga += selisih;
        }
      }
    }

    // 2. Pendapatan Jasa Simpanan (Jika ada Bagi Hasil yang dibagikan)
    const { data: bagiHasil } = await supabase
      .from('saving_transactions')
      .select('nominal')
      .eq('tipe', 'BAGI_HASIL');
      
    const totalBagiHasil = bagiHasil ? bagiHasil.reduce((sum, t) => sum + t.nominal, 0) : 0;

    setReportData({
      penghematanHarga,
      totalBagiHasil,
      estimasiShu: 0 // Will be filled from Pembagian SHU module
    });
    setLoading(false);
  }

  if (loading) return (
    <div className="min-h-screen p-4 md:p-8 flex flex-col items-center justify-center bg-background">
      <div className="relative">
        <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl animate-pulse"></div>
        <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin relative z-10"></div>
      </div>
      <p className="mt-4 text-sm font-medium text-muted-foreground animate-pulse">Memuat laporan...</p>
    </div>
  );

  const totalManfaat = reportData.penghematanHarga + reportData.totalBagiHasil + reportData.estimasiShu;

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
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">Laporan Promosi Ekonomi Anggota</h2>
            <p className="text-muted-foreground mt-2 text-lg">Koperasi Konsumen Masjid Jami'e Harapan Jaya</p>
            <p className="text-sm font-medium text-primary mt-1 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              Menyajikan Manfaat Ekonomi Langsung dan Tidak Langsung bagi Anggota
            </p>
          </div>
          
          <div className="flex flex-col gap-4 w-full md:w-auto print:hidden">
             <button 
                onClick={() => window.print()}
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm hover:shadow rounded-xl font-medium transition-all text-sm"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>
                <span>Cetak PDF</span>
              </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto space-y-8 print:max-w-none">
        {/* Manfaat Langsung */}
        <div className="glass-panel rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 overflow-hidden print:border-none print:shadow-none print:bg-transparent">
          <div className="bg-primary/10 px-6 py-4 border-b border-primary/20 flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
            <h3 className="font-bold text-primary">A. MANFAAT EKONOMI LANGSUNG</h3>
          </div>
          <table className="w-full text-left border-collapse">
            <tbody className="text-sm">
              <tr className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-4 text-muted-foreground">Efisiensi Harga Pembelian Barang (Diskon Anggota POS)</td>
                <td className="px-6 py-4 text-right font-medium text-foreground">Rp {reportData.penghematanHarga.toLocaleString('id-ID')}</td>
              </tr>
              <tr className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-4 text-muted-foreground border-t border-border/50">Jasa Simpanan / Bagi Hasil yang Diterima</td>
                <td className="px-6 py-4 text-right font-medium text-foreground border-t border-border/50">Rp {reportData.totalBagiHasil.toLocaleString('id-ID')}</td>
              </tr>
              <tr className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-4 text-muted-foreground border-t border-border/50">Fasilitas Kredit / Bunga Pinjaman Rendah</td>
                <td className="px-6 py-4 text-right font-medium text-foreground border-t border-border/50">Rp 0</td>
              </tr>
              <tr className="bg-primary/5 font-bold text-foreground">
                <td className="px-6 py-4 border-t border-border/50">Subtotal Manfaat Ekonomi Langsung</td>
                <td className="px-6 py-4 text-right border-t border-border/50">Rp {(reportData.penghematanHarga + reportData.totalBagiHasil).toLocaleString('id-ID')}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Manfaat Tidak Langsung */}
        <div className="glass-panel rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 overflow-hidden print:border-none print:shadow-none print:bg-transparent">
          <div className="bg-emerald-500/10 px-6 py-4 border-b border-emerald-500/20 flex items-center gap-3">
             <div className="h-8 w-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
            </div>
            <h3 className="font-bold text-emerald-600">B. MANFAAT EKONOMI TIDAK LANGSUNG</h3>
          </div>
          <table className="w-full text-left border-collapse">
            <tbody className="text-sm">
              <tr className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-4 text-muted-foreground">Sisa Hasil Usaha (SHU) Bagian Anggota (Estimasi)</td>
                <td className="px-6 py-4 text-right font-medium text-foreground">Rp {reportData.estimasiShu.toLocaleString('id-ID')}</td>
              </tr>
              <tr className="bg-emerald-500/5 font-bold text-foreground">
                <td className="px-6 py-4 border-t border-border/50">Subtotal Manfaat Ekonomi Tidak Langsung</td>
                <td className="px-6 py-4 text-right border-t border-border/50">Rp {reportData.estimasiShu.toLocaleString('id-ID')}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-center text-xl md:text-2xl font-black text-primary-foreground bg-primary p-6 rounded-2xl shadow-lg border border-primary-foreground/10 print:border-none print:text-foreground print:bg-transparent print:border-y-2 print:border-x-0 print:rounded-none">
          <span>TOTAL PROMOSI EKONOMI ANGGOTA</span>
          <span>Rp {totalManfaat.toLocaleString('id-ID')}</span>
        </div>
        
        <p className="text-sm text-muted-foreground text-center mt-4 italic print:text-foreground">
          Laporan ini menunjukkan bahwa koperasi memberikan nilai tambah sebesar Rp {totalManfaat.toLocaleString('id-ID')} yang kembali ke kantong anggotanya.
        </p>
      </div>
    </div>
  );
}

