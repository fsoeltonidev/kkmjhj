import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import ReceiptPrint from '../../components/ReceiptPrint';
import { toast } from 'sonner';
import { Loader2, PauseCircle, PlayCircle, WifiOff, Wifi } from 'lucide-react';

interface CartItem {
  id: number;
  product: any;
  qty: number;
}

interface HoldTransaction {
  id: string;
  name: string;
  cart: CartItem[];
  member: any | null;
  timestamp: number;
}

export default function Pos() {
  const { user } = useAuthStore();
  const [products, setProducts] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedMember, setSelectedMember] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  
  // Voucher
  const [voucherCode, setVoucherCode] = useState('');
  const [activeVoucher, setActiveVoucher] = useState<any | null>(null);
  
  // Offline & Hold State
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState<any[]>([]);
  const [holdQueue, setHoldQueue] = useState<HoldTransaction[]>([]);
  const [showHoldModal, setShowHoldModal] = useState(false);
  const [holdName, setHoldName] = useState('');

  // Payment Modal
  const [showPayment, setShowPayment] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('TUNAI');
  const [cashAmount, setCashAmount] = useState('');
  const [processing, setProcessing] = useState(false);
  const [savingBalance, setSavingBalance] = useState<number | null>(null);

  // Receipt
  const [receiptData, setReceiptData] = useState<any>(null);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>('catalog');

  useEffect(() => {
    // Network listeners
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    // Load local storage queues
    const savedHold = localStorage.getItem('pos_hold_queue');
    if (savedHold) setHoldQueue(JSON.parse(savedHold));
    
    const savedOffline = localStorage.getItem('pos_offline_queue');
    if (savedOffline) setOfflineQueue(JSON.parse(savedOffline));

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync Offline Queue when online
  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && !processing) {
      syncOfflineQueue();
    }
  }, [isOnline, offlineQueue.length]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (selectedMember) {
      supabase
        .from('saving_accounts')
        .select('saldo, saving_types!inner(jenis)')
        .eq('member_id', selectedMember.id)
        .eq('saving_types.jenis', 'SUKARELA')
        .single()
        .then(({ data }) => setSavingBalance(data ? data.saldo : 0));
    } else {
      setSavingBalance(null);
    }
  }, [selectedMember]);

  async function fetchData() {
    try {
      // Fetch active products
      const { data: prodData } = await supabase
        .from('products')
        .select('id, sku, barcode, nama, harga_jual_anggota, harga_jual_umum, stok_saat_ini')
        .eq('is_active', true);
      if (prodData) setProducts(prodData);

      // Fetch active members
      const { data: memberData } = await supabase
        .from('members')
        .select('id, no_anggota, nama_lengkap')
        .eq('status', 'AKTIF');
      if (memberData) setMembers(memberData);
    } catch (e) {
      console.error("Offline mode active, using cached data if available");
    }
  }

  const syncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
    toast.info(`Sinkronisasi ${offlineQueue.length} transaksi offline...`);
    
    let successCount = 0;
    const newQueue = [...offlineQueue];
    
    for (let i = 0; i < offlineQueue.length; i++) {
      const tx = offlineQueue[i];
      try {
        const { error: rpcError } = await supabase.rpc('process_pos_transaction', tx.rpcPayload);
        if (rpcError) throw rpcError;
        
        // Mark as synced by removing from queue array
        successCount++;
        newQueue.splice(i, 1);
        i--; // adjust index after splice
      } catch (e) {
        console.error('Failed to sync tx:', e);
      }
    }
    
    setOfflineQueue(newQueue);
    localStorage.setItem('pos_offline_queue', JSON.stringify(newQueue));
    if (successCount > 0) {
      toast.success(`${successCount} transaksi offline berhasil disinkronisasi!`);
      fetchData(); // refresh stock
    }
  };

  const addToCart = (product: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        return prev.map(item => 
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { id: Date.now(), product, qty: 1 }];
    });
  };

  const removeFromCart = (id: number) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  const updateQty = (id: number, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQty = Math.max(1, item.qty + delta);
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const checkVoucher = async () => {
    if (!voucherCode) return;
    if (!isOnline) {
      toast.error('Cek voucher membutuhkan koneksi internet');
      return;
    }
    const { data, error } = await supabase.from('vouchers').select('*').eq('code', voucherCode).single();
    if (error || !data) {
      toast.error('Voucher tidak ditemukan');
      setActiveVoucher(null);
      return;
    }
    if (data.valid_until && new Date(data.valid_until) < new Date()) {
      toast.error('Voucher sudah kedaluwarsa');
      setActiveVoucher(null);
      return;
    }
    if (data.max_uses && data.current_uses >= data.max_uses) {
      toast.error('Kuota voucher habis');
      setActiveVoucher(null);
      return;
    }
    toast.success('Voucher berhasil digunakan!');
    setActiveVoucher(data);
  };

  const getPrice = (product: any) => selectedMember ? product.harga_jual_anggota : product.harga_jual_umum;
  const subTotal = cart.reduce((sum, item) => sum + (getPrice(item.product) * item.qty), 0);
  
  let discountAmount = 0;
  if (activeVoucher && subTotal >= (activeVoucher.min_purchase || 0)) {
    if (activeVoucher.discount_type === 'FIXED') {
      discountAmount = activeVoucher.discount_value;
    } else {
      discountAmount = subTotal * (activeVoucher.discount_value / 100);
    }
  }
  const totalAmount = Math.max(0, subTotal - discountAmount);

  // Hold Transaction Logic
  const handleHoldTransaction = () => {
    if (cart.length === 0) return;
    setShowHoldModal(true);
  };

  const confirmHold = (e: React.FormEvent) => {
    e.preventDefault();
    const newHold: HoldTransaction = {
      id: `HOLD-${Date.now()}`,
      name: holdName,
      cart: [...cart],
      member: selectedMember,
      timestamp: Date.now()
    };
    const updatedQueue = [...holdQueue, newHold];
    setHoldQueue(updatedQueue);
    localStorage.setItem('pos_hold_queue', JSON.stringify(updatedQueue));
    
    // Reset cart
    setCart([]);
    setSelectedMember(null);
    setHoldName('');
    setShowHoldModal(false);
    toast.success(`Transaksi atas nama ${newHold.name} berhasil ditunda.`);
  };

  const resumeHold = (hold: HoldTransaction) => {
    if (cart.length > 0) {
      if (!confirm('Keranjang saat ini akan ditimpa. Lanjutkan?')) return;
    }
    setCart(hold.cart);
    setSelectedMember(hold.member);
    
    const updatedQueue = holdQueue.filter(h => h.id !== hold.id);
    setHoldQueue(updatedQueue);
    localStorage.setItem('pos_hold_queue', JSON.stringify(updatedQueue));
    toast.success('Transaksi berhasil dilanjutkan.');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    
    setProcessing(true);
    
    try {
      const userData = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.session?.user;
      const kasirEmail = userData?.email || user?.email;
      
      let kasirId = 0;
      if (isOnline) {
        const { data: dbUser } = await supabase.from('users').select('id').eq('email', kasirEmail).single();
        if (dbUser) kasirId = dbUser.id;
      } else {
        // Fallback for offline if id not cached
        kasirId = 1; 
      }
      
      const cash = parseFloat(cashAmount || '0');
      if (paymentMethod === 'TUNAI' && cash < totalAmount) {
        toast.error('Uang tunai kurang!');
        setProcessing(false); return;
      }
      if (paymentMethod === 'SIMPANAN' && savingBalance !== null && savingBalance < totalAmount) {
        toast.error('Saldo Simpanan Sukarela tidak mencukupi!');
        setProcessing(false); return;
      }

      const mappedCart = cart.map(item => ({
        product_id: item.product.id,
        qty: item.qty,
        price: getPrice(item.product)
      }));

      const rpcPayload = {
        p_kasir_id: kasirId,
        p_member_id: selectedMember ? selectedMember.id : null,
        p_total: totalAmount,
        p_is_member: !!selectedMember,
        p_pay_with_saving: paymentMethod === 'SIMPANAN',
        p_metode_bayar: paymentMethod,
        p_tunai: paymentMethod === 'TUNAI' ? cash : 0,
        p_cart: mappedCart
      };

      let invoiceNo = '';

      if (isOnline) {
        const { data: rpcData, error: rpcError } = await supabase.rpc('process_pos_transaction', rpcPayload);
        if (rpcError) throw rpcError;
        invoiceNo = rpcData.no_invoice;
        
        // Apply voucher if used
        if (activeVoucher && rpcData.id) {
          await supabase.from('sales').update({ 
            voucher_id: activeVoucher.id,
            discount_amount: discountAmount 
          }).eq('id', rpcData.id);
            // Fire and forget without .catch to avoid TS error on Supabase builder, handle inside if needed or just await.
            supabase.rpc('increment_voucher_uses', { p_voucher_id: activeVoucher.id }).then(({error}) => { if(error) console.error(error); });
        }
      } else {
        // Offline Mode
        invoiceNo = `OFFLINE-${Date.now()}`;
        const newOfflineQueue = [...offlineQueue, {
          id: invoiceNo,
          timestamp: Date.now(),
          rpcPayload
        }];
        setOfflineQueue(newOfflineQueue);
        localStorage.setItem('pos_offline_queue', JSON.stringify(newOfflineQueue));
        toast.info('Sistem offline. Transaksi disimpan ke antrean lokal.');
      }

      setReceiptData({
        no_transaksi: invoiceNo,
        tanggal: new Date().toLocaleString('id-ID'),
        kasir: kasirEmail,
        member: selectedMember?.nama_lengkap || 'Umum',
        items: cart.map(item => ({ ...item, price: getPrice(item.product) })),
        subTotal,
        discountAmount,
        total: totalAmount,
        metode_bayar: paymentMethod,
        tunai: cash,
        kembali: paymentMethod === 'TUNAI' ? cash - totalAmount : 0
      });
      
      setCart([]);
      setShowPayment(false);
      setCashAmount('');
      setSelectedMember(null);
      setActiveVoucher(null);
      setVoucherCode('');
      
      if (isOnline) fetchData(); 

    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Terjadi kesalahan saat memproses transaksi.');
    } finally {
      setProcessing(false);
    }
  };

  const filteredProducts = products.filter(p => 
    p.nama.toLowerCase().includes(search.toLowerCase()) || 
    p.sku.toLowerCase().includes(search.toLowerCase()) ||
    (p.barcode && p.barcode.includes(search))
  );

  return (
    <div className="flex flex-col md:flex-row h-[calc(100vh-100px)] md:h-[calc(100vh-120px)] gap-4 md:gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700 relative">
      
      {/* Network Status Indicator */}
      <div className={`absolute top-4 right-4 z-10 flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold shadow-sm ${isOnline ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
        {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5 animate-pulse" />}
        {isOnline ? 'ONLINE' : 'OFFLINE MODE'}
      </div>

      {/* Mobile Tabs */}
      <div className="flex md:hidden bg-white/50 backdrop-blur-xl border border-black/[0.04] p-1.5 rounded-full mb-4 shrink-0 mx-auto w-full max-w-sm shadow-sm relative z-20 mt-12 md:mt-0">
        <button 
          onClick={() => setMobileTab('catalog')}
          className={`flex-1 py-2.5 text-sm font-bold rounded-full transition-all ${mobileTab === 'catalog' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:text-slate-900'}`}
        >
          Katalog
        </button>
        <button 
          onClick={() => setMobileTab('cart')}
          className={`flex-1 py-2.5 text-sm font-bold rounded-full transition-all flex items-center justify-center gap-2 ${mobileTab === 'cart' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:text-slate-900'}`}
        >
          Keranjang
          {cart.length > 0 && (
            <span className={`text-[10px] w-5 h-5 flex items-center justify-center rounded-full ${mobileTab === 'cart' ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {cart.reduce((sum, item) => sum + item.qty, 0)}
            </span>
          )}
        </button>
      </div>

      {/* Product List Section (Left) */}
      <div className={`flex-1 glass flex-col rounded-[2rem] shadow-soft border border-black/[0.04] relative pt-2 md:pt-0 overflow-hidden ${mobileTab === 'catalog' ? 'flex' : 'hidden md:flex'}`}>
        <div className="p-5 border-b border-border flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 w-full">
            <input 
              type="text" 
              placeholder="Cari produk, SKU, barcode..." 
              className="w-full px-5 py-3.5 bg-white/50 border border-black/[0.04] rounded-full focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition-all text-sm font-medium shadow-sm"
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
            />
          </div>
          <div className="w-full sm:w-64 flex gap-2">
            <select 
              className="flex-1 px-5 py-3.5 bg-white/50 border border-black/[0.04] rounded-full focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition-all text-sm font-medium cursor-pointer shadow-sm"
              value={selectedMember?.id || ''}
              onChange={e => {
                const mem = members.find(m => m.id.toString() === e.target.value);
                setSelectedMember(mem || null);
              }}
            >
              <option value="">Pelanggan Umum</option>
              {members.map(m => (
                <option key={m.id} value={m.id}>{m.no_anggota} - {m.nama_lengkap}</option>
              ))}
            </select>
          </div>
        </div>
        
        <div className="flex-1 p-5 overflow-y-auto custom-scrollbar bg-background/50">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredProducts.map(p => (
              <div 
                key={p.id} 
                onClick={() => addToCart(p)}
                className="bg-white border border-black/[0.04] rounded-2xl p-5 cursor-pointer hover:shadow-hover hover:-translate-y-1 transition-all duration-300 btn-press group"
              >
                <div className="text-xs text-muted-foreground mb-1">{p.sku}</div>
                <div className="font-semibold text-sm line-clamp-2 mb-2 text-foreground group-hover:text-primary transition-colors">{p.nama}</div>
                <div className="flex justify-between items-end mt-auto">
                  <div className="font-bold text-primary">Rp {p.harga_jual_umum.toLocaleString('id-ID')}</div>
                  <div className="text-xs text-muted-foreground font-medium bg-secondary px-2 py-1 rounded-md">Stok: {p.stok_saat_ini}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={`w-full md:w-[26rem] glass flex-col shrink-0 rounded-[2rem] shadow-soft border border-black/[0.04] overflow-hidden ${mobileTab === 'cart' ? 'flex' : 'hidden md:flex'}`}>
        <div className="p-6 border-b border-black/[0.04] flex justify-between items-center bg-white/40">
          <h2 className="font-extrabold text-xl text-slate-900 flex items-center gap-2">
            Keranjang 
            {holdQueue.length > 0 && (
               <span className="bg-amber-100 text-amber-700 text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">
                 {holdQueue.length} Ditunda
               </span>
            )}
          </h2>
          <div className="flex gap-2">
            {holdQueue.length > 0 && (
              <div className="relative group">
                <button className="bg-secondary text-foreground p-1.5 rounded-lg btn-press">
                  <PlayCircle className="w-5 h-5" />
                </button>
                <div className="absolute right-0 top-full mt-2 w-64 bg-card border border-border shadow-lg rounded-xl p-2 hidden group-hover:block z-50">
                  <div className="text-xs font-bold text-muted-foreground mb-2 px-2">Daftar Transaksi Ditunda</div>
                  {holdQueue.map(hq => (
                    <div key={hq.id} onClick={() => resumeHold(hq)} className="p-3 hover:bg-secondary rounded-lg cursor-pointer flex justify-between items-center mb-1 border border-transparent hover:border-border transition-all">
                      <div>
                        <div className="font-bold text-sm text-foreground">{hq.name}</div>
                        <div className="text-xs text-muted-foreground">{new Date(hq.timestamp).toLocaleTimeString()} • {hq.cart.length} item</div>
                      </div>
                      <PlayCircle className="w-4 h-4 text-primary" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            <button 
              onClick={handleHoldTransaction}
              disabled={cart.length === 0}
              className="bg-secondary text-foreground p-1.5 rounded-lg disabled:opacity-50 btn-press"
              title="Tunda Transaksi (Hold)"
            >
              <PauseCircle className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-2">
          {cart.map(item => (
              <div key={item.id} className="flex gap-3 bg-white border border-black/[0.04] p-4 rounded-2xl shadow-sm relative group mb-3 hover:shadow-md transition-shadow">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-foreground line-clamp-1">{item.product.nama}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Rp {getPrice(item.product).toLocaleString('id-ID')}</div>
                </div>
                <div className="flex items-center gap-2 bg-secondary rounded-lg p-1 border border-border h-fit my-auto">
                  <button onClick={() => updateQty(item.id, -1)} className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-background text-foreground font-medium transition-colors btn-press">-</button>
                  <span className="text-sm font-bold w-6 text-center text-foreground">{item.qty}</span>
                  <button onClick={() => updateQty(item.id, 1)} className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-background text-foreground font-medium transition-colors btn-press">+</button>
                </div>
                <button 
                  onClick={() => removeFromCart(item.id)}
                  className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground w-6 h-6 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs shadow-sm btn-press"
                >
                  ✕
                </button>
              </div>
          ))}
          {cart.length === 0 && (
            <div className="text-center text-muted-foreground py-12 flex flex-col items-center">
              <span className="text-4xl mb-2">🛒</span>
              <p>Keranjang masih kosong</p>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-black/[0.04] bg-white/40">
          {/* Voucher Input */}
          <div className="flex gap-2 mb-5">
            <input 
              type="text" 
              placeholder="Kode Voucher..." 
              value={voucherCode}
              onChange={e => setVoucherCode(e.target.value.toUpperCase())}
              className="flex-1 px-4 py-3 bg-white border border-black/[0.04] shadow-sm rounded-full focus:ring-2 focus:ring-slate-900 outline-none text-sm font-bold uppercase"
            />
            <button onClick={checkVoucher} className="px-5 bg-slate-900 text-white hover:bg-slate-800 rounded-full text-sm font-bold btn-press shadow-md">Cek</button>
          </div>

          <div className="space-y-2 mb-5">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Subtotal</span>
              <span className="font-medium text-foreground">Rp {subTotal.toLocaleString('id-ID')}</span>
            </div>
            {selectedMember && (
              <div className="flex justify-between text-sm text-teal-600 bg-teal-500/10 px-2 py-1 rounded-md font-medium">
                <span>Diskon Member Aktif</span>
                <span>Termasuk</span>
              </div>
            )}
            {activeVoucher && (
              <div className="flex justify-between text-sm text-green-600 bg-green-500/10 px-2 py-1 rounded-md font-medium">
                <span>Voucher ({activeVoucher.code})</span>
                <span>- Rp {discountAmount.toLocaleString('id-ID')}</span>
              </div>
            )}
            <div className="flex justify-between text-xl font-extrabold text-foreground pt-3 border-t border-border border-dashed">
              <span>Total</span>
              <span>Rp {totalAmount.toLocaleString('id-ID')}</span>
            </div>
          </div>
          
          <button 
            disabled={cart.length === 0}
            onClick={() => setShowPayment(true)}
            className="w-full bg-slate-900 text-white py-4 rounded-full shadow-md font-bold text-lg disabled:opacity-50 btn-press disabled:transform-none hover:bg-slate-800 transition-colors"
          >
            Bayar Sekarang
          </button>
        </div>
      </div>

      {/* Hold Transaction Modal */}
      {showHoldModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in">
          <form onSubmit={confirmHold} className="glass w-full max-w-sm rounded-[2rem] shadow-hover border border-black/[0.04] overflow-hidden">
            <div className="p-5 border-b border-border bg-secondary/30">
              <h2 className="text-lg font-bold">Tunda Transaksi (Hold)</h2>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-2">Nama Referensi</label>
                <input 
                  type="text" 
                  required
                  autoFocus
                  placeholder="Contoh: Bapak Budi"
                  value={holdName}
                  onChange={e => setHoldName(e.target.value)}
                  className="w-full p-3 bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none"
                />
              </div>
            </div>
            <div className="p-4 border-t border-border flex gap-3 bg-secondary/10">
              <button type="button" onClick={() => setShowHoldModal(false)} className="flex-1 py-2 font-bold text-muted-foreground hover:bg-secondary rounded-lg">Batal</button>
              <button type="submit" className="flex-1 py-2 bg-primary text-primary-foreground font-bold rounded-lg shadow-sm">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Modal */}
      {showPayment && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="glass w-full max-w-md rounded-[2rem] shadow-hover overflow-hidden border border-black/[0.04] animate-in zoom-in-95 duration-200">
            <div className="p-8 border-b border-black/[0.04] bg-white/50 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-extrabold text-foreground">Pembayaran</h2>
                <p className="text-muted-foreground text-sm mt-1">{isOnline ? 'Selesaikan transaksi kasir' : 'Mode Offline Aktif'}</p>
              </div>
              {!isOnline && <WifiOff className="text-red-500 w-6 h-6 animate-pulse" />}
            </div>
            
            <form onSubmit={handleCheckout} className="p-8 space-y-6 bg-white/30">
              <div className="bg-slate-900 text-white p-6 rounded-3xl text-center shadow-lg">
                <div className="text-white/70 text-sm font-medium mb-1">Total Tagihan</div>
                <div className="text-4xl font-extrabold tracking-tight">Rp {totalAmount.toLocaleString('id-ID')}</div>
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-foreground mb-2">Metode Pembayaran</label>
                <div className="grid grid-cols-3 gap-2">
                  {['TUNAI', 'QRIS', 'SIMPANAN'].map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      disabled={m === 'SIMPANAN' && (!selectedMember || !isOnline)}
                      className={`py-3 px-2 text-sm font-bold rounded-2xl border-2 transition-all btn-press ${
                        paymentMethod === m 
                          ? 'border-slate-900 bg-slate-900 text-white shadow-md' 
                          : 'border-black/[0.04] bg-white text-slate-700 hover:border-slate-300 disabled:opacity-30'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                {paymentMethod === 'SIMPANAN' && !selectedMember && (
                  <p className="text-xs text-red-500 mt-1">Harus memilih pelanggan anggota</p>
                )}
                {paymentMethod === 'SIMPANAN' && !isOnline && (
                  <p className="text-xs text-red-500 mt-1">Pembayaran simpanan tidak tersedia saat offline</p>
                )}
                {paymentMethod === 'SIMPANAN' && selectedMember && savingBalance !== null && isOnline && (
                  <p className={`text-xs mt-1 font-semibold ${savingBalance >= totalAmount ? 'text-green-600' : 'text-red-500'}`}>
                    Sisa Saldo Sukarela: Rp {savingBalance.toLocaleString('id-ID')}
                  </p>
                )}
              </div>

              {paymentMethod === 'TUNAI' && (
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">Uang Diterima (Rp)</label>
                  <input 
                    type="number" 
                    required
                    min={totalAmount}
                    value={cashAmount}
                    onChange={e => setCashAmount(e.target.value)}
                    className="w-full px-5 py-4 bg-white border border-black/[0.08] shadow-sm rounded-full focus:ring-2 focus:ring-slate-900 outline-none transition-all font-bold text-lg"
                    placeholder="0"
                    autoFocus
                  />
                  {cashAmount && parseInt(cashAmount) >= totalAmount && (
                    <div className="mt-3 bg-teal-500/10 text-teal-600 p-3 rounded-xl text-sm font-semibold border border-teal-500/20 flex justify-between">
                      <span>Kembalian:</span>
                      <span className="text-base">Rp {(parseInt(cashAmount) - totalAmount).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'QRIS' && (
                <div className="text-center p-4 bg-secondary/50 rounded-xl border border-border">
                  <div className="w-32 h-32 bg-background mx-auto mb-2 flex items-center justify-center font-bold text-muted-foreground rounded-lg">QRIS</div>
                  <p className="text-sm text-muted-foreground">Scan QR Code ini menggunakan E-Wallet atau M-Banking pelanggan.</p>
                </div>
              )}

              <div className="pt-6 flex gap-3">
                <button 
                  type="button"
                  onClick={() => setShowPayment(false)}
                  className="flex-1 px-4 py-4 bg-white border border-black/[0.08] text-slate-700 rounded-full font-bold hover:bg-slate-50 transition-colors btn-press shadow-sm"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={processing || (paymentMethod === 'TUNAI' && (!cashAmount || parseInt(cashAmount) < totalAmount))}
                  className={`flex-1 px-4 py-4 text-white rounded-full font-bold shadow-md hover:opacity-90 transition-opacity disabled:opacity-50 btn-press flex items-center justify-center gap-2 ${!isOnline ? 'bg-amber-600' : 'bg-slate-900'}`}
                >
                  {processing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Memproses...
                    </>
                  ) : (!isOnline ? 'Simpan (Offline)' : 'Proses & Cetak')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Printer UI */}
      {receiptData && (
        <ReceiptPrint data={receiptData} onClose={() => setReceiptData(null)} />
      )}
    </div>
  );
}
