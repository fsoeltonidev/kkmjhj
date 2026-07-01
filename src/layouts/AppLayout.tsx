import { useState, useRef, useEffect } from 'react';
import { Outlet, NavLink, Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { Toaster } from 'sonner';
import { LogOut, Menu, X, LayoutDashboard, Users, Package, FileText, Box, Wallet, Store, ChevronDown, ChevronRight, Activity, ShoppingCart, TrendingUp } from 'lucide-react';

function NavGroup({ title, icon, children, isOpenByDefault = false }: { title: string, icon: React.ReactNode, children: React.ReactNode, isOpenByDefault?: boolean }) {
  const [isOpen, setIsOpen] = useState(isOpenByDefault);
  
  return (
    <div className="mb-1">
      <button 
        onClick={() => setIsOpen(!isOpen)} 
        className={`w-full flex items-center justify-between px-3 py-2.5 text-[13px] font-medium rounded-xl transition-all duration-200 ${isOpen ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/50'}`}
      >
        <div className="flex items-center gap-x-3">
          <div className={`${isOpen ? 'text-emerald-500' : 'text-slate-400'}`}>
            {icon}
          </div>
          {title}
        </div>
        <div className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-slate-400' : 'text-slate-300'}`}>
          <ChevronDown size={14} />
        </div>
      </button>
      <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-96 opacity-100 mt-1' : 'max-h-0 opacity-0'}`}>
        <div className="flex flex-col space-y-0.5 pl-[34px] pr-2 pb-2">
          {children}
        </div>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const { signOut, user, role } = useAuthStore();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-x-3 px-3 py-2 text-[13px] font-medium rounded-lg transition-all duration-200 ${
      isActive 
        ? 'bg-emerald-500/10 text-emerald-700' 
        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/50'
    }`;

  const toggleMobileMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const renderNavLinks = () => (
    <nav className="flex flex-col space-y-1 pb-24 md:pb-6">
      <NavLink to="/dashboard" onClick={closeMobileMenu} className={navClass} end>
        <LayoutDashboard size={16} />
        Dashboard
      </NavLink>
      
      {role === 'ADMIN' && (
        <div className="pt-4 pb-1">
          <div className="px-3 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Management</div>
          
          <NavGroup 
            title="Anggota & Simpanan" 
            icon={<Users size={16} />} 
            isOpenByDefault={location.pathname.includes('/members') || location.pathname.includes('/savings') || location.pathname.includes('/shu')}
          >
            <NavLink to="/dashboard/admin/members" onClick={closeMobileMenu} className={navClass}>Data Anggota</NavLink>
            <NavLink to="/dashboard/admin/savings" onClick={closeMobileMenu} className={navClass}>Data Simpanan</NavLink>
            <NavLink to="/dashboard/admin/shu" onClick={closeMobileMenu} className={navClass}>Pembagian SHU</NavLink>
          </NavGroup>

          <NavGroup 
            title="Inventori & Stok" 
            icon={<Package size={16} />} 
            isOpenByDefault={location.pathname.includes('/products') || location.pathname.includes('/purchases') || location.pathname.includes('/stock-opname') || location.pathname.includes('/inventory-alerts')}
          >
            <NavLink to="/dashboard/admin/products" onClick={closeMobileMenu} className={navClass}>Katalog Produk</NavLink>
            <NavLink to="/dashboard/admin/purchases" onClick={closeMobileMenu} className={navClass}>Pembelian (PO)</NavLink>
            <NavLink to="/dashboard/admin/stock-opname" onClick={closeMobileMenu} className={navClass}>Stok Opname</NavLink>
            <NavLink to="/dashboard/admin/inventory-alerts" onClick={closeMobileMenu} className={navClass}>Peringatan Stok</NavLink>
          </NavGroup>

          <NavGroup 
            title="Akuntansi & Laporan" 
            icon={<TrendingUp size={16} />} 
            isOpenByDefault={location.pathname.includes('/accounting')}
          >
            <NavLink to="/dashboard/admin/accounting" onClick={closeMobileMenu} className={navClass}>Laporan Keuangan</NavLink>
          </NavGroup>
        </div>
      )}

      {(role === 'ADMIN' || role === 'KASIR') && (
        <div className="pt-2 pb-1">
          <div className="px-3 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Operasional</div>
          <NavGroup 
            title="Toko & Kasir" 
            icon={<Store size={16} />} 
            isOpenByDefault={location.pathname.includes('/kasir') || location.pathname.includes('/orders')}
          >
            <NavLink to="/dashboard/kasir/pos" onClick={closeMobileMenu} className={navClass}>Point of Sale (POS)</NavLink>
            <NavLink to="/dashboard/kasir/retur" onClick={closeMobileMenu} className={navClass}>Retur Penjualan</NavLink>
            <NavLink to="/dashboard/admin/orders" onClick={closeMobileMenu} className={navClass}>Pesanan Online</NavLink>
          </NavGroup>
        </div>
      )}

      <div className="pt-2 pb-1">
        <div className="px-3 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Layanan Umum</div>
        <NavLink to="/dashboard/ecommerce/catalog" onClick={closeMobileMenu} className={navClass}>
          <ShoppingCart size={16} /> Belanja Online
        </NavLink>
        <NavLink to="/dashboard/ecommerce/orders" onClick={closeMobileMenu} className={navClass}>
          <Box size={16} /> Pesanan Saya
        </NavLink>
      </div>

      {role === 'MEMBER' && (
        <div className="pt-2 pb-1">
          <div className="px-3 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Area Anggota</div>
          <NavLink to="/dashboard/member/profile" onClick={closeMobileMenu} className={navClass}>
            <Users size={16} /> Profil Saya
          </NavLink>
          <NavLink to="/dashboard/member/savings" onClick={closeMobileMenu} className={navClass}>
            <Wallet size={16} /> Simpanan Saya
          </NavLink>
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen flex font-sans bg-[#F8FAFC] text-slate-900 selection:bg-emerald-500/30 selection:text-emerald-900">
      <Toaster position="top-center" richColors theme="light" />

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 md:hidden animate-in fade-in duration-200"
          onClick={closeMobileMenu}
        >
          <div 
            className="w-[280px] h-full bg-white shadow-2xl p-5 flex flex-col animate-in slide-in-from-left duration-300 overflow-y-auto" 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-8 px-2">
              <Link to="/dashboard" onClick={closeMobileMenu} className="flex items-center gap-2 py-2">
                <img src="/logo.png" alt="Logo Koperasi" className="h-10 w-auto drop-shadow-sm" />
              </Link>
              <button onClick={closeMobileMenu} className="text-slate-400 hover:text-slate-900 p-1 rounded-md transition-colors btn-press">
                <X size={20} />
              </button>
            </div>
            {renderNavLinks()}
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-[260px] fixed inset-y-0 left-0 z-40 bg-white border-r border-slate-200/60 shadow-[2px_0_24px_rgba(0,0,0,0.01)]">
        <div className="flex h-16 shrink-0 items-center px-6 border-b border-slate-100">
          <Link to="/dashboard" className="flex items-center gap-3 transition-transform hover:scale-95 duration-300 py-2">
            <img src="/logo.png" alt="Logo Koperasi" className="h-10 w-auto drop-shadow-sm" />
          </Link>
        </div>
        
        <div className="flex-1 overflow-y-auto px-4 py-5 scrollbar-hide">
          {renderNavLinks()}
        </div>
      </aside>

      {/* Main content wrapper */}
      <div className="flex-1 flex flex-col md:pl-[260px] min-h-screen">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-x-4 border-b border-slate-200/60 bg-white/80 backdrop-blur-xl px-4 sm:px-6 lg:px-8">
          <button onClick={toggleMobileMenu} className="md:hidden text-slate-500 hover:text-slate-900 p-2 -ml-2 rounded-lg transition-all btn-press">
            <Menu size={20} />
          </button>

          <div className="flex flex-1 gap-x-4 self-stretch lg:gap-x-6 justify-end items-center">
            <div className="relative" ref={profileRef}>
              <button 
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-3 rounded-full bg-white hover:bg-slate-50 border border-slate-200 shadow-sm transition-all btn-press focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              >
                <div className="flex items-center justify-center w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs uppercase">
                  {user?.email ? user.email.slice(0, 2) : '?'}
                </div>
                <div className="hidden sm:flex flex-col items-start">
                  <span className="text-[11px] font-semibold text-slate-700 leading-none truncate max-w-[100px]">{user?.email}</span>
                  <span className="text-[9px] font-medium text-slate-400 uppercase tracking-wider mt-1 leading-none">{role}</span>
                </div>
                <ChevronDown size={14} className="text-slate-400 ml-1 hidden sm:block" />
              </button>
              
              {isProfileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200/60 p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1 sm:hidden">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user?.email}</p>
                    <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mt-1">{role}</p>
                  </div>
                  
                  <button 
                    onClick={() => {
                      setIsProfileOpen(false);
                      signOut();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 text-[13px] text-rose-600 font-medium hover:bg-rose-50 rounded-xl transition-colors btn-press"
                  >
                    <LogOut size={16} />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-8">
          <div className="animate-in fade-in duration-500 slide-in-from-bottom-2 h-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

