import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { Search, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

export default function PurchaseManagement() {
  const { session } = useAuthStore();
  
  const [purchases, setPurchases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [showModal, setShowModal] = useState(false);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [cart, setCart] = useState<any[]>([]); // { product, unit, qty, harga }
  const [submitting, setSubmitting] = useState(false);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 300);
    return () => clearTimeout(timer);
  }, [page, pageSize, searchQuery]);

  async function fetchData() {
    try {
      setLoading(true);
      
      // Fetch Purchases
      let query = supabase
        .from('purchase_orders')
        .select('*, suppliers!inner(nama)', { count: 'exact' });

      if (searchQuery) {
        query = query.or(`no_po.ilike.%${searchQuery}%,suppliers.nama.ilike.%${searchQuery}%`);
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      query = query.range(from, to).order('created_at', { ascending: false });

      const { data: poData, count, error: poError } = await query;
      
      if (poError) throw poError;
      if (poData) setPurchases(poData);
      if (count !== null) setTotalRecords(count);

      // Fetch dependencies
      const { data: supData } = await supabase.from('suppliers').select('*');
      if (supData) setSuppliers(supData);

      const { data: prodData } = await supabase.from('products').select('*');
      if (prodData) setProducts(prodData);

      const { data: unitData } = await supabase.from('units').select('*');
      if (unitData) setUnits(unitData);

    } catch (e: any) {
      toast.error('Gagal memuat data pembelian: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  const handleAddItem = () => {
    setCart([...cart, { productId: '', unitId: '', qty: 1, harga: 0 }]);
  };

  const updateCartItem = (index: number, field: string, value: any) => {
    const newCart = [...cart];
    newCart[index][field] = value;
    if (field === 'productId') {
      const prod = products.find(p => p.id.toString() === value.toString());
      if (prod) newCart[index].harga = prod.harga_beli; // default to last buy price
    }
    setCart(newCart);
  };

  const totalPo = cart.reduce((sum, item) => sum + (item.qty * item.harga), 0);
  const [isKredit, setIsKredit] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier || cart.length === 0) {
      toast.warning('Pilih supplier dan tambahkan minimal 1 barang');
      return;
    }
    if (cart.some(c => !c.productId || !c.unitId || c.qty <= 0 || c.harga <= 0)) {
      toast.warning('Lengkapi detail barang (Produk, Unit, Qty, Harga valid)');
      return;
    }

    setSubmitting(true);

    try {
      const { data: userData, error: userError } = await supabase.from('users').select('id').eq('email', session?.user?.email).single();
      if (userError || !userData) {
        toast.error('Akses ditolak: User tidak ditemukan');
        setSubmitting(false);
        return;
      }

      const mappedCart = cart.map(item => ({
        productId: parseInt(item.productId),
        unitId: parseInt(item.unitId),
        qty: parseFloat(item.qty),
        harga: parseFloat(item.harga)
      }));

      const { error: rpcError } = await supabase.rpc('process_purchase_transaction', {
        p_user_id: userData.id, // INT from users table
        p_supplier_id: parseInt(selectedSupplier),
        p_total: totalPo,
        p_cart: mappedCart,
        p_is_kredit: isKredit
      });

      if (rpcError) throw rpcError;

      // Auto Journal is handled completely by the RPC
      toast.success('Pembelian berhasil diproses!');

    } catch (e: any) {
      console.error(e);
      toast.error('Gagal memproses pembelian: ' + (e.message || 'Error tidak diketahui'));
    } finally {
      setShowModal(false);
      setCart([]);
      setSelectedSupplier('');
      setSubmitting(false);
      fetchData();
    }
  };

  return (
    <div className="apple-card p-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Manajemen Pembelian (Purchase Orders)</h2>
          <p className="text-sm text-gray-500">Buat PO, Terima Barang, dan Otomatis Jurnal</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Cari No PO, Supplier..." 
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            />
          </div>
          <button 
            onClick={() => setShowModal(true)}
            className="w-full sm:w-auto px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <span>+ Buat PO Baru</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b">
                <th className="p-4 text-sm font-semibold text-gray-600">No. PO</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Tanggal</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Supplier</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Total Nilai</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {purchases.map(po => (
                <tr key={po.id} className="hover:bg-gray-50">
                  <td className="p-4 font-medium text-gray-900">{po.no_po}</td>
                  <td className="p-4 text-sm text-gray-600">{po.tanggal_po}</td>
                  <td className="p-4 text-sm text-gray-900">{po.suppliers?.nama}</td>
                  <td className="p-4 text-sm font-bold text-gray-900">Rp {po.total_akhir.toLocaleString('id-ID')}</td>
                  <td className="p-4">
                    <span className="px-2 py-1 text-xs font-bold rounded-full bg-green-100 text-green-800">
                      {po.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {purchases.length === 0 && (
            <p className="text-center text-gray-500 py-8">Belum ada data pembelian.</p>
          )}
        </div>
      )}

      {/* Pagination Footer */}
      {!loading && totalRecords > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center mt-6 gap-4 border-t border-border pt-4">
          <div className="text-sm text-gray-500">
            Menampilkan <span className="font-medium text-gray-900">{totalRecords === 0 ? 0 : (page - 1) * pageSize + 1}</span> hingga <span className="font-medium text-gray-900">{Math.min(page * pageSize, totalRecords)}</span> dari <span className="font-medium text-gray-900">{totalRecords}</span> data
          </div>
          <div className="flex items-center gap-4">
            <select 
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
              className="border border-border rounded-lg text-sm p-2 bg-background outline-none focus:ring-2 focus:ring-primary"
            >
              <option value={10}>10 per halaman</option>
              <option value={25}>25 per halaman</option>
              <option value={50}>50 per halaman</option>
            </select>
            <div className="flex gap-1">
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 border border-border rounded-lg hover:bg-secondary disabled:opacity-50 disabled:hover:bg-background"
              >
                <ChevronLeft className="w-4 h-4 text-foreground" />
              </button>
              <button 
                onClick={() => setPage(p => p + 1)}
                disabled={page * pageSize >= totalRecords}
                className="p-2 border border-border rounded-lg hover:bg-secondary disabled:opacity-50 disabled:hover:bg-background"
              >
                <ChevronRight className="w-4 h-4 text-foreground" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Buat PO */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b sticky top-0 bg-white z-10 flex justify-between items-center">
              <h3 className="text-xl font-bold text-gray-900">Buat Purchase Order (Langsung Selesai)</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-red-500 font-bold">X</button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Supplier</label>
                <select 
                  required
                  value={selectedSupplier}
                  onChange={e => setSelectedSupplier(e.target.value)}
                  className="w-full p-2 border rounded-lg"
                >
                  <option value="">-- Pilih Supplier --</option>
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.nama}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 px-1">
                <input 
                  type="checkbox" 
                  id="isKredit" 
                  checked={isKredit} 
                  onChange={e => setIsKredit(e.target.checked)}
                  className="rounded border-border"
                />
                <label htmlFor="isKredit" className="text-sm font-medium text-foreground">Pembelian Kredit (Hutang)</label>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-sm font-medium text-gray-700">Item Pembelian</label>
                  <button type="button" onClick={handleAddItem} className="text-sm text-blue-600 font-bold hover:underline">+ Tambah Baris</button>
                </div>
                
                {cart.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4 border border-dashed rounded-lg">Belum ada item, silakan tambah baris.</p>
                ) : (
                  <div className="space-y-3">
                    {cart.map((item, idx) => (
                      <div key={idx} className="flex gap-2 items-end border p-3 rounded-lg bg-gray-50">
                        <div className="flex-1">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Produk</label>
                          <select required value={item.productId} onChange={e => updateCartItem(idx, 'productId', e.target.value)} className="w-full p-2 border rounded text-sm">
                            <option value="">Pilih...</option>
                            {products.map(p => <option key={p.id} value={p.id}>{p.nama}</option>)}
                          </select>
                        </div>
                        <div className="w-24">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Unit</label>
                          <select required value={item.unitId} onChange={e => updateCartItem(idx, 'unitId', e.target.value)} className="w-full p-2 border rounded text-sm">
                            <option value="">Pilih...</option>
                            {units.map(u => <option key={u.id} value={u.id}>{u.nama}</option>)}
                          </select>
                        </div>
                        <div className="w-24">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Qty</label>
                          <input type="number" required min="0.1" step="0.1" value={item.qty} onChange={e => updateCartItem(idx, 'qty', e.target.value)} className="w-full p-2 border rounded text-sm" />
                        </div>
                        <div className="w-40">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Harga Beli (Satuan)</label>
                          <input type="number" required min="0" value={item.harga} onChange={e => updateCartItem(idx, 'harga', e.target.value)} className="w-full p-2 border rounded text-sm" />
                        </div>
                        <div className="w-32">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Subtotal</label>
                          <input type="text" readOnly value={(item.qty * item.harga).toLocaleString('id-ID')} className="w-full p-2 border rounded text-sm bg-gray-200 font-bold" />
                        </div>
                        <button type="button" onClick={() => setCart(cart.filter((_, i) => i !== idx))} className="p-2 bg-red-100 text-red-600 rounded hover:bg-red-200 text-sm font-bold">X</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center pt-4 border-t">
                <span className="font-bold text-gray-700">Total Pembelian:</span>
                <span className="text-2xl font-black text-blue-700">Rp {totalPo.toLocaleString('id-ID')}</span>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">Batal</button>
                <button type="submit" disabled={submitting || cart.length === 0} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-bold disabled:opacity-50">
                  {submitting ? 'Memproses...' : 'Simpan & Terima Barang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

