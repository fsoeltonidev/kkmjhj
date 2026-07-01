import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { Loader2, Search, History, CheckCircle, AlertTriangle } from 'lucide-react';

export default function StockOpname() {
  const { user } = useAuthStore();
  const [products, setProducts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [selectedBatch, setSelectedBatch] = useState<any>(null);
  const [actualQty, setActualQty] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    fetchData();
    fetchHistory();
  }, []);

  async function fetchData() {
    try {
      const { data: prodData } = await supabase
        .from('products')
        .select('id, sku, barcode, nama, stok_saat_ini, min_stock_level, is_active')
        .eq('is_active', true)
        .order('nama', { ascending: true });
      if (prodData) setProducts(prodData);
      
      const { data: batchData } = await supabase
        .from('inventory_batches')
        .select('*, products(nama, sku)')
        .gt('qty_remaining', 0)
        .order('purchase_date', { ascending: false });
      if (batchData) setBatches(batchData);
      
    } catch (e: any) {
      toast.error('Gagal mengambil data produk');
    } finally {
      setLoading(false);
    }
  }

  async function fetchHistory() {
    try {
      const { data } = await supabase
        .from('stock_adjustments')
        .select('*, products(nama, sku), inventory_batches(batch_no)')
        .order('created_at', { ascending: false })
        .limit(10);
      if (data) setHistory(data);
    } catch (e) {
      console.error(e);
    }
  }

  const handleSelectProduct = (p: any) => {
    setSelectedProduct(p);
    setSelectedBatch(null); // Reset batch selection when product changes
    setActualQty('');
    setReason('');
  };

  const handleSelectBatch = (b: any) => {
    setSelectedBatch(b);
    setSelectedProduct(b.products); // We don't use this for API, just for display context if needed
    setActualQty('');
    setReason('');
  };

  const currentSystemQty = selectedBatch 
    ? selectedBatch.qty_remaining 
    : (selectedProduct ? selectedProduct.stok_saat_ini : 0);

  const difference = actualQty ? parseFloat(actualQty) - currentSystemQty : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct && !selectedBatch) return;
    if (actualQty === '' || parseFloat(actualQty) < 0) {
      toast.error('Kuantitas fisik tidak valid');
      return;
    }
    if (!reason.trim()) {
      toast.error('Alasan harus diisi');
      return;
    }

    if (difference === 0) {
      toast.info('Tidak ada selisih stok yang perlu disesuaikan.');
      return;
    }

    if (!confirm(`Terdapat selisih stok sebesar ${difference > 0 ? '+' : ''}${difference}. Lanjutkan penyesuaian dan penjurnalan?`)) return;

    setSubmitting(true);
    try {
      const { data: userData } = await supabase.from('users').select('id').eq('email', user?.email).single();
      if (!userData) throw new Error('User tidak valid');

      const productId = selectedBatch ? selectedBatch.product_id : selectedProduct.id;
      const batchId = selectedBatch ? selectedBatch.id : null;

      const { error: rpcError, data: rpcData } = await supabase.rpc('process_stock_adjustment', {
        p_product_id: productId,
        p_batch_id: batchId,
        p_qty_actual: parseFloat(actualQty),
        p_reason: reason,
        p_user_id: userData.id
      });

      if (rpcError) throw rpcError;
      if (rpcData && !rpcData.success) throw new Error(rpcData.message);

      toast.success('Penyesuaian stok berhasil disimpan dan dijurnal.');
      setSelectedProduct(null);
      setSelectedBatch(null);
      setActualQty('');
      setReason('');
      
      // Refresh data
      fetchData();
      fetchHistory();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Gagal menyimpan penyesuaian stok');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = products.filter(p => 
    p.nama.toLowerCase().includes(search.toLowerCase()) || 
    p.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="mb-8">
        <h1 className="text-2xl font-extrabold text-foreground">Stok Opname</h1>
        <p className="text-muted-foreground font-medium">Sesuaikan stok fisik dengan sistem dan catat selisih secara otomatis.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Product/Batch Selection */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-card border border-border rounded-3xl p-5 shadow-sm">
            <h2 className="font-bold text-lg mb-4">Pilih Produk / Batch</h2>
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input 
                type="text" 
                placeholder="Cari SKU atau Nama..." 
                className="w-full pl-10 pr-4 py-2 bg-secondary/50 border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none text-sm"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            
            <div className="space-y-4 max-h-[500px] overflow-y-auto custom-scrollbar pr-2">
              {loading ? (
                <div className="flex justify-center p-4"><Loader2 className="w-5 h-5 animate-spin" /></div>
              ) : (
                <>
                  <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Berdasarkan Batch Pembelian</div>
                  {batches.filter(b => b.products?.nama.toLowerCase().includes(search.toLowerCase())).slice(0, 10).map(b => (
                    <div 
                      key={`batch-${b.id}`}
                      onClick={() => handleSelectBatch(b)}
                      className={`p-3 border rounded-xl cursor-pointer transition-all ${selectedBatch?.id === b.id ? 'border-primary bg-primary/5 shadow-sm' : 'border-border hover:border-primary/30'}`}
                    >
                      <div className="font-bold text-sm line-clamp-1">{b.products?.nama}</div>
                      <div className="flex justify-between items-center mt-1">
                        <span className="text-xs text-muted-foreground">{b.batch_no}</span>
                        <span className="text-xs font-semibold bg-secondary px-2 py-0.5 rounded-full">Sistem: {b.qty_remaining}</span>
                      </div>
                    </div>
                  ))}

                  <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider mt-6 mb-2">Berdasarkan Produk (Keseluruhan)</div>
                  {filteredProducts.slice(0, 10).map(p => (
                    <div 
                      key={`prod-${p.id}`}
                      onClick={() => handleSelectProduct(p)}
                      className={`p-3 border rounded-xl cursor-pointer transition-all ${selectedProduct?.id === p.id && !selectedBatch ? 'border-primary bg-primary/5 shadow-sm' : 'border-border hover:border-primary/30'}`}
                    >
                      <div className="font-bold text-sm line-clamp-1">{p.nama}</div>
                      <div className="flex justify-between items-center mt-1">
                        <span className="text-xs text-muted-foreground">{p.sku}</span>
                        <span className="text-xs font-semibold bg-secondary px-2 py-0.5 rounded-full">Sistem: {p.stok_saat_ini}</span>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Adjustment Form & History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm min-h-[300px]">
            <h2 className="font-bold text-lg mb-6">Form Penyesuaian (Adjustment)</h2>
            
            {!(selectedProduct || selectedBatch) ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground pt-12 pb-12">
                <CheckCircle className="w-12 h-12 mb-3 text-secondary" />
                <p>Pilih produk atau batch di sebelah kiri untuk menyesuaikan stok</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="bg-secondary/30 p-4 rounded-2xl border border-border flex justify-between items-center">
                  <div>
                    <div className="text-xs font-bold text-muted-foreground mb-1">Target Penyesuaian</div>
                    <div className="font-extrabold text-lg">{selectedBatch ? selectedBatch.products?.nama : selectedProduct?.nama}</div>
                    <div className="text-sm font-medium">{selectedBatch ? `Batch: ${selectedBatch.batch_no}` : `SKU: ${selectedProduct?.sku}`}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-muted-foreground mb-1">Stok Tercatat Sistem</div>
                    <div className="font-extrabold text-3xl text-primary">{currentSystemQty}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold mb-2">Kuantitas Fisik (Aktual)</label>
                    <input 
                      type="number" 
                      min="0"
                      step="0.01"
                      required
                      value={actualQty}
                      onChange={e => setActualQty(e.target.value)}
                      placeholder="Masukkan jumlah fisik..."
                      className="w-full p-4 bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none font-bold text-lg"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold mb-2">Selisih</label>
                    <div className={`p-4 rounded-xl border font-bold text-lg flex items-center ${
                      difference === 0 ? 'bg-secondary/50 border-border text-foreground' : 
                      difference < 0 ? 'bg-red-50 border-red-200 text-red-600' : 'bg-green-50 border-green-200 text-green-600'
                    }`}>
                      {difference === 0 ? '0' : difference > 0 ? `+${difference} (Lebih)` : `${difference} (Kurang)`}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold mb-2">Alasan Penyesuaian</label>
                  <input 
                    type="text" 
                    required
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="Contoh: Barang rusak, hilang, salah hitung sebelumnya..."
                    className="w-full p-3 bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none text-sm"
                  />
                  {difference < 0 && (
                    <p className="text-xs text-red-500 font-medium mt-2 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Akan dicatat sebagai Beban Selisih Stok (Kehilangan).
                    </p>
                  )}
                  {difference > 0 && (
                    <p className="text-xs text-green-600 font-medium mt-2 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" />
                      Akan dicatat sebagai penambahan persediaan dan pemulihan beban.
                    </p>
                  )}
                </div>

                <div className="flex justify-end pt-4">
                  <button 
                    type="submit"
                    disabled={submitting || actualQty === '' || difference === 0}
                    className="bg-primary text-primary-foreground px-8 py-3 rounded-xl font-bold flex items-center gap-2 hover:opacity-90 disabled:opacity-50 btn-press"
                  >
                    {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Simpan Penyesuaian'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
            <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
              <History className="w-5 h-5" /> Riwayat Penyesuaian Terakhir
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="pb-3 font-semibold">Tanggal</th>
                    <th className="pb-3 font-semibold">Produk</th>
                    <th className="pb-3 font-semibold text-center">Selisih</th>
                    <th className="pb-3 font-semibold">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {history.map(h => (
                    <tr key={h.id} className="hover:bg-secondary/20">
                      <td className="py-3 font-medium">{new Date(h.adjustment_date).toLocaleDateString('id-ID')}</td>
                      <td className="py-3">
                        <div className="font-bold">{h.products?.nama}</div>
                        <div className="text-xs text-muted-foreground">{h.inventory_batches?.batch_no || 'Non-Batch'}</div>
                      </td>
                      <td className="py-3 text-center">
                        <span className={`font-bold px-2 py-1 rounded-md text-xs ${h.qty_difference < 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                          {h.qty_difference > 0 ? '+' : ''}{h.qty_difference}
                        </span>
                      </td>
                      <td className="py-3 text-muted-foreground line-clamp-1">{h.reason}</td>
                    </tr>
                  ))}
                  {history.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-muted-foreground">Belum ada riwayat stok opname.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
