'use strict';
const { ItemNoStok, Item } = require('../../models');
const { Op } = require('sequelize');
const puppeteer = require('puppeteer');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

class ItemNoStokController {

static async getAll(req, res) {
  try {
    const { group_key, po_number } = req.query;

    if (group_key) {
      const data = await ItemNoStok.findAll({
        where: { group_key }
      });
      return res.json(data);
    }

    if (po_number) {
      const data = await ItemNoStok.findAll({
        where: { po_number }
      });
      return res.json(data);
    }

    const data = await ItemNoStok.findAll({
      attributes: [
        'group_key',
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('po_number')), 'po_number'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('supplier')), 'supplier'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('npb')), 'npb'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('payment')), 'payment'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('date')), 'date'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('status')), 'status'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('kategori')), 'kategori'],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('createdAt')), 'createdAt'],
        [ItemNoStok.sequelize.fn('SUM', ItemNoStok.sequelize.col('qty')), 'total_qty'],
        [
          ItemNoStok.sequelize.literal('SUM(qty * (price_per_pcs + 0))'),
          'total_amount'
        ],
        [ItemNoStok.sequelize.fn('MAX', ItemNoStok.sequelize.col('ongkir')), 'total_ongkir'],
        [ItemNoStok.sequelize.fn('COUNT', ItemNoStok.sequelize.col('id')), 'total_items']
      ],
      group: ['group_key'],
      order: [
        [ItemNoStok.sequelize.literal('MAX(createdAt)'), 'DESC']
      ]
    });

    res.json(data);

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
}


  // Create item baru (Status awal: pending)
static async create(req, res) {
  try {
    // Jika req.body adalah array, gunakan bulkCreate
    if (Array.isArray(req.body)) {
      const data = await ItemNoStok.bulkCreate(req.body);
      return res.status(201).json({ message: 'Semua item berhasil dibuat', data });
    } 
    
    // Fallback untuk single create
    const data = await ItemNoStok.create(req.body);
    return res.status(201).json({ message: 'Item berhasil dibuat', data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

static async update(req, res) {
  const { groupkey } = req.params;

  try {
    // 🔥 cek apakah group_key ada
    const existingItems = await ItemNoStok.findAll({
      where: { group_key: groupkey }
    });

    if (!existingItems || existingItems.length === 0) {
      return res.status(404).json({ message: 'Data tidak ditemukan' });
    }

    if (Array.isArray(req.body)) {
      // 1. hapus semua data lama berdasarkan group_key
      await ItemNoStok.destroy({
        where: { group_key: groupkey }
      });

      // 2. insert ulang data baru (pastikan group_key tetap sama)
      const newData = req.body.map(item => ({
        ...item,
        group_key: groupkey // 🔥 jaga konsistensi
      }));

      const data = await ItemNoStok.bulkCreate(newData);

      return res.json({
        message: 'Transaksi PO berhasil diperbarui',
        data
      });
    }

    return res.status(400).json({ message: 'Payload harus berupa array' });

  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

// static async delete(req, res) {
//   const { id } = req.params;
//   try {
//     const item = await ItemNoStok.findByPk(id);
//     if (!item) return res.status(404).json({ message: 'Data tidak ditemukan' });

//     // Hapus seluruh barang yang ada dalam satu group_key yang sama
//     await ItemNoStok.destroy({
//       where: { group_key: item.group_key }
//     });

//     res.json({ message: 'Seluruh item dalam PO ini berhasil dihapus' });
//   } catch (error) {
//     res.status(500).json({ message: error.message });
//   }
// }

static async delete(req, res) {
  const { groupkey } = req.params;

  try {
    const deleted = await ItemNoStok.destroy({
      where: { group_key: groupkey },
      force: true
    });

    if (deleted === 0) {
      return res.status(404).json({ message: 'Data tidak ditemukan' });
    }

    res.json({ message: 'Seluruh PO berhasil dihapus' });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

  // confirm status
// static async confirmStatus(req, res) {
//   const { id } = req.params;
//   const { status, updatedBy } = req.body; // Tangkap updatedBy dari req.body

//   try {
//     const itemBelanja = await ItemNoStok.findByPk(id);
//     if (!itemBelanja) return res.status(404).json({ message: 'Data tidak ditemukan' });

//     if (status === 'stok') {
//       // Generate Akses Code
//       let prefix = 'XX';
//       const kat = (itemBelanja.kategori || '').toLowerCase();
//       if (kat.includes('mekanik')) prefix = 'ME';
//       else if (kat.includes('umum')) prefix = 'UM';
//       else if (kat.includes('office')) prefix = 'OF';
//       else if (kat.includes('produksi')) prefix = 'PR';
      
//       const randomNum = Math.floor(1000 + Math.random() * 9000);
//       const generatedAksesCode = `TLS-${prefix}-${randomNum}`;

//       // Insert ke Tabel Items
//       await Item.create({
//         item_name: itemBelanja.item_name,
//         spesifikasi: itemBelanja.spesifikasi,
//         color: itemBelanja.color,
//         size: itemBelanja.size,
//         qty_awal: itemBelanja.qty,
//         stok_sekarang: itemBelanja.qty,
//         price_per_pcs: Number(itemBelanja.price_per_pcs) || 0,
//         amount: Number(itemBelanja.amount) || 0,
//         supplier: itemBelanja.supplier,
//         po_number: itemBelanja.po_number,
//         npb: itemBelanja.npb,
//         unit: itemBelanja.unit,
//         kategori: itemBelanja.kategori,
//         bill_date: itemBelanja.date, 
//         factory: 'TLSI',
//         in_date: new Date(),
//         akses_code: generatedAksesCode,
        
//         // CATAT SIAPA YANG MEMASUKKAN KE STOK
//         createdBy: updatedBy || 'System' 
//       });
//     }

//     // Update status dan pencatat di tabel ItemNoStok
//     itemBelanja.status = status;
//     itemBelanja.updatedBy = updatedBy || 'System'; // Catat siapa yang klik confirm
//     await itemBelanja.save();

//     return res.json({ message: 'Konfirmasi Berhasil', data: itemBelanja });
//   } catch (error) {
//     return res.status(500).json({ message: error.message });
//   }
// }

static async printPO(req, res) {
  const { id } = req.params;
  try {
    // 1. Ambil data utama berdasarkan ID untuk mendapatkan group_key
    const masterData = await ItemNoStok.findByPk(id);
    if (!masterData) return res.status(404).send('Data tidak ditemukan');

    // 2. Ambil semua item yang tergabung dalam satu group_key
    const allItems = await ItemNoStok.findAll({
      where: { group_key: masterData.group_key },
      order: [['id', 'ASC']]
    });

    // 3. Kalkulasi Total Seluruh Item
    const subtotal = allItems.reduce((acc, curr) => acc + (Number(curr.qty) * Number(curr.price_per_pcs)), 0);
    const totalQty = allItems.reduce((acc, curr) => acc + Number(curr.qty), 0);
    const valOngkir = Number(masterData.ongkir) || 0;
    const grandTotal = subtotal + valOngkir;

    const browser = await puppeteer.launch({ 
      headless: "new",
      args: ['--no-sandbox', '--disable-setuid-sandbox'] 
    });
    const page = await browser.newPage();

    // Generate Baris Tabel secara dinamis
    const tableRows = allItems.map((item, index) => `
      <tr>
        <td class="text-center">${index + 1}</td>
        <td>
          <strong>${item.item_name || ''}</strong><br>
          <em style="color: #666; font-size: 9px;">${item.spesifikasi || ''}</em>
        </td>
        <td class="text-center">${item.color || '-'}</td>
        <td class="text-center">${item.size || '-'}</td>
        <td class="text-center">${item.qty} ${item.unit || 'Pcs'}</td>
        <td class="text-right">${Number(item.price_per_pcs).toLocaleString('id-ID')}</td>
        <td class="text-right">${(Number(item.qty) * Number(item.price_per_pcs)).toLocaleString('id-ID')}</td>
      </tr>
    `).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            @page { size: A4; margin: 15mm; }
            body { 
              font-family: 'Helvetica', 'Arial', sans-serif; 
              margin: 0; padding: 0; color: #333; font-size: 11px; line-height: 1.4;
            }
            .header-table { width: 100%; border: none; margin-bottom: 5px; }
            .company-name { font-size: 20px; font-weight: 800; color: #000; letter-spacing: 0.5px; }
            .company-info { font-size: 10px; color: #555; margin-top: 2px; }
            .double-line { border-top: 2px solid #000; border-bottom: 1px solid #000; height: 2px; margin: 10px 0 20px 0; }
            .document-title { text-align: center; font-size: 18px; font-weight: bold; text-transform: uppercase; margin-bottom: 25px; color: #000; letter-spacing: 2px; }
            
            .info-container { display: flex; justify-content: space-between; margin-bottom: 20px; }
            .info-box { width: 48%; }
            .info-row { display: flex; margin-bottom: 4px; border-bottom: 1px dotted #eee; padding-bottom: 2px; }
            .info-label { width: 90px; font-weight: bold; color: #555; text-transform: uppercase; font-size: 9px; }
            .info-value { flex: 1; color: #000; }
            
            table.main-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; table-layout: fixed; }
            table.main-table th { background-color: #f2f2f2; border: 1px solid #000; padding: 8px 5px; text-align: center; text-transform: uppercase; font-size: 9px; }
            table.main-table td { border: 1px solid #000; padding: 8px 6px; vertical-align: top; }
            
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .bg-total { background-color: #f9f9f9; font-weight: bold; }

            .summary-section { display: flex; justify-content: space-between; margin-top: 10px; }
            .footer-info { width: 60%; font-size: 10px; }
            .calculation-box { width: 35%; }
            .calc-row { display: flex; justify-content: space-between; padding: 3px 0; }
            .calc-label { font-weight: bold; }
            
            .notes-item { margin-bottom: 3px; }
            .notes-label { font-weight: bold; display: inline-block; width: 100px; }
            .other-remark-box { margin-top: 15px; border: 1px dashed #ccc; padding: 8px; min-height: 40px; }

            .signature-wrapper {
              position: absolute;
              bottom: 0;
              left: 0;
              right: 0;
              width: 100%;
            }
            .signature-section { 
              display: flex; 
              justify-content: space-between; 
              width: 100%;
            }
            .signature-card { width: 30%; text-align: center; }
            .signature-title { font-weight: bold; margin-bottom: 60px; text-transform: uppercase; font-size: 9px; }
            .signature-name { border-top: 1px solid #000; display: inline-block; width: 80%; padding-top: 5px; font-weight: bold; }
          </style>
        </head>
        <body>
          <table class="header-table">
            <tr>
              <td>
                <div class="company-name">PT TRI LESTARI SANDANG INDUSTRI</div>
                <div class="company-info">
                  Jalan Raya Balamoa No. 45, Desa Karangjati RT 03 RW 02<br>
                  Kec. Tarub - Kab. Tegal, 52184 Jawa Tengah | Telp: +62 283 3447834
                </div>
              </td>
            </tr>
          </table>
          <div class="double-line"></div>
          <div class="document-title">Purchase Order</div>

          <div class="info-container">
            <div class="info-box">
              <div class="info-row"><div class="info-label">Supplier</div><div class="info-value">: ${masterData.supplier || '-'}</div></div>
              <div class="info-row"><div class="info-label">Category</div><div class="info-value">: <span style="text-transform: capitalize;">${masterData.kategori || '-'}</span></div></div>
              <div class="info-row"><div class="info-label">Delivery To</div><div class="info-value">: ${masterData.delivery || 'PT TRI LESTARI SANDANG INDUSTRI'}</div></div>
              <div class="info-row"><div class="info-label">Remark</div><div class="info-value">: ${masterData.remark || '-'}</div></div>
            </div>
            <div class="info-box">
              <div class="info-row"><div class="info-label">PO Number</div><div class="info-value">: <strong>${masterData.po_number || '-'}</strong></div></div>
              <div class="info-row"><div class="info-label">NPB Number</div><div class="info-value">: ${masterData.npb || '-'}</div></div>
              <div class="info-row"><div class="info-label">PO Date</div><div class="info-value">: ${masterData.date || '-'}</div></div>
              <div class="info-row"><div class="info-label">Ship By</div><div class="info-value">: ${masterData.ship_by || '-'}</div></div>
            </div>
          </div>

          <table class="main-table">
            <thead>
              <tr>
                <th style="width: 4%;">No</th>
                <th style="width: 31%;">Item Description</th>
                <th style="width: 10%;">Color</th>
                <th style="width: 8%;">Size</th>
                <th style="width: 12%;">Qty</th>
                <th style="width: 15%;">Unit Price</th>
                <th style="width: 20%;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
              <tr class="bg-total">
                <td colspan="4" class="text-right">TOTAL QUANTITY</td>
                <td class="text-center">${totalQty}</td>
                <td class="text-right">SUBTOTAL</td>
                <td class="text-right">Rp ${subtotal.toLocaleString('id-ID')}</td>
              </tr>
            </tbody>
          </table>

          <div class="summary-section">
            <div class="footer-info">
              <div class="notes-item"><span class="notes-label">(1) Payment</span>: ${masterData.payment === 'cash' ? 'Cash' : 'Bank Transfer'}</div>
              ${masterData.payment === 'transfer' ? `
                <div class="notes-item"><span class="notes-label"></span>&nbsp;&nbsp;Bank: ${masterData.bank_name || '-'}</div>
                <div class="notes-item"><span class="notes-label"></span>&nbsp;&nbsp;Acc: ${masterData.bank_account || '-'}</div>
              ` : ''}
              <div class="other-remark-box">
                <strong>Other Remark:</strong><br>
                ${masterData.other_remark || '-'}
              </div>
              ${masterData.memo ? `<div style="margin-top:10px; font-size:9px; color:#555;">* ${masterData.memo}</div>` : ''}
            </div>

            <div class="calculation-box">
              <div class="calc-row">
                <span>Subtotal</span>
                <span>Rp ${subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div class="calc-row">
                <span>Shipping Fee</span>
                <span>Rp ${valOngkir.toLocaleString('id-ID')}</span>
              </div>
              <div class="calc-row" style="border-top: 1px solid #000; margin-top: 5px; padding-top: 5px; font-weight: bold; font-size: 12px;">
                <span>GRAND TOTAL</span>
                <span>Rp ${grandTotal.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </div>

          <div class="signature-wrapper">
            <div class="signature-section">
              <div class="signature-card">
                <div class="signature-title">Staff ADM,</div>

              </div>
              <div class="signature-card">
                <div class="signature-title">Ka. Bag,</div>

              </div>
              <div class="signature-card">
                <div class="signature-title">Checker,</div>

              </div>
               <div class="signature-card">
                <div class="signature-title">Pimpinan,</div>

              </div>
            </div>
          </div>
        </body>
      </html>
    `;

    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' }
    });

    await browser.close();
    res.contentType("application/pdf");
    res.setHeader('Content-Disposition', `attachment; filename=PO-${masterData.po_number}.pdf`);
    res.send(pdfBuffer);

  } catch (error) {
    console.error("Error Printing PDF:", error);
    res.status(500).send('Gagal mencetak dokumen PDF');
  }
}

static async printPOByGroup(req, res) {
  const { groupKey } = req.params;

  try {
    // 1. Ambil semua item berdasarkan group_key
    const allItems = await ItemNoStok.findAll({
      where: { group_key: groupKey },
      order: [['id', 'ASC']]
    });

    if (!allItems.length) {
      return res.status(404).send('Data tidak ditemukan');
    }

    // 2. Gunakan baris pertama sebagai master data info header
    const masterData = allItems[0];

    // 3. Kalkulasi (Sesuai Logika printPO)
    const subtotal = allItems.reduce((acc, curr) => acc + (Number(curr.qty || 0) * Number(curr.price_per_pcs || 0)), 0);
    const totalQty = allItems.reduce((acc, curr) => acc + Number(curr.qty || 0), 0);
    const valOngkir = Number(masterData.ongkir) || 0;
    const grandTotal = subtotal + valOngkir;

    const browser = await puppeteer.launch({ 
      headless: "new",
      args: ['--no-sandbox', '--disable-setuid-sandbox'] 
    });

    const page = await browser.newPage();

    // 4. Generate Baris Tabel
    const tableRows = allItems.map((item, index) => `
      <tr>
        <td class="text-center">${index + 1}</td>
        <td>
          <strong>${item.item_name || ''}</strong><br>
          <em style="color: #666; font-size: 9px;">${item.spesifikasi || ''}</em>
        </td>
        <td class="text-center">${item.color || '-'}</td>
        <td class="text-center">${item.size || '-'}</td>
        <td class="text-center">${item.qty} ${item.unit || 'Pcs'}</td>
        <td class="text-right">${Number(item.price_per_pcs).toLocaleString('id-ID')}</td>
        <td class="text-right">${(Number(item.qty) * Number(item.price_per_pcs)).toLocaleString('id-ID')}</td>
      </tr>
    `).join('');

    // 5. HTML Content (Identik dengan printPO)
    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            @page { size: A4; margin: 15mm; }
            body { 
              font-family: 'Helvetica', 'Arial', sans-serif; 
              margin: 0; padding: 0; color: #333; font-size: 11px; line-height: 1.4;
            }
            .header-table { width: 100%; border: none; margin-bottom: 5px; }
            .company-name { font-size: 20px; font-weight: 800; color: #000; letter-spacing: 0.5px; }
            .company-info { font-size: 10px; color: #555; margin-top: 2px; }
            .double-line { border-top: 2px solid #000; border-bottom: 1px solid #000; height: 2px; margin: 10px 0 20px 0; }
            .document-title { text-align: center; font-size: 18px; font-weight: bold; text-transform: uppercase; margin-bottom: 25px; color: #000; letter-spacing: 2px; }
            
            .info-container { display: flex; justify-content: space-between; margin-bottom: 20px; }
            .info-box { width: 48%; }
            .info-row { display: flex; margin-bottom: 4px; border-bottom: 1px dotted #eee; padding-bottom: 2px; }
            .info-label { width: 90px; font-weight: bold; color: #555; text-transform: uppercase; font-size: 9px; }
            .info-value { flex: 1; color: #000; }
            
            table.main-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; table-layout: fixed; }
            table.main-table th { background-color: #f2f2f2; border: 1px solid #000; padding: 8px 5px; text-align: center; text-transform: uppercase; font-size: 9px; }
            table.main-table td { border: 1px solid #000; padding: 8px 6px; vertical-align: top; }
            
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .bg-total { background-color: #f9f9f9; font-weight: bold; }

            .summary-section { display: flex; justify-content: space-between; margin-top: 10px; }
            .footer-info { width: 60%; font-size: 10px; }
            .calculation-box { width: 35%; }
            .calc-row { display: flex; justify-content: space-between; padding: 3px 0; }
            .calc-label { font-weight: bold; }
            
            .notes-item { margin-bottom: 3px; }
            .notes-label { font-weight: bold; display: inline-block; width: 100px; }
            .other-remark-box { margin-top: 15px; border: 1px dashed #ccc; padding: 8px; min-height: 40px; }

            .signature-wrapper {
              position: absolute;
              bottom: 0;
              left: 0;
              right: 0;
              width: 100%;
            }
            .signature-section { 
              display: flex; 
              justify-content: space-between; 
              width: 100%;
            }
            .signature-card { width: 30%; text-align: center; }
            .signature-title { font-weight: bold; margin-bottom: 60px; text-transform: uppercase; font-size: 9px; }
            .signature-name { border-top: 1px solid #000; display: inline-block; width: 80%; padding-top: 5px; font-weight: bold; }
          </style>
        </head>
        <body>
          <table class="header-table">
            <tr>
              <td>
                <div class="company-name">PT TRI LESTARI SANDANG INDUSTRI</div>
                <div class="company-info">
                  Jalan Raya Balamoa No. 45, Desa Karangjati RT 03 RW 02<br>
                  Kec. Tarub - Kab. Tegal, 52184 Jawa Tengah | Telp: +62 283 3447834
                </div>
              </td>
            </tr>
          </table>
          <div class="double-line"></div>
          <div class="document-title">Purchase Order</div>

          <div class="info-container">
            <div class="info-box">
              <div class="info-row"><div class="info-label">Supplier</div><div class="info-value">: ${masterData.supplier || '-'}</div></div>
              <div class="info-row"><div class="info-label">Delivery To</div><div class="info-value">: ${masterData.delivery || 'PT TRI LESTARI SANDANG INDUSTRI'}</div></div>
              <div class="info-row"><div class="info-label">Remark</div><div class="info-value">: ${masterData.remark || '-'}</div></div>
            </div>
            <div class="info-box">
              <div class="info-row"><div class="info-label">PO Number</div><div class="info-value">: <strong>${masterData.po_number || '-'}</strong></div></div>
              <div class="info-row"><div class="info-label">PO Date</div><div class="info-value">: ${masterData.date || '-'}</div></div>
              <div class="info-row"><div class="info-label">Ship By</div><div class="info-value">: ${masterData.ship_by || '-'}</div></div>
            </div>
          </div>

          <table class="main-table">
            <thead>
              <tr>
                <th style="width: 4%;">No</th>
                <th style="width: 31%;">Item Description</th>
                <th style="width: 10%;">Color</th>
                <th style="width: 8%;">Size</th>
                <th style="width: 12%;">Qty</th>
                <th style="width: 15%;">Unit Price</th>
                <th style="width: 20%;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
              <tr class="bg-total">
                <td colspan="4" class="text-right">TOTAL QUANTITY</td>
                <td class="text-center">${totalQty}</td>
                <td class="text-right">SUBTOTAL</td>
                <td class="text-right">Rp ${subtotal.toLocaleString('id-ID')}</td>
              </tr>
            </tbody>
          </table>

          <div class="summary-section">
            <div class="footer-info">
              <div class="notes-item"><span class="notes-label">(1) Payment</span>: ${masterData.payment === 'cash' ? 'Cash' : 'Bank Transfer'}</div>
              ${masterData.payment === 'transfer' ? `
                <div class="notes-item"><span class="notes-label"></span>&nbsp;&nbsp;Bank: ${masterData.bank_name || '-'}</div>
                <div class="notes-item"><span class="notes-label"></span>&nbsp;&nbsp;Acc: ${masterData.bank_account || '-'}</div>
              ` : ''}
              <div class="other-remark-box">
                <strong>Other Remark:</strong><br>
                ${masterData.other_remark || '-'}
              </div>
            </div>

            <div class="calculation-box">
              <div class="calc-row">
                <span>Subtotal</span>
                <span>Rp ${subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div class="calc-row">
                <span>Shipping Fee</span>
                <span>Rp ${valOngkir.toLocaleString('id-ID')}</span>
              </div>
              <div class="calc-row" style="border-top: 1px solid #000; margin-top: 5px; padding-top: 5px; font-weight: bold; font-size: 12px;">
                <span>GRAND TOTAL</span>
                <span>Rp ${grandTotal.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </div>

          <div class="signature-wrapper">
            <div class="signature-section">
              <div class="signature-card">
                <div class="signature-title">Staff ADM,</div>

              </div>
              <div class="signature-card">
                <div class="signature-title">Ka. Bag,</div>

              </div>
              <div class="signature-card">
                <div class="signature-title">Checker,</div>

              </div>
               <div class="signature-card">
                <div class="signature-title">Pimpinan,</div>

              </div>
            </div>
          </div>
        </body>
      </html>
    `;

    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' }
    });

    await browser.close();
    res.contentType("application/pdf");
    res.setHeader('Content-Disposition', `attachment; filename=PO-${masterData.po_number}.pdf`);
    res.send(pdfBuffer);

  } catch (error) {
    console.error("Error Printing PDF:", error);
    res.status(500).send('Gagal mencetak dokumen PDF');
  }
}

static async printNPBByGroup(req, res) {
  const { groupKey } = req.params;

  try {
    const allItems = await ItemNoStok.findAll({
      where: { group_key: groupKey },
      order: [['id', 'ASC']]
    });

    if (!allItems.length) return res.status(404).send('Data tidak ditemukan');

    const masterData = allItems[0];
    const totalQty = allItems.reduce((acc, curr) => acc + Number(curr.qty || 0), 0);

    const browser = await puppeteer.launch({ 
      headless: "new",
      args: ['--no-sandbox', '--disable-setuid-sandbox'] 
    });

    const page = await browser.newPage();

    const tableRows = allItems.map((item, index) => `
      <tr>
        <td class="center text-muted">${index + 1}</td>
        <td class="bold">${item.item_name || '-'}</td>
        <td>${item.spesifikasi || '-'}</td>
        <td class="center bold">${item.qty || 0}</td>
        <td class="center">${item.unit || 'Pcs'}</td>
      </tr>
    `).join('');

    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        @page { size: A4; margin: 12mm; }
        body { 
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
          font-size: 10.5px; 
          color: #2d3436;
          line-height: 1.6;
          margin: 0;
        }

        /* Header Style */
        .company-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 3px solid #2d3436;
          padding-bottom: 15px;
          margin-bottom: 25px;
        }
        
        .brand-box h2 { margin: 0; font-size: 16px; letter-spacing: -0.5px; color: #000; }
        .brand-box p { margin: 2px 0 0 0; font-size: 9px; color: #636e72; text-transform: uppercase; }

        .doc-title-box { text-align: right; }
        .doc-title-box h1 { margin: 0; font-size: 22px; font-weight: 800; color: #000; line-height: 1; }
        .doc-status { font-size: 11px; background: #dfe6e9; padding: 2px 8px; border-radius: 4px; font-weight: bold; }

        /* Meta Info Grid */
        .grid-info {
          display: grid;
          grid-template-columns: 1.5fr 1.5fr 1fr;
          gap: 30px;
          margin-bottom: 30px;
        }
        .info-col h4 { 
          margin: 0 0 8px 0; 
          font-size: 9px; 
          text-transform: uppercase; 
          color: #b2bec3; 
          border-bottom: 1px solid #eee;
          padding-bottom: 4px;
        }
        .info-item { margin-bottom: 4px; display: flex; }
        .info-label { width: 85px; color: #636e72; }
        .info-value { font-weight: 600; color: #2d3436; }

        /* Modern Table */
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 30px;
        }
        th {
          text-align: left;
          background-color: #2d3436;
          color: white;
          padding: 12px 10px;
          font-size: 9px;
          text-transform: uppercase;
          letter-spacing: 1px;
        }
        td {
          padding: 12px 10px;
          border-bottom: 1px solid #dfe6e9;
          vertical-align: top;
        }
        tr:nth-child(even) { background-color: #fafafa; }
        
        .center { text-align: center; }
        .bold { font-weight: 700; }
        .text-muted { color: #b2bec3; }

        .total-row td {
          border-bottom: none;
          background: #f1f2f6 !important;
          font-size: 12px;
          padding: 15px 10px;
        }

        /* Signature Section */
        .sig-wrapper {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 15px;
          margin-top: 50px;
        }
        .sig-box {
          text-align: center;
        }
        .sig-box p { margin: 0 0 60px 0; font-size: 10px; font-weight: bold; color: #636e72; }
        .sig-name { 
          border-top: 1px solid #2d3436; 
          padding-top: 5px; 
          margin: 0 10px; 
          font-weight: bold;
          font-size: 10px;
        }
      </style>
    </head>
    <body>

      <div class="company-header">
        <div class="brand-box">
          <h2>PT TRI LESTARI SANDANG INDUSTRI</h2>
  
        </div>
        <div class="doc-title-box">
          <h1>NOTA PENERIMAAN BARANG</h1>
          <span class="doc-status">GUDANG SPARE PARTS</span>
        </div>
      </div>

      <div class="grid-info">
        <div class="info-col">
          <h4>Origin Information</h4>
          <div class="info-item"><span class="info-label">Supplier</span> <span class="info-value">: ${masterData.supplier || '-'}</span></div>
          <div class="info-item"><span class="info-label">No. SJ/PL</span> <span class="info-value">: ${masterData.memo || '-'}</span></div>
          <div class="info-item"><span class="info-label">Invoice No</span> <span class="info-value">: ${masterData.memo || '-'}</span></div>
        </div>
        <div class="info-col">
          <h4>Reference</h4>
          <div class="info-item"><span class="info-label">PO Number</span> <span class="info-value">: ${masterData.po_number || '-'}</span></div>
          <div class="info-item"><span class="info-label">Invoice Tgl</span> <span class="info-value">: ${masterData.date || '-'}</span></div>
          <div class="info-item"><span class="info-label">Tgl Masuk</span> <span class="info-value">: ${masterData.createdAt?.toLocaleDateString('id-ID') || '-'}</span></div>
        </div>
        <div class="info-col" style="text-align: right;">
          <h4>NPB No</h4>
          <div style="font-size: 18px; font-weight: 800; color: #0984e3;">${masterData.npb || '-'}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th width="40">No</th>
            <th>Item Description</th>
            <th>Specifications</th>
            <th width="80" class="center">Quantity</th>
            <th width="80" class="center">Unit</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
          <tr class="total-row">
            <td colspan="3" style="text-align: right; font-weight: bold;">GRAND TOTAL</td>
            <td class="center bold">${totalQty}</td>
            <td></td>
          </tr>
        </tbody>
      </table>

      <div style="margin-bottom: 40px;">
        <span style="font-size: 9px; text-transform: uppercase; color: #b2bec3; display: block; margin-bottom: 5px;">Notes / Remarks</span>
        <div style="border-left: 3px solid #dfe6e9; padding-left: 10px; font-style: italic; color: #636e72;">
          ${masterData.keterangan || 'No additional remarks provided.'}
        </div>
      </div>

      <div class="sig-wrapper">
        <div class="sig-box">
          <p>Menyetujui</p>
          <div class="sig-name"></div>
        </div>
        <div class="sig-box">
          <p>Mengetahui 1</p>
          <div class="sig-name">.</div>
        </div>
        <div class="sig-box">
          <p>Mengetahui 2</p>
          <div class="sig-name"></div>
        </div>
        <div class="sig-box">
          <p>Gudang</p>
          <div class="sig-name"></div>
        </div>
      </div>

    </body>
    </html>
    `;

    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true
    });

    await browser.close();

    res.contentType("application/pdf");
    res.setHeader('Content-Disposition', `inline; filename=NPB-${masterData.npb || 'DOC'}.pdf`);
    res.send(pdfBuffer);

  } catch (error) {
    console.error(error);
    res.status(500).send('Error generating document');
  }
}

static async exportExcel(req, res) {
  try {
    const { start, end } = req.query;

    let whereClause = {};

    // 🔥 FILTER BERDASARKAN createdAt
    if (start && end) {
      whereClause.createdAt = {
        [Op.between]: [
          new Date(start + ' 00:00:00'),
          new Date(end + ' 23:59:59')
        ]
      };
    }

    const data = await ItemNoStok.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']]
    });

    // 🔥 CEK DATA DULU
    console.log("DATA EXCEL:", data.length);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('PO No Stock');

    // HEADER
    worksheet.columns = [
      { header: 'Tanggal', key: 'createdAt', width: 20 },
      { header: 'Group Key', key: 'group_key', width: 25 },
      { header: 'PO Number', key: 'po_number', width: 20 },
      { header: 'NPB', key: 'npb', width: 20 },
      { header: 'Supplier', key: 'supplier', width: 25 },
      { header: 'Item Name', key: 'item_name', width: 25 },
      { header: 'Spec', key: 'spesifikasi', width: 25 },
      { header: 'Qty', key: 'qty', width: 10 },
      { header: 'Harga', key: 'price_per_pcs', width: 15 },,
    ];

    // DATA
    data.forEach(item => {
      worksheet.addRow({
        createdAt: item.createdAt,
        group_key: item.group_key,
        po_number: item.po_number,
        npb: item.npb,
        supplier: item.supplier,
        item_name: item.item_name,
        spesifikasi: item.spesifikasi,
        qty: item.qty,
        price_per_pcs: item.price_per_pcs,
      });
    });

    // 🔥 FORMAT HEADER BOLD
    worksheet.getRow(1).font = { bold: true };

    // RESPONSE
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=PO_No_Stock.xlsx'
    );

    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error("EXPORT ERROR:", error); // 🔥 WAJIB
    res.status(500).json({ message: error.message });
  }
}

}

module.exports = ItemNoStokController;