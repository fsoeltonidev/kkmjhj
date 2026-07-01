import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';

interface MemberProfile {
  no_anggota: string;
  nama_lengkap: string;
  nik: string;
  email: string;
  no_hp: string;
  status: string;
  tanggal_mendaftar: string;
  tanggal_disetujui: string | null;
}

export default function MemberPortal() {
  const { user } = useAuthStore();
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProfile() {
      if (!user?.email) return;
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .eq('email', user.email)
        .single();
      if (!error && data) setProfile(data);
      setLoading(false);
    }
    fetchProfile();
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center pt-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="glass rounded-[2rem] p-10 border border-black/[0.04] shadow-soft max-w-3xl">
        <div className="text-center py-12">
          <h2 className="text-xl font-semibold text-slate-900 mb-2">Profil Anggota Tidak Ditemukan</h2>
          <p className="text-slate-500 font-medium">Alamat email Anda belum terdaftar sebagai anggota koperasi.</p>
        </div>
      </div>
    );
  }

  const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
    AKTIF: { bg: 'bg-emerald-50 border-emerald-100/50', text: 'text-emerald-700', label: 'Aktif' },
    CALON: { bg: 'bg-amber-50 border-amber-100/50', text: 'text-amber-700', label: 'Menunggu Verifikasi' },
    KELUAR: { bg: 'bg-slate-50 border-slate-100/50', text: 'text-slate-600', label: 'Tidak Aktif' },
  };
  const statusCfg = statusConfig[profile.status] || statusConfig.KELUAR;
  const initials = profile.nama_lengkap
    .split(' ')
    .slice(0, 2)
    .map((n: string) => n[0])
    .join('')
    .toUpperCase();

  const fields = [
    { label: 'Nama Lengkap', value: profile.nama_lengkap },
    { label: 'NIK KTP', value: profile.nik },
    { label: 'No. HP / WhatsApp', value: profile.no_hp },
    { label: 'Tanggal Mendaftar', value: profile.tanggal_mendaftar },
    ...(profile.tanggal_disetujui ? [{ label: 'Tanggal Disetujui', value: profile.tanggal_disetujui }] : []),
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-3xl">
      <div>
        <h1 className="text-4xl font-extrabold tracking-tighter text-slate-900">Profil Saya</h1>
        <p className="text-slate-500 mt-2 font-medium">Informasi keanggotaan koperasi Anda.</p>
      </div>

      {/* Profile header */}
      <div className="glass rounded-[2rem] p-8 border border-black/[0.04] shadow-soft">
        <div className="flex items-start gap-6">
          <div className="w-20 h-20 rounded-full bg-slate-900/5 flex items-center justify-center shrink-0">
            <span className="text-2xl font-bold text-slate-900">{initials}</span>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">{profile.nama_lengkap}</h2>
            <p className="text-slate-500 font-medium mt-1">{profile.email}</p>
            <div className="flex items-center gap-3 mt-4 flex-wrap">
              <span className={`inline-flex items-center px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border ${statusCfg.bg} ${statusCfg.text}`}>
                {statusCfg.label}
              </span>
              <span className="text-sm font-mono text-slate-400 font-semibold bg-white/50 px-3 py-1.5 rounded-full border border-black/[0.04]">{profile.no_anggota}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Detail fields */}
      <div className="glass rounded-[2rem] p-8 border border-black/[0.04] shadow-soft">
        <h3 className="font-extrabold text-xl text-slate-900 mb-6">Data Pribadi</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {fields.map(item => (
            <div key={item.label}>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{item.label}</p>
              <p className="text-base font-semibold text-slate-900">{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Status pending warning */}
      {profile.status === 'CALON' && (
        <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-6 flex items-start gap-4">
          <svg className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <div>
            <p className="font-bold text-amber-800">Menunggu Verifikasi Admin</p>
            <p className="text-sm font-medium text-amber-700/80 mt-1">Pendaftaran Anda sedang dalam proses verifikasi. Anda akan dihubungi setelah disetujui.</p>
          </div>
        </div>
      )}
    </div>
  );
}
