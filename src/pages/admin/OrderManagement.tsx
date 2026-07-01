import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { Loader2, CheckCircle, XCircle, Clock, Package } from 'lucide-react';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  PENDING:   { label: 'Menunggu', color: 'bg-amber-100 text-amber-700 border-amber-200', icon: Clock },
  CONFIRMED: { label: 'Dikonfirmasi', color: 'bg-blue-100 text-blue-700 border-blue-200', icon: Package },
  READY:     { label: 'Siap Diambil', color: 'bg-teal-100 text-teal-700 border-teal-200', icon: CheckCircle },
  COMPLETED: { label: 'Selesai', color: 'bg-green-100 text-green-700 border-green-200', icon: CheckCircle },
  CANCELLED: { label: 'Dibatalkan', color: 'bg-red-100 text-red-700 border-red-200', icon: XCircle },
};

export default function OrderManagement() {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [updating, setUpdating] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [orderItems, setOrderItems] = useState<Record<number, any[]>>({});

  useEffect(() => {
    fetchOrders();
  }, [statusFilter]);

  async function fetchOrders() {
    setLoading(true);
    let query = supabase
      .from('online_orders')
      .select('*, members(nama_lengkap, no_anggota)')
      .order('created_at', { ascending: false });

    if (statusFilter !== 'ALL') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) toast.error('Gagal mengambil pesanan');
    if (data) setOrders(data);
    setLoading(false);
  }

  async function fetchOrderItems(orderId: number) {
    if (orderItems[orderId]) return; // Already loaded
    const { data } = await supabase
      .from('online_order_items')
      .select('*, products(nama, sku)')
      .eq('order_id', orderId);
    if (data) setOrderItems(prev => ({ ...prev, [orderId]: data }));
  }

  const toggleExpand = (orderId: number) => {
    if (expanded === orderId) {
      setExpanded(null);
    } else {
      setExpanded(orderId);
      fetchOrderItems(orderId);
    }
  };

  const handleUpdateStatus = async (orderId: number, newStatus: string) => {
    setUpdating(orderId);
    try {
      if (newStatus === 'COMPLETED') {
        // Use the RPC for COMPLETED to also trigger stock deduction + journal
        const { data: userData } = await supabase.from('users').select('auth_id').eq('email', user?.email).single();
        const { error } = await supabase.rpc('complete_online_order', {
          p_order_id: orderId,
          p_admin_user_id: userData?.auth_id
        });
        if (error) throw error;
        toast.success('Pesanan diselesaikan! Stok dikurangi dan jurnal akuntansi dibuat.');
      } else {
        const { error } = await supabase
          .from('online_orders')
          .update({ status: newStatus, updated_at: new Date().toISOString() })
          .eq('id', orderId);
        if (error) throw error;
        toast.success(`Status pesanan diperbarui ke "${STATUS_CONFIG[newStatus]?.label}"`);
      }
      fetchOrders();
    } catch (e: any) {
      toast.error(e.message || 'Gagal mengupdate status');
    } finally {
      setUpdating(null);
    }
  };

  const statusSteps = ['PENDING', 'CONFIRMED', 'READY', 'COMPLETED'];

  return (
    <div className="p-6 max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="mb-8">
        <h1 className="text-2xl font-extrabold">Manajemen Pesanan Online</h1>
        <p className="text-muted-foreground font-medium">Terima, konfirmasi, dan selesaikan pesanan dari pelanggan.</p>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 flex-wrap">
        {['ALL', ...Object.keys(STATUS_CONFIG)].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-4 py-2 text-sm font-semibold rounded-full border transition-all btn-press whitespace-nowrap ${
              statusFilter === s ? 'bg-primary text-white border-primary' : 'bg-card border-border text-foreground hover:bg-secondary'
            }`}
          >
            {s === 'ALL' ? 'Semua' : STATUS_CONFIG[s]?.label}
            {s !== 'ALL' && (
              <span className="ml-1.5 bg-white/20 text-xs px-1.5 rounded-full">
                {orders.filter(o => o.status === s).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
      ) : orders.length === 0 ? (
        <div className="text-center py-24 bg-card border border-border rounded-3xl">
          <Package className="w-14 h-14 mx-auto mb-4 text-gray-300" />
          <p className="text-muted-foreground font-medium">Tidak ada pesanan {statusFilter !== 'ALL' ? `dengan status "${STATUS_CONFIG[statusFilter]?.label}"` : ''}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map(order => {
            const StatusIcon = STATUS_CONFIG[order.status]?.icon || Clock;
            const isExpanded = expanded === order.id;

            return (
              <div key={order.id} className="bg-card border border-border rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-all">
                {/* Order Header */}
                <div className="p-5 flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-black font-mono">{order.no_order}</span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-bold border rounded-full ${STATUS_CONFIG[order.status]?.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {STATUS_CONFIG[order.status]?.label}
                      </span>
                      <span className="text-xs px-2 py-0.5 bg-secondary border border-border rounded-full font-medium">
                        {order.metode_pengambilan === 'PICKUP' ? '🏪 Ambil Toko' : '🚚 Delivery'}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-foreground">
                      {order.members?.nama_lengkap || order.guest_name}
                      {order.members?.no_anggota && <span className="text-xs text-primary ml-1.5 font-medium">(Anggota {order.members.no_anggota})</span>}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {order.guest_phone} • {new Date(order.created_at).toLocaleString('id-ID')}
                    </div>
                    {order.delivery_address && (
                      <div className="text-xs text-muted-foreground mt-0.5 line-clamp-1">📍 {order.delivery_address}</div>
                    )}
                    {order.catatan && (
                      <div className="text-xs bg-amber-50 text-amber-700 border border-amber-100 rounded-lg px-2 py-1 mt-1 inline-block">
                        📝 {order.catatan}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="text-xl font-extrabold text-primary">Rp {order.total_akhir.toLocaleString('id-ID')}</div>
                    <div className="text-xs font-medium text-muted-foreground">{order.metode_bayar.replace('_', ' ')}</div>
                    
                    {/* Actions */}
                    <div className="flex gap-2 flex-wrap justify-end">
                      <button
                        onClick={() => toggleExpand(order.id)}
                        className="px-3 py-1.5 text-xs font-bold border border-border rounded-lg hover:bg-secondary btn-press"
                      >
                        {isExpanded ? 'Tutup ▲' : 'Detail ▼'}
                      </button>

                      {order.status === 'PENDING' && (
                        <button
                          onClick={() => handleUpdateStatus(order.id, 'CONFIRMED')}
                          disabled={updating === order.id}
                          className="px-3 py-1.5 text-xs font-bold bg-blue-500 text-white rounded-lg hover:bg-blue-600 btn-press disabled:opacity-50"
                        >
                          {updating === order.id ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Konfirmasi'}
                        </button>
                      )}
                      {order.status === 'CONFIRMED' && (
                        <button
                          onClick={() => handleUpdateStatus(order.id, 'READY')}
                          disabled={updating === order.id}
                          className="px-3 py-1.5 text-xs font-bold bg-teal-500 text-white rounded-lg hover:bg-teal-600 btn-press disabled:opacity-50"
                        >
                          {updating === order.id ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Siap Diambil'}
                        </button>
                      )}
                      {order.status === 'READY' && (
                        <button
                          onClick={() => handleUpdateStatus(order.id, 'COMPLETED')}
                          disabled={updating === order.id}
                          className="px-3 py-1.5 text-xs font-bold bg-green-500 text-white rounded-lg hover:bg-green-600 btn-press disabled:opacity-50"
                        >
                          {updating === order.id ? <Loader2 className="w-3 h-3 animate-spin" /> : '✓ Selesai + Jurnal'}
                        </button>
                      )}
                      {['PENDING', 'CONFIRMED'].includes(order.status) && (
                        <button
                          onClick={() => { if (confirm('Batalkan pesanan ini?')) handleUpdateStatus(order.id, 'CANCELLED'); }}
                          disabled={updating === order.id}
                          className="px-3 py-1.5 text-xs font-bold bg-red-100 text-red-600 rounded-lg hover:bg-red-200 btn-press disabled:opacity-50"
                        >
                          Batalkan
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Order Items (Expandable) */}
                {isExpanded && (
                  <div className="border-t border-dashed border-border bg-secondary/20 p-5 animate-in fade-in duration-200">
                    <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Daftar Item Pesanan</div>
                    {orderItems[order.id] ? (
                      <div className="space-y-2">
                        {orderItems[order.id].map(item => (
                          <div key={item.id} className="flex justify-between items-center text-sm">
                            <div>
                              <span className="font-semibold">{item.products?.nama}</span>
                              <span className="text-muted-foreground text-xs ml-2">{item.products?.sku}</span>
                            </div>
                            <div className="text-right font-medium">
                              {item.qty} × Rp {item.harga_satuan.toLocaleString('id-ID')} = <span className="font-bold">Rp {item.subtotal.toLocaleString('id-ID')}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                    )}

                    {/* Progress Steps */}
                    {order.status !== 'CANCELLED' && (
                      <div className="mt-4 pt-4 border-t border-border">
                        <div className="flex items-center gap-1">
                          {statusSteps.map((s, i) => {
                            const currentIdx = statusSteps.indexOf(order.status);
                            const done = currentIdx >= i;
                            return (
                              <div key={s} className="flex items-center flex-1">
                                <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs font-bold transition-all ${done ? 'border-primary bg-primary text-white' : 'border-gray-200 text-gray-300'}`}>
                                  {done ? '✓' : i + 1}
                                </div>
                                <div className={`text-[9px] font-semibold ml-1 ${done ? 'text-primary' : 'text-gray-300'} hidden sm:block`}>
                                  {STATUS_CONFIG[s]?.label}
                                </div>
                                {i < statusSteps.length - 1 && (
                                  <div className={`flex-1 h-0.5 mx-1 ${done && currentIdx > i ? 'bg-primary' : 'bg-gray-200'}`} />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
