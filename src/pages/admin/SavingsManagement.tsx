import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { Search, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

export default function SavingsManagement() {
  const { user } = useAuthStore();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [showModal, setShowModal] = useState(false);
  const [isDeposit, setIsDeposit] = useState(true);
  const [amount, setAmount] = useState('');
  const [selectedMember, setSelectedMember] = useState('');
  const [selectedSavingType, setSelectedSavingType] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [savingTypes, setSavingTypes] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 300);
    return () => clearTimeout(timer);
  }, [page, pageSize, searchQuery]);

  async function fetchData() {
    setLoading(true);
    
    // Fetch members
    const { data: membersData } = await supabase
      .from('members')
      .select('id, nama_lengkap, no_anggota, no_hp')
      .eq('status', 'AKTIF');
    if (membersData) setMembers(membersData);

    // Fetch saving types
    const { data: typesData } = await supabase
      .from('saving_types')
      .select('id, nama, jenis');
    if (typesData) setSavingTypes(typesData);

    // Fetch transactions
    let query = supabase
      .from('saving_transactions')
      .select(`
        id, 
        no_transaksi, 
        tipe, 
        nominal, 
        tanggal_efektif, 
        status_simulasi:keterangan,
        saving_accounts (
          members (nama_lengkap, no_hp),
          saving_types (nama)
        )
      `, { count: 'exact' });

    if (searchQuery) {
      query = query.or(`no_transaksi.ilike.%${searchQuery}%`);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    query = query.range(from, to).order('id', { ascending: false });

    const { data: trxData, count, error: trxError } = await query;

    if (trxError) {
      console.error("Error fetching transactions:", trxError);
      toast.error("Error fetching transactions: " + trxError.message);
    }
    if (trxData) setTransactions(trxData as any);
    if (count !== null) setTotalRecords(count);
    setLoading(false);
  }

  const handleSimulateMoota = (trxId: number) => {
    toast('Verifikasi Manual', {
      description: 'Peringatan: Verifikasi manual ini ditujukan untuk bypass jika webhook Moota gagal.',
      action: {
        label: 'Lanjutkan',
        onClick: async () => {
          const { error } = await supabase
            .from('saving_transactions')
            .update({ keterangan: 'MOOTA_VERIFIED' })
            .eq('id', trxId);
            
          if (!error) {
            toast.success('Pembayaran berhasil diverifikasi secara manual.');
            fetchData();
          } else {
            toast.error('Gagal verifikasi manual: ' + error.message);
          }
        }
      },
      cancel: {
        label: 'Batal',
        onClick: () => {}
      }
    });
  };

  const getWaLink = (phone: string, name: string, type: string, amount: number, isDeposit: boolean) => {
    // Clean phone number: replace starting 0 with 62
    let cleanPhone = phone || '';
    if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.substring(1);
    
    const action = isDeposit ? 'Setoran' : 'Penarikan';
    const msg = `Halo ${name}, ${action} ${type} Anda sebesar Rp ${amount.toLocaleString('id-ID')} telah berhasil diproses oleh Koperasi KKMJHJ. Terima kasih.`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !selectedMember || !selectedSavingType) {
      toast.error('Harap isi semua data');
      return;
    }

    setSubmitting(true);
    const numAmount = parseFloat(amount);

    const { data: userData } = await supabase.from('users').select('id').eq('email', user?.email).single();
    if (!userData) {
      toast.error('User admin tidak ditemukan.');
      setSubmitting(false);
      return;
    }

    const { error: rpcError } = await supabase.rpc('process_saving_transaction', {
      p_member_id: parseInt(selectedMember),
      p_saving_type_id: parseInt(selectedSavingType),
      p_is_deposit: isDeposit,
      p_amount: numAmount,
      p_user_id: userData.id
    });

    if (rpcError) {
      toast.error('Gagal memproses transaksi: ' + (rpcError.message || 'Error tidak diketahui'));
      setSubmitting(false);
      return;
    }

    toast.success('Transaksi berhasil diproses!');
    setShowModal(false);
    setAmount('');
    setSubmitting(false);
    fetchData();
  };

  return (
    <div className="apple-card p-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <h2 className="text-xl font-bold text-gray-900">Manajemen Simpanan</h2>
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Cari No. Transaksi..." 
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            />
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={() => { setIsDeposit(true); setShowModal(true); }}
              className="flex-1 sm:flex-none px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium whitespace-nowrap"
            >
              + Setoran
            </button>
            <button 
              onClick={() => { setIsDeposit(false); setShowModal(true); }}
              className="flex-1 sm:flex-none px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium whitespace-nowrap"
            >
              - Penarikan
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <p className="text-center text-gray-500 py-4">Memuat data...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b">
                <th className="p-4 text-sm font-semibold text-gray-600">No. Transaksi</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Tanggal</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Anggota</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Jenis</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Tipe</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Nominal</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Status</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transactions.map(trx => {
                const isVerified = trx.status_simulasi === 'MOOTA_VERIFIED';
                const member = trx.saving_accounts?.members;
                return (
                  <tr key={trx.id} className="hover:bg-gray-50">
                    <td className="p-4 text-sm font-medium text-gray-900">{trx.no_transaksi}</td>
                    <td className="p-4 text-sm text-gray-600">{trx.tanggal_efektif}</td>
                    <td className="p-4 text-sm text-gray-900">{member?.nama_lengkap}</td>
                    <td className="p-4 text-sm text-gray-600">{trx.saving_accounts?.saving_types?.nama}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                        trx.tipe === 'SETOR' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {trx.tipe}
                      </span>
                    </td>
                    <td className="p-4 text-sm font-bold text-gray-900">
                      Rp {trx.nominal.toLocaleString('id-ID')}
                    </td>
                    <td className="p-4">
                      {isVerified ? (
                        <span className="text-green-600 text-xs font-bold">✓ Terverifikasi</span>
                      ) : (
                        <span className="text-yellow-600 text-xs font-bold">Menunggu (Pending)</span>
                      )}
                    </td>
                    <td className="p-4 flex gap-2">
                      {!isVerified && (
                        <button 
                          onClick={() => handleSimulateMoota(trx.id)}
                          className="px-3 py-1 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded text-xs font-medium"
                        >
                          Cek Moota
                        </button>
                      )}
                      {isVerified && member?.no_hp && (
                        <a 
                          href={getWaLink(member.no_hp, member.nama_lengkap, trx.saving_accounts?.saving_types?.nama, trx.nominal, trx.tipe === 'SETOR')}
                          target="_blank" rel="noreferrer"
                          className="px-3 py-1 bg-green-100 text-green-700 hover:bg-green-200 rounded text-xs font-medium"
                        >
                          Kirim WA
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {transactions.length === 0 && (
            <p className="text-center text-gray-500 py-8">Belum ada transaksi simpanan.</p>
          )}
        </div>
      )}

      {/* Pagination Footer */}
      {!loading && totalRecords > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center mt-6 gap-4 border-t border-border pt-4">
          <div className="text-sm text-gray-500">
            Menampilkan <span className="font-medium text-gray-900">{totalRecords === 0 ? 0 : (page - 1) * pageSize + 1}</span> hingga <span className="font-medium text-gray-900">{Math.min(page * pageSize, totalRecords)}</span> dari <span className="font-medium text-gray-900">{totalRecords}</span> data
          </div>
          <div className="flex items-center gap-4">
            <select 
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
              className="border border-border rounded-lg text-sm p-2 bg-background outline-none focus:ring-2 focus:ring-primary"
            >
              <option value={10}>10 per halaman</option>
              <option value={25}>25 per halaman</option>
              <option value={50}>50 per halaman</option>
            </select>
            <div className="flex gap-1">
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 border border-border rounded-lg hover:bg-secondary disabled:opacity-50 disabled:hover:bg-background"
              >
                <ChevronLeft className="w-4 h-4 text-foreground" />
              </button>
              <button 
                onClick={() => setPage(p => p + 1)}
                disabled={page * pageSize >= totalRecords}
                className="p-2 border border-border rounded-lg hover:bg-secondary disabled:opacity-50 disabled:hover:bg-background"
              >
                <ChevronRight className="w-4 h-4 text-foreground" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Form */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              {isDeposit ? 'Input Setoran' : 'Input Penarikan'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Anggota</label>
                <select 
                  required
                  value={selectedMember}
                  onChange={e => setSelectedMember(e.target.value)}
                  className="w-full p-2 border rounded-lg"
                >
                  <option value="">Pilih Anggota...</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>{m.no_anggota} - {m.nama_lengkap}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Jenis Simpanan</label>
                <select 
                  required
                  value={selectedSavingType}
                  onChange={e => setSelectedSavingType(e.target.value)}
                  className="w-full p-2 border rounded-lg"
                >
                  <option value="">Pilih Jenis...</option>
                  {savingTypes.map(t => (
                    <option key={t.id} value={t.id} disabled={!isDeposit && (t.jenis === 'POKOK' || t.jenis === 'WAJIB')}>
                      {t.nama} {!isDeposit && (t.jenis === 'POKOK' || t.jenis === 'WAJIB') ? '(Hanya Setoran)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
                <input 
                  type="number" 
                  required
                  min="0"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  className="w-full p-2 border rounded-lg"
                  placeholder="Misal: 50000"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button 
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-white rounded-lg font-medium flex items-center justify-center gap-2 ${
                    isDeposit ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                  } disabled:opacity-50`}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

