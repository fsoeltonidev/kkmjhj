const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const laporanDir = path.resolve(__dirname, '../laporan');

const files = fs.readdirSync(laporanDir).filter(f => f.endsWith('.xlsx'));
files.forEach(file => {
  const workbook = XLSX.readFile(path.join(laporanDir, file));
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  console.log(`\n=== ${file} ===\n`);
  // Print first 20 rows
  console.log(JSON.stringify(data.slice(0, 30), null, 2));
});
