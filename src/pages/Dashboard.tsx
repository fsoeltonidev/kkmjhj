import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuthStore } from '../store/useAuthStore';

export default function Dashboard() {
  const { role, memberId } = useAuthStore();
  const [totalSimpanan, setTotalSimpanan] = useState(0);
  const [estimasiShu, setEstimasiShu] = useState(0);
  const [totalAnggota, setTotalAnggota] = useState(0);
  const [statusAnggota, setStatusAnggota] = useState('Tidak Aktif');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchDashboardData() {
      setLoading(true);
      try {
        if (role === 'ADMIN') {
          // Fetch total koperasi data
          const { data: accounts } = await supabase.from('saving_accounts').select('saldo');
          const total = accounts?.reduce((sum, acc) => sum + (acc.saldo || 0), 0) || 0;
          setTotalSimpanan(total);
          setEstimasiShu(total * 0.15); // Example estimation 15% of total savings
          
          const { count } = await supabase.from('members').select('*', { count: 'exact', head: true }).eq('status', 'AKTIF');
          setTotalAnggota(count || 0);
        } else if (role === 'MEMBER' && memberId) {
          // Fetch personal data
          const { data: accounts } = await supabase.from('saving_accounts').select('saldo').eq('member_id', memberId);
          const total = accounts?.reduce((sum, acc) => sum + (acc.saldo || 0), 0) || 0;
          setTotalSimpanan(total);
          setEstimasiShu(total * 0.15);
          
          const { data: member } = await supabase.from('members').select('status').eq('id', memberId).single();
          setStatusAnggota(member?.status || 'Tidak Aktif');
        }
      } catch (e) {
        console.error("Failed to load dashboard data", e);
      } finally {
        setLoading(false);
      }
    }

    if (role) fetchDashboardData();
  }, [role, memberId]);

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center pt-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div>
        <h1 className="text-4xl font-extrabold tracking-tighter text-foreground">Dashboard</h1>
        <p className="text-muted-foreground mt-2 font-medium">Selamat datang. Ringkasan aktivitas {role === 'ADMIN' ? 'Koperasi' : 'Anda'} hari ini.</p>
      </div>
      
      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-6">
        
        {/* Main large card */}
        <div className="glass p-8 md:col-span-2 md:row-span-2 relative group overflow-hidden rounded-2xl shadow-sm">
          <div className="absolute -inset-24 bg-gradient-to-tr from-foreground/5 to-transparent rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
          <div className="relative z-10 flex flex-col h-full justify-between">
            <div>
              <div className="w-12 h-12 bg-secondary rounded-2xl flex items-center justify-center mb-6 ring-1 ring-border">
                <svg className="w-6 h-6 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              </div>
              <h3 className="font-semibold text-muted-foreground text-sm tracking-widest uppercase">
                {role === 'ADMIN' ? 'Total Aset Simpanan Koperasi' : 'Total Simpanan'}
              </h3>
            </div>
            <div className="mt-8">
              <p className="text-5xl font-extrabold tracking-tight text-foreground">
                Rp {totalSimpanan.toLocaleString('id-ID')}
              </p>
              <p className="text-sm text-primary font-medium mt-3 flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                {role === 'ADMIN' ? 'Liquiditas Aman' : 'Stabilitas Terjamin'}
              </p>
            </div>
          </div>
        </div>
        
        {/* Secondary card top */}
        <div className="bg-primary p-6 md:col-span-2 relative group overflow-hidden rounded-2xl text-primary-foreground shadow-sm">
          <div className="absolute -inset-24 bg-gradient-to-tr from-white/10 to-transparent rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
          <div className="relative z-10 flex justify-between items-start">
            <div>
              <h3 className="font-semibold text-white/80 text-sm tracking-widest uppercase">Estimasi SHU</h3>
              <p className="text-4xl font-bold mt-4 tracking-tight text-white">Rp {estimasiShu.toLocaleString('id-ID')}</p>
            </div>
            <div className="bg-white/20 p-3 rounded-2xl ring-1 ring-white/30">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
            </div>
          </div>
        </div>
        
        {/* Small card bottom left */}
        <div className="glass p-6 relative group overflow-hidden rounded-2xl shadow-sm">
          <div className="absolute -inset-10 bg-gradient-to-br from-primary/10 to-transparent rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
          <div className="relative z-10">
            <div className="bg-secondary w-10 h-10 rounded-xl flex items-center justify-center mb-4 ring-1 ring-border">
              {role === 'ADMIN' ? (
                <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
              ) : (
                <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              )}
            </div>
            <h3 className="font-semibold text-muted-foreground text-xs tracking-widest uppercase mb-1">
              {role === 'ADMIN' ? 'Total Anggota Aktif' : 'Status Keanggotaan'}
            </h3>
            <p className="text-xl font-bold text-foreground">
              {role === 'ADMIN' ? totalAnggota : statusAnggota}
            </p>
          </div>
        </div>

        {/* Small card bottom right */}
        <div className="glass p-6 relative group overflow-hidden flex flex-col justify-center items-center text-center rounded-2xl shadow-sm">
          <div className="relative z-10">
            <h3 className="font-bold text-foreground mb-2">Pusat Bantuan</h3>
            <p className="text-xs text-muted-foreground mb-4">
              {role === 'ADMIN' ? 'Hubungi developer jika terjadi error pada sistem.' : 'Hubungi admin jika Anda membutuhkan bantuan transaksi.'}
            </p>
            <button className="px-4 py-2 bg-secondary text-foreground text-xs font-semibold rounded-lg hover:bg-border transition-colors ring-1 ring-border btn-press">
              {role === 'ADMIN' ? 'Kontak Developer' : 'Kontak Admin'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
