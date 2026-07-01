import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';

export default function ProductManagement() {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);

  const [formData, setFormData] = useState({
    sku: '',
    barcode: '',
    nama: '',
    kategori_id: '',
    unit_id: '',
    harga_jual_anggota: 0,
    harga_jual_umum: 0,
    stok_saat_ini: 0
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts();
    }, 300);
    return () => clearTimeout(timer);
  }, [page, pageSize, searchQuery]);

  useEffect(() => {
    fetchDependencies();
  }, []);

  async function fetchDependencies() {
    const { data: catData } = await supabase.from('product_categories').select('*');
    if (catData) setCategories(catData);
    
    const { data: unitData } = await supabase.from('units').select('*');
    if (unitData) setUnits(unitData);
  }

  async function fetchProducts() {
    setLoading(true);
    let query = supabase
      .from('products')
      .select(`
        id, sku, barcode, nama, harga_jual_anggota, harga_jual_umum, stok_saat_ini,
        product_categories (nama),
        units (nama)
      `, { count: 'exact' });

    if (searchQuery) {
      query = query.or(`nama.ilike.%${searchQuery}%,sku.ilike.%${searchQuery}%,barcode.ilike.%${searchQuery}%`);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    query = query.range(from, to).order('nama');

    const { data, count } = await query;
    if (data) setProducts(data);
    if (count !== null) setTotalRecords(count);
    setLoading(false);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    
    const payload = {
      sku: formData.sku,
      barcode: formData.barcode,
      nama: formData.nama,
      kategori_id: formData.kategori_id,
      satuan_dasar_id: formData.unit_id,
      harga_jual_anggota: formData.harga_jual_anggota,
      harga_jual_umum: formData.harga_jual_umum,
      stok_saat_ini: formData.stok_saat_ini
    };

    const { error } = await supabase.from('products').insert([payload]);
    if (error) {
      alert('Gagal menambah produk: ' + error.message);
    } else {
      setShowModal(false);
      setFormData({ sku: '', barcode: '', nama: '', kategori_id: '', unit_id: '', harga_jual_anggota: 0, harga_jual_umum: 0, stok_saat_ini: 0 });
      fetchProducts();
    }
    setSubmitting(false);
  };

  return (
    <div className="apple-card p-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <h2 className="text-xl font-bold text-gray-900">Manajemen Produk</h2>
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Cari nama, SKU..." 
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            />
          </div>
          <button onClick={() => setShowModal(true)} className="w-full sm:w-auto px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 font-medium whitespace-nowrap">
            + Tambah
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-center text-gray-500 py-4">Memuat data produk...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b">
                <th className="p-4 text-sm font-semibold text-gray-600">SKU / Barcode</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Nama Produk</th>
                <th className="p-4 text-sm font-semibold text-gray-600">Kategori</th>
                <th className="p-4 text-sm font-semibold text-gray-600 text-right">Harga Anggota</th>
                <th className="p-4 text-sm font-semibold text-gray-600 text-right">Harga Umum</th>
                <th className="p-4 text-sm font-semibold text-gray-600 text-center">Stok</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map(prod => (
                <tr key={prod.id} className="hover:bg-gray-50">
                  <td className="p-4 text-sm text-gray-500">
                    <div className="font-medium text-gray-900">{prod.sku}</div>
                    <div className="text-xs">{prod.barcode}</div>
                  </td>
                  <td className="p-4 text-sm font-medium text-gray-900">{prod.nama}</td>
                  <td className="p-4 text-sm text-gray-600">{prod.product_categories?.nama}</td>
                  <td className="p-4 text-sm text-right text-blue-700 font-medium">
                    Rp {Number(prod.harga_jual_anggota).toLocaleString('id-ID')}
                  </td>
                  <td className="p-4 text-sm text-right text-gray-900 font-medium">
                    Rp {Number(prod.harga_jual_umum).toLocaleString('id-ID')}
                  </td>
                  <td className="p-4 text-sm text-center">
                    <span className={`px-2 py-1 rounded-full font-bold text-xs ${
                      prod.stok_saat_ini > 10 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {prod.stok_saat_ini} {prod.units?.nama}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b flex justify-between items-center sticky top-0 bg-white">
              <h3 className="text-xl font-bold text-gray-900">Tambah Produk Baru</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-red-500 font-bold">X</button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">SKU</label>
                  <input required value={formData.sku} onChange={e => setFormData({...formData, sku: e.target.value})} className="w-full p-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Barcode</label>
                  <input value={formData.barcode} onChange={e => setFormData({...formData, barcode: e.target.value})} className="w-full p-2 border rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Produk</label>
                <input required value={formData.nama} onChange={e => setFormData({...formData, nama: e.target.value})} className="w-full p-2 border rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
                  <select required value={formData.kategori_id} onChange={e => setFormData({...formData, kategori_id: e.target.value})} className="w-full p-2 border rounded-lg">
                    <option value="">Pilih Kategori</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.nama}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Unit</label>
                  <select required value={formData.unit_id} onChange={e => setFormData({...formData, unit_id: e.target.value})} className="w-full p-2 border rounded-lg">
                    <option value="">Pilih Unit</option>
                    {units.map(u => <option key={u.id} value={u.id}>{u.nama}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Harga Anggota</label>
                  <input type="number" required value={formData.harga_jual_anggota} onChange={e => setFormData({...formData, harga_jual_anggota: parseFloat(e.target.value)})} className="w-full p-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Harga Umum</label>
                  <input type="number" required value={formData.harga_jual_umum} onChange={e => setFormData({...formData, harga_jual_umum: parseFloat(e.target.value)})} className="w-full p-2 border rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Stok Awal</label>
                <input type="number" required value={formData.stok_saat_ini} onChange={e => setFormData({...formData, stok_saat_ini: parseFloat(e.target.value)})} className="w-full p-2 border rounded-lg" />
              </div>
              <div className="pt-4 flex justify-end">
                <button disabled={submitting} type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-bold disabled:opacity-50">
                  {submitting ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

