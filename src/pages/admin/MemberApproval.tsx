import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { toast } from 'sonner';
import { Search, ChevronLeft, ChevronRight, Loader2, CheckCircle2, Clock } from 'lucide-react';

interface Member {
  id: number;
  no_anggota: string;
  nik: string;
  nama_lengkap: string;
  email: string;
  no_hp: string;
  status: string;
  tanggal_mendaftar: string;
}

const maskNik = (nik: string) => {
  if (!nik || nik.length < 16) return nik;
  return `${nik.substring(0, 4)}${'*'.repeat(nik.length - 8)}${nik.substring(nik.length - 4)}`;
};

export default function MemberApproval() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);

  const [activeTab, setActiveTab] = useState<'CALON' | 'AKTIF'>('CALON');

  const fetchMembers = async () => {
    setLoading(true);
    let query = supabase
      .from('members')
      .select('*', { count: 'exact' })
      .eq('status', activeTab);

    if (searchQuery) {
      query = query.or(`nama_lengkap.ilike.%${searchQuery}%,nik.ilike.%${searchQuery}%,no_anggota.ilike.%${searchQuery}%`);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    query = query.range(from, to).order('tanggal_mendaftar', { ascending: false });

    const { data, count, error } = await query;

    if (!error && data) {
      setMembers(data);
    }
    if (count !== null) setTotalRecords(count);
    setLoading(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchMembers();
    }, 300);
    return () => clearTimeout(timer);
  }, [page, pageSize, searchQuery, activeTab]);

  const processApprove = async (id: number) => {
    setActionLoading(id);
    const { error } = await supabase
      .from('members')
      .update({ status: 'AKTIF', tanggal_disetujui: new Date().toISOString().split('T')[0] })
      .eq('id', id);

    if (!error) {
      setMembers(members.filter((m) => m.id !== id));
      toast.success('Anggota berhasil disetujui');
    } else {
      toast.error('Gagal menyetujui anggota: ' + error.message);
    }
    setActionLoading(null);
  };

  const handleApprove = (id: number) => {
    toast('Konfirmasi Persetujuan', {
      description: 'Pastikan calon anggota ini telah melunasi Simpanan Pokok dan Simpanan Wajib awal sebelum disetujui.',
      action: {
        label: 'Setujui',
        onClick: () => processApprove(id)
      },
      cancel: {
        label: 'Batal',
        onClick: () => {}
      }
    });
  };

  const handleReject = async (id: number) => {
    setActionLoading(id);
    const { error } = await supabase
      .from('members')
      .update({ status: 'DITOLAK' })
      .eq('id', id);

    if (!error) {
      setMembers(members.filter((m) => m.id !== id));
      toast.success('Pendaftaran ditolak');
    } else {
      toast.error('Gagal menolak pendaftaran: ' + error.message);
    }
    setActionLoading(null);
  };

  return (
    <div className="glass rounded-[2rem] p-8 border border-black/[0.04] shadow-soft">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Data Anggota</h2>
        <div className="relative w-full md:w-64">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="text" 
            placeholder="Cari nama, NIK..." 
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            className="w-full pl-10 pr-4 py-2.5 bg-white/50 border border-black/[0.04] rounded-full text-sm font-medium focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition-all placeholder:text-slate-400"
          />
        </div>
      </div>

      <div className="flex space-x-1 p-1 bg-slate-100 rounded-xl mb-8 w-max">
        <button
          onClick={() => { setActiveTab('CALON'); setPage(1); }}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
            activeTab === 'CALON' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Clock size={16} />
          Menunggu Verifikasi
        </button>
        <button
          onClick={() => { setActiveTab('AKTIF'); setPage(1); }}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
            activeTab === 'AKTIF' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <CheckCircle2 size={16} />
          Anggota Aktif
        </button>
      </div>
      
      {loading ? (
        <div className="text-center py-12 text-slate-500 font-medium animate-pulse">Memuat data...</div>
      ) : members.length === 0 ? (
        <div className="text-center py-16 text-slate-500 font-medium border-2 border-dashed border-black/[0.04] rounded-3xl">
          {activeTab === 'CALON' ? 'Tidak ada calon anggota yang menunggu verifikasi.' : 'Belum ada anggota aktif.'}
        </div>
      ) : (
        <div className="overflow-x-auto -mx-8 px-8">
          <table className="min-w-full divide-y divide-black/[0.04]">
            <thead>
              <tr>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">No. Pendaftaran</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nama Lengkap</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">Kontak</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">Tanggal Daftar</th>
                <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-400 uppercase tracking-widest">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {members.map((member) => (
                <tr key={member.id}>
                  <td className="px-6 py-5 whitespace-nowrap text-sm font-semibold text-slate-900">{member.no_anggota}</td>
                  <td className="px-6 py-5 whitespace-nowrap">
                    <div className="text-sm font-semibold text-slate-900">{member.nama_lengkap}</div>
                    <div className="text-xs font-medium text-slate-500 mt-0.5">NIK: {maskNik(member.nik)}</div>
                  </td>
                  <td className="px-6 py-5 whitespace-nowrap">
                    <div className="text-sm font-medium text-slate-900">{member.email}</div>
                    <div className="text-xs font-medium text-slate-500 mt-0.5">{member.no_hp}</div>
                  </td>
                  <td className="px-6 py-5 whitespace-nowrap text-sm font-medium text-slate-500">
                    {member.tanggal_mendaftar}
                  </td>
                  <td className="px-6 py-5 whitespace-nowrap text-right text-sm font-medium space-x-2">
                    {activeTab === 'CALON' ? (
                      <>
                        <button 
                          onClick={() => handleApprove(member.id)}
                          disabled={actionLoading === member.id}
                          className="px-4 py-2 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-600 transition-colors disabled:opacity-50 inline-flex items-center"
                        >
                          {actionLoading === member.id ? <Loader2 size={14} className="animate-spin mr-1" /> : 'Setujui'}
                        </button>
                        <button 
                          onClick={() => handleReject(member.id)}
                          disabled={actionLoading === member.id}
                          className="px-4 py-2 bg-rose-50 text-rose-600 rounded-xl text-xs font-bold hover:bg-rose-100 transition-colors disabled:opacity-50 inline-flex items-center"
                        >
                          {actionLoading === member.id ? <Loader2 size={14} className="animate-spin mr-1" /> : 'Tolak'}
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                        Aktif
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {!loading && totalRecords > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center mt-8 gap-4 border-t border-black/[0.04] pt-6">
          <div className="text-sm font-medium text-slate-500">
            Menampilkan <span className="font-bold text-slate-900">{totalRecords === 0 ? 0 : (page - 1) * pageSize + 1}</span> hingga <span className="font-bold text-slate-900">{Math.min(page * pageSize, totalRecords)}</span> dari <span className="font-bold text-slate-900">{totalRecords}</span> data
          </div>
          <div className="flex items-center gap-4">
            <select 
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
              className="border border-black/[0.04] rounded-full text-sm font-medium px-4 py-2 bg-white outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value={10}>10 per halaman</option>
              <option value={25}>25 per halaman</option>
              <option value={50}>50 per halaman</option>
            </select>
            <div className="flex gap-2">
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="w-9 h-9 flex items-center justify-center border border-black/[0.04] rounded-full hover:bg-black/5 disabled:opacity-50 disabled:hover:bg-transparent transition-colors btn-press"
              >
                <ChevronLeft className="w-4 h-4 text-slate-700" />
              </button>
              <button 
                onClick={() => setPage(p => p + 1)}
                disabled={page * pageSize >= totalRecords}
                className="w-9 h-9 flex items-center justify-center border border-black/[0.04] rounded-full hover:bg-black/5 disabled:opacity-50 disabled:hover:bg-transparent transition-colors btn-press"
              >
                <ChevronRight className="w-4 h-4 text-slate-700" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

