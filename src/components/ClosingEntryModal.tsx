import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { AccountingService } from '../lib/AccountingService';
import { useAuthStore } from '../store/useAuthStore';
import { X, AlertTriangle, CheckCircle, Lock, Calculator } from 'lucide-react';

interface Props {
  onClose: () => void;
}

export default function ClosingEntryModal({ onClose }: Props) {
  const { user } = useAuthStore();
  const [tahun, setTahun] = useState(new Date().getFullYear() - 1);
  const [depAmount, setDepAmount] = useState('');
  const [depDate, setDepDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; shu?: number; message?: string } | null>(null);
  const [activeSection, setActiveSection] = useState<'closing' | 'depreciation'>('closing');

  const handleClosing = async () => {
    if (!confirm(`Apakah Anda yakin ingin menutup buku tahun ${tahun}? Proses ini akan meng-nol-kan semua akun Pendapatan & Beban dan memindahkan SHU ke Ekuitas. Tindakan ini TIDAK DAPAT DIBATALKAN.`)) return;

    setLoading(true);
    try {
      const { data: userData } = await supabase.from('users').select('id').eq('email', user?.email).single();
      if (!userData?.id) throw new Error('Data admin tidak ditemukan');

      const { data: res, error } = await supabase.rpc('process_yearly_closing', { p_tahun: tahun, p_user_id: userData.id });
      if (error) throw error;
      if (!res.success) throw new Error(res.message);
      
      setResult({ success: true, message: res.message });
    } catch (err: any) {
      setResult({ success: false, message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleDepreciation = async () => {
    if (!depDate || !depAmount) { alert('Isi tanggal dan nilai penyusutan terlebih dahulu.'); return; }
    const amount = parseFloat(depAmount.replace(/\D/g, ''));
    if (isNaN(amount) || amount <= 0) { alert('Nilai penyusutan tidak valid.'); return; }

    setLoading(true);
    try {
      const { data: userData } = await supabase.from('users').select('id').eq('email', user?.email).single();
      if (!userData?.id) throw new Error('Data admin tidak ditemukan');

      await AccountingService.journalizeDepreciation(depDate, amount, userData.id);
      setResult({ success: true, message: `Jurnal Penyusutan Rp ${amount.toLocaleString('id-ID')} berhasil dibuat untuk tanggal ${depDate}.` });
    } catch (err: any) {
      setResult({ success: false, message: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-background border border-border rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-xl font-bold text-foreground">Jurnal Penyesuaian & Penutupan</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Operasi akhir periode sesuai SAK ETAP</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-secondary transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab */}
        <div className="flex gap-1 p-2 bg-secondary/30 mx-6 mt-4 rounded-xl">
          <button onClick={() => setActiveSection('closing')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${activeSection === 'closing' ? 'bg-background shadow text-foreground' : 'text-muted-foreground'}`}>
            <Lock className="w-4 h-4 inline mr-1.5"/>Penutupan Buku
          </button>
          <button onClick={() => setActiveSection('depreciation')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${activeSection === 'depreciation' ? 'bg-background shadow text-foreground' : 'text-muted-foreground'}`}>
            <Calculator className="w-4 h-4 inline mr-1.5"/>Penyusutan Aset
          </button>
        </div>

        <div className="p-6 space-y-4">
          {result ? (
            <div className={`flex items-start gap-3 p-4 rounded-xl border ${result.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
              <CheckCircle className={`w-5 h-5 mt-0.5 flex-shrink-0 ${result.success ? 'text-emerald-600' : 'text-red-600'}`} />
              <p className="text-sm font-medium">{result.message}</p>
            </div>
          ) : activeSection === 'closing' ? (
            <>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-amber-800">
                  <p className="font-bold mb-1">Proses Tidak Dapat Dibalik!</p>
                  <p>Jurnal Penutup akan meng-nol-kan semua akun Pendapatan &amp; Beban untuk tahun yang dipilih, dan memindahkan SHU Bersih ke akun <strong>3400 – SHU Belum Dibagi</strong>. Pastikan semua transaksi sudah di-posting sebelum melanjutkan.</p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">Tahun Buku yang Ditutup</label>
                <input
                  type="number"
                  value={tahun}
                  onChange={e => setTahun(parseInt(e.target.value))}
                  min={2020} max={2030}
                  className="apple-input w-full"
                />
              </div>

              <div className="bg-card border border-border rounded-xl p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground mb-2">Apa yang akan terjadi:</p>
                <ul className="space-y-1 list-disc list-inside">
                  <li>Semua akun Pendapatan (4xxx) akan di-Debit (di-nol-kan)</li>
                  <li>Semua akun Beban (5xxx, 6xxx) akan di-Kredit (di-nol-kan)</li>
                  <li>Selisih (SHU Bersih) masuk ke Akun <strong>3400 – SHU Belum Dibagi</strong></li>
                  <li>Jurnal bertipe <strong>CLOSING</strong> akan dibuat di tanggal 31 Desember {tahun}</li>
                </ul>
              </div>

              <button onClick={handleClosing} disabled={loading} className="apple-btn apple-btn-primary w-full flex items-center justify-center gap-2">
                {loading ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"/> : <Lock className="w-4 h-4"/>}
                {loading ? 'Memproses...' : `Tutup Buku Tahun ${tahun}`}
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Input jurnal penyesuaian penyusutan aset tetap sesuai <strong>SAK ETAP – Aset Tetap (metode garis lurus)</strong>. Sebaiknya dijalankan setiap akhir bulan atau setiap akhir tahun buku.
              </p>

              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">Tanggal Penyesuaian</label>
                <input type="date" value={depDate} onChange={e => setDepDate(e.target.value)} className="apple-input w-full"/>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">Nilai Penyusutan (Rp)</label>
                <input
                  type="text"
                  placeholder="Contoh: 1.012.102 (Inventaris + Menara)"
                  value={depAmount}
                  onChange={e => setDepAmount(e.target.value)}
                  className="apple-input w-full"
                />
                <p className="text-xs text-muted-foreground">Total penyusutan inventaris + renovasi bulan ini (dari tabel aset tetap)</p>
              </div>

              <div className="bg-card border border-border rounded-xl p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground mb-1">Jurnal yang akan dibuat:</p>
                <p>D: 6130 – Beban Penyusutan Aset Tetap</p>
                <p>K: 1590 – Akumulasi Penyusutan Aset Tetap</p>
              </div>

              <button onClick={handleDepreciation} disabled={loading} className="apple-btn apple-btn-primary w-full flex items-center justify-center gap-2">
                {loading ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"/> : <Calculator className="w-4 h-4"/>}
                {loading ? 'Memproses...' : 'Buat Jurnal Penyusutan'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
