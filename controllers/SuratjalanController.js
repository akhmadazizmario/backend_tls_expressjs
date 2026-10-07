const { Suratjalan, SuratjalanItem, sequelize } = require('../models');
const puppeteer = require('puppeteer');
const { Op } = require('sequelize');

const fs = require('fs');
const path = require('path');

const logoPath = path.resolve(__dirname, '../public/images/logo.jpg');
const logoBase64 = fs.readFileSync(logoPath, { encoding: 'base64' });


module.exports = {
  // List semua suratjalan beserta items
  // async index(req, res) {
  //   try {
  //     const suratjalans = await Suratjalan.findAll({
  //       include: { model: SuratjalanItem, as: 'items' },
  //       order: [['created_at', 'DESC']],
  //     });
  //     res.json(suratjalans);
  //   } catch (error) {
  //     res.status(500).json({ error: error.message });
  //   }
  // },
  async index(req, res) {
    try {
      const suratjalans = await Suratjalan.findAll({
        include: { model: SuratjalanItem, as: 'items' },
        order: [['created_at', 'DESC']],
        limit: 5000, // Menambahkan limit 10.000 data
      });
      res.json(suratjalans);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // Detail suratjalan by id
  async show(req, res) {
    try {
      const suratjalan = await Suratjalan.findByPk(req.params.id, {
        include: { model: SuratjalanItem, as: 'items' },
      });
      if (!suratjalan) {
        return res.status(404).json({ error: 'Suratjalan not found' });
      }
      res.json(suratjalan);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // Create suratjalan + items (transaction)
  async create(req, res) {
    const t = await sequelize.transaction();
    try {
      const { nomor_surat, tanggal, kirim_ke, bc_no, keterangan, cust_bond_nomor, kendaraan, nopol, items } = req.body;

      const newSuratjalan = await Suratjalan.create({
        nomor_surat,
        tanggal,
        kirim_ke,
        bc_no,
        keterangan,
        cust_bond_nomor,
        kendaraan,
        nopol,
      }, { transaction: t });

      if (items && items.length) {
        for (const item of items) {
          await SuratjalanItem.create({
            suratjalan_id: newSuratjalan.id,
            nama_barang: item.nama_barang,
            idp: item.idp,
            color: item.color,
            size: item.size,
            qty: item.qty,
            pack: item.pack,
          }, { transaction: t });
        }
      }

      await t.commit();
      res.status(201).json(newSuratjalan);
    } catch (error) {
      await t.rollback();
      res.status(500).json({ error: error.message });
    }
  },

  // Update suratjalan + items (replace all items)
  async update(req, res) {
    const t = await sequelize.transaction();
    try {
      const { nomor_surat, tanggal, kirim_ke, bc_no, keterangan, cust_bond_nomor, kendaraan, nopol, items } = req.body;
      const suratjalan = await Suratjalan.findByPk(req.params.id, { transaction: t });
      if (!suratjalan) return res.status(404).json({ error: 'Suratjalan not found' });

      await suratjalan.update({
        nomor_surat,
        tanggal,
        kirim_ke,
        bc_no,
        keterangan,
        cust_bond_nomor,
        kendaraan,
        nopol,
      }, { transaction: t });

      // Hapus semua items lama
      await SuratjalanItem.destroy({ where: { suratjalan_id: suratjalan.id }, transaction: t });

      // Tambah items baru
      if (items && items.length) {
        for (const item of items) {
          await SuratjalanItem.create({
            suratjalan_id: suratjalan.id,
            nama_barang: item.nama_barang,
            idp: item.idp,
            color: item.color,
            size: item.size,
            qty: item.qty,
            pack: item.pack,
          }, { transaction: t });
        }
      }

      await t.commit();
      res.json(await Suratjalan.findByPk(suratjalan.id, { include: { model: SuratjalanItem, as: 'items' } }));
    } catch (error) {
      await t.rollback();
      res.status(500).json({ error: error.message });
    }
  },

  // Delete suratjalan + items (cascade)
  async destroy(req, res) {
    try {
      const suratjalan = await Suratjalan.findByPk(req.params.id);
      if (!suratjalan) return res.status(404).json({ error: 'Suratjalan not found' });

      await suratjalan.destroy(); // otomatis cascade ke items jika onDelete cascade di relasi
      res.json({ message: 'Suratjalan deleted' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },


// Fungsi ambil data surat jalan beserta items berdasarkan nomor surat
// async exportMultiplePdf(req, res) {
//   try {
//     const { nomorsurat } = req.query;
//     if (!nomorsurat) {
//       return res.status(400).send('Parameter nomorsurat wajib diisi');
//     }
//     const nomorArray = nomorsurat.split(',').map(n => n.trim()).filter(Boolean);
//     // Query pakai Sequelize, findAll dengan include items
//     const suratJalanList = await Suratjalan.findAll({
//       where: {
//         nomor_surat: nomorArray,  // Sequelize otomatis bisa array di kondisi IN
//       },
//       include: {
//         model: SuratjalanItem,
//         as: 'items',
//       },
//       order: [['tanggal', 'DESC']],
//     });
//     if (suratJalanList.length === 0) {
//       return res.status(404).send('Data surat jalan tidak ditemukan');
//     }
//     // Render HTML seperti sebelumnya
//     const html = `
//     <html>
//     <head>
//       <style>
//         @page { size: 215.9mm 139.7mm; margin: 5mm; }
//         body { margin: 0; padding: 0; font-family: Arial, sans-serif; font-size: 13pt; position: relative; }
//         .page { page-break-after: always; padding: 10px; position: relative;  padding-bottom: 50mm; }
//         .header-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
//         .header-table td { vertical-align: top; }
//         .company-details { padding-left: 10px; }
//         .company-details h2 { margin: 0; font-size: 18pt; }
//         .company-details h4 { margin: 30px 0 0; font-size: 14pt; }
//         .right-info { font-size: 11pt; }
//         .right-info td { padding: 2px 4px; }
//         .vehicle-info { font-size: 11pt; font-weight: bold; margin: 5px 0; }
//         table.items { width: 100%; border-collapse: collapse; margin-top: 5px; }
//         table.items th, table.items td { border: 1px solid #000; padding: 3px; text-align: center; }
//         .notes { margin-top: 5px; font-size: 11pt; }
//         .signature { position: absolute; bottom: 5mm; left: 5mm; right: 5mm; width: calc(100% - 10mm); padding-top: 5px; font-size: 11pt; }
//         .signature-table { width: 100%; text-align: center; border-collapse: collapse; margin-top: 5px; }
//         .signature-table td { padding-top: 25px; }
//       </style>
//     </head>
//     <body>
//       ${suratJalanList.map(sj =>  `
//       <div class="page">
//         <table class="header-table">
//           <tr>
//             <td width="80px">
//               <!-- Logo bisa dimasukkan di sini -->
//               <img src="data:image/png;base64,${logoBase64}" style="width: 80px; height: auto;" alt="Logo" />
//             </td>
//             <td class="company-details">
//               <h2>PT. TRI LESTARI SANDANG INDUSTRI</h2>
//               <h4>NO SJ: ${sj.nomor_surat}</h4>
//             </td>
//             <td width="220px">
//               <table class="right-info" style="margin-top: 40px;">
//                 <tr><td>Tanggal</td><td>: ${new Date(sj.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</td></tr>
//                 <tr><td>Kirim ke</td><td>: ${sj.kirim_ke}</td></tr>
//                 <tr><td>BC No.</td><td>: ${sj.bc_no || '-'}</td></tr>
//                 <tr><td>Style</td><td>: ${sj.items[0]?.idp || '-'}</td></tr>
//               </table>
//             </td>
//           </tr>
//         </table>
//         <div class="vehicle-info">
//           No. Segel: ${sj.kendaraan} | Plat Nomor: ${sj.nopol}
//         </div>
//         <table class="items">
//           <thead>
//             <tr>
//               <th>Style</th>
//               <th>Item</th>
//               <th>Qty</th>
//               <th>Pack</th>
//             </tr>
//           </thead>
//           <tbody>
//             ${sj.items.map(item => `
//               <tr>
//                 <td>${item.idp}</td>
//                 <td>${item.nama_barang}</td>
//                 <td>${item.qty}</td>
//                 <td>${item.pack}</td>
//               </tr>
//             `).join('')}
//           </tbody>
//         </table>
//         <div class="notes">
//           <p>Ket : ${sj.keterangan || '-'}</p>
//           <p>Cust Bond Nomor: ${sj.cust_bond_nomor || '-'}</p>
//         </div>
//         <div class="signature">
//           <table class="signature-table">
//             <tr>
//               ${['Tanda Terima', 'Satpam', 'Supir', 'Mengetahui', 'Hormat Kami'].map(col => `<td>${col}<br><br>(<span style="color: transparent;">_____________</span>)</td>`).join('')}
//             </tr>
//           </table>
//         </div>
//       </div>
//       `).join('')}
//     </body>
//     </html>
//     `;
//     // Generate PDF dengan Puppeteer
//     const browser = await puppeteer.launch({
//       args: ['--no-sandbox', '--disable-setuid-sandbox'],
//     });
//     const page = await browser.newPage();
//     await page.setContent(html, { waitUntil: 'networkidle0' });
//     const pdfBuffer = await page.pdf({
//       width: '215.9mm',
//       height: '139.7mm',
//       landscape: true,
//       printBackground: true,
//       margin: { top: '5mm', right: '5mm', bottom: '5mm', left: '5mm' },
//     });
//     await browser.close();
//     res.setHeader('Content-Type', 'application/pdf');
//     res.setHeader('Content-Disposition', 'attachment; filename=multiple_suratjalan.pdf');
//     res.send(pdfBuffer);
//   } catch (err) {
//   console.error('PDF Generation Error:', err);
//   res.status(500).json({
//     message: 'Terjadi kesalahan saat generate PDF',
//     error: err.message,
//     stack: err.stack,
//   });
// }

// },
async exportMultiplePdf(req, res) {
  try {
    const { nomorsurat } = req.query;
    if (!nomorsurat) {
      return res.status(400).send('Parameter nomorsurat wajib diisi');
    }

    const nomorArray = nomorsurat.split(',').map(n => n.trim()).filter(Boolean);

    // Query pakai Sequelize, findAll dengan include items
    const suratJalanList = await Suratjalan.findAll({
      where: {
        nomor_surat: nomorArray,  // Sequelize otomatis bisa array di kondisi IN
      },
      include: {
        model: SuratjalanItem,
        as: 'items',
      },
      order: [['tanggal', 'DESC']],
    });

    if (suratJalanList.length === 0) {
      return res.status(404).send('Data surat jalan tidak ditemukan');
    }

    // Render HTML
    const html = `
    <html>
    <head>
      <style>
        @page { size: 215.9mm 139.7mm; margin: 5mm; }
        body { margin: 0; padding: 0; font-family: Arial, sans-serif; font-size: 13pt; position: relative; }
        .page { page-break-after: always; padding: 10px; position: relative;  padding-bottom: 50mm; }
        .header-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        .header-table td { vertical-align: top; }
        .company-details { padding-left: 10px; }
        .company-details h2 { margin: 0; font-size: 18pt; }
        .company-details h4 { margin: 30px 0 0; font-size: 14pt; }
        .right-info { font-size: 11pt; }
        .right-info td { padding: 2px 4px; }
        .vehicle-info { font-size: 11pt; font-weight: bold; margin: 5px 0; }
        table.items { width: 100%; border-collapse: collapse; margin-top: 5px; }
        table.items th, table.items td { border: 1px solid #000; padding: 3px; text-align: center; }
        .notes { margin-top: 5px; font-size: 11pt; }
        .signature { position: absolute; bottom: 5mm; left: 5mm; right: 5mm; width: calc(100% - 10mm); padding-top: 5px; font-size: 11pt; }
        .signature-table { width: 100%; text-align: center; border-collapse: collapse; margin-top: 5px; }
        .signature-table td { padding-top: 25px; }
      </style>
    </head>
    <body>
      ${suratJalanList.map(sj => {
        const d = new Date(sj.tanggal);
        const tanggalFormatted = `${String(d.getUTCDate()).padStart(2, '0')} ${d.toLocaleString('id-ID', { month: 'short' })} ${d.getUTCFullYear()}`;

        return `
          <div class="page">
            <table class="header-table">
              <tr>
                <td width="80px">
                  <!-- Logo bisa dimasukkan di sini -->
                  <img src="data:image/png;base64,${logoBase64}" style="width: 80px; height: auto;" alt="Logo" />
                </td>
                <td class="company-details">
                  <h2>PT. TRI LESTARI SANDANG INDUSTRI</h2>
                  <h4>NO SJ: ${sj.nomor_surat}</h4>
                </td>
                <td width="220px">
                  <table class="right-info" style="margin-top: 40px;">
                    <tr><td>Tanggal</td><td>: ${tanggalFormatted}</td></tr>
                    <tr><td>Kirim ke</td><td>: ${sj.kirim_ke}</td></tr>
                    <tr><td>BC No.</td><td>: ${sj.bc_no || '-'}</td></tr>
                    <tr><td>Style</td><td>: ${sj.items[0]?.idp || '-'}</td></tr>
                  </table>
                </td>
              </tr>
            </table>

            <div class="vehicle-info">
              No. Segel: ${sj.kendaraan} | Plat Nomor: ${sj.nopol}
            </div>

            <table class="items">
              <thead>
                <tr>
                  <th>Style</th>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Pack</th>
                </tr>
              </thead>
              <tbody>
                ${sj.items.map(item => `
                  <tr>
                    <td>${item.idp}</td>
                    <td>${item.nama_barang}</td>
                    <td>${item.qty}</td>
                    <td>${item.pack}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="notes">
              <p>Ket : ${sj.keterangan || '-'}</p>
              <p>Cust Bond Nomor: ${sj.cust_bond_nomor || '-'}</p>
            </div>

            <div class="signature">
              <table class="signature-table">
                <tr>
                  ${['Tanda Terima', 'Satpam', 'Supir', 'Mengetahui', 'Hormat Kami']
                    .map(col => `<td>${col}<br><br>(<span style="color: transparent;">_____________</span>)</td>`)
                    .join('')}
                </tr>
              </table>
            </div>
          </div>
        `
      }).join('')}
    </body>
    </html>
    `;

    // Generate PDF dengan Puppeteer
    const browser = await puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      width: '215.9mm',
      height: '139.7mm',
      landscape: true,
      printBackground: true,
      margin: { top: '5mm', right: '5mm', bottom: '5mm', left: '5mm' },
    });

    await browser.close();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=multiple_suratjalan.pdf');
    res.send(pdfBuffer);

  } catch (err) {
    console.error('PDF Generation Error:', err);
    res.status(500).json({
      message: 'Terjadi kesalahan saat generate PDF',
      error: err.message,
      stack: err.stack,
    });
  }
},


async allNomor(req, res) {
  try {
    const suratjalans = await Suratjalan.findAll({
      attributes: ['nomor_surat'],
      order: [['created_at', 'DESC']],
      limit: 1000,
    });
    const results = suratjalans.map(sj => ({ id: sj.nomor_surat, label: sj.nomor_surat }));
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
},

async searchNomor(req, res) {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);

    const suratjalans = await Suratjalan.findAll({
      where: {
        nomor_surat: {
          [Op.like]: `%${q}%` // Gunakan `Op.like` yang sudah diimpor
        }
      },
      //limit: 10,
      order: [['created_at', 'DESC']],
      attributes: ['nomor_surat']
    });

    const results = suratjalans.map(sj => ({ id: sj.nomor_surat, label: sj.nomor_surat }));
    res.json(results);
  } catch (error) {
    // Tambahkan log untuk melihat pesan error yang sebenarnya di konsol server
    console.error("Kesalahan di searchNomor:", error);
    res.status(500).json({ error: error.message });
  }
},

async getNomorSuratRiwayat(req, res) {
    try {
      const { query } = req.query;
      const suratjalans = await Suratjalan.findAll({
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
      res.json(suratjalans.map(s => s.nomor_surat));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getKeteranganRiwayat(req, res) {
    try {
      const { query } = req.query;
      const suratjalans = await Suratjalan.findAll({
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
      res.json(suratjalans.map(s => s.keterangan));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getCustBondNomorRiwayat(req, res) {
    try {
      const { query } = req.query;
      const suratjalans = await Suratjalan.findAll({
        attributes: ['cust_bond_nomor'],
        where: {
          cust_bond_nomor: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['cust_bond_nomor'],
        order: [['cust_bond_nomor', 'DESC']],
        limit: 10,
      });
      res.json(suratjalans.map(s => s.cust_bond_nomor));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getKendaraanRiwayat(req, res) {
    try {
      const { query } = req.query;
      const suratjalans = await Suratjalan.findAll({
        attributes: ['kendaraan'],
        where: {
          kendaraan: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['kendaraan'],
        order: [['kendaraan', 'DESC']],
        limit: 10,
      });
      res.json(suratjalans.map(s => s.kendaraan));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getNopolRiwayat(req, res) {
    try {
      const { query } = req.query;
      const suratjalans = await Suratjalan.findAll({
        attributes: ['nopol'],
        where: {
          nopol: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['nopol'],
        order: [['nopol', 'DESC']],
        limit: 10,
      });
      res.json(suratjalans.map(s => s.nopol));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getNamaBarangRiwayat(req, res) {
    try {
      const { query } = req.query;
      const suratjalanItems = await SuratjalanItem.findAll({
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
      res.json(suratjalanItems.map(item => item.nama_barang));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
};
