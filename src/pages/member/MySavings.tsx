import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';

export default function MySavings() {
  const { user } = useAuthStore();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);

  const fetchData = useCallback(async () => {
    if (!user?.email) return;

    // Find member id by email
    const { data: member } = await supabase
      .from('members')
      .select('id, no_anggota, nama_lengkap')
      .eq('email', user.email)
      .single();

    if (!member) {
      setLoading(false);
      return;
    }

    // Fetch accounts
    const { data: accData } = await supabase
      .from('saving_accounts')
      .select(`
        id,
        no_rekening,
        saldo,
        saving_types (nama, jenis)
      `)
      .eq('member_id', member.id);

    if (accData) setAccounts(accData);

    // Fetch transactions for these accounts
    if (accData && accData.length > 0) {
      const accountIds = accData.map(a => a.id);
      let query = supabase
        .from('saving_transactions')
        .select(`
          id,
          no_transaksi,
          tipe,
          nominal,
          tanggal_efektif,
          keterangan,
          saving_account_id
        `, { count: 'exact' })
        .in('saving_account_id', accountIds);

      if (searchQuery) {
        query = query.or(`no_transaksi.ilike.%${searchQuery}%`);
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      query = query.range(from, to).order('created_at', { ascending: false });

      const { data: trxData, count } = await query;

      if (trxData) setTransactions(trxData);
      if (count !== null) setTotalRecords(count);
    }

    setLoading(false);
  }, [user, page, pageSize, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchData]);

  if (loading) {
    return <div className="text-center p-8 text-gray-500">Memuat data simpanan...</div>;
  }

  const totalBalance = accounts.reduce((sum, acc) => sum + Number(acc.saldo), 0);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-8 text-white shadow-lg">
        <h2 className="text-blue-100 text-sm font-semibold uppercase tracking-wider mb-2">Total Saldo Simpanan</h2>
        <div className="text-4xl font-bold">
          Rp {totalBalance.toLocaleString('id-ID')}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {accounts.map(acc => (
          <div key={acc.id} className="apple-card p-6">
            <h3 className="text-gray-500 text-sm font-medium mb-1">{acc.saving_types.nama}</h3>
            <p className="text-2xl font-bold text-gray-900">
              Rp {Number(acc.saldo).toLocaleString('id-ID')}
            </p>
            <p className="text-xs text-gray-400 mt-2">No Rek: {acc.no_rekening}</p>
          </div>
        ))}
        {accounts.length === 0 && (
          <div className="col-span-3 text-center p-6 bg-gray-50 rounded-xl text-gray-500">
            Anda belum memiliki rekening simpanan.
          </div>
        )}
      </div>

      <div className="apple-card overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <h3 className="text-lg font-bold text-gray-900">Riwayat Transaksi</h3>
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
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 text-gray-600 text-sm">
              <tr>
                <th className="p-4 font-semibold">Tanggal</th>
                <th className="p-4 font-semibold">No Transaksi</th>
                <th className="p-4 font-semibold">Jenis</th>
                <th className="p-4 font-semibold">Tipe</th>
                <th className="p-4 font-semibold text-right">Nominal</th>
                <th className="p-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transactions.map(trx => {
                const account = accounts.find(a => a.id === trx.saving_account_id);
                return (
                  <tr key={trx.id} className="hover:bg-gray-50 text-sm">
                    <td className="p-4 text-gray-600">{trx.tanggal_efektif}</td>
                    <td className="p-4 text-gray-900 font-medium">{trx.no_transaksi}</td>
                    <td className="p-4 text-gray-600">{account?.saving_types?.nama}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                        trx.tipe === 'SETOR' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {trx.tipe}
                      </span>
                    </td>
                    <td className="p-4 text-right font-bold text-gray-900">
                      Rp {Number(trx.nominal).toLocaleString('id-ID')}
                    </td>
                    <td className="p-4">
                       <span className={`text-xs font-bold ${trx.keterangan === 'MOOTA_VERIFIED' ? 'text-green-600' : 'text-yellow-600'}`}>
                         {trx.keterangan === 'MOOTA_VERIFIED' ? 'Sukses' : 'Pending'}
                       </span>
                    </td>
                  </tr>
                );
              })}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    Belum ada riwayat transaksi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {!loading && totalRecords > 0 && (
          <div className="flex flex-col sm:flex-row justify-between items-center p-4 border-t border-gray-100 gap-4 bg-white">
            <div className="text-sm text-gray-500">
              Menampilkan <span className="font-medium text-gray-900">{totalRecords === 0 ? 0 : (page - 1) * pageSize + 1}</span> hingga <span className="font-medium text-gray-900">{Math.min(page * pageSize, totalRecords)}</span> dari <span className="font-medium text-gray-900">{totalRecords}</span> data
            </div>
            <div className="flex items-center gap-4">
              <select 
                value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                className="border border-gray-200 rounded-lg text-sm p-2 bg-gray-50 outline-none focus:ring-2 focus:ring-primary"
              >
                <option value={10}>10 per halaman</option>
                <option value={25}>25 per halaman</option>
                <option value={50}>50 per halaman</option>
              </select>
              <div className="flex gap-1">
                <button 
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  <ChevronLeft className="w-4 h-4 text-gray-600" />
                </button>
                <button 
                  onClick={() => setPage(p => p + 1)}
                  disabled={page * pageSize >= totalRecords}
                  className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  <ChevronRight className="w-4 h-4 text-gray-600" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

