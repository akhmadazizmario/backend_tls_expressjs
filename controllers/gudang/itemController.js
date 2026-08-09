'use strict';

const { Item, Request, sequelize } = require('../../models');
const { Op, fn, col } = require('sequelize');
const ExcelJS = require('exceljs');
const puppeteer = require('puppeteer');

// =======================
// 🔧 HELPER
// =======================
function startDateSafe(date) {
  return date ? new Date(date).toISOString().slice(0, 10) : 'unknown';
}

module.exports = {

  // Tambahkan di dalam module.exports
  getHistory: async (req, res) => {
    try {
      const { name } = req.query;
      const items = await Item.findAll({
        where: {
          item_name: { [Op.like]: `%${name}%` }
        },
        attributes: [
          'item_name', 'spesifikasi', 'akses_code', 'kategori',
          'brand', 'color', 'size', 'unit', 'rak', 'rak_no', 'po_number', 'npb'
        ],
        // Grouping agar tidak duplikat di pilihan history
        group: ['item_name', 'spesifikasi', 'akses_code', 'unit', 'kategori', 'brand', 'color', 'size', 'rak', 'rak_no', 'po_number', 'npb'],
        limit: 10
      });
      return res.json(items);
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

  getUniqueCategories: async (req, res) => {
    try {
      const categories = await Item.findAll({
        attributes: [
          [fn('DISTINCT', col('kategori')), 'kategori']
        ],
        raw: true
      });

      const result = categories
        .map(c => c.kategori)
        .filter(c => c !== null && c !== '');

      return res.json(result);
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

  create: async (req, res) => {
    const t = await sequelize.transaction();

    try {
      const { items, ...header } = req.body;

      // =======================
      // VALIDASI
      // =======================
      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: 'Items tidak boleh kosong' });
      }

      // =======================
      // 🔥 GENERATE PO & NPB (1X)
      // =======================
      const kategori = items[0].kategori;

      const prefixMap = {
        mekanik: 'ME',
        umum: 'UM',
        office: 'OF',
        produksi: 'PR'
      };

      const prefix = prefixMap[kategori] || 'XX';

      const unique = (
        Date.now().toString().slice(-5) +
        Math.floor(Math.random() * 1000)
      )
        .padEnd(8, '0')
        .slice(0, 8);

      const po_number = `${prefix}-${unique}`;
      const npb = null;

      // =======================
      // 🔥 LOOP ITEMS
      // =======================
      const createdItems = [];

      for (const item of items) {

        const qty = parseFloat(item.qty_awal) || 0;

        const currentMinQty = item.min_qty !== undefined ? parseFloat(item.min_qty) : null;
        const currentMaxQty = item.max_qty !== undefined ? parseFloat(item.max_qty) : null;

        const itemNameNorm = (item.item_name || '').trim().toLowerCase();
        const spesifikasiNorm = (item.spesifikasi || '').trim().toLowerCase();

        if (!itemNameNorm) {
          throw new Error('Nama item wajib diisi');
        }

        // =======================
        // 🔍 CEK ITEM LAMA (GLOBAL)
        // =======================
        const existingItem = await Item.findOne({
          where: {
            [Op.and]: [
              sequelize.where(fn('LOWER', col('item_name')), itemNameNorm),
              sequelize.where(fn('LOWER', col('spesifikasi')), spesifikasiNorm)
            ]
          },
          order: [['createdAt', 'ASC']],
          transaction: t
        });

        // =======================
        // 🔥 AKSES CODE & SYNC MIN/MAX QTY
        // =======================
        let akses_code;

        if (existingItem) {
          akses_code = existingItem.akses_code;

          await Item.update(
            {
              min_qty: currentMinQty,
              max_qty: currentMaxQty
            },
            {
              where: { akses_code },
              transaction: t
            }
          );

        } else {
          const codeKat = (item.kategori || 'XX')
            .substring(0, 2)
            .toUpperCase();

          const codeName = (item.item_name || '')
            .replace(/\s/g, '')
            .substring(0, 3)
            .toUpperCase();

          let isUnique = false;

          while (!isUnique) {
            const unique7 = Math.floor(1000000 + Math.random() * 9000000);

            akses_code = `${codeKat}-${codeName}-${unique7}`;

            const existCode = await Item.findOne({
              where: { akses_code },
              transaction: t
            });

            if (!existCode) {
              isUnique = true;
            }
          }
        }

        // =======================
        // 🔥 CREATE DATA
        // =======================
        const newItem = await Item.create({
          ...item,
          ...header,
          qty_awal: qty,
          stok_sekarang: qty,
          akses_code,
          po_number,
          min_qty: currentMinQty,
          max_qty: currentMaxQty,
          npb
        }, { transaction: t });

        createdItems.push(newItem);
      }

      await t.commit();

      return res.status(201).json({
        message: 'Multiple item berhasil dibuat',
        po_number,
        npb,
        total_item: createdItems.length,
        data: createdItems
      });

    } catch (error) {
      await t.rollback();

      console.error('CREATE MULTIPLE ERROR:', error);

      return res.status(500).json({
        message: error.message || 'Terjadi kesalahan saat create item'
      });
    }
  },

  receiveItem: async (req, res) => {
    const t = await sequelize.transaction();
    try {
      const item = await Item.findByPk(req.params.id, { transaction: t });

      if (!item) {
        return res.status(404).json({ message: "Item tidak ditemukan" });
      }

      if (item.status_barang === 'Received') {
        return res.status(400).json({ message: "Barang sudah diterima sebelumnya" });
      }

      let npb = item.npb;

      if (!npb) {
        const po = item.po_number;
        npb = `NPB-${po}`;
      }

      await item.update({
        status_barang: 'Received',
        tgl_terima: new Date(),
        npb
      }, { transaction: t });

      await t.commit();

      return res.json({
        message: "Barang berhasil diterima",
        data: item
      });

    } catch (error) {
      await t.rollback();
      return res.status(500).json({ message: error.message });
    }
  },

  // 2. SHOW ALL - List semua barang dengan filter
  getAll: async (req, res) => {
    try {
      const { search, kategori } = req.query;
      let whereClause = {};

      if (search) {
        whereClause.item_name = { [Op.like]: `%${search}%` };
      }
      if (kategori) {
        whereClause.kategori = kategori;
      }

      const items = await Item.findAll({
        where: whereClause,
        order: [['createdAt', 'DESC']]
      });

      return res.json(items);
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

  // 3. SHOW ONE - Detail satu barang berdasarkan ID
  getById: async (req, res) => {
    try {
      const item = await Item.findByPk(req.params.id, {
        include: [{
          model: Request,
          as: 'requests'
        }]
      });

      if (!item) return res.status(404).json({ message: "Barang tidak ditemukan" });

      if (item.akses_code && (item.min_qty === 0 || item.min_qty === null)) {
        const latestMaster = await Item.findOne({
          where: {
            akses_code: item.akses_code,
            min_qty: { [Op.gt]: 0 }
          },
          order: [['updatedAt', 'DESC']]
        });

        if (latestMaster) {
          item.min_qty = latestMaster.min_qty;
          item.max_qty = latestMaster.max_qty;
        }
      }

      return res.json(item);
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

  // 4. UPDATE - Edit data barang dengan Logika Selisih Stok & Sinkronisasi Min/Max Qty
  update: async (req, res) => {
    const t = await sequelize.transaction();
    try {
      const item = await Item.findByPk(req.params.id, { transaction: t });
      if (!item) return res.status(404).json({ message: "Barang tidak ditemukan" });

      const newQtyAwal = req.body.qty_awal;

      if (newQtyAwal !== undefined && parseFloat(newQtyAwal) !== parseFloat(item.qty_awal)) {

        const selisih = parseFloat(newQtyAwal) - parseFloat(item.qty_awal);

        const updatedStok = parseFloat((parseFloat(item.stok_sekarang) + selisih).toFixed(2));

        if (updatedStok < 0) {
          throw new Error(`Update ditolak! Jika qty awal diubah menjadi ${newQtyAwal}, total stok saat ini akan menjadi minus (${updatedStok}).`);
        }

        req.body.stok_sekarang = updatedStok;
      }

      const newMinQty = req.body.min_qty !== undefined ? parseFloat(req.body.min_qty) : 0;
      const newMaxQty = req.body.max_qty !== undefined ? parseFloat(req.body.max_qty) : 0;

      req.body.min_qty = newMinQty;
      req.body.max_qty = newMaxQty;

      await item.update(req.body, { transaction: t });

      if (item.akses_code) {
        await Item.update(
          {
            min_qty: newMinQty,
            max_qty: newMaxQty
          },
          {
            where: { akses_code: item.akses_code },
            transaction: t
          }
        );
      }

      await t.commit();
      return res.json({
        message: "Item berhasil diupdate, stok disesuaikan, dan min/max qty disinkronkan ke semua data sejenis.",
        data: item
      });
    } catch (error) {
      await t.rollback();
      console.error("Update Error:", error.message);
      return res.status(400).json({ message: error.message });
    }
  },

  // 5. DELETE - Hapus barang (Soft Delete)
  delete: async (req, res) => {
    try {
      const item = await Item.findByPk(req.params.id);
      if (!item) return res.status(404).json({ message: "Barang tidak ditemukan" });

      const hasTransaction = await Request.findOne({
        where: {
          id_item: req.params.id,
          status_approval: 'Approved'
        }
      });

      if (hasTransaction) {
        return res.status(400).json({
          message: "Barang tidak bisa dihapus karena memiliki riwayat permintaan yang sudah disetujui."
        });
      }

      await item.destroy();
      return res.json({ message: "Barang berhasil dipindahkan ke sampah (Soft Delete)" });
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

  exportInDate: async (req, res) => {
    try {
      const { startDate, endDate } = req.query;

      let whereClause = {};
      if (startDate && endDate) {
        whereClause.in_date = {
          [Op.between]: [startDate, endDate]
        };
      }

      const items = await Item.findAll({
        where: whereClause,
        order: [['in_date', 'ASC']]
      });

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Barang Masuk');

      worksheet.columns = [
        { header: 'Tgl Masuk', key: 'in_date', width: 15 },
        { header: 'Tgl Beli', key: 'bill_date', width: 15 },
        { header: 'Akses Kode', key: 'akses_code', width: 15 },
        { header: 'Factory', key: 'factory', width: 10 },
        { header: 'PO Number', key: 'po_number', width: 20 },
        { header: 'Supplier', key: 'supplier', width: 25 },
        { header: 'Kategori', key: 'kategori', width: 15 },
        { header: 'Nama Barang', key: 'item_name', width: 30 },
        { header: 'Spesifikasi', key: 'spesifikasi', width: 30 },
        { header: 'Qty Masuk', key: 'qty_awal', width: 12 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Rak', key: 'rak', width: 10 }
      ];

      worksheet.getRow(1).font = { bold: true };

      items.forEach(item => {
        worksheet.addRow(item.toJSON());
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=Barang_Masuk_${startDate}_to_${endDate}.xlsx`);

      await workbook.xlsx.write(res);
      return res.status(200).end();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: error.message });
    }
  },

  exportNPB: async (req, res) => {
    try {
      const { npb } = req.params;

      const items = await Item.findAll({
        where: { npb },
        order: [['createdAt', 'ASC']]
      });

      if (!items.length) {
        return res.status(404).json({ message: 'Data NPB tidak ditemukan' });
      }

      const masterData = items[0];

      const totalQty = items.reduce((sum, i) => sum + (Number(i.qty) || Number(i.qty_awal) || 0), 0);

      const tableRows = items.map((item, i) => `
        <tr>
          <td style="text-align: center;">${i + 1}</td>
          <td style="font-weight: 600;">${item.item_name || '-'}</td>
          <td>${item.spesifikasi || '-'}</td>
          <td style="text-align: center;">${item.qty || item.qty_awal || 0}</td>
          <td style="text-align: center;">${item.unit || '-'}</td>
        </tr>
      `).join('');

      const formatDate = (date) => {
        if (!date) return '-';
        return new Date(date).toLocaleDateString('id-ID', {
          day: 'numeric', month: 'long', year: 'numeric'
        });
      };

      const html = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <style>
          @page { 
            size: 215.9mm 139.7mm; 
            margin: 0; 
          }
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; padding: 10mm;
            font-size: 10pt;
            height: 119.7mm;
            position: relative;
          }
          
          .header-container {
            display: flex; justify-content: space-between;
            border-bottom: 2px solid #333;
            padding-bottom: 5px; margin-bottom: 10px;
          }
          .company-info h2 { margin: 0; font-size: 14pt; color: #1a5f7a; }
          .company-info p { margin: 2px 0; font-size: 8pt; }
          
          .doc-title { text-align: right; }
          .doc-title h1 { margin: 0; font-size: 16pt; }

          .grid-info {
            display: grid; grid-template-columns: 1fr 1fr;
            gap: 10px; margin-bottom: 10px;
          }
          .info-box { border: 1px solid #ddd; padding: 5px; background: #f9f9f9; }
          .info-item { display: flex; font-size: 8pt; margin-bottom: 2px; }
          .info-label { width: 80px; font-weight: bold; }

          table { width: 100%; border-collapse: collapse; }
          th { background: #1a5f7a; color: white; font-size: 8pt; padding: 6px; border: 1px solid #333; }
          td { padding: 5px; border: 1px solid #ddd; font-size: 8pt; }
          .total-row td { background: #eee; font-weight: bold; border-top: 2px solid #333; }

          .footer-section {
            position: absolute;
            bottom: 10mm;
            left: 10mm;
            right: 10mm;
          }

          .signature-wrapper {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 10px;
            text-align: center;
          }
          .sig-box { 
            display: flex; flex-direction: column; 
            justify-content: space-between; height: 65px; 
          }
          .sig-name { 
            border-top: 1px solid #333; font-weight: bold; 
            padding-top: 3px; font-size: 8pt;
          }
          
          .footer-note { 
            font-size: 7pt; color: #999; margin-top: 10px; 
            font-style: italic; border-top: 1px dashed #ddd; 
          }
        </style>
      </head>
      <body>

        <div class="header-container">
          <div class="company-info">
            <h2>PT TRI LESTARI SANDANG INDUSTRI</h2>
            <p>JL. Balamoa No.45 Kec. Tarub Kab. Tegal</p>
          </div>
          <div class="doc-title">
            <h1>NPB</h1>
            <span style="font-size: 8pt;">Nota Penerimaan Barang</span>
          </div>
        </div>

        <div class="grid-info">
          <div class="info-box">
            <div class="info-item"><span class="info-label">Supplier</span>: ${masterData.supplier || '-'}</div>
            <div class="info-item"><span class="info-label">No. PO</span>: ${masterData.po_number || '-'}</div>
          </div>
          <div class="info-box">
            <div class="info-item"><span class="info-label">No. NPB</span>: <strong>${masterData.npb}</strong></div>
            <div class="info-item"><span class="info-label">Tgl Masuk</span>: ${formatDate(masterData.tgl_terima)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th width="5%">No</th>
              <th width="45%">Deskripsi Barang</th>
              <th width="30%">Spesifikasi</th>
              <th width="10%">Qty</th>
              <th width="10%">Unit</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr class="total-row">
              <td colspan="3" style="text-align:right;">TOTAL</td>
              <td style="text-align:center;">${totalQty}</td>
              <td style="text-align:center;">-</td>
            </tr>
          </tbody>
        </table>

        <div class="footer-section">
          <div class="signature-wrapper">
            <div class="sig-box">
              <span>Menyetujui,</span>
              <span class="sig-name">( ____________ )</span>
            </div>
            <div class="sig-box">
              <span>Gudang,</span>
              <span class="sig-name">( ____________ )</span>
            </div>
            <div class="sig-box">
              <span>Mengetahui 1,</span>
              <span class="sig-name">( Gina )</span>
            </div>
            <div class="sig-box">
              <span>Mengetahui 2,</span>
              <span class="sig-name">( Mrs. Angel )</span>
            </div>
          </div>
          <div class="footer-note">
            Dicetak pada: ${formatDate(new Date())}
          </div>
        </div>

      </body>
      </html>`;

      const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });

      const pdf = await page.pdf({
        width: '215.9mm',
        height: '139.7mm',
        printBackground: true,
        margin: { top: '0', bottom: '0', left: '0', right: '0' }
      });

      await browser.close();
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename=NPB-${npb}.pdf`
      });
      return res.send(pdf);

    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: error.message });
    }
  },

  // =======================
  // 🔥 AMBIL BARANG RECEIVED BERDASARKAN TANGGAL TERIMA (untuk checklist)
  // =======================
  getReceivedByDate: async (req, res) => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        return res.status(400).json({ message: 'startDate & endDate wajib diisi' });
      }

      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      const items = await Item.findAll({
        where: {
          status_barang: 'Received',
          tgl_terima: { [Op.between]: [start, end] }
        },
        order: [['tgl_terima', 'ASC'], ['createdAt', 'ASC']]
      });

      return res.json(items);
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  },

  // =======================
  // 🔥 CETAK NPB GABUNGAN DARI BARANG TERPILIH (CHECKBOX)
  // =======================
  exportNPBMulti: async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'Pilih minimal 1 barang untuk dicetak' });
    }

    const items = await Item.findAll({
      where: {
        id: { [Op.in]: ids },
        status_barang: 'Received'
      },
      order: [['tgl_terima', 'ASC'], ['createdAt', 'ASC']]
    });

    if (!items.length) {
      return res.status(404).json({ message: 'Data tidak ditemukan' });
    }

    const masterData = items[0];
    const totalQtyAll = items.reduce((sum, i) => sum + (Number(i.qty) || Number(i.qty_awal) || 0), 0);

    const formatDate = (date) => {
      if (!date) return '-';
      return new Date(date).toLocaleDateString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric'
      });
    };

    // =========================================================
    // 💡 POTONG DATA MENJADI KELIPATAN 5 ITEM PER HALAMAN
    // =========================================================
    const ITEMS_PER_PAGE = 7;
    const pages = [];
    for (let i = 0; i < items.length; i += ITEMS_PER_PAGE) {
      pages.push(items.slice(i, i + ITEMS_PER_PAGE));
    }

    // =========================================================
    // 💡 GENERATE HTML PER HALAMAN
    // =========================================================
    const pagesHtml = pages.map((pageItems, pageIndex) => {
      const isLastPage = pageIndex === pages.length - 1;
      const startNo = pageIndex * ITEMS_PER_PAGE;

      const tableRows = pageItems.map((item, idx) => `
        <tr>
          <td style="text-align: center;">${startNo + idx + 1}</td>
          <td style="font-size:7pt;">${item.po_number || '-'}<br><span style="color:#888;">${item.npb || '-'}</span></td>
          <td style="font-weight: 600;">${item.item_name || '-'}</td>
          <td>${item.spesifikasi || '-'}</td>
          <td style="text-align: center;">${item.qty || item.qty_awal || 0}</td>
          <td style="text-align: center;">${item.unit || '-'}</td>
        </tr>
      `).join('');

      // Menghitung total per halaman atau total akhir di halaman terakhir
      const pageTotalQty = pageItems.reduce((sum, i) => sum + (Number(i.qty) || Number(i.qty_awal) || 0), 0);

      return `
        <div class="page-container">
          <div class="header-container">
            <div class="company-info">
              <h2>PT TRI LESTARI SANDANG INDUSTRI</h2>
              <p>JL. Balamoa No.45 Kec. Tarub Kab. Tegal</p>
            </div>
            <div class="doc-title">
              <h1>NPB</h1>
              <span style="font-size: 8pt;">Nota Penerimaan Barang (Gabungan)</span>
            </div>
          </div>

          <div class="grid-info">
            <div class="info-box">
              <div class="info-item"><span class="info-label">Supplier</span>: ${masterData.supplier || '-'}</div>
              <div class="info-item"><span class="info-label">Total Item</span>: ${items.length} barang</div>
            </div>
            <div class="info-box">
              <div class="info-item"><span class="info-label">Tgl Terima</span>: ${formatDate(masterData.tgl_terima)}</div>
              <div class="info-item"><span class="info-label">Halaman</span>: ${pageIndex + 1} / ${pages.length}</div>
            </div>
          </div>

          <div class="content-body">
            <table>
              <thead>
                <tr>
                  <th width="5%">No</th>
                  <th width="18%">PO / NPB</th>
                  <th width="30%">Deskripsi Barang</th>
                  <th width="27%">Spesifikasi</th>
                  <th width="10%">Qty</th>
                  <th width="10%">Unit</th>
                </tr>
              </thead>
              <tbody>
                ${tableRows}
                <tr class="total-row">
                  <td colspan="4" style="text-align:right;">${isLastPage ? 'TOTAL KESELURUHAN' : 'SUBTOTAL HALAMAN'}</td>
                  <td style="text-align:center;">${isLastPage ? totalQtyAll : pageTotalQty}</td>
                  <td style="text-align:center;">-</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="footer-section">
            <div class="signature-wrapper">
              <div class="sig-box"><span>Menyetujui,</span><span class="sig-name">( ____________ )</span></div>
              <div class="sig-box"><span>Gudang,</span><span class="sig-name">( ____________ )</span></div>
              <div class="sig-box"><span>Mengetahui 1,</span><span class="sig-name">( Gina )</span></div>
              <div class="sig-box"><span>Mengetahui 2,</span><span class="sig-name">( Mrs. Angel )</span></div>
            </div>
            <div class="footer-note">Dicetak pada: ${formatDate(new Date())}</div>
          </div>
        </div>
      `;
    }).join('');

    const html = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <style>
        @page { size: 215.9mm 139.7mm; margin: 0; }
        * { box-sizing: border-box; }
        body { 
          font-family: Arial, sans-serif; 
          margin: 0; 
          padding: 0; 
          font-size: 10pt; 
          background: #fff;
        }

        .page-container {
          width: 215.9mm;
          height: 139.7mm;
          padding: 8mm 10mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          page-break-after: always;
          box-sizing: border-box;
        }

        /* Hapus break halaman pada halaman terakhir */
        .page-container:last-child {
          page-break-after: avoid;
        }

        .header-container { display: flex; justify-content: space-between; border-bottom: 2px solid #333; padding-bottom: 3px; margin-bottom: 5px; }
        .company-info h2 { margin: 0; font-size: 12pt; color: #1a5f7a; }
        .company-info p { margin: 2px 0; font-size: 7.5pt; }
        .doc-title { text-align: right; }
        .doc-title h1 { margin: 0; font-size: 14pt; }
        
        .grid-info { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
        .info-box { border: 1px solid #ddd; padding: 4px; background: #f9f9f9; }
        .info-item { display: flex; font-size: 7.5pt; margin-bottom: 1px; }
        .info-label { width: 80px; font-weight: bold; }

        .content-body { flex-grow: 1; }

        table { width: 100%; border-collapse: collapse; }
        th { background: #1a5f7a; color: white; font-size: 7.5pt; padding: 4px; border: 1px solid #333; }
        td { padding: 4px; border: 1px solid #ddd; font-size: 7.5pt; }
        .total-row td { background: #eee; font-weight: bold; border-top: 2px solid #333; }

        .footer-section { margin-top: auto; padding-top: 5px; }
        .signature-wrapper { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; text-align: center; }
        .sig-box { display: flex; flex-direction: column; justify-content: space-between; height: 50px; }
        .sig-name { border-top: 1px solid #333; font-weight: bold; padding-top: 2px; font-size: 7.5pt; }
        .footer-note { font-size: 6.5pt; color: #999; margin-top: 5px; font-style: italic; border-top: 1px dashed #ddd; }
      </style>
    </head>
    <body>
      ${pagesHtml}
    </body>
    </html>`;

    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdf = await page.pdf({
      width: '215.9mm',
      height: '139.7mm',
      printBackground: true,
      margin: { top: '0', bottom: '0', left: '0', right: '0' }
    });

    await browser.close();
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename=NPB-Gabungan-${startDateSafe(masterData.tgl_terima)}.pdf`
    });
    return res.send(pdf);

  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
}

};