const { MemoRequest } = require('../../models');
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

module.exports = {

createMemo: async (req, res) => {
    try {
      const { 
        items, nama_peminta, nama_pemimpin, 
        nama_kabag, nama_checker, attention, no_memo 
      } = req.body;

      // =========================
      // 🔒 VALIDASI AWAL
      // =========================
      if (!items || !Array.isArray(items)) {
        return res.status(400).json({ message: 'Items tidak valid' });
      }

      // =========================
      // 🔥 FILTER SUPER KETAT & MAP DATA BARU
      // =========================
      let filteredItems = items
        .map(i => ({
          akses_kode: i.akses_kode || i.akses_code,
          item_name: i.item_name,
          spesifikasi: i.spesifikasi,
          stok_akhir: Number(i.stok_akhir || 0),
          unit: i.unit,
          kategori: i.kategori,
          qty_permintaan: Number(i.qty_permintaan || 0),
          max_stock: Number(i.max_stock || 0),
          min_stock: Number(i.min_stock || i.min_qty || 0), // Mengambil min_stock
          untuk_apa: i.untuk_apa || '-' // Input manual untuk apa
        }))
        .filter(i => 
          i.akses_kode &&
          i.qty_permintaan > 0 &&
          i.max_stock > 0
        );

      if (filteredItems.length === 0) {
        return res.status(400).json({ 
          message: 'Tidak ada item yang dipilih (qty/max kosong)' 
        });
      }

      // =========================
      // 🔥 REMOVE DUPLIKAT
      // =========================
      const uniqueItems = Object.values(
        filteredItems.reduce((acc, item) => {
          acc[item.akses_kode] = item;
          return acc;
        }, {})
      );

      // =========================
      // 💾 SIMPAN DB
      // =========================
      const memoEntries = uniqueItems.map(item => ({
        no_memo,
        akses_kode: item.akses_kode,
        item_name: item.item_name,
        spesifikasi: item.spesifikasi,
        stok_akhir_saat_ini: item.stok_akhir,
        unit: item.unit,
        qty_permintaan: item.qty_permintaan,
        kategori: item.kategori,
        max_stock: item.max_stock,
        min_stock: item.min_stock, // Simpan ke database (Pastikan kolom min_stock sudah ada di model MemoRequest)
        untuk_apa: item.untuk_apa,   // Simpan ke database (Pastikan kolom untuk_apa sudah ada di model MemoRequest)
        nama_peminta,
        nama_pemimpin,
        nama_kabag,
        nama_checker,
        attention,
        tgl_memo: new Date()
      }));

      await MemoRequest.bulkCreate(memoEntries);

      // =========================
      // 🖼️ LOGO
      // =========================
      const logoPath = path.resolve(__dirname, '../../public/images/logo.jpg');
      let logoBase64 = "";
      if (fs.existsSync(logoPath)) {
        logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });
      }

      // =========================
      // 🧾 HTML (DIPERBARUI DENGAN MIN STOK & UNTUK APA)
      // =========================
      const htmlContent = `
<html>
<head>
<style>
body { font-family: 'Times New Roman', serif; padding: 30px; color: #000; line-height: 1.5; }

.header-container { display: flex; align-items: center; justify-content: space-between; margin-bottom: 5px; }
.logo-section { width: 80px; }

.company-info { text-align: center; flex-grow: 1; }
.company-name { font-size: 16pt; font-weight: bold; margin: 0; }
.company-address { font-size: 10pt; margin: 2px 0; }

.line-bold { border-bottom: 3px solid #000; border-top: 1px solid #000; height: 2px; margin-top: 5px; margin-bottom: 20px; }

.memo-title { text-align: center; font-weight: bold; font-size: 14pt; text-decoration: underline; margin-bottom: 25px; }

.meta-section { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 11pt; }

.opening-text { margin-bottom: 15px; font-size: 11pt; }

table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
th, td { border: 1px solid #000; padding: 10px; font-size: 10pt; }
th { background-color: #f2f2f2; font-weight: bold; text-align: center; text-transform: uppercase; }

.closing-text { margin-bottom: 50px; font-size: 11pt; }

.signature-wrapper { display: flex; justify-content: space-between; text-align: center; font-size: 10pt; }
.sign-box { flex: 1; }
.sign-space { height: 80px; }
.sign-name { font-weight: bold; text-decoration: underline; }
.sign-role { font-style: italic; font-size: 9pt; }
</style>
</head>

<body>

<div class="header-container">
  <div class="logo-section">
    ${logoBase64 ? `<img src="data:image/jpeg;base64,${logoBase64}" style="width:80px"/>` : '<strong>LOGO</strong>'}
  </div>

  <div class="company-info">
    <div class="company-name">PT TRI LESTARI SANDANG INDUSTRI</div>
    <div class="company-address">JL. Balamoa No.45 RT.03 RW.02 Kec. Tarub</div>
    <div class="company-address">Kab. Tegal - Jawa Tengah 52184</div>
    <div class="company-address">Telp. 0283 3447834 / Facs. 0283 3447820</div>
  </div>

  <div class="logo-section"></div>
</div>

<div class="line-bold"></div>

<div class="memo-title">PURCHASE ORDER</div>

<div class="meta-section">
  <div>
    <p><strong>Attn:</strong> ${attention}</p>
    <p><strong>From:</strong> ${nama_peminta}</p>
  </div>
  <div>
    <p>${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
  </div>
</div>

<div class="opening-text">
Dengan hormat,<br>
Bersama dengan memo ini, kami mengajukan permohonan order barang untuk stok sebagai berikut:
</div>

<table>
<thead>
<tr>
<th>No</th>
<th>Nama & spesifikasi</th>
<th>Kebutuhan</th>
<th>Min Stok</th>
<th>Max Stok</th>
<th>Sisa Stok</th>
<th>Permintaan</th>
</tr>
</thead>

<tbody>
${uniqueItems.map((it, idx) => `
<tr>
<td style="text-align:center">${idx + 1}</td>
<td>${it.item_name} - ${it.spesifikasi}</td>
<td>${it.untuk_apa || '-'}</td>
<td style="text-align:center">${it.min_stock} ${it.unit}</td>
<td style="text-align:center">${it.max_stock} ${it.unit}</td>
<td style="text-align:center">${it.stok_akhir} ${it.unit}</td>
<td style="text-align:center"><strong>${it.qty_permintaan} ${it.unit}</strong></td>
</tr>
`).join('')}
</tbody>
</table>

<div class="closing-text">
Demikian memo ini kami buat. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih.
</div>

<div class="signature-wrapper">
  <div class="sign-box">
    <p>Dibuat Oleh,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_peminta}</p>
  </div>

  <div class="sign-box">
    <p>Mengetahui,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_kabag}</p>
  </div>

  <div class="sign-box">
    <p>Checker,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_checker}</p>
  </div>

  <div class="sign-box">
    <p>Menyetujui,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_pemimpin}</p>
  </div>
</div>

</body>
</html>
`;

      // =========================
      // 📄 PDF
      // =========================
      const browser = await puppeteer.launch({ 
        headless: "new",
        args: ['--no-sandbox']
      });

      const page = await browser.newPage();
      await page.setContent(htmlContent);

      const pdfBuffer = await page.pdf({ format: 'A4' });

      await browser.close();

      res.setHeader('Content-Type', 'application/pdf');
      res.send(pdfBuffer);

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },

createMemotoLeetex: async (req, res) => {
    try {
      const { 
        items, nama_peminta, nama_pemimpin, 
        nama_kabag, nama_checker, attention, no_memo 
      } = req.body;

      // =========================
      // 🔒 VALIDASI AWAL
      // =========================
      if (!items || !Array.isArray(items)) {
        return res.status(400).json({ message: 'Items tidak valid' });
      }

      // =========================
      // 🔥 FILTER SUPER KETAT & MAP DATA BARU
      // =========================
      let filteredItems = items
        .map(i => ({
          akses_kode: i.akses_kode || i.akses_code,
          item_name: i.item_name,
          spesifikasi: i.spesifikasi,
          stok_akhir: Number(i.stok_akhir || 0),
          unit: i.unit,
          kategori: i.kategori,
          qty_permintaan: Number(i.qty_permintaan || 0),
          max_stock: Number(i.max_stock || 0),
          min_stock: Number(i.min_stock || i.min_qty || 0), // Mengambil min_stock
          untuk_apa: i.untuk_apa || '-' // Input manual untuk apa
        }))
        .filter(i => 
          i.akses_kode &&
          i.qty_permintaan > 0 &&
          i.max_stock > 0
        );

      if (filteredItems.length === 0) {
        return res.status(400).json({ 
          message: 'Tidak ada item yang dipilih (qty/max kosong)' 
        });
      }

      // =========================
      // 🔥 REMOVE DUPLIKAT
      // =========================
      const uniqueItems = Object.values(
        filteredItems.reduce((acc, item) => {
          acc[item.akses_kode] = item;
          return acc;
        }, {})
      );

      // =========================
      // 💾 SIMPAN DB
      // =========================
      const memoEntries = uniqueItems.map(item => ({
        no_memo,
        akses_kode: item.akses_kode,
        item_name: item.item_name,
        spesifikasi: item.spesifikasi,
        stok_akhir_saat_ini: item.stok_akhir,
        unit: item.unit,
        qty_permintaan: item.qty_permintaan,
        kategori: item.kategori,
        max_stock: item.max_stock,
        min_stock: item.min_stock, // Simpan ke database
        untuk_apa: item.untuk_apa,   // Simpan ke database
        nama_peminta,
        nama_pemimpin,
        nama_kabag,
        nama_checker,
        attention,
        tgl_memo: new Date()
      }));

      await MemoRequest.bulkCreate(memoEntries);

      // =========================
      // 🖼️ LOGO
      // =========================
      const logoPath = path.resolve(__dirname, '../../public/images/logo.jpg');
      let logoBase64 = "";
      if (fs.existsSync(logoPath)) {
        logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });
      }

      // =========================
      // 🧾 HTML (DIPERBARUI DENGAN MIN STOK & UNTUK APA)
      // =========================
      const htmlContent = `
<html>
<head>
<style>
body { font-family: 'Times New Roman', serif; padding: 30px; color: #000; line-height: 1.5; }

.header-container { display: flex; align-items: center; justify-content: space-between; margin-bottom: 5px; }
.logo-section { width: 80px; }

.company-info { text-align: center; flex-grow: 1; }
.company-name { font-size: 16pt; font-weight: bold; margin: 0; }
.company-address { font-size: 10pt; margin: 2px 0; }

.line-bold { border-bottom: 3px solid #000; border-top: 1px solid #000; height: 2px; margin-top: 5px; margin-bottom: 20px; }

.memo-title { text-align: center; font-weight: bold; font-size: 14pt; text-decoration: underline; margin-bottom: 25px; }

.meta-section { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 11pt; }

.opening-text { margin-bottom: 15px; font-size: 11pt; }

table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
th, td { border: 1px solid #000; padding: 10px; font-size: 10pt; }
th { background-color: #f2f2f2; font-weight: bold; text-align: center; text-transform: uppercase; }

.closing-text { margin-bottom: 50px; font-size: 11pt; }

.signature-wrapper { display: flex; justify-content: space-between; text-align: center; font-size: 10pt; }
.sign-box { flex: 1; }
.sign-space { height: 80px; }
.sign-name { font-weight: bold; text-decoration: underline; }
.sign-role { font-style: italic; font-size: 9pt; }
</style>
</head>

<body>

<div class="header-container">
  <div class="logo-section">
    
  </div>

  <div class="company-info">
    <div class="company-name">PT LEETEX GARMEN INDONESIA</div>
  </div>

  <div class="logo-section"></div>
</div>

<div class="line-bold"></div>

<div class="memo-title">PURCHASE ORDER</div>

<div class="meta-section">
  <div>
    <p><strong>Attn:</strong> ${attention}</p>
    <p><strong>From:</strong> ${nama_peminta}</p>
  </div>
  <div>
    <p>${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
  </div>
</div>

<div class="opening-text">
Dengan hormat,<br>
Bersama dengan memo ini, kami mengajukan permohonan order barang untuk stok sebagai berikut:
</div>

<table>
<thead>
<tr>
<th>No</th>
<th>Nama & spesifikasi</th>
<th>Kebutuhan</th>
<th>Min Stok</th>
<th>Max Pembelian</th>
<th>Sisa Stok</th>
<th>Permintaan</th>
</tr>
</thead>

<tbody>
${uniqueItems.map((it, idx) => `
<tr>
<td style="text-align:center">${idx + 1}</td>
<td>${it.item_name} - ${it.spesifikasi}</td>
<td>${it.untuk_apa || '-'}</td>
<td style="text-align:center">${it.min_stock}</td>
<td style="text-align:center">${it.max_stock}</td>
<td style="text-align:center">${it.stok_akhir}</td>
<td style="text-align:center"><strong>${it.qty_permintaan} ${it.unit}</strong></td>
</tr>
`).join('')}
</tbody>
</table>

<div class="closing-text">
Demikian memo ini kami buat. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih.
</div>

<div class="signature-wrapper">
  <div class="sign-box">
    <p>Dibuat Oleh,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_peminta}</p>
  </div>

  <div class="sign-box">
    <p>Mengetahui,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_kabag}</p>
  </div>

  <div class="sign-box">
    <p>Checker,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_checker}</p>
  </div>

  <div class="sign-box">
    <p>Menyetujui,</p>
    <div class="sign-space"></div>
    <p class="sign-name">${nama_pemimpin}</p>
  </div>
</div>

</body>
</html>
`;

      // =========================
      // 📄 PDF
      // =========================
      const browser = await puppeteer.launch({ 
        headless: "new",
        args: ['--no-sandbox']
      });

      const page = await browser.newPage();
      await page.setContent(htmlContent);

      const pdfBuffer = await page.pdf({ format: 'A4' });

      await browser.close();

      res.setHeader('Content-Type', 'application/pdf');
      res.send(pdfBuffer);

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },

//   createMemo: async (req, res) => {
//     // try {
//     // const { 
//     //   items, nama_peminta, nama_pemimpin, 
//     //   nama_kabag, nama_checker, attention, no_memo 
//     // } = req.body;

//     // // 1. Simpan ke Database dengan field baru
//     // const memoEntries = items.map(item => ({
//     //   no_memo,
//     //   item_name: item.item_name,
//     //   spesifikasi: item.spesifikasi,
//     //   stok_akhir_saat_ini: item.stok_akhir,
//     //   unit: item.unit,
//     //   qty_permintaan: item.qty_permintaan,
//     //   kategori: item.kategori, // Ambil kategori dari item
//     //   nama_peminta,
//     //   nama_pemimpin,
//     //   nama_kabag,
//     //   nama_checker,
//     //   attention,
//     //   tgl_memo: new Date()
//     // }));
//     // await MemoRequest.bulkCreate(memoEntries);

//     //   // 2. Persiapkan Logo
//     //   const logoPath = path.resolve(__dirname, '../../public/images/logo.jpg');
//     //   let logoBase64 = "";
//     //   if (fs.existsSync(logoPath)) {
//     //     logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });
//     //   }

//     try {
//       const { 
//         items, nama_peminta, nama_pemimpin, 
//         nama_kabag, nama_checker, attention, no_memo , max_stock 
//       } = req.body;

//       // =========================
//       // 🔒 VALIDASI AWAL
//       // =========================
//       if (!items || !Array.isArray(items) || items.length === 0) {
//         return res.status(400).json({ message: 'Item tidak boleh kosong' });
//       }

//       // =========================
//       // 🔒 FILTER ITEM VALID
//       // =========================
//       // let validItems = items.filter(i => 
//       //   i.qty_permintaan > 0 &&
//       //   i.akses_kode // WAJIB ADA
//       // );
//       let validItems = items.filter(i => 
//   i.akses_kode &&
//   Number(i.qty_permintaan) > 0 &&
//   Number(i.max_stock) > 0 // 🔥 TAMBAHAN PENTING
// );

//       if (validItems.length === 0) {
//   return res.status(400).json({ 
//     message: 'Tidak ada item yang benar-benar dipilih (qty/max_stock kosong)' 
//   });
// }

//       // =========================
//       // 🔒 REMOVE DUPLIKAT (akses_kode)
//       // =========================
//       const uniqueItems = Object.values(
//         validItems.reduce((acc, item) => {
//           acc[item.akses_kode] = item;
//           return acc;
//         }, {})
//       );

//       // =========================
//       // 💾 SIMPAN DATABASE
//       // =========================
//       const memoEntries = uniqueItems.map(item => ({
//         no_memo,
//         akses_kode: item.akses_kode || item.akses_code || null,
//         item_name: item.item_name,
//         spesifikasi: item.spesifikasi,
//         stok_akhir_saat_ini: item.stok_akhir,
//         unit: item.unit,
//         qty_permintaan: item.qty_permintaan,
//         kategori: item.kategori,
//         max_stock: item.max_stock,
//         nama_peminta,
//         nama_pemimpin,
//         nama_kabag,
//         nama_checker,
//         attention,
//         tgl_memo: new Date()
//       }));

//       await MemoRequest.bulkCreate(memoEntries);

//       // =========================
//       // 🖼️ LOGO
//       // =========================
//       const logoPath = path.resolve(__dirname, '../../public/images/logo.jpg');
//       let logoBase64 = "";
//       if (fs.existsSync(logoPath)) {
//         logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });
//       }


//       // 3. Generate HTML (Kotak Biru Dihapus)
//       const htmlContent = `
// <html>
//   <head>
//     <style>
//       body { font-family: 'Times New Roman', serif; padding: 30px; color: #000; line-height: 1.5; }
      
//       /* Header Styling */
//       .header-container { display: flex; align-items: center; justify-content: space-between; margin-bottom: 5px; }
//       .logo-section { width: 80px; }
//       .company-info { text-align: center; flex-grow: 1; }
//       .company-name { font-size: 16pt; font-weight: bold; margin: 0; }
//       .company-address { font-size: 10pt; margin: 2px 0; }
//       .line-bold { border-bottom: 3px solid #000; border-top: 1px solid #000; height: 2px; margin-top: 5px; margin-bottom: 20px; }
      
//       .memo-title { text-align: center; font-weight: bold; font-size: 14pt; text-decoration: underline; margin-bottom: 25px; }
      
//       /* Meta Info */
//       .meta-section { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 11pt; }
//       .meta-left p, .meta-right p { margin: 2px 0; }
      
//       .opening-text { margin-bottom: 15px; font-size: 11pt; }
      
//       /* Table Styling */
//       table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
//       th, td { border: 1px solid #000; padding: 10px; font-size: 10pt; }
//       th { background-color: #f2f2f2; font-weight: bold; text-align: center; text-uppercase; }
      
//       .closing-text { margin-bottom: 50px; font-size: 11pt; }
      
//       /* SIGNATURE SECTION - PERBAIKAN DI SINI */
//       .signature-wrapper { 
//         display: flex; 
//         flex-direction: row; 
//         justify-content: space-between; 
//         align-items: flex-start;
//         width: 100%; 
//         text-align: center; 
//         font-size: 10pt;
//       }
//       .sign-box { 
//         flex: 1; /* Memberikan ruang rata untuk setiap kotak ttd */
//         min-width: 0; 
//       }
//       .sign-space { height: 80px; } /* Ruang tanda tangan */
//       .sign-name { 
//         font-weight: bold; 
//         text-decoration: underline; 
//         margin-bottom: 0;
//         display: block;
//         padding: 0 5px;
//       }
//       .sign-role { margin-top: 2px; font-style: italic; }
//     </style>
//   </head>
//   <body>
//     <div class="header-container">
//       <div class="logo-section">
//         ${logoBase64 ? `<img src="data:image/jpeg;base64,${logoBase64}" style="width: 80px; height: auto;" />` : '<strong>LOGO</strong>'}
//       </div>
//       <div class="company-info">
//         <div class="company-name">PT TRI LESTARI SANDANG INDUSTRI</div>
//         <div class="company-address">JL. Balamoa No.45 RT.03 RW.02 Kec. Tarub</div>
//         <div class="company-address">Kab. Tegal - Jawa Tengah 52184</div>
//         <div class="company-address">Telp. 0283 3447834 / Facs. 0283 3447820</div>
//       </div>
//       <div class="logo-section"></div> </div>
//     <div class="line-bold"></div>

//     <div class="memo-title">PURCHASE ORDER</div>

//     <div class="meta-section">
//       <div class="meta-left">
//         <p><strong>Attn:</strong> ${attention}</p>
//         <p><strong>From:</strong> ${nama_peminta}</p>
//       </div>
//       <div class="meta-right">
//         <p><strong>Date:</strong> ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
//       </div>
//     </div>

//     <div class="opening-text">
//       Dengan hormat,<br>
//       Bersama dengan memo ini, kami mengajukan permohonan order barang untuk stok sebagai berikut:
//     </div>

//     <table>
//       <thead>
//         <tr>
//           <th style="width: 5%">No</th>
//           <th>Nama Item</th>
//           <th>Spesifikasi</th>
//           <th>Max Pembelian</th>
//           <th>Stok</th>
//           <th style="width: 15%">Qty</th>
//         </tr>
//       </thead>
//       <tbody>
//         ${uniqueItems.map((it, idx) => `
//           <tr>
//             <td style="text-align: center;">${idx + 1}</td>
//             <td>${it.item_name}</td>
//             <td>${it.spesifikasi || '-'}</td>
//             <td>${it.max_stock}</td>
//              <td>${it.stok_akhir }</td>
//             <td style="text-align: center;"><strong>${it.qty_permintaan} ${it.unit}</strong></td>
//           </tr>
//         `).join('')}
//       </tbody>
//     </table>

//     <div class="closing-text">
//       Demikian memo ini kami buat. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih.
//     </div>

//     <div class="signature-wrapper">
//       <div class="sign-box">
//         <p>Dibuat Oleh,</p>
//         <div class="sign-space"></div>
//         <p class="sign-name">${nama_peminta}</p>
//         <p class="sign-role">(Staff ADM)</p>
//       </div>
//       <div class="sign-box">
//         <p>Mengetahui,</p>
//         <div class="sign-space"></div>
//         <p class="sign-name">${nama_kabag}</p>
//         <p class="sign-role">(Ka. Bag)</p>
//       </div>
//       <div class="sign-box">
//         <p>Checker,</p>
//         <div class="sign-space"></div>
//         <p class="sign-name">${nama_checker}</p>
//         <p class="sign-role">(Checker)</p>
//       </div>
//       <div class="sign-box">
//         <p>Menyetujui,</p>
//         <div class="sign-space"></div>
//         <p class="sign-name">${nama_pemimpin}</p>
//         <p class="sign-role">(Pimpinan)</p>
//       </div>
//     </div>
//   </body>
// </html>
// `;
//       // 4. Jalankan Puppeteer
//       const browser = await puppeteer.launch({ 
//         headless: "new",
//         args: ['--no-sandbox', '--disable-setuid-sandbox'] 
//       });
//       const page = await browser.newPage();
//       await page.setContent(htmlContent);
      
//       const pdfBuffer = await page.pdf({ 
//         format: 'A4', 
//         printBackground: true,
//         margin: { top: '30px', bottom: '30px', left: '30px', right: '30px' }
//       });
      
//       await browser.close();

//       // 5. Response
//       res.setHeader('Content-Type', 'application/pdf');
//       res.setHeader('Content-Disposition', `attachment; filename=Memo_${no_memo}.pdf`);
//       res.send(pdfBuffer);

//     } catch (error) {
//       console.error("Error PDF:", error);
//       res.status(500).json({ message: error.message });
//     }
//   },

  // Mengambil daftar memo yang sudah pernah dibuat
  getAllMemos: async (req, res) => {
    try {
      const memos = await MemoRequest.findAll({
        order: [['createdAt', 'DESC']]
      });
      return res.json(memos);
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  }
};