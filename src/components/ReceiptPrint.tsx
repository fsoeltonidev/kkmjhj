import { useEffect } from 'react';

interface ReceiptData {
  no_transaksi: string;
  tanggal: string;
  kasir: string;
  member: string;
  items: any[];
  total: number;
  metode_bayar: string;
  tunai: number;
  kembali: number;
}

export default function ReceiptPrint({ data, onClose }: { data: ReceiptData, onClose: () => void }) {
  
  useEffect(() => {
    // Inject print styles and trigger print
    const timer = setTimeout(() => {
      window.print();
    }, 500); // Small delay to let React render

    const handleAfterPrint = () => {
      onClose();
    };

    window.addEventListener('afterprint', handleAfterPrint);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[9999] print-container">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .print-container, .print-container * {
            visibility: visible;
          }
          .print-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 58mm; /* Standard Thermal Size */
            padding: 0;
            margin: 0;
            font-family: monospace;
            font-size: 12px;
            background: white;
            color: black;
          }
          @page {
            margin: 0;
            size: 58mm auto;
          }
        }
        @media screen {
          .print-container {
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(0,0,0,0.6);
            backdrop-filter: blur(4px);
          }
          .receipt-paper {
            background: white;
            color: black;
            padding: 20px;
            width: 320px;
            border-radius: 8px;
            box-shadow: 0 10px 25px rgba(0,0,0,0.2);
          }
        }
      `}</style>
      
      <div className="receipt-paper text-black">
        <div className="text-center mb-4">
          <h2 className="font-bold text-base leading-tight mb-1">KOPERASI KONSUMEN MANDIRI<br/>MASJID JAMIE' HARAPAN JAYA</h2>
          <p className="text-xs">Jl. Contoh Koperasi No. 1</p>
          <p className="text-xs">Telp: 08123456789</p>
        </div>
        
        <div className="text-xs mb-4 border-b border-dashed border-gray-400 pb-2">
          <div>Tgl  : {data.tanggal}</div>
          <div>No   : {data.no_transaksi}</div>
          <div>Kasir: {data.kasir}</div>
          <div>Plgn : {data.member}</div>
        </div>
        
        <div className="text-xs mb-2">
          {data.items.map((item, idx) => (
            <div key={idx} className="mb-2">
              <div className="font-bold">{item.product.nama}</div>
              <div className="flex justify-between">
                <span>{item.qty} x {item.price.toLocaleString('id-ID')}</span>
                <span>{(item.qty * item.price).toLocaleString('id-ID')}</span>
              </div>
            </div>
          ))}
        </div>
        
        <div className="text-xs border-t border-dashed border-gray-400 pt-2 mb-4 space-y-1">
          <div className="flex justify-between font-bold text-sm">
            <span>TOTAL</span>
            <span>Rp {data.total.toLocaleString('id-ID')}</span>
          </div>
          <div className="flex justify-between">
            <span>Bayar ({data.metode_bayar})</span>
            <span>{data.tunai > 0 ? data.tunai.toLocaleString('id-ID') : data.total.toLocaleString('id-ID')}</span>
          </div>
          {data.metode_bayar === 'TUNAI' && (
            <div className="flex justify-between">
              <span>Kembali</span>
              <span>{data.kembali.toLocaleString('id-ID')}</span>
            </div>
          )}
        </div>
        
        <div className="text-center text-xs mt-6 pt-4 border-t border-dashed border-gray-400">
          <p>Terima Kasih</p>
          <p>Atas Kunjungan Anda</p>
        </div>
      </div>
    </div>
  );
}
