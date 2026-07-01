import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { ShoppingCart, Search, Plus, Minus, X, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

// Local Cart Store (simple state - could use zustand for larger apps)
export type CartItem = { product: any; qty: number };

let cartStore: CartItem[] = [];
const cartListeners: Array<() => void> = [];

export function useCartStore() {
  const [cart, setCart] = useState<CartItem[]>(cartStore);

  useEffect(() => {
    const listener = () => setCart([...cartStore]);
    cartListeners.push(listener);
    return () => { const idx = cartListeners.indexOf(listener); if (idx > -1) cartListeners.splice(idx, 1); };
  }, []);

  const updateCart = (newCart: CartItem[]) => {
    cartStore = newCart;
    cartListeners.forEach(l => l());
  };

  const addToCart = (product: any, isMember: boolean) => {
    const price = isMember ? product.harga_jual_anggota : product.harga_jual_umum;
    const existing = cartStore.find(i => i.product.id === product.id);
    if (existing) {
      updateCart(cartStore.map(i => i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i));
    } else {
      updateCart([...cartStore, { product: { ...product, selectedPrice: price }, qty: 1 }]);
    }
    toast.success(`${product.nama} ditambahkan ke keranjang`);
  };

  const removeFromCart = (productId: number) => {
    updateCart(cartStore.filter(i => i.product.id !== productId));
  };

  const updateQty = (productId: number, delta: number) => {
    updateCart(cartStore.map(i => {
      if (i.product.id === productId) {
        const newQty = Math.max(1, i.qty + delta);
        return { ...i, qty: newQty };
      }
      return i;
    }).filter(i => i.qty > 0));
  };

  const clearCart = () => updateCart([]);

  return { cart, addToCart, removeFromCart, updateQty, clearCart };
}

export default function Catalog() {
  const { session, memberId } = useAuthStore();
  const isMember = !!memberId;
  const navigate = useNavigate();
  const { cart, addToCart, removeFromCart, updateQty } = useCartStore();
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [search, setSearch] = useState('');
  const [showCart, setShowCart] = useState(false);
  const [loading, setLoading] = useState(true);

  const totalItems = cart.reduce((s, i) => s + i.qty, 0);
  const totalPrice = cart.reduce((s, i) => s + (i.product.selectedPrice * i.qty), 0);

  useEffect(() => {
    fetchProducts();
  }, []);

  async function fetchProducts() {
    setLoading(true);
    const { data } = await supabase
      .from('products')
      .select('id, sku, nama, harga_jual_anggota, harga_jual_umum, stok_saat_ini, product_categories(nama), is_active')
      .eq('is_active', true)
      .order('nama');
    if (data) {
      setProducts(data);
      const cats = ['Semua', ...Array.from(new Set(data.map((p: any) => p.product_categories?.nama).filter(Boolean)))];
      setCategories(cats as string[]);
    }
    setLoading(false);
  }

  const filteredProducts = products.filter(p => {
    const matchSearch = p.nama.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase());
    const matchCategory = selectedCategory === 'Semua' || p.product_categories?.nama === selectedCategory;
    return matchSearch && matchCategory;
  });

  const getPrice = (p: any) => isMember ? p.harga_jual_anggota : p.harga_jual_umum;
  const getCartQty = (productId: number) => cart.find(i => i.product.id === productId)?.qty || 0;

  return (
    <div className="min-h-screen bg-gray-50/30">
      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-primary via-primary/90 to-teal-600 text-white py-16 px-4 text-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{backgroundImage: 'radial-gradient(circle at 30% 50%, white 1px, transparent 1px)', backgroundSize: '30px 30px'}} />
        <div className="relative max-w-2xl mx-auto">
          <div className="text-xs font-bold uppercase tracking-[0.2em] mb-3 opacity-70">Koperasi Konsumen</div>
          <h1 className="text-4xl font-extrabold mb-3 tracking-tight">Belanja Online<br/>Masjid Harapan Jaya</h1>
          <p className="text-white/80 mb-6 font-medium">Produk segar, harga terjangkau. Pesan sekarang, ambil di toko atau dikirim.</p>
          {!session && (
            <Link to="/login" className="inline-flex items-center gap-2 bg-white text-primary font-bold px-6 py-3 rounded-full hover:bg-white/90 transition-colors shadow-lg">
              Login untuk Harga Anggota <ChevronRight className="w-4 h-4" />
            </Link>
          )}
          {session && isMember && (
            <div className="inline-flex items-center gap-2 bg-white/20 text-white border border-white/30 font-bold px-5 py-2.5 rounded-full text-sm">
              ✓ Harga Anggota Aktif — Hemat Lebih Banyak!
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-4 mb-8 sticky top-0 z-20 bg-gray-50/95 backdrop-blur py-4 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 border-b border-gray-100">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Cari produk..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none text-sm font-medium shadow-sm"
            />
          </div>
          
          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap transition-all border btn-press ${
                  selectedCategory === cat 
                    ? 'bg-primary text-white border-primary shadow-sm' 
                    : 'bg-white text-gray-600 border-gray-200 hover:border-primary/30'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Cart Button */}
          <button
            onClick={() => setShowCart(true)}
            className="relative flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm hover:opacity-90 btn-press shrink-0"
          >
            <ShoppingCart className="w-5 h-5" />
            <span>Keranjang</span>
            {totalItems > 0 && (
              <span className="absolute -top-2 -right-2 bg-red-500 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold">
                {totalItems}
              </span>
            )}
          </button>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array(8).fill(0).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl h-56 animate-pulse border border-gray-100" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <ShoppingCart className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="font-medium">Produk tidak ditemukan</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredProducts.map(p => {
              const qty = getCartQty(p.id);
              const price = getPrice(p);
              return (
                <div key={p.id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all group">
                  <div className="bg-gradient-to-br from-gray-50 to-gray-100 aspect-square flex items-center justify-center p-4">
                    <div className="text-4xl font-black text-gray-200 select-none">🛒</div>
                  </div>
                  <div className="p-4">
                    <span className="inline-block px-2 py-1 bg-gray-100 text-gray-600 text-xs font-medium rounded-md mb-2">
                      {p.product_categories?.nama || 'Uncategorized'}
                    </span>
                    <div className="font-bold text-gray-900 text-sm line-clamp-2 mb-1">{p.nama}</div>
                    <div className="flex items-baseline gap-1.5 mb-3">
                      <span className="font-extrabold text-primary text-base">Rp {price.toLocaleString('id-ID')}</span>
                      {isMember && p.harga_jual_anggota < p.harga_jual_umum && (
                        <span className="text-xs text-gray-400 line-through">Rp {p.harga_jual_umum.toLocaleString('id-ID')}</span>
                      )}
                    </div>
                    
                    {qty === 0 ? (
                      <button
                        onClick={() => p.stok_saat_ini > 0 ? addToCart(p, isMember) : null}
                        disabled={p.stok_saat_ini <= 0}
                        className={`w-full font-bold py-2 rounded-xl text-sm transition-all btn-press flex items-center justify-center gap-1 ${p.stok_saat_ini > 0 ? 'bg-primary/10 text-primary hover:bg-primary hover:text-white' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                      >
                        {p.stok_saat_ini > 0 ? <><Plus className="w-4 h-4" /> Tambah</> : 'Habis'}
                      </button>
                    ) : (
                      <div className="flex items-center justify-between bg-primary text-white rounded-xl overflow-hidden">
                        <button onClick={() => updateQty(p.id, -1)} className="px-3 py-2 hover:bg-white/20 transition-colors font-bold text-lg btn-press">
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="font-extrabold text-base">{qty}</span>
                        <button onClick={() => {
                          if (qty < p.stok_saat_ini) addToCart(p, isMember);
                          else toast.error('Stok maksimal tercapai');
                        }} className="px-3 py-2 hover:bg-white/20 transition-colors font-bold btn-press">
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                    <div className="text-xs text-gray-400 mt-2 text-center">Stok: {p.stok_saat_ini}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cart Sidebar */}
      {showCart && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={() => setShowCart(false)} />
          <div className="w-full max-w-sm bg-white h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
            <div className="p-5 border-b flex justify-between items-center">
              <h2 className="font-extrabold text-lg">Keranjang ({totalItems})</h2>
              <button onClick={() => setShowCart(false)} className="p-2 hover:bg-gray-100 rounded-full btn-press">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <ShoppingCart className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p>Keranjang kosong</p>
                </div>
              ) : cart.map(item => (
                <div key={item.product.id} className="flex gap-3 border border-gray-100 rounded-xl p-3 items-center">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm line-clamp-1">{item.product.nama}</div>
                    <div className="text-primary font-bold text-sm">Rp {item.product.selectedPrice.toLocaleString('id-ID')}</div>
                  </div>
                  <div className="flex items-center gap-2 bg-gray-50 rounded-lg border">
                    <button onClick={() => updateQty(item.product.id, -1)} className="p-2 hover:bg-gray-100 btn-press text-gray-600">
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-bold text-sm w-5 text-center">{item.qty}</span>
                    <button onClick={() => updateQty(item.product.id, 1)} className="p-2 hover:bg-gray-100 btn-press text-gray-600">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button onClick={() => removeFromCart(item.product.id)} className="text-red-400 hover:text-red-600 btn-press p-1">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {cart.length > 0 && (
              <div className="p-5 border-t bg-gray-50">
                <div className="flex justify-between items-center mb-4 font-bold text-lg">
                  <span>Total</span>
                  <span className="text-primary">Rp {totalPrice.toLocaleString('id-ID')}</span>
                </div>
                <button
                  onClick={() => { setShowCart(false); navigate('/dashboard/ecommerce/checkout'); }}
                  className="w-full bg-primary text-white py-4 rounded-xl font-bold text-base hover:opacity-90 btn-press flex items-center justify-center gap-2"
                >
                  Lanjut Checkout <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
