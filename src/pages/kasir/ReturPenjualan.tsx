import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { Loader2, Search, ArrowLeftCircle, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ReturPenjualan() {
  const { user } = useAuthStore();
  const [search, setSearch] = useState('');
  const [sale, setSale] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState('');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!search) return;
    
    setLoading(true);
    setSale(null);
    setItems([]);
    
    try {
      // Find sale by invoice or ID
      const query = isNaN(Number(search)) 
        ? supabase.from('sales').select('*, members(nama_lengkap)').eq('no_invoice', search).single()
        : supabase.from('sales').select('*, members(nama_lengkap)').eq('id', search).single();
        
      const { data: saleData, error: saleError } = await query;
      
      if (saleError || !saleData) {
        toast.error('Transaksi tidak ditemukan.');
        return;
      }
      
      if (saleData.status === 'RETURNED_FULL') {
        toast.error('Transaksi ini sudah diretur sepenuhnya.');
        return;
      }

      const { data: itemsData, error: itemsError } = await supabase
        .from('sale_items')
        .select('*, products(nama, sku)')
        .eq('sale_id', saleData.id);
        
      if (itemsError) throw itemsError;

      setSale(saleData);
      
      // Initialize return state
      setItems(itemsData.map((item: any) => ({
        ...item,
        return_qty: 0,
        return_to_stock: true
      })));
      
    } catch (e: any) {
      toast.error(e.message || 'Gagal mencari transaksi');
    } finally {
      setLoading(false);
    }
  };

  const handleReturnQtyChange = (id: number, qty: number) => {
    setItems(items.map(item => {
      if (item.id === id) {
        return { ...item, return_qty: Math.min(Math.max(0, qty), item.quantity) };
      }
      return item;
    }));
  };

  const toggleReturnToStock = (id: number) => {
    setItems(items.map(item => {
      if (item.id === id) {
        return { ...item, return_to_stock: !item.return_to_stock };
      }
      return item;
    }));
  };

  const totalRefund = items.reduce((sum, item) => sum + (item.return_qty * item.price), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const returnedItems = items.filter(i => i.return_qty > 0).map(i => ({
      sale_item_id: i.id,
      quantity: i.return_qty,
      return_to_stock: i.return_to_stock
    }));

    if (returnedItems.length === 0) {
      toast.error('Pilih minimal satu barang yang akan diretur');
      return;
    }
    if (!reason.trim()) {
      toast.error('Alasan retur harus diisi');
      return;
    }

    if (!confirm(`Anda akan meretur ${returnedItems.length} jenis barang dengan total refund Rp ${totalRefund.toLocaleString('id-ID')}. Lanjutkan?`)) return;

    setSubmitting(true);
    try {
      const { data: userData } = await supabase.from('users').select('id').eq('email', user?.email).single();
      if (!userData) throw new Error('Kasir tidak valid');

      const { error: rpcError } = await supabase.rpc('process_sales_return', {
        p_sale_id: sale.id,
        p_kasir_id: userData.id,
        p_reason: reason,
        p_items: returnedItems
      });

      if (rpcError) throw rpcError;

      toast.success('Retur penjualan berhasil diproses!');
      setSale(null);
      setItems([]);
      setSearch('');
      setReason('');

    } catch (e: any) {
      toast.error(e.message || 'Terjadi kesalahan saat memproses retur');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/dashboard/kasir/pos" className="text-muted-foreground hover:text-primary transition-colors btn-press">
          <ArrowLeftCircle className="w-8 h-8" />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">Retur Penjualan</h1>
          <p className="text-muted-foreground font-medium">Cari invoice dan proses pengembalian dana.</p>
        </div>
      </div>

      <div className="bg-card border border-border rounded-3xl p-6 shadow-sm mb-6">
        <form onSubmit={handleSearch} className="flex gap-4">
          <input 
            type="text" 
            placeholder="Masukkan Nomor Invoice atau ID Transaksi..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="flex-1 p-4 bg-secondary/50 border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none transition-all font-medium text-foreground"
            autoFocus
          />
          <button 
            type="submit"
            disabled={loading || !search}
            className="bg-primary text-primary-foreground px-6 py-4 rounded-xl font-bold flex items-center gap-2 hover:opacity-90 disabled:opacity-50 btn-press"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
            Cari
          </button>
        </form>
      </div>

      {sale && (
        <div className="bg-card border border-border rounded-3xl p-6 shadow-sm animate-in zoom-in-95 duration-300">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 bg-secondary/30 p-4 rounded-2xl border border-border">
            <div>
              <div className="text-xs text-muted-foreground font-medium mb-1">No Invoice</div>
              <div className="font-bold">{sale.no_invoice}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium mb-1">Tanggal</div>
              <div className="font-bold">{new Date(sale.tanggal).toLocaleString('id-ID')}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium mb-1">Pelanggan</div>
              <div className="font-bold">{sale.members?.nama_lengkap || 'Umum'}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium mb-1">Total Awal</div>
              <div className="font-bold text-primary">Rp {sale.total.toLocaleString('id-ID')}</div>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="overflow-x-auto mb-6">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="pb-3 font-semibold">Produk</th>
                    <th className="pb-3 font-semibold">Harga</th>
                    <th className="pb-3 font-semibold text-center">Beli</th>
                    <th className="pb-3 font-semibold text-center">Jml Retur</th>
                    <th className="pb-3 font-semibold text-center">Kembali ke Stok?</th>
                    <th className="pb-3 font-semibold text-right">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map(item => (
                    <tr key={item.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="py-4">
                        <div className="font-bold">{item.products.nama}</div>
                        <div className="text-xs text-muted-foreground">{item.products.sku}</div>
                      </td>
                      <td className="py-4 font-medium text-muted-foreground">Rp {item.price.toLocaleString('id-ID')}</td>
                      <td className="py-4 text-center font-bold">{item.quantity}</td>
                      <td className="py-4 text-center">
                        <input 
                          type="number" 
                          min="0" 
                          max={item.quantity}
                          value={item.return_qty === 0 ? '' : item.return_qty}
                          onChange={e => handleReturnQtyChange(item.id, parseInt(e.target.value) || 0)}
                          className="w-16 p-2 text-center bg-background border border-border rounded-lg focus:border-primary outline-none font-bold"
                          placeholder="0"
                        />
                      </td>
                      <td className="py-4 text-center">
                        <button 
                          type="button"
                          onClick={() => toggleReturnToStock(item.id)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-full transition-colors ${item.return_to_stock ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                        >
                          {item.return_to_stock ? 'Ya (Bagus)' : 'Tidak (Rusak)'}
                        </button>
                      </td>
                      <td className="py-4 text-right font-bold text-primary">
                        Rp {(item.return_qty * item.price).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col md:flex-row gap-6 items-end bg-secondary/10 p-6 rounded-2xl border border-border">
              <div className="flex-1 w-full">
                <label className="block text-sm font-semibold mb-2">Alasan Retur</label>
                <input 
                  type="text" 
                  required
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder="Contoh: Barang cacat, Salah beli..."
                  className="w-full p-3 bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none"
                />
              </div>
              <div className="text-right shrink-0">
                <div className="text-sm text-muted-foreground font-medium mb-1">Total Refund</div>
                <div className="text-3xl font-extrabold text-primary mb-4">Rp {totalRefund.toLocaleString('id-ID')}</div>
                <button 
                  type="submit"
                  disabled={submitting || totalRefund === 0 || !reason}
                  className="bg-destructive text-destructive-foreground px-8 py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 btn-press w-full"
                >
                  {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <AlertTriangle className="w-5 h-5" />}
                  Proses Retur
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
