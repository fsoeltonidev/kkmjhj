import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, ShieldCheck, CreditCard, ShoppingBag } from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans selection:bg-primary selection:text-white overflow-hidden">
      
      {/* Navigation (Glassmorphism) */}
      <nav className="fixed top-0 w-full z-50 glass border-b-0">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <div className="flex justify-between items-center h-24 md:h-28">
            <div className="flex items-center gap-2 cursor-pointer">
              <img src="/logo.png" alt="Logo Koperasi Konsumen Mandiri Masjid Jamie' Harapan Jaya" className="h-20 md:h-24 w-auto drop-shadow-sm" />
            </div>
            <div className="flex items-center gap-6">
              <Link 
                to="/login" 
                className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
              >
                Masuk
              </Link>
              <Link 
                to="/register" 
                className="text-sm font-semibold px-6 py-2.5 rounded-full bg-primary text-white hover:opacity-90 transition-opacity btn-press shadow-sm"
              >
                Daftar Anggota
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-40 pb-24 md:pt-52 md:pb-32 px-6 lg:px-8 max-w-6xl mx-auto flex flex-col items-center text-center">
        {/* Subtle background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[120px] pointer-events-none -z-10" />

        <h1 className="text-5xl md:text-7xl lg:text-[5rem] font-bold tracking-tighter text-gray-900 mb-8 leading-[1.1] max-w-4xl animate-in slide-in-from-bottom-8 duration-1000 fade-in">
          Membangun Ekonomi <br className="hidden md:block" />
          <span className="text-primary">Umat Bersama.</span>
        </h1>
        
        <p className="text-lg md:text-xl text-gray-500 mb-12 max-w-2xl font-medium leading-relaxed animate-in slide-in-from-bottom-8 duration-1000 delay-150 fade-in fill-mode-backwards">
          Koperasi Konsumen Masjid Jami'e Harapan Jaya. Hadir untuk memperkuat kemandirian ekonomi jamaah melalui sistem yang transparan, aman, dan memegang teguh syariat.
        </p>
        
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-in slide-in-from-bottom-8 duration-1000 delay-300 fade-in fill-mode-backwards w-full sm:w-auto">
          <Link 
            to="/register" 
            className="w-full sm:w-auto px-8 py-4 rounded-full bg-primary text-white font-semibold text-lg hover:opacity-90 transition-opacity btn-press shadow-lg shadow-primary/20 flex items-center justify-center gap-2 group"
          >
            Gabung Sekarang
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </Link>
          <Link 
            to="/login" 
            className="w-full sm:w-auto px-8 py-4 rounded-full bg-gray-50 text-gray-900 font-semibold text-lg hover:bg-gray-100 transition-colors btn-press flex items-center justify-center"
          >
            Masuk Portal
          </Link>
        </div>
      </section>

      {/* Feature Section */}
      <section className="py-32 bg-gray-50/50">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-20">
            <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-gray-900 mb-6">
              Kesederhanaan dalam Bertransaksi.
            </h2>
            <p className="text-gray-500 font-medium text-lg max-w-2xl mx-auto">
              Semua yang Anda butuhkan untuk mengelola simpanan dan memantau perkembangan koperasi, dirancang dalam satu pengalaman yang indah.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="bg-white p-10 rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-500 group">
              <div className="w-14 h-14 bg-gray-50 text-primary rounded-2xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-500">
                <ShieldCheck className="w-7 h-7" strokeWidth={1.5} />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-4">Simpanan Aman</h3>
              <p className="text-gray-500 leading-relaxed font-medium">
                Pantau Simpanan Pokok, Wajib, dan Sukarela secara real-time. Setiap mutasi tercatat otomatis, akurat, dan transparan untuk Anda akses kapan saja.
              </p>
            </div>
            
            {/* Feature 2 */}
            <div className="bg-white p-10 rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-500 group">
              <div className="w-14 h-14 bg-gray-50 text-primary rounded-2xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-500">
                <CreditCard className="w-7 h-7" strokeWidth={1.5} />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-4">Bagi Hasil Adil</h3>
              <p className="text-gray-500 leading-relaxed font-medium">
                Sistem Sisa Hasil Usaha (SHU) didistribusikan secara adil berdasarkan partisipasi Anda. Langsung masuk ke rekening Simpanan Sukarela tanpa repot.
              </p>
            </div>
            
            {/* Feature 3 */}
            <div className="bg-white p-10 rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-500 group">
              <div className="w-14 h-14 bg-gray-50 text-primary rounded-2xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-500">
                <ShoppingBag className="w-7 h-7" strokeWidth={1.5} />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-4">Belanja Usaha</h3>
              <p className="text-gray-500 leading-relaxed font-medium">
                Setiap transaksi pembelian Anda di unit usaha koperasi akan tercatat dan menjadi poin tambah untuk perhitungan SHU tahunan Anda.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Info Section / About Foundation */}
      <section className="py-32">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <div className="bg-gray-50 rounded-[3rem] p-12 md:p-20 flex flex-col items-center text-center relative overflow-hidden">
            <div className="max-w-3xl z-10">
              <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-gray-900 mb-8">
                Koperasi Konsumen Masjid Jami'e Harapan Jaya
              </h2>
              <p className="text-gray-500 font-medium text-lg md:text-xl leading-relaxed mb-12">
                Koperasi Konsumen Masjid Jami'e Harapan Jaya didirikan sebagai wujud nyata pengabdian untuk menyejahterakan jamaah dan masyarakat sekitar melalui prinsip-prinsip ekonomi yang adil dan transparan.
              </p>
            </div>
            
            {/* Background Decoration */}
            <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary/5 rounded-full blur-3xl"></div>
            <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-primary/5 rounded-full blur-3xl"></div>
          </div>
        </div>
      </section>

      {/* Minimalist Footer */}
      <footer className="border-t border-gray-100 py-16">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex flex-col items-center md:items-start gap-4">
            <img src="/logo.png" alt="Logo Koperasi" className="h-32 md:h-40 w-auto drop-shadow-sm" />
            <p className="text-sm text-gray-400 font-medium text-center md:text-left">
              © {new Date().getFullYear()} Koperasi Konsumen Masjid Jami'e Harapan Jaya. <br className="hidden md:block" /> All rights reserved.
            </p>
          </div>
          
          <div className="flex items-center gap-6">
            <a 
              href="https://share.google/wtAo9kTS8O4xI6JV5" 
              target="_blank" 
              rel="noreferrer" 
              className="w-12 h-12 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-primary hover:text-white transition-all btn-press"
              aria-label="Google Maps"
            >
              <MapPin className="w-5 h-5" />
            </a>
            <a 
              href="https://www.instagram.com/explore/locations/954072061/masjid-jamie-harapan-jaya-bekasi/" 
              target="_blank" 
              rel="noreferrer" 
              className="w-12 h-12 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-primary hover:text-white transition-all btn-press"
              aria-label="Instagram"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
