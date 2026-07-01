import { useState } from 'react';
import LaporanPosisiKeuangan from './accounting/LaporanPosisiKeuangan';
import LaporanHasilUsaha from './accounting/LaporanHasilUsaha';
import LaporanNeracaAwal from './accounting/LaporanNeracaAwal';
import LaporanArusKas from './accounting/LaporanArusKas';
import LaporanPerubahanModal from './accounting/LaporanPerubahanModal';
import LampiranLaporan from './accounting/LampiranLaporan';
import ClosingEntryModal from '../../components/ClosingEntryModal';
import { Lock } from 'lucide-react';

type TabType = 'neraca_awal' | 'laba_rugi' | 'sumber_dana' | 'perubahan_modal' | 'neraca_berjalan' | 'lampiran';

export default function AccountingReports() {
  const [activeTab, setActiveTab] = useState<TabType>('neraca_berjalan');
  const [showClosing, setShowClosing] = useState(false);

  const tabs = [
    { id: 'neraca_berjalan', label: 'Neraca Perbandingan' },
    { id: 'laba_rugi', label: 'Laba Rugi' },
    { id: 'sumber_dana', label: 'Sumber & Penggunaan Dana' },
    { id: 'lampiran', label: 'Lampiran' },
    { id: 'neraca_awal', label: 'Neraca Awal' },
    { id: 'perubahan_modal', label: 'Perubahan Modal' }
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="glass p-2 flex flex-wrap gap-2 rounded-2xl shadow-sm">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabType)}
              className={`px-5 py-2.5 rounded-xl font-medium transition-all text-sm btn-press ${
                activeTab === tab.id 
                  ? 'bg-primary text-primary-foreground shadow-sm' 
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tombol Jurnal Penyesuaian & Penutupan */}
        <button
          onClick={() => setShowClosing(true)}
          className="apple-btn apple-btn-secondary flex items-center gap-2 text-sm print:hidden"
          title="Jurnal Penutup & Penyusutan (SAK ETAP)"
        >
          <Lock className="w-4 h-4" />
          <span>Tutup Buku / Penyusutan</span>
        </button>
      </div>

      <div className="min-h-[500px]">
        {activeTab === 'neraca_awal' && <LaporanNeracaAwal />}
        {activeTab === 'laba_rugi' && <LaporanHasilUsaha />}
        {activeTab === 'sumber_dana' && <LaporanArusKas />}
        {activeTab === 'perubahan_modal' && <LaporanPerubahanModal />}
        {activeTab === 'neraca_berjalan' && <LaporanPosisiKeuangan />}
        {activeTab === 'lampiran' && <LampiranLaporan />}
      </div>

      {showClosing && <ClosingEntryModal onClose={() => setShowClosing(false)} />}
    </div>
  );
}
