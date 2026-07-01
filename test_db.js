import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'your-key';

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const { data, error } = await supabase
      .from('saving_transactions')
      .select(`
        id, 
        no_transaksi, 
        tipe, 
        nominal, 
        tanggal_efektif, 
        status_simulasi:keterangan,
        saving_accounts (
          members (nama_lengkap, no_hp),
          saving_types (nama)
        )
      `)
      .order('id', { ascending: false })
      .limit(50);
  
  if (error) {
    console.error("Error fetching transactions:", error);
  } else {
    console.log("Success fetching transactions:", data);
  }
}

test();
