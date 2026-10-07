const { SuratMaker, SuratMakerItem, sequelize } = require('../models');
const puppeteer = require('puppeteer');
const { Op } = require('sequelize');

const fs = require('fs');
const path = require('path');

const logoPath = path.resolve(__dirname, '../public/images/logo.jpg');
const logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });


exports.getAll = async (req, res) => {
  try {
    const sort = req.query.sort === 'asc' ? 'ASC' : 'DESC'; // default DESC
    const data = await SuratMaker.findAll({
      include: [{ model: SuratMakerItem, as: 'items' }],
      order: [['created_at', sort]],
    });

    res.status(200).json(data);
  } catch (err) {
    console.error('Error fetching SuratMaker:', err);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
};

// GET by id 
exports.getById = async (req, res) => { 
    try { const data = await SuratMaker.findByPk(req.params.id, 
        { include: [{ model: SuratMakerItem, as: 'items' }] }); 
        if (!data) return res.status(404).json({ message: 'Not found' }); 
        res.json(data); } catch (err) { res.status(500).json({ error: err.message }); 
    } 
};

// CREATE
// exports.create = async (req, res) => {
//   try {
//     const { nomor_surat, kendaraan, style, idp_no, kirim_ke, alamat, tanggal, pack, items } = req.body;
//     const surat = await SuratMaker.create({ nomor_surat, kendaraan, style, idp_no, kirim_ke, alamat, tanggal, pack });

//     if (items && items.length > 0) {
//       const mappedItems = items.map(i => ({ ...i, suratmaker_id: surat.id }));
//       await SuratMakerItem.bulkCreate(mappedItems);
//     }

//     const result = await SuratMaker.findByPk(surat.id, {
//       include: [{ model: SuratMakerItem, as: 'items' }]
//     });

//     // 🔥 kirim ke semua client
//     const io = req.app.get("io");
//     io.emit("suratmaker:new", result);

//     res.status(201).json(result);
//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// };
// exports.create = async (req, res) => {
//   try {
//     const { nomor_surat, kendaraan, style, idp_no, kirim_ke, alamat, tanggal, pack, items } = req.body;
    
//     // Normalisasi data utama
//     const normalizedData = {
//       nomor_surat: nomor_surat ? nomor_surat.toUpperCase() : null,
//       kendaraan: kendaraan ? kendaraan.toUpperCase() : null,
//       style: style ? style.toUpperCase() : null,
//       idp_no: idp_no ? idp_no.toUpperCase() : null,
//       kirim_ke: kirim_ke ? kirim_ke.toUpperCase() : null,
//       alamat: alamat, // Alamat tidak perlu uppercase
//       tanggal: tanggal,
//       pack: pack
//     };

//     const surat = await SuratMaker.create(normalizedData);

//     if (items && items.length > 0) {
//       // Normalisasi data item sebelum disimpan
//       const mappedItems = items.map(i => ({
//         ...i,
//         suratmaker_id: surat.id,
//         nama_barang: i.nama_barang ? i.nama_barang.toUpperCase() : null,
//         warna: i.warna ? i.warna.toUpperCase() : null,
//         size: i.size ? i.size.toUpperCase() : null,
//         qty: i.qty === '' || i.qty == null ? 0 : i.qty,
//       }));
//       await SuratMakerItem.bulkCreate(mappedItems);
//     }

//     const result = await SuratMaker.findByPk(surat.id, {
//       include: [{ model: SuratMakerItem, as: 'items' }]
//     });

//     // Kirim ke semua client
//     const io = req.app.get("io");
//     io.emit("suratmaker:new", result);

//     res.status(201).json(result);
//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// };
exports.create = async (req, res) => {
  try {
    const { nomor_surat, kendaraan, style, idp_no, kirim_ke, alamat, tanggal, pack, items } = req.body;

    // Validasi items wajib ada dan size tidak boleh kosong
    if (!items || items.length === 0) {
      return res.status(400).json({ error: "Minimal harus ada 1 item barang." });
    }
    const adaSizeKosong = items.some(i => !i.size || i.size.trim() === "");
    if (adaSizeKosong) {
      return res.status(400).json({ error: "Kolom SIZE wajib diisi untuk semua barang." });
    }

    // Normalisasi data utama
    const normalizedData = {
      nomor_surat: nomor_surat ? nomor_surat.toUpperCase() : null,
      kendaraan: kendaraan ? kendaraan.toUpperCase() : null,
      style: style ? style.toUpperCase() : null,
      idp_no: idp_no ? idp_no.toUpperCase() : null,
      kirim_ke: kirim_ke ? kirim_ke.toUpperCase() : null,
      alamat: alamat,
      tanggal: tanggal,
      pack: pack,
    };

    const surat = await SuratMaker.create(normalizedData);

    const mappedItems = items.map((i) => ({
      ...i,
      suratmaker_id: surat.id,
      nama_barang: i.nama_barang ? i.nama_barang.toUpperCase() : null,
      warna: i.warna ? i.warna.toUpperCase() : null,
      size: i.size.toUpperCase(), // sudah dijamin tidak kosong
      qty: i.qty === "" || i.qty == null ? 0 : i.qty,
    }));
    await SuratMakerItem.bulkCreate(mappedItems);

    const result = await SuratMaker.findByPk(surat.id, {
      include: [{ model: SuratMakerItem, as: "items" }],
    });

    // Broadcast ke semua client
    const io = req.app.get("io");
    io.emit("suratmaker:new", result);

    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// UPDATE
exports.update = async (req, res) => {
  try {
    const { nomor_surat, kendaraan, style, idp_no, kirim_ke, alamat, tanggal, pack, items } = req.body;
    const surat = await SuratMaker.findByPk(req.params.id);
    if (!surat) return res.status(404).json({ message: 'Not found' });

    await surat.update({ nomor_surat, kendaraan, style, idp_no, kirim_ke, alamat, tanggal, pack });

    if (items) {
      await SuratMakerItem.destroy({ where: { suratmaker_id: surat.id } });
      const mappedItems = items.map(i => ({ ...i, suratmaker_id: surat.id }));
      await SuratMakerItem.bulkCreate(mappedItems);
    }

    const result = await SuratMaker.findByPk(surat.id, {
      include: [{ model: SuratMakerItem, as: 'items' }]
    });

    // 🔥 kirim update
    const io = req.app.get("io");
    io.emit("suratmaker:update", result);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// DELETE
exports.remove = async (req, res) => {
  try {
    const surat = await SuratMaker.findByPk(req.params.id);
    if (!surat) return res.status(404).json({ message: 'Not found' });

    await surat.destroy();

    // 🔥 kirim id yang dihapus
    const io = req.app.get("io");
    io.emit("suratmaker:delete", surat.id);

    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// GET All nomor_surat terakhir (autocomplete all)
exports.allNomor = async (req, res) => {
  try {
    const suratMaker = await SuratMaker.findAll({
      attributes: ['nomor_surat'],
      order: [['created_at', 'DESC']],
      limit: 5000,
    });
    const results = suratMaker.map(sj => ({ id: sj.nomor_surat, label: sj.nomor_surat }));
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Search nomor_surat by query
// exports.searchNomor = async (req, res) => {
//   try {
//     const { q } = req.query;
//     if (!q) return res.json([]);

//     const suratMaker = await SuratMaker.findAll({
//       where: {
//         nomor_surat: {
//           [Op.like]: `%${q}%`
//         }
//       },
//       limit: 10,
//       order: [['created_at', 'DESC']],
//       attributes: ['nomor_surat']
//     });

//     const results = suratMaker.map(sj => ({ id: sj.nomor_surat, label: sj.nomor_surat }));
//     res.json(results);
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };
exports.searchNomor = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);

    const suratMaker = await SuratMaker.findAll({
      where: {
        nomor_surat: {
          [Op.like]: `%${q}%` // Gunakan `Op.like` yang sudah diimpor
        }
      },
      //limit: 10,
      order: [['created_at', 'DESC']],
      attributes: ['nomor_surat']
    });

    const results = suratMaker.map(sj => ({ id: sj.nomor_surat, label: sj.nomor_surat }));
    res.json(results);
  } catch (error) {
    // Tambahkan log untuk melihat pesan error yang sebenarnya di konsol server
    console.error("Kesalahan di searchNomor:", error);
    res.status(500).json({ error: error.message });
  }
}
//   try {
//     const { nomorsurat } = req.query;
//     if (!nomorsurat) {
//       return res.status(400).send("Parameter nomorsurat wajib diisi");
//     }

//     const nomorArray = nomorsurat.split(",").map(n => n.trim()).filter(Boolean);

//     const suratMakerList = await SuratMaker.findAll({
//       where: { nomor_surat: nomorArray },
//       include: { model: SuratMakerItem, as: "items" },
//       order: [["tanggal", "DESC"]],
//     });

//     if (suratMakerList.length === 0) {
//       return res.status(404).send("Data surat jalan tidak ditemukan");
//     }

//     const html = `
//     <html>
//     <head>
//       <style>
//         @page { size: 216mm 140mm; margin: 5mm; }
//         body { font-family: "Courier New", monospace; font-size: 10pt; }

//         .header { width: 100%; margin-bottom: 6px; }
//         .header td { vertical-align: top; font-size: 10pt; }

//         .info { width: 100%; margin-bottom: 8px; }
//         .info td { font-size: 10pt; padding: 2px 4px; }

//         .items { width: 100%; border: 1px solid #000; border-collapse: collapse; margin-top: 4px; }
//         .items th, .items td { border: 1px solid #000; padding: 3px; text-align: center; }
//         .items th { background: #ffffffff; font-weight: bold; font-size: 9pt; }
//         .items td { font-size: 9pt; }

//         .subtotal td { font-weight: bold; }

//         .total-box {
//           border: 1px solid #000;
//           padding: 4px;
//           margin-top: 6px;
//           font-weight: bold;
//           font-size: 10pt;
//         }

//         .signature { margin-top: 20px; width: 100%; font-size: 9pt; text-align: center; }
//         .signature td { padding-top: 25px; }
//       </style>
//     </head>
//     <body>
//       ${suratMakerList.map((sj) => {
//         const d = new Date(sj.tanggal);
//         const tanggalFormatted = `${String(d.getUTCDate()).padStart(2,"0")} ${d.toLocaleString("id-ID",{month:"long"})} ${d.getUTCFullYear()}`;

//         const sizeList = ["XS","S","M","L","XL","2XL"];
//         const warnaList = [...new Set(sj.items.map(it => it.warna))];
//         const slotKosong = 8 - warnaList.length;

//         const totalPerSize = {};
//         sizeList.forEach(s => totalPerSize[s] = 0);
//         sj.items.forEach(it => {
//           if (sizeList.includes(it.size)) {
//             totalPerSize[it.size] += it.qty;
//           }
//         });
//         const totalPcs = Object.values(totalPerSize).reduce((a,b) => a+b,0);

//         return `
//         <table class="header">
//           <tr>
//             <td style="font-size:16pt;"><b><img src="data:image/png;base64,${logoBase64}" style="width: 80px; height: auto;" alt="Logo" />&nbsp;&nbsp;PT TRI LESTARI SANDANG INDUSTRI</b></td>
//             <td align="right"><b>TEGAL</b>, ${tanggalFormatted}</td>
//           </tr>
//         </table>

//         <table class="info">
//           <tr>
//             <td>Surat Jalan : ${sj.nomor_surat}</td>
//             <td>Kirim Ke : ${sj.kirim_ke}</td>
//           </tr>
//           <tr>
//             <td>Dengan Kendaraan : ${sj.kendaraan}</td>
//             <td>Alamat : ${sj.alamat}</td>
//           </tr>
//           <tr>
//             <td>STLE NO : ${sj.style || "-"}</td>
//             <td>IDP NO : ${sj.idp_no || "-"}</td>
//           </tr>
//         </table>

//         <table class="items">
//           <thead>
//             <tr>
//               <th rowspan="2">Nama Barang</th>
//               <th rowspan="2">Warna</th>
//               <th colspan="${sizeList.length}">Qty / Size</th>
//               <th rowspan="2">Keterangan</th>
//             </tr>
//             <tr>
//               ${sizeList.map(s=>`<th>${s}</th>`).join("")}
//             </tr>
//           </thead>
//           <tbody>
//             ${(() => {
//               let rows = "";
//               let firstRow = true;

//               warnaList.forEach(warna => {
//                 rows += "<tr>";

//                 if (firstRow) {
//                   const namaBarangText = [...new Set(sj.items.map(it => it.nama_barang))].join(", ");
//                   rows += `<td rowspan="8">${namaBarangText}</td>`;
//                 }

//                 rows += `<td>${warna}</td>`;

//                 sizeList.forEach(size => {
//                   const qty = sj.items.find(it => it.warna === warna && it.size === size)?.qty || "";
//                   rows += `<td>${qty}</td>`;
//                 });

//                 if (firstRow) {
//                   const ketText = [...new Set(sj.items.map(it => it.keterangan || ""))].join(", ");
//                   rows += `<td rowspan="8">${ketText}</td>`;
//                   firstRow = false;
//                 }

//                 rows += "</tr>";
//               });

//               for (let i=0; i<slotKosong; i++) {
//                 rows += `<tr><td>&nbsp;</td>${sizeList.map(()=>"<td>&nbsp;</td>").join("")}</tr>`;
//               }

//               rows ;

//               return rows;
//             })()}
//           </tbody>
//         </table>

//         <div class="total-box">
//           Total: ${totalPcs} Pcs = ${sj.pack || "-"} Pack
//         </div>

//         <table class="signature">
//           <tr>
//             ${["Tanda Terima","Satpam","Supir","Mengetahui","Hormat Kami"].map(t => 
//               `<td>${t}<br><br><br>(______________)</td>`
//             ).join("")}
//           </tr>
//         </table>
//         <div style="page-break-after: always;"></div>
//         `;
//       }).join("")}
//     </body>
//     </html>
//     `;

//     const browser = await puppeteer.launch({ args: ["--no-sandbox","--disable-setuid-sandbox"] });
//     const page = await browser.newPage();
//     await page.setContent(html, { waitUntil: "networkidle0" });

//     const pdfBuffer = await page.pdf({
//       width: "215.9mm",
//       height: "139.7mm",
//       printBackground: true,
//       margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
//     });

//     await browser.close();

//     res.setHeader("Content-Type", "application/pdf");
//     res.setHeader("Content-Disposition", "attachment; filename=multiple_suratjalan.pdf");
//     res.send(pdfBuffer);

//   } catch (err) {
//     console.error("PDF Generation Error:", err);
//     res.status(500).json({ message: "Terjadi kesalahan saat generate PDF", error: err.message, stack: err.stack });
//   }
// };

// exports.exportMultiplePdf = async (req, res) => {
//   try {
//     const { nomorsurat } = req.query;
//     if (!nomorsurat) {
//       return res.status(400).send("Parameter nomorsurat wajib diisi");
//     }

//     const nomorArray = nomorsurat.split(",").map(n => n.trim()).filter(Boolean);

//     const suratMakerList = await SuratMaker.findAll({
//       where: { nomor_surat: nomorArray },
//       include: { model: SuratMakerItem, as: "items" },
//       order: [["tanggal", "DESC"]],
//     });

//     if (suratMakerList.length === 0) {
//       return res.status(404).send("Data surat jalan tidak ditemukan");
//     }

//     const html = `
//     <html>
//     <head>
//       <style>
//         @page { size: 216mm 140mm; margin: 5mm; }
//         body { font-family: "Courier New", monospace; font-size: 10pt; }

//         .header { width: 100%; margin-bottom: 6px; }
//         .header td { vertical-align: top; font-size: 10pt; }

//         .info { width: 100%; margin-bottom: 8px; }
//         .info td { font-size: 10pt; padding: 2px 4px; }

//         .items { width: 100%; border: 1px solid #000; border-collapse: collapse; margin-top: 4px; }
//         .items th, .items td { border: 1px solid #000; padding: 3px; text-align: center; }
//         .items th { background: #ffffffff; font-weight: bold; font-size: 9pt; }
//         .items td { font-size: 9pt; }

//         .subtotal td { font-weight: bold; }

//         .total-box {
//           border: 1px solid #000;
//           padding: 4px;
//           margin-top: 4px;
//           font-weight: bold;
//           font-size: 10pt;
//         }

//         .signature { margin-top: 5px; width: 100%; font-size: 9pt; text-align: center; }
//         .signature td { padding-top: 25px; }
//       </style>
//     </head>
//     <body>
//       ${suratMakerList.map((sj) => {
//         const d = new Date(sj.tanggal);
//         const tanggalFormatted = `${String(d.getUTCDate()).padStart(2, "0")} ${d.toLocaleString("id-ID", { month: "long" })} ${d.getUTCFullYear()}`;

//         // Mengambil daftar size unik dari data item
//         const uniqueSizes = [...new Set(sj.items.map(it => it.size))].filter(Boolean);
//         const sortedSizes = uniqueSizes.sort((a, b) => {
//           const sizeOrder = { 'XS': 1, 'S': 2, 'M': 3, 'L': 4, 'XL': 5, '2XL': 6 };
//           return (sizeOrder[a] || 99) - (sizeOrder[b] || 99);
//         });

//         const warnaList = [...new Set(sj.items.map(it => it.warna))].filter(Boolean);
//         const slotKosong = 9 - warnaList.length;

//         const totalPerSize = {};
//         sortedSizes.forEach(s => totalPerSize[s] = 0);
//         sj.items.forEach(it => {
//           if (it.size) {
//             totalPerSize[it.size] = (totalPerSize[it.size] || 0) + it.qty;
//           }
//         });

//         const totalPcs = Object.values(totalPerSize).reduce((a, b) => a + b, 0);

//         return `
//         <table class="header">
//           <tr>
//             <td style="font-size:16pt;"><b><img src="data:image/png;base64,${logoBase64}" style="width: 80px; height: auto;" alt="Logo" />&nbsp;&nbsp;PT. TRI LESTARI SANDANG INDUSTRI</b></td>
//             <td align="right"><b>TEGAL</b>, ${tanggalFormatted}</td>
//           </tr>
//         </table>

//         <table class="info">
//           <tr>
//             <td>Surat Jalan : ${sj.nomor_surat}</td>
//             <td>Kirim Ke : ${sj.kirim_ke}</td>
//           </tr>
//           <tr>
//             <td>Dengan Kendaraan : ${sj.kendaraan}</td>
//             <td>Alamat : ${sj.alamat}</td>
//           </tr>
//           <tr>
//             <td>STLE NO : ${sj.style || "-"}</td>
//             <td>IDP NO : ${sj.idp_no || "-"}</td>
//           </tr>
//         </table>

//         <table class="items">
//           <thead>
//             <tr>
//               <th rowspan="2">Nama Barang</th>
//               <th rowspan="2">Warna</th>
//               <th colspan="${sortedSizes.length}">Qty / Size</th>
//               <th rowspan="2">Keterangan</th>
//             </tr>
//             <tr>
//               ${sortedSizes.map(s => `<th>${s}</th>`).join("")}
//             </tr>
//           </thead>
//           <tbody>
//             ${(() => {
//               let rows = "";
//               let firstRow = true;

//               warnaList.forEach(warna => {
//                 const itemsByWarna = sj.items.filter(it => it.warna === warna);
//                 const firstItem = itemsByWarna[0];

//                 rows += "<tr>";

//                 if (firstRow) {
//                   const namaBarangText = [...new Set(sj.items.map(it => it.nama_barang))].filter(Boolean).join(", ");
//                   const rowspanValue = Math.max(9, warnaList.length);
//                   rows += `<td rowspan="${rowspanValue}">${namaBarangText}</td>`;
//                 }

//                 rows += `<td>${warna}</td>`;

//                 sortedSizes.forEach(size => {
//                   const qty = itemsByWarna.find(it => it.size === size)?.qty || "";
//                   rows += `<td>${qty}</td>`;
//                 });

//                 if (firstRow) {
//                   const ketText = [...new Set(sj.items.map(it => it.keterangan || ""))].filter(Boolean).join(", ");
//                   const rowspanValue = Math.max(9, warnaList.length);
//                   rows += `<td rowspan="${rowspanValue}">${ketText}</td>`;
//                   firstRow = false;
//                 }

//                 rows += "</tr>";
//               });

//               for (let i = 0; i < slotKosong; i++) {
//                 rows += `<tr><td>&nbsp;</td>${sortedSizes.map(() => "<td>&nbsp;</td>").join("")}</tr>`;
//               }

//               return rows;
//             })()}
//           </tbody>
//         </table>

//         <div class="total-box">
//           Total: ${totalPcs} Pcs = ${sj.pack || "-"} Pack
//         </div>

//         <table class="signature">
//           <tr>
//             ${["Tanda Terima", "Satpam", "Supir", "Mengetahui", "Hormat Kami"].map(t =>
//               `<td>${t}<br><br><br>(______________)</td>`
//             ).join("")}
//           </tr>
//         </table>
//         <div style="page-break-after: always;"></div>
//         `;
//       }).join("")}
//     </body>
//     </html>
//     `;

//     const browser = await puppeteer.launch({ args: ["--no-sandbox", "--disable-setuid-sandbox"] });
//     const page = await browser.newPage();
//     await page.setContent(html, { waitUntil: "networkidle0" });

//     const pdfBuffer = await page.pdf({
//       width: "215.9mm",
//       height: "139.7mm",
//       printBackground: true,
//       margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
//     });

//     await browser.close();

//     res.setHeader("Content-Type", "application/pdf");
//     res.setHeader("Content-Disposition", "attachment; filename=multiple_suratmaker.pdf");
//     res.send(pdfBuffer);

//   } catch (err) {
//     console.error("PDF Generation Error:", err);
//     res.status(500).json({ message: "Terjadi kesalahan saat generate PDF", error: err.message, stack: err.stack });
//   }
// };


exports.exportMultiplePdf = async (req, res) => {
  try {
    const { nomorsurat } = req.query;
    if (!nomorsurat) {
      return res.status(400).send("Parameter nomorsurat wajib diisi");
    }

    const nomorArray = nomorsurat.split(",").map(n => n.trim()).filter(Boolean);

    const suratMakerList = await SuratMaker.findAll({
      where: { nomor_surat: nomorArray },
      include: { model: SuratMakerItem, as: "items" },
      order: [["tanggal", "DESC"]],
    });

    if (suratMakerList.length === 0) {
      return res.status(404).send("Data surat jalan tidak ditemukan");
    }

    const html = `
    <html>
    <head>
      <style>
        @page { size: 216mm 140mm; margin: 5mm; }
        body {
          margin: 0;
          padding: 0;
          font-family: Arial, sans-serif;
          font-size: 12pt;
          position: relative;
        }

        /* === HEADER === */
        .header {
          width: 100%;
          padding-bottom: 4px;
          margin-bottom: 6px;
        }
        .header-left {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .header-left img {
          width: 90px;
          height: auto;
        }
        .header-left .company-name {
          font-size: 14pt;
          font-weight: bold;
          text-transform: uppercase;
        }
        .header-right {
          text-align: right;
          font-size: 10pt;
        }

        /* === INFO SECTION (tanpa border tebal) === */
        .info {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 8px;
          font-size: 10pt;
        }
        .info td {
          padding: 2px 6px;
          vertical-align: top;
        }
        .info td.label {
          width: 15%;
          font-weight: bold;
          white-space: nowrap;
        }
        .info td.colon {
          width: 1%;
          text-align: center;
        }

        /* === ITEMS TABLE === */
        .items {
          width: 100%;
          border: 1px solid #000;
          border-collapse: collapse;
          margin-top: 6px;
        }
        .items th, .items td {
          border: 1px solid #000;
          padding: 3px;
          text-align: center;
        }
        .items th {
          background: #f7f7f7;
          font-weight: bold;
          font-size: 9pt;
        }
        .items td {
          font-size: 9pt;
        }

        .total-box {
          border: 1px solid #000;
          padding: 4px 6px;
          margin-top: 8px;
          font-weight: bold;
          font-size: 10pt;
          text-align: right;
        }

        /* === SIGNATURE === */
        .signature {
          margin-top: 12px;
          width: 100%;
          font-size: 9pt;
          text-align: center;
        }
        .signature td {
          padding-top: 25px;
        }
      </style>
    </head>
    <body>
      ${suratMakerList.map((sj) => {
        const d = new Date(sj.tanggal);
        const tanggalFormatted = `${String(d.getUTCDate()).padStart(2, "0")} ${d.toLocaleString("id-ID", { month: "long" })} ${d.getUTCFullYear()}`;

        const sizeOrder = {
  // --- XXS Series ---
  '17XXS': 1, '2XXS': 2, '3XXS': 3, '4XXS': 4, '5XXS': 5, '6XXS': 6, '7XXS': 7,
  '8XXS': 8, '9XXS': 9, '10XXS': 10, '11XXS': 11, '12XXS': 12, '13XXS': 13,
  '14XXS': 14, '15XXS': 15, '16XXS': 16, 'XXS': 17,

  // --- XS Series ---
  '17XS': 18, '2XS': 19, '3XS': 20, '4XS': 21, '5XS': 22, '6XS': 23, '7XS': 24,
  '8XS': 25, '9XS': 26, '10XS': 27, '11XS': 28, '12XS': 29, '13XS': 30, '14XS': 31,
  '15XS': 32, '16XS': 33, 'XS': 34,

  // --- S Series ---
  'S': 35, '2S': 36, '3S': 37, '4S': 38, '5S': 39, '6S': 40, '7S': 41, '8S': 42, '9S': 43,
  '10S': 44, '11S': 45, '12S': 46, '13S': 47, '14S': 48, '15S': 49, '16S': 50, '17S': 51,

  // --- M Series ---
  'M': 52, '2M': 53, '3M': 54, '4M': 55, '5M': 56, '6M': 57, '7M': 58, '8M': 59, '9M': 60,
  '10M': 61, '11M': 62, '12M': 63, '13M': 64, '14M': 65, '15M': 66, '16M': 67, '17M': 68,

  // --- L Series ---
  'L': 69, '2L': 70, '3L': 71, '4L': 72, '5L': 73, '6L': 74, '7L': 75, '8L': 76, '9L': 77,
  '10L': 78, '11L': 79, '12L': 80, '13L': 81, '14L': 82, '15L': 83, '16L': 84, '17L': 85,

  // --- XL Series ---
  'XL': 86, '2XL': 87, '3XL': 88, '4XL': 89, '5XL': 90, '6XL': 91, '7XL': 92, '8XL': 93, '9XL': 94,
  '10XL': 95, '11XL': 96, '12XL': 97, '13XL': 98, '14XL': 99, '15XL': 100, '16XL': 101, '17XL': 102,

  // --- XXL Series ---
  'XXL': 103, '2XXL': 104, '3XXL': 105, '4XXL': 106, '5XXL': 107, '6XXL': 108, '7XXL': 109, '8XXL': 110, '9XXL': 111,
  '10XXL': 112, '11XXL': 113, '12XXL': 114, '13XXL': 115, '14XXL': 116, '15XXL': 117, '16XXL': 118, '17XXL': 119,

  // --- XXXL Series ---
  'XXXL': 120, '2XXXL': 121, '3XXXL': 122, '4XXXL': 123, '5XXXL': 124, '6XXXL': 125, '7XXXL': 126, '8XXXL': 127, '9XXXL': 128,
  '10XXXL': 129, '11XXXL': 130, '12XXXL': 131, '13XXXL': 132, '14XXXL': 133, '15XXXL': 134, '16XXXL': 135, '17XXXL': 136
};
        // --- PRE-PROCESSING DATA ---
        const aggregatedItems = {};
        const allSizes = new Set();

        sj.items.forEach(it => {
          const normalizedSize = it.size ? String(it.size).trim().toUpperCase() : 'NOSIZE';
          const key = `${it.nama_barang || ''}_${it.warna || ''}`;

          if (!aggregatedItems[key]) {
            aggregatedItems[key] = {
              nama_barang: it.nama_barang || '',
              warna: it.warna || '',
              keterangan: it.keterangan || '',
              qtys: {},
            };
          }

          aggregatedItems[key].qtys[normalizedSize] =
            (aggregatedItems[key].qtys[normalizedSize] || 0) + it.qty;

          if (normalizedSize !== 'NOSIZE') allSizes.add(normalizedSize);
        });

        const groupedItems = Object.values(aggregatedItems);

        const uniqueSizes = [...allSizes].filter(Boolean);
        const sortedSizes = uniqueSizes.sort((a, b) => {
          const orderA = sizeOrder[a.toUpperCase()] || 999;
          const orderB = sizeOrder[b.toUpperCase()] || 999;
          return orderA - orderB;
        }).map(s => s.toUpperCase());

        const warnaList = [...new Set(groupedItems.map(it => it.warna))].filter(Boolean);
        const slotKosong = Math.max(0, 9 - warnaList.length);

        const totalPerSize = {};
        sortedSizes.forEach(s => totalPerSize[s] = 0);
        groupedItems.forEach(group => {
          Object.entries(group.qtys).forEach(([size, qty]) => {
            const upperSize = size.toUpperCase();
            if (sortedSizes.includes(upperSize)) totalPerSize[upperSize] += qty;
          });
        });
        const totalPcs = Object.values(totalPerSize).reduce((a, b) => a + b, 0);

        // --- HEADER ---
        const headerHTML = `
          <table class="header">
            <tr>
              <td style="width: 70%;">
                <div class="header-left">
                  <img src="data:image/png;base64,${logoBase64}" alt="Logo" />
                  <div class="company-name">PT. TRI LESTARI SANDANG INDUSTRI</div>
                </div>
              </td>
              <td class="header-right">
                <div><b>Tegal</b>, ${tanggalFormatted}</div>
              </td>
            </tr>
          </table>
        `;

        // --- INFO (tanpa border hitam) ---
        const infoHTML = `
          <table class="info">
            <tr>
              <td class="label">Surat Jalan</td><td class="colon">:</td><td>${sj.nomor_surat}</td>
              <td class="label">Kirim Ke</td><td class="colon">:</td><td>${sj.kirim_ke}</td>
            </tr>
            <tr>
              <td class="label">Kendaraan</td><td class="colon">:</td><td>${sj.kendaraan}</td>
              <td class="label">Alamat</td><td class="colon">:</td><td>${sj.alamat}</td>
            </tr>
            <tr>
              <td class="label">Style No</td><td class="colon">:</td><td>${sj.style || "-"}</td>
            </tr>
          </table>
        `;

        // --- ITEMS TABLE ---
        const itemsHTML = `
          <table class="items">
            <thead>
              <tr>
                <th rowspan="2">Nama Barang</th>
                <th rowspan="2">Warna</th>
                <th colspan="${sortedSizes.length}">Qty / Size</th>
                <th rowspan="2">Keterangan</th>
              </tr>
              <tr>${sortedSizes.map(s => `<th>${s}</th>`).join("")}</tr>
            </thead>
            <tbody>
              ${(() => {
                let rows = "";
                let firstRow = true;
                const rowspanValue = Math.max(9, warnaList.length);

                groupedItems.forEach(group => {
                  rows += "<tr>";
                  if (firstRow) {
                    const namaBarangText = [...new Set(groupedItems.map(it => it.nama_barang))].filter(Boolean).join(", ");
                    rows += `<td rowspan="${rowspanValue}">${namaBarangText}</td>`;
                  }

                  rows += `<td>${group.warna}</td>`;
                  sortedSizes.forEach(size => {
                    const qty = group.qtys[size] || "";
                    rows += `<td>${qty}</td>`;
                  });

                  if (firstRow) {
                    const ketText = [...new Set(groupedItems.map(it => it.keterangan || ""))].filter(Boolean).join(", ");
                    rows += `<td rowspan="${rowspanValue}">${ketText}</td>`;
                    firstRow = false;
                  }

                  rows += "</tr>";
                });

                for (let i = 0; i < slotKosong; i++) {
                  rows += `<tr><td>&nbsp;</td>${sortedSizes.map(() => "<td>&nbsp;</td>").join("")}</tr>`;
                }

                return rows;
              })()}
            </tbody>
          </table>
        `;

        const footerHTML = `
          <div class="total-box">Total: ${totalPcs} , Pcs = ${sj.pack || "-"} </div>
          <table class="signature">
            <tr>
              ${["Tanda Terima", "Satpam", "Supir", "Mengetahui", "Hormat Kami"].map(t =>
                `<td>${t}<br><br><br>(<span style="color: transparent;">_____________</span>)</td>`
              ).join("")}
            </tr>
          </table>
          <div style="page-break-after: always;"></div>
        `;

        return headerHTML + infoHTML + itemsHTML + footerHTML;
      }).join("")}
    </body>
    </html>
    `;

    // === GENERATE PDF ===
    const browser = await puppeteer.launch({ args: ["--no-sandbox", "--disable-setuid-sandbox"] });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdfBuffer = await page.pdf({
      width: "215.9mm",
      height: "139.7mm",
      printBackground: true,
      margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
    });

    await browser.close();

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=multiple_suratmaker.pdf");
    res.send(pdfBuffer);

  } catch (err) {
    console.error("PDF Generation Error:", err);
    res.status(500).json({
      message: "Terjadi kesalahan saat generate PDF",
      error: err.message,
      stack: err.stack
    });
  }
};



// Riwayat Get ///
exports.getStyleSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakers = await SuratMaker.findAll({
        attributes: ['style'],
        where: {
          style: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['style'],
        order: [['style', 'DESC']],
        limit: 10,
      });
      res.json(suratmakers.map(s => s.style));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};


exports.getNomorSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakers = await SuratMaker.findAll({
        attributes: ['nomor_surat'],
        where: {
          nomor_surat: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['nomor_surat'],
        order: [['nomor_surat', 'DESC']],
        limit: 10,
      });
      res.json(suratmakers.map(s => s.nomor_surat));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};

exports.getKirimkeSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakers = await SuratMaker.findAll({
        attributes: ['kirim_ke'],
        where: {
          kirim_ke: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['kirim_ke'],
        order: [['kirim_ke', 'DESC']],
        limit: 10,
      });
      res.json(suratmakers.map(s => s.kirim_ke));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};

exports.getAlamatSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakers = await SuratMaker.findAll({
        attributes: ['alamat'],
        where: {
          alamat: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['alamat'],
        order: [['alamat', 'DESC']],
        limit: 10,
      });
      res.json(suratmakers.map(s => s.alamat));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};

exports.getPackSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakers = await SuratMaker.findAll({
        attributes: ['pack'],
        where: {
          pack: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['pack'],
        order: [['pack', 'DESC']],
        limit: 10,
      });
      res.json(suratmakers.map(s => s.pack));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};

exports.getNamaBarangSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakeritems = await SuratMakerItem.findAll({
        attributes: ['nama_barang'],
        where: {
          nama_barang: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['nama_barang'],
        order: [['nama_barang', 'DESC']],
        limit: 10,
      });
      res.json(suratmakeritems.map(s => s.nama_barang));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};

exports.getWarnaSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakeritems = await SuratMakerItem.findAll({
        attributes: ['warna'],
        where: {
          warna: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['warna'],
        order: [['warna', 'DESC']],
        limit: 10,
      });
      res.json(suratmakeritems.map(s => s.warna));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};
exports.getSizeSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakeritems = await SuratMakerItem.findAll({
        attributes: ['size'],
        where: {
          size: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['size'],
        order: [['size', 'DESC']],
        limit: 10,
      });
      res.json(suratmakeritems.map(s => s.size));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};
exports.getQtySuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakeritems = await SuratMakerItem.findAll({
        attributes: ['qty'],
        where: {
          qty: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['qty'],
        order: [['qty', 'DESC']],
        limit: 10,
      });
      res.json(suratmakeritems.map(s => s.qty));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};
exports.getKeteranganSuratRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const suratmakeritems = await SuratMakerItem.findAll({
        attributes: ['keterangan'],
        where: {
          keterangan: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['keterangan'],
        order: [['keterangan', 'DESC']],
        limit: 10,
      });
      res.json(suratmakeritems.map(s => s.keterangan));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
};