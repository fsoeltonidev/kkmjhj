import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from 'sonner';

export default function RegisterMember() {
  const navigate = useNavigate();
  const { session, initialize } = useAuthStore();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    nama_lengkap: '',
    nik: '',
    no_hp: '',
  });
  
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, [step]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1 && !formData.nama_lengkap) return;
    if (step === 2 && (formData.nik.length !== 16)) {
      toast.error('NIK harus tepat 16 digit');
      return;
    }
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    setStep(prev => prev - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user?.email) {
      toast.error('Sesi tidak valid. Silakan login kembali.');
      return;
    }

    setLoading(true);

    try {
      const no_anggota = `REG-${Date.now()}`;
      const { error } = await supabase.from('members').insert([
        {
          no_anggota,
          nik: formData.nik,
          nama_lengkap: formData.nama_lengkap,
          email: session.user.email,
          no_hp: formData.no_hp,
          tanggal_mendaftar: new Date().toISOString().split('T')[0],
          status: 'CALON',
        }
      ]);

      if (error) throw error;
      toast.success('Pendaftaran berhasil! Mengarahkan ke dashboard...');
      
      // Refresh auth store so they get assigned the CALON memberId and go to dashboard
      await initialize();
      navigate('/dashboard', { replace: true });
    } catch (error: any) {
      toast.error(error.message || 'Terjadi kesalahan saat pendaftaran');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 font-sans animate-in fade-in slide-in-from-bottom-4 duration-700 bg-gray-50/50 selection:bg-primary selection:text-white">
      <div className="w-full max-w-lg bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 p-10 md:p-12 relative overflow-hidden rounded-[2.5rem]">
        
        {/* Progress Bar */}
        <div className="absolute top-0 left-0 w-full h-1 bg-gray-100">
          <div 
            className="h-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {step > 1 && step <= 3 && (
          <button 
            onClick={handleBack}
            className="absolute top-6 left-6 text-gray-400 hover:text-gray-900 transition-colors btn-press font-medium text-sm"
          >
            &larr; Kembali
          </button>
        )}

        <div className="text-center mb-10 mt-6">
          <h2 className="text-3xl font-extrabold tracking-tight text-gray-900">
            {step === 1 ? 'Siapa nama Anda?' : step === 2 ? 'Berapa NIK Anda?' : 'Kontak WhatsApp'}
          </h2>
          <p className="text-gray-500 mt-2 font-medium">
            {step === 1 ? 'Mari mulai dengan nama lengkap sesuai KTP.' : step === 2 ? 'Kami membutuhkan ini untuk verifikasi identitas resmi.' : 'Agar kami dapat menghubungi Anda (Email sudah tercatat).'}
          </p>
        </div>

        <form onSubmit={step === 3 ? handleSubmit : handleNext} className="space-y-8">
          
          {step === 1 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-500">
              <input
                ref={inputRef}
                type="text"
                name="nama_lengkap"
                placeholder="Nama Lengkap"
                required
                value={formData.nama_lengkap}
                onChange={handleChange}
                className="block w-full text-center text-2xl px-4 py-4 bg-transparent border-b-2 border-gray-200 focus:border-primary outline-none transition-colors placeholder-gray-300 font-semibold text-gray-900"
              />
            </div>
          )}

          {step === 2 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-500">
              <input
                ref={inputRef}
                type="text"
                name="nik"
                placeholder="16 Digit NIK"
                required
                maxLength={16}
                pattern="[0-9]{16}"
                value={formData.nik}
                onChange={handleChange}
                className="block w-full text-center text-2xl px-4 py-4 bg-transparent border-b-2 border-gray-200 focus:border-primary outline-none transition-colors placeholder-gray-300 font-semibold text-gray-900 tracking-widest"
              />
            </div>
          )}

          {step === 3 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-500 space-y-6">
              <input
                ref={inputRef}
                type="tel"
                name="no_hp"
                placeholder="08123456789"
                required
                value={formData.no_hp}
                onChange={handleChange}
                className="block w-full text-center text-2xl px-4 py-4 bg-transparent border-b-2 border-gray-200 focus:border-primary outline-none transition-colors placeholder-gray-300 font-semibold text-gray-900 tracking-widest"
              />
            </div>
          )}

          <div className="pt-4">
            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-4 px-4 rounded-full shadow-lg shadow-primary/25 text-sm font-bold text-white bg-primary hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all btn-press"
            >
              {loading ? 'Menyimpan...' : step === 3 ? 'Selesaikan Profil' : 'Lanjut'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
