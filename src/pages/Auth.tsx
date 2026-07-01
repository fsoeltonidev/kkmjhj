import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Link } from 'react-router-dom';

export default function Auth() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });

      if (error) throw error;
      setMessage('Tautan login telah dikirim ke email Anda. Silakan cek inbox.');
    } catch (error: any) {
      setMessage(error.error_description || error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 font-sans selection:bg-emerald-500 selection:text-white relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-0 inset-x-0 h-full bg-gradient-to-br from-emerald-50/80 via-slate-50 to-transparent pointer-events-none -z-10 blur-3xl"></div>
      <div className="absolute -top-[20%] -right-[10%] w-[50%] h-[50%] rounded-full bg-emerald-100/40 blur-[100px] -z-10"></div>
      <div className="absolute -bottom-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-slate-200/40 blur-[100px] -z-10"></div>

      <div className="w-full max-w-md bg-white/60 backdrop-blur-xl border border-white/50 shadow-[0_8px_32px_rgba(0,0,0,0.04)] rounded-[2rem] overflow-hidden">
        <div className="p-10 md:p-12">
          <div className="text-center mb-8">
            <img src="/logo.png" alt="Logo Koperasi Konsumen Mandiri Masjid Jamie' Harapan Jaya" className="h-40 md:h-48 w-auto mx-auto mb-6 drop-shadow-sm" />
            <p className="text-sm text-slate-500 mt-2 font-medium">Selamat datang kembali</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-slate-700">
                Alamat Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="nama@email.com"
                className="mt-2 block w-full px-5 py-4 bg-white/50 border border-black/[0.04] rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all text-sm font-medium text-slate-900 shadow-sm placeholder:text-slate-400"
              />
            </div>

            {message && (
              <div className={`p-4 rounded-2xl text-sm font-medium ${message.includes('Tautan') ? 'bg-emerald-50 text-emerald-700 border border-emerald-100/50' : 'bg-rose-50 text-rose-800 border border-rose-100/50'}`}>
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-4 px-4 rounded-2xl shadow-[0_4px_14px_0_rgba(16,185,129,0.39)] text-sm font-bold text-white bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] hover:shadow-[0_6px_20px_rgba(16,185,129,0.23)] disabled:opacity-50 transition-all btn-press"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Memproses...
                </span>
              ) : 'Kirim Link Login'}
            </button>
            
            <div className="text-center pt-4">
              <Link to="/" className="text-xs text-slate-400 hover:text-emerald-600 font-medium transition-colors">
                &larr; Kembali ke Beranda
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
