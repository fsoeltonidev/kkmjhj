import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { toast } from 'sonner';
import { Loader2, AlertTriangle, Calendar, Package, TrendingDown, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function InventoryAlerts() {
  const [loading, setLoading] = useState(true);
  const [lowStockProducts, setLowStockProducts] = useState<any[]>([]);
  const [expiringBatches, setExpiringBatches] = useState<any[]>([]);
  const [expiredBatches, setExpiredBatches] = useState<any[]>([]);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  useEffect(() => {
    fetchAlerts();
  }, []);

  async function fetchAlerts() {
    setLoading(true);
    try {
      // We'll filter client-side since we can't do column-to-column comparison via client
      const { data: allProducts } = await supabase
        .from('products')
        .select('id, sku, nama, stok_saat_ini, min_stock_level, harga_jual_umum')
        .eq('is_active', true)
        .order('stok_saat_ini', { ascending: true });

      if (allProducts) {
        setLowStockProducts(allProducts.filter(p => p.stok_saat_ini <= (p.min_stock_level ?? 10)));
      }

      // 2. Expiring within 30 days
      const today = new Date();
      const thirtyDaysLater = new Date();
      thirtyDaysLater.setDate(today.getDate() + 30);
      
      const { data: expiring } = await supabase
        .from('inventory_batches')
        .select('id, batch_no, expiry_date, qty_remaining, products(id, nama, sku)')
        .not('expiry_date', 'is', null)
        .gt('qty_remaining', 0)
        .lte('expiry_date', thirtyDaysLater.toISOString().split('T')[0])
        .gte('expiry_date', today.toISOString().split('T')[0])
        .order('expiry_date', { ascending: true });
      if (expiring) setExpiringBatches(expiring);

      // 3. Already expired (expiry_date < today, still has stock)
      const { data: expired } = await supabase
        .from('inventory_batches')
        .select('id, batch_no, expiry_date, qty_remaining, products(id, nama, sku)')
        .not('expiry_date', 'is', null)
        .gt('qty_remaining', 0)
        .lt('expiry_date', today.toISOString().split('T')[0])
        .order('expiry_date', { ascending: true });
      if (expired) setExpiredBatches(expired);

      setLastRefresh(new Date());
    } catch (e: any) {
      toast.error('Gagal mengambil data peringatan inventori');
    } finally {
      setLoading(false);
    }
  }

  const totalAlerts = lowStockProducts.length + expiringBatches.length + expiredBatches.length;

  const getDaysUntilExpiry = (expiryDate: string) => {
    const diff = new Date(expiryDate).getTime() - new Date().getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  };

  const getStockStatusColor = (current: number, min: number) => {
    if (current === 0) return 'bg-red-100 text-red-700 border-red-200';
    if (current <= min * 0.5) return 'bg-red-100 text-red-700 border-red-200'; // < 50% of min
    return 'bg-amber-100 text-amber-700 border-amber-200';
  };

  return (
    <div className="p-6 max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground flex items-center gap-3">
            Peringatan Inventori
            {totalAlerts > 0 && (
              <span className="bg-red-500 text-white text-sm px-3 py-1 rounded-full font-bold">
                {totalAlerts} Peringatan
              </span>
            )}
          </h1>
          <p className="text-muted-foreground font-medium mt-1">
            Pantau barang yang stoknya menipis dan mendekati kedaluwarsa.
          </p>
        </div>
        <button 
          onClick={fetchAlerts}
          disabled={loading}
          className="flex items-center gap-2 bg-secondary border border-border text-foreground px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-secondary/80 btn-press disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-card border border-red-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                  <TrendingDown className="w-5 h-5 text-red-600" />
                </div>
                <div className="text-sm font-semibold text-muted-foreground">Stok Menipis</div>
              </div>
              <div className="text-3xl font-extrabold text-red-600">{lowStockProducts.length}</div>
              <div className="text-xs text-muted-foreground mt-1">produk di bawah batas minimum</div>
            </div>

            <div className="bg-card border border-amber-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-amber-600" />
                </div>
                <div className="text-sm font-semibold text-muted-foreground">Hampir Kedaluwarsa</div>
              </div>
              <div className="text-3xl font-extrabold text-amber-600">{expiringBatches.length}</div>
              <div className="text-xs text-muted-foreground mt-1">batch akan kedaluwarsa dalam 30 hari</div>
            </div>

            <div className="bg-card border border-red-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
                <div className="text-sm font-semibold text-muted-foreground">Sudah Kedaluwarsa</div>
              </div>
              <div className="text-3xl font-extrabold text-red-600">{expiredBatches.length}</div>
              <div className="text-xs text-muted-foreground mt-1">batch sudah melewati tanggal kedaluwarsa</div>
            </div>
          </div>

          {/* Expired Batches (Critical) */}
          {expiredBatches.length > 0 && (
            <div className="bg-card border border-red-200 rounded-3xl overflow-hidden shadow-sm">
              <div className="px-6 py-4 bg-red-50 border-b border-red-200 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <h2 className="font-bold text-red-700">🚨 Barang Sudah Kedaluwarsa — Segera Tangani!</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-6 py-3 font-semibold">Produk</th>
                      <th className="px-6 py-3 font-semibold">Batch</th>
                      <th className="px-6 py-3 font-semibold text-center">Sisa Stok</th>
                      <th className="px-6 py-3 font-semibold">Tanggal Kedaluwarsa</th>
                      <th className="px-6 py-3 font-semibold text-center">Hari Lewat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {expiredBatches.map(b => (
                      <tr key={b.id} className="hover:bg-red-50/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-bold">{(b.products as any)?.nama}</div>
                          <div className="text-xs text-muted-foreground">{(b.products as any)?.sku}</div>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs">{b.batch_no}</td>
                        <td className="px-6 py-4 text-center">
                          <span className="font-bold text-red-600">{b.qty_remaining}</span>
                        </td>
                        <td className="px-6 py-4 text-red-600 font-medium">
                          {new Date(b.expiry_date).toLocaleDateString('id-ID')}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="bg-red-100 text-red-700 px-2 py-1 rounded-full text-xs font-bold">
                            {Math.abs(getDaysUntilExpiry(b.expiry_date))} hari lalu
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-6 py-3 bg-red-50/50 border-t border-red-100 text-xs text-red-600 font-medium flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5" />
                Gunakan fitur <Link to="/dashboard/admin/stock-opname" className="font-bold underline">Stok Opname</Link> untuk menyesuaikan stok barang kedaluwarsa ini ke 0.
              </div>
            </div>
          )}

          {/* Expiring Soon */}
          {expiringBatches.length > 0 && (
            <div className="bg-card border border-amber-200 rounded-3xl overflow-hidden shadow-sm">
              <div className="px-6 py-4 bg-amber-50 border-b border-amber-200 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-amber-600" />
                <h2 className="font-bold text-amber-700">⚠️ Hampir Kedaluwarsa (dalam 30 hari)</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-6 py-3 font-semibold">Produk</th>
                      <th className="px-6 py-3 font-semibold">Batch</th>
                      <th className="px-6 py-3 font-semibold text-center">Sisa Stok</th>
                      <th className="px-6 py-3 font-semibold">Kedaluwarsa</th>
                      <th className="px-6 py-3 font-semibold text-center">Sisa Hari</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {expiringBatches.map(b => {
                      const daysLeft = getDaysUntilExpiry(b.expiry_date);
                      return (
                        <tr key={b.id} className="hover:bg-amber-50/50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="font-bold">{(b.products as any)?.nama}</div>
                            <div className="text-xs text-muted-foreground">{(b.products as any)?.sku}</div>
                          </td>
                          <td className="px-6 py-4 font-mono text-xs">{b.batch_no}</td>
                          <td className="px-6 py-4 text-center font-bold">{b.qty_remaining}</td>
                          <td className="px-6 py-4 font-medium text-amber-700">
                            {new Date(b.expiry_date).toLocaleDateString('id-ID')}
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className={`px-2 py-1 rounded-full text-xs font-bold ${daysLeft <= 7 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                              {daysLeft} hari
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Low Stock */}
          {lowStockProducts.length > 0 && (
            <div className="bg-card border border-border rounded-3xl overflow-hidden shadow-sm">
              <div className="px-6 py-4 bg-secondary/30 border-b border-border flex items-center gap-2">
                <Package className="w-5 h-5 text-muted-foreground" />
                <h2 className="font-bold">Produk Stok Menipis</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-6 py-3 font-semibold">Produk</th>
                      <th className="px-6 py-3 font-semibold text-center">Stok Saat Ini</th>
                      <th className="px-6 py-3 font-semibold text-center">Batas Minimum</th>
                      <th className="px-6 py-3 font-semibold text-center">Status</th>
                      <th className="px-6 py-3 font-semibold">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {lowStockProducts.map(p => (
                      <tr key={p.id} className="hover:bg-secondary/10 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-bold">{p.nama}</div>
                          <div className="text-xs text-muted-foreground">{p.sku}</div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`font-extrabold text-base ${p.stok_saat_ini === 0 ? 'text-red-600' : 'text-amber-600'}`}>
                            {p.stok_saat_ini}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-center font-medium text-muted-foreground">{p.min_stock_level}</td>
                        <td className="px-6 py-4 text-center">
                          <span className={`px-2 py-1 rounded-full text-xs font-bold border ${getStockStatusColor(p.stok_saat_ini, p.min_stock_level)}`}>
                            {p.stok_saat_ini === 0 ? 'HABIS' : 'KRITIS'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <Link 
                            to="/dashboard/admin/purchases" 
                            className="text-xs font-bold text-primary hover:underline"
                          >
                            Buat PO →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {totalAlerts === 0 && (
            <div className="text-center py-24 text-muted-foreground bg-card border border-border rounded-3xl">
              <Package className="w-16 h-16 mx-auto mb-4 text-green-500" />
              <h2 className="text-xl font-bold text-green-600 mb-2">Inventori Sehat!</h2>
              <p>Tidak ada peringatan stok. Semua produk memiliki stok yang cukup dan tidak ada yang kedaluwarsa.</p>
              <p className="text-xs mt-2 text-muted-foreground/60">Terakhir dicek: {lastRefresh.toLocaleString('id-ID')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
