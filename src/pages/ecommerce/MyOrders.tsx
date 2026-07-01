import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { Loader2, Package, Clock, CheckCircle, XCircle } from 'lucide-react';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  PENDING:   { label: 'Menunggu', color: 'bg-amber-100 text-amber-700 border-amber-200', icon: Clock },
  CONFIRMED: { label: 'Dikonfirmasi', color: 'bg-blue-100 text-blue-700 border-blue-200', icon: Package },
  READY:     { label: 'Siap Diambil', color: 'bg-teal-100 text-teal-700 border-teal-200', icon: CheckCircle },
  COMPLETED: { label: 'Selesai', color: 'bg-green-100 text-green-700 border-green-200', icon: CheckCircle },
  CANCELLED: { label: 'Dibatalkan', color: 'bg-red-100 text-red-700 border-red-200', icon: XCircle },
};

export default function MyOrders() {
  const { user, memberId } = useAuthStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [orderItems, setOrderItems] = useState<Record<number, any[]>>({});

  useEffect(() => {
    if (user) {
      fetchMyOrders();
    }
  }, [user, memberId]);

  async function fetchMyOrders() {
    setLoading(true);
    let query = supabase
      .from('online_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (memberId) {
      query = query.eq('member_id', memberId);
    } else {
      query = query.eq('user_id', user?.id);
    }

    const { data, error } = await query;
    if (error) {
      toast.error('Gagal mengambil daftar pesanan');
    } else {
      setOrders(data || []);
    }
    setLoading(false);
  }

  async function fetchOrderItems(orderId: number) {
    if (orderItems[orderId]) return;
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

  const statusSteps = ['PENDING', 'CONFIRMED', 'READY', 'COMPLETED'];

  return (
    <div className="p-6 max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="mb-8">
        <h1 className="text-2xl font-extrabold">Pesanan Saya</h1>
        <p className="text-muted-foreground font-medium">Lacak status pesanan online Anda di sini.</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
      ) : orders.length === 0 ? (
        <div className="text-center py-24 bg-card border border-border rounded-3xl shadow-sm">
          <Package className="w-14 h-14 mx-auto mb-4 text-gray-300" />
          <p className="text-muted-foreground font-medium mb-4">Anda belum pernah melakukan pesanan online.</p>
          <a href="/dashboard/ecommerce/catalog" className="btn-primary inline-block">Mulai Belanja</a>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map(order => {
            const StatusIcon = STATUS_CONFIG[order.status]?.icon || Clock;
            const isExpanded = expanded === order.id;

            return (
              <div key={order.id} className="bg-card border border-border rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-all">
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-black font-mono">{order.no_order}</span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-bold border rounded-full ${STATUS_CONFIG[order.status]?.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {STATUS_CONFIG[order.status]?.label}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Waktu Pesan: {new Date(order.created_at).toLocaleString('id-ID')}
                    </div>
                    <div className="text-xs font-medium mt-1">
                      {order.metode_pengambilan === 'PICKUP' ? '🏪 Ambil di Toko' : `🚚 Pengiriman: ${order.delivery_address}`}
                    </div>
                  </div>

                  <div className="flex flex-col items-start md:items-end gap-2">
                    <div className="text-lg font-extrabold text-primary">Rp {order.total_akhir.toLocaleString('id-ID')}</div>
                    <div className="text-xs font-medium text-muted-foreground">Pembayaran: {order.metode_bayar.replace('_', ' ')}</div>
                    
                    <button
                      onClick={() => toggleExpand(order.id)}
                      className="px-4 py-2 text-xs font-bold border border-border rounded-xl hover:bg-secondary btn-press mt-2 md:mt-0"
                    >
                      {isExpanded ? 'Tutup Detail ▲' : 'Lihat Detail ▼'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-dashed border-border bg-secondary/20 p-5 animate-in fade-in duration-200">
                    <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Item yang Dipesan</div>
                    {orderItems[order.id] ? (
                      <div className="space-y-2">
                        {orderItems[order.id].map(item => (
                          <div key={item.id} className="flex justify-between items-center text-sm">
                            <div>
                              <span className="font-semibold">{item.products?.nama}</span>
                            </div>
                            <div className="text-right font-medium">
                              {item.qty} × {item.harga_satuan.toLocaleString('id-ID')} = <span className="font-bold">Rp {item.subtotal.toLocaleString('id-ID')}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                    )}

                    {/* Progress Bar */}
                    {order.status !== 'CANCELLED' && (
                      <div className="mt-6 pt-4 border-t border-border">
                        <div className="flex justify-between items-center relative">
                           {/* Connecting Line */}
                          <div className="absolute top-1/2 left-0 w-full h-0.5 bg-gray-200 -z-10 transform -translate-y-1/2"></div>
                          {statusSteps.map((step, i) => {
                            const currentIdx = statusSteps.indexOf(order.status);
                            const done = currentIdx >= i;
                            const active = currentIdx === i;
                            
                            // Calculate line fill (removed unused variable logic)

                            return (
                              <div key={step} className="flex flex-col items-center bg-card relative z-10 px-2">
                                <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-bold transition-all bg-card ${done ? 'border-primary text-primary' : 'border-gray-200 text-gray-300'} ${active ? 'bg-primary text-white' : ''}`}>
                                  {done && !active ? '✓' : i + 1}
                                </div>
                                <div className={`text-[10px] mt-1 font-semibold ${done ? 'text-foreground' : 'text-gray-400'}`}>
                                  {STATUS_CONFIG[step]?.label}
                                </div>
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
