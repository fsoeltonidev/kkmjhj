import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';

export default function PembagianShu() {
  const { user } = useAuthStore();
  const [shuBersih, setShuBersih] = useState(0);
  const [loading, setLoading] = useState(true);
  const [simulasi, setSimulasi] = useState<any>(null);
  const [isDistributing, setIsDistributing] = useState(false);

  // Alokasi Standar (Bisa diubah via settings di kemudian hari)
  const [alokasi] = useState({
    cadangan: 20, // 20%
    jasaAnggota: 50, // 50%
    pengurus: 15, // 15%
    sosialPendidikan: 15 // 15%
  });

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      // Get the active accounting period ID
      const today = new Date().toISOString().split('T')[0];
      const { data: periodData, error: periodError } = await supabase
        .from('accounting_periods')
        .select('id')
        .lte('tanggal_mulai', today)
        .gte('tanggal_selesai', today)
        .eq('status', 'BUKA')
        .single();
        
      if (periodError || !periodData) {
        throw new Error('Tidak ada periode akuntansi yang sedang aktif');
      }

      // Fetch Journal Lines that match 'Pendapatan' or 'Beban' classes ONLY FOR the active period
      const { data, error } = await supabase
        .from('journal_lines')
        .select(`
          debit,
          kredit,
          accounts!inner(
            nama_akun,
            account_classes!inner(
              nama_kelas
            )
          ),
          journal_entries!inner(
            is_posted,
            period_id
          )
        `)
        .eq('journal_entries.is_posted', true)
        .eq('journal_entries.period_id', periodData.id);

      if (error) throw error;

      let pendapatan = 0;
      let beban = 0;

      for (const line of data as any[]) {
        if (!line.accounts || !line.accounts.account_classes) continue;
        const tipe = line.accounts.account_classes.nama_kelas.toUpperCase();
        
        if (tipe.includes('PENDAPATAN')) {
          // Pendapatan bertambah di kredit, berkurang di debit
          pendapatan += (line.kredit - line.debit);
        } else if (tipe.includes('BEBAN') || tipe.includes('BIAYA')) {
          // Beban bertambah di debit, berkurang di kredit
          beban += (line.debit - line.kredit);
        }
      }

      const netShu = pendapatan - beban;
      setShuBersih(netShu);

      // 2. Hitung Simulasi Distribusi
      if (netShu > 0) {
        setSimulasi({
          cadangan: (netShu * alokasi.cadangan) / 100,
          jasaAnggota: (netShu * alokasi.jasaAnggota) / 100,
          pengurus: (netShu * alokasi.pengurus) / 100,
          sosialPendidikan: (netShu * alokasi.sosialPendidikan) / 100,
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const handleDistribute = async () => {
    if (!simulasi || shuBersih <= 0) return;
    if (!confirm('Apakah Anda yakin ingin membagikan SHU saat ini? Tindakan ini akan mendistribusikan jasa anggota ke simpanan mereka.')) return;

    setIsDistributing(true);
    
    try {
      const { data: userData } = await supabase.from('users').select('id').eq('email', user?.email).single();
      if (!userData) throw new Error('Data admin tidak ditemukan');

      const { error: rpcError } = await supabase.rpc('distribute_shu', {
        p_total_shu: shuBersih,
        p_cadangan: simulasi.cadangan,
        p_jasa_anggota: simulasi.jasaAnggota,
        p_pengurus: simulasi.pengurus,
        p_sosial_pendidikan: simulasi.sosialPendidikan,
        p_user_id: userData.id,
        p_is_proportional: false // Gunakan hitungan rata sementara (atau aktifkan proporsional nanti)
      });

      if (rpcError) throw rpcError;

      alert('Distribusi SHU berhasil diproses dan jurnal otomatis telah dibuat!');
      fetchData();
    } catch (e: any) {
      alert('Gagal mendistribusikan SHU: ' + e.message);
    }
    setIsDistributing(false);
  };

  return (
    <div className="apple-card p-6 max-w-3xl mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-gray-900">SIMULASI & PEMBAGIAN SHU</h2>
        <p className="text-gray-500">Alokasi Sisa Hasil Usaha Koperasi Berdasarkan AD/ART</p>
      </div>

      {loading ? (
        <p className="text-center py-10">Memuat Data...</p>
      ) : (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-blue-50 p-6 rounded-xl border border-blue-100">
            <div>
              <h3 className="text-lg font-bold text-blue-900">SHU BERSIH SAAT INI</h3>
              <p className="text-sm text-blue-700">Total Pendapatan dikurangi Total Beban</p>
            </div>
            <div className="text-3xl font-black text-blue-700">
              Rp {shuBersih.toLocaleString('id-ID')}
            </div>
          </div>

          {shuBersih > 0 && simulasi ? (
            <div className="apple-card overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b">
                    <th className="p-4 text-sm font-semibold text-gray-600">Pos Alokasi</th>
                    <th className="p-4 text-sm font-semibold text-gray-600 text-center">Persentase</th>
                    <th className="p-4 text-sm font-semibold text-gray-600 text-right">Nilai (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  <tr className="hover:bg-gray-50">
                    <td className="p-4 font-medium text-gray-900">1. Cadangan Koperasi</td>
                    <td className="p-4 text-center text-gray-600">{alokasi.cadangan}%</td>
                    <td className="p-4 text-right font-bold">Rp {simulasi.cadangan.toLocaleString('id-ID')}</td>
                  </tr>
                  <tr className="hover:bg-gray-50">
                    <td className="p-4 font-medium text-gray-900">2. Jasa Anggota (Simpanan & Belanja)</td>
                    <td className="p-4 text-center text-gray-600">{alokasi.jasaAnggota}%</td>
                    <td className="p-4 text-right font-bold text-green-600">Rp {simulasi.jasaAnggota.toLocaleString('id-ID')}</td>
                  </tr>
                  <tr className="hover:bg-gray-50">
                    <td className="p-4 font-medium text-gray-900">3. Dana Pengurus & Karyawan</td>
                    <td className="p-4 text-center text-gray-600">{alokasi.pengurus}%</td>
                    <td className="p-4 text-right font-bold">Rp {simulasi.pengurus.toLocaleString('id-ID')}</td>
                  </tr>
                  <tr className="hover:bg-gray-50">
                    <td className="p-4 font-medium text-gray-900">4. Dana Sosial & Pendidikan</td>
                    <td className="p-4 text-center text-gray-600">{alokasi.sosialPendidikan}%</td>
                    <td className="p-4 text-right font-bold">Rp {simulasi.sosialPendidikan.toLocaleString('id-ID')}</td>
                  </tr>
                  <tr className="bg-gray-100">
                    <td className="p-4 font-bold text-gray-900 text-right" colSpan={2}>TOTAL</td>
                    <td className="p-4 text-right font-black text-gray-900">Rp {shuBersih.toLocaleString('id-ID')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center p-8 bg-yellow-50 rounded-xl border border-yellow-200">
              <p className="text-yellow-800 font-medium">SHU Koperasi belum mencatat laba atau masih dalam keadaan rugi.</p>
            </div>
          )}

          {shuBersih > 0 && (
            <div className="flex justify-end pt-6">
              <button
                onClick={handleDistribute}
                disabled={isDistributing}
                className="px-6 py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 disabled:opacity-50 transition-colors shadow-lg"
              >
                {isDistributing ? 'Mendistribusikan...' : 'Eksekusi Pembagian SHU (Jasa Anggota)'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

