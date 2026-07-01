import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { useCartStore } from './Catalog';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, MapPin, Package, CreditCard, CheckCircle } from 'lucide-react';

export default function CartCheckout() {
  const { session, memberId } = useAuthStore();
  const { cart, clearCart } = useCartStore();
  const isMember = !!memberId;

  const [step, setStep] = useState<'details' | 'payment' | 'success'>('details');
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState<any>(null);

  // Form State
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [metodePengambilan, setMetodePengambilan] = useState('PICKUP');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('CASH_ON_PICKUP');
  const [catatan, setCatatan] = useState('');

  const subtotal = cart.reduce((s, i) => s + (i.product.selectedPrice * i.qty), 0);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      toast.error('Keranjang kosong!');
      return;
    }
    setSubmitting(true);
    try {
      const cartPayload = cart.map(i => ({
        product_id: i.product.id,
        qty: i.qty,
        price: i.product.selectedPrice
      }));

      const { data, error } = await supabase.rpc('place_online_order', {
        p_member_id: memberId || null,
        p_guest_name: name,
        p_guest_phone: phone,
        p_metode_pengambilan: metodePengambilan,
        p_delivery_address: metodePengambilan === 'DELIVERY' ? deliveryAddress : null,
        p_metode_bayar: metodeBayar,
        p_catatan: catatan,
        p_cart: cartPayload
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.message);

      setOrderResult(data);
      setStep('success');
      clearCart();
    } catch (e: any) {
      toast.error(e.message || 'Gagal membuat pesanan');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'success' && orderResult) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 animate-in zoom-in-95 duration-500">
        <div className="bg-white border border-gray-100 rounded-3xl p-8 max-w-md w-full text-center shadow-lg">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-12 h-12 text-green-500" />
          </div>
          <h1 className="text-2xl font-extrabold mb-2">Pesanan Berhasil!</h1>
          <p className="text-gray-500 mb-6">Pesanan Anda sedang kami proses. Harap tunggu konfirmasi dari kami.</p>
          
          <div className="bg-gray-50 rounded-2xl p-4 mb-6 text-left">
            <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Detail Pesanan</div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">No. Pesanan</span>
                <span className="font-bold font-mono">{orderResult.no_order}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Total Bayar</span>
                <span className="font-extrabold text-primary">Rp {orderResult.total?.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Pengambilan</span>
                <span className="font-semibold capitalize">{metodePengambilan === 'PICKUP' ? 'Ambil di Toko' : 'Dikirim'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Pembayaran</span>
                <span className="font-semibold">{metodeBayar.replace('_', ' ')}</span>
              </div>
            </div>
          </div>

          {metodeBayar === 'TRANSFER' && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 text-left text-sm">
              <div className="font-bold text-blue-700 mb-2">📋 Instruksi Transfer</div>
              <p className="text-blue-600">Transfer ke rekening: <span className="font-bold">BRI 1234-5678-9012</span> a.n. Koperasi Masjid JMHJ</p>
              <p className="text-blue-600 mt-1">Nominal: <span className="font-bold">Rp {orderResult.total?.toLocaleString('id-ID')}</span></p>
              <p className="text-blue-600 mt-1 text-xs">Berita: {orderResult.no_order}</p>
            </div>
          )}

          <div className="flex gap-3">
            <Link to="/dashboard/ecommerce/catalog" className="flex-1 py-3 border border-gray-200 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-50 btn-press">
              Belanja Lagi
            </Link>
            {session && (
              <Link to="/dashboard/ecommerce/my-orders" className="flex-1 py-3 bg-primary text-white rounded-xl font-bold text-sm hover:opacity-90 btn-press">
                Pesanan Saya
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="text-center py-24">
        <p className="text-gray-400 font-medium mb-4">Keranjang belanja kosong</p>
        <Link to="/dashboard/ecommerce/catalog" className="text-primary font-bold underline">Kembali Belanja</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/dashboard/ecommerce/catalog" className="text-gray-400 hover:text-primary btn-press">
          <ArrowLeft className="w-6 h-6" />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold">Checkout</h1>
          <p className="text-gray-400 text-sm font-medium">Lengkapi detail pengiriman dan pembayaran</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <form onSubmit={handlePlaceOrder} className="lg:col-span-2 space-y-6">
          {/* Customer Info */}
          <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
            <h2 className="font-bold text-lg mb-5 flex items-center gap-2"><Package className="w-5 h-5 text-primary" /> Informasi Pemesan</h2>
            {session && isMember && (
              <div className="bg-teal-50 border border-teal-100 rounded-xl px-4 py-2 text-sm text-teal-700 font-medium mb-4">
                ✓ Anda berbelanja sebagai Anggota — data sudah tersimpan
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold mb-2">Nama Lengkap *</label>
                <input type="text" required value={name} onChange={e => setName(e.target.value)} placeholder="Nama pemesan..." className="w-full p-3 border border-gray-200 rounded-xl focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none text-sm" />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">No. WhatsApp *</label>
                <input type="tel" required value={phone} onChange={e => setPhone(e.target.value)} placeholder="08xxxxxxxxxx..." className="w-full p-3 border border-gray-200 rounded-xl focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none text-sm" />
              </div>
            </div>
          </div>

          {/* Delivery Method */}
          <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
            <h2 className="font-bold text-lg mb-5 flex items-center gap-2"><MapPin className="w-5 h-5 text-primary" /> Metode Pengambilan</h2>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <button type="button" onClick={() => { setMetodePengambilan('PICKUP'); setMetodeBayar('CASH_ON_PICKUP'); }}
                className={`p-4 border-2 rounded-xl text-left transition-all btn-press ${metodePengambilan === 'PICKUP' ? 'border-primary bg-primary/5' : 'border-gray-200 hover:border-gray-300'}`}>
                <div className="font-bold text-sm">🏪 Ambil di Toko</div>
                <div className="text-xs text-gray-500 mt-1">Datang langsung ke koperasi</div>
              </button>
              <button type="button" onClick={() => { setMetodePengambilan('DELIVERY'); setMetodeBayar('TRANSFER'); }}
                className={`p-4 border-2 rounded-xl text-left transition-all btn-press ${metodePengambilan === 'DELIVERY' ? 'border-primary bg-primary/5' : 'border-gray-200 hover:border-gray-300'}`}>
                <div className="font-bold text-sm">🚚 Dikirim</div>
                <div className="text-xs text-gray-500 mt-1">Antar ke alamat Anda</div>
              </button>
            </div>
            {metodePengambilan === 'DELIVERY' && (
              <div>
                <label className="block text-sm font-semibold mb-2">Alamat Pengiriman *</label>
                <textarea required value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} rows={3} placeholder="Alamat lengkap, RT/RW, Kelurahan, Kecamatan..." className="w-full p-3 border border-gray-200 rounded-xl focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none text-sm resize-none" />
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
            <h2 className="font-bold text-lg mb-5 flex items-center gap-2"><CreditCard className="w-5 h-5 text-primary" /> Metode Pembayaran</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {metodePengambilan === 'PICKUP' && (
                <button type="button" onClick={() => setMetodeBayar('CASH_ON_PICKUP')}
                  className={`p-3.5 border-2 rounded-xl text-sm font-bold transition-all btn-press ${metodeBayar === 'CASH_ON_PICKUP' ? 'border-primary bg-primary/5 text-primary' : 'border-gray-200'}`}>
                  💵 Bayar di Toko
                </button>
              )}
              <button type="button" onClick={() => setMetodeBayar('TRANSFER')}
                className={`p-3.5 border-2 rounded-xl text-sm font-bold transition-all btn-press ${metodeBayar === 'TRANSFER' ? 'border-primary bg-primary/5 text-primary' : 'border-gray-200'}`}>
                🏦 Transfer Bank
              </button>
              {metodePengambilan === 'DELIVERY' && (
                <button type="button" onClick={() => setMetodeBayar('COD')}
                  className={`p-3.5 border-2 rounded-xl text-sm font-bold transition-all btn-press ${metodeBayar === 'COD' ? 'border-primary bg-primary/5 text-primary' : 'border-gray-200'}`}>
                  📦 COD
                </button>
              )}
              {isMember && (
                <button type="button" onClick={() => setMetodeBayar('SIMPANAN')}
                  className={`p-3.5 border-2 rounded-xl text-sm font-bold transition-all btn-press ${metodeBayar === 'SIMPANAN' ? 'border-primary bg-primary/5 text-primary' : 'border-gray-200'}`}>
                  💰 Simpanan Sukarela
                </button>
              )}
            </div>
          </div>

          {/* Notes */}
          <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
            <label className="block text-sm font-semibold mb-2">Catatan (opsional)</label>
            <textarea value={catatan} onChange={e => setCatatan(e.target.value)} rows={2} placeholder="Misal: Tanpa plastik, tolong dikemas rapi..." className="w-full p-3 border border-gray-200 rounded-xl focus:border-primary outline-none text-sm resize-none" />
          </div>

          <button type="submit" disabled={submitting} className="w-full bg-primary text-white py-4 rounded-xl font-extrabold text-base hover:opacity-90 disabled:opacity-50 btn-press flex items-center justify-center gap-2 shadow-sm">
            {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Memproses...</> : `Pesan Sekarang — Rp ${subtotal.toLocaleString('id-ID')}`}
          </button>
        </form>

        {/* Order Summary */}
        <div className="lg:col-span-1">
          <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm sticky top-24">
            <h2 className="font-bold mb-4">Ringkasan Pesanan</h2>
            <div className="space-y-3 mb-4 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
              {cart.map(item => (
                <div key={item.product.id} className="flex gap-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold line-clamp-1">{item.product.nama}</div>
                    <div className="text-gray-400 text-xs">x{item.qty} × Rp {item.product.selectedPrice.toLocaleString('id-ID')}</div>
                  </div>
                  <div className="font-bold text-right shrink-0">Rp {(item.product.selectedPrice * item.qty).toLocaleString('id-ID')}</div>
                </div>
              ))}
            </div>
            <div className="border-t border-dashed pt-4">
              <div className="flex justify-between text-sm text-gray-500 mb-1">
                <span>Subtotal</span>
                <span>Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between font-extrabold text-lg mt-2">
                <span>Total</span>
                <span className="text-primary">Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
